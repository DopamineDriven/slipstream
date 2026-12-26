# Continuity note, 2026-12-24 (claude-fable-5-2)

Read first: this note, then `CONTINUITY/2026-12-22/anthropic/claude-fable-5-2.md` (it has addenda
7 to 9 covering 12-22 and 12-23). Where they differ, this note wins. Branch `attachment-blocks`.
Andrew commits, builds, migrates and deploys himself. Run `git status` and `git log --oneline -5`
first: the last commit I saw was `78650ef3` ("message blocks work cont"), with about 24 files
modified on top of it.

## Where we are, in one paragraph

The message-block work is finished and on prod. Since then the whole session has been **design for
chess as a first-class feature**: its schema is migrated on dev, its contract file exists, and no
server or web code is written. The live thread when context ran out is **the tool tables and
message citations plan**, where Andrew had just answered seven decisions and I owed him replies to
four of them (section 3 below).

## 1. Finished since the last note

- **Image, audio and video message blocks.** Shared save writes job image blocks; the omni and
  lyria lanes push their own `VIDEO_GEN` / `AUDIO_GEN` block; `posterCdnUrl` on `MessageBlock`;
  backfill script `packages/db/src/test/message-block-gen-backfill.ts` with `inspect`, `rehearse`,
  `exe`. Dev and prod backfilled (prod by Andrew).
- **History rule (his):** on the AI side of every formatter, a block that owns an attachment
  mentions it and the attachment loop skips it (`if (att.messageBlock) continue;`, his original
  line). Each formatter has an arm for `VIDEO_GEN` / `AUDIO_GEN`. Gemini's fresh-context
  exception sends real media and drops the block's link.
- **Not yet exercised when I last checked:** a real image, lyria or omni turn through the new save.

## 2. Chess: what exists and what is decided

Working doc: `architectural-decisions/chess/implementation.md` (§0 settled, §9 engine, §10 open).

**Files that exist**

- `packages/db/prisma/schema/chess.prisma` (his): 10 tables, 11 enums. Migrated on dev
  (`20261224092154_chess_tables` and a follow-up). Tables: `ChessMatchContext`, `ChessMatch`,
  `ChessEngineConfig`, `ChessMatchPlayer`, `ChessTurn`, `ChessTurnAttempt`, `ChessTurnRound`,
  `ChessTurnBlock`, `ChessEngineSearch`, `ChessPositionAnalysis`.
- `packages/types/src/types.ts`: ten chess singletons (his). `user` is deliberately left off
  `ChessMatchSingleton` and `ChessMatchPlayerSingleton`.
- `packages/types/src/contract/chess.ts`: 11 events. **Out of date against the schema**, and
  bringing it in line was offered several times and never approved: unions are hand-written
  (`NO_CALL` / `MULTIPLE_CALLS` vs the enum's `NO_ACTION` / `MULTIPLE_ACTIONS`), the wire block
  allows three types, a seat is model-only, `ChessSeat` loses its provider/model pairing when the
  generic is left at its default (Astra's point, verified; the mapped form fixes it).
- `packages/db/package.json`: scripts `db:validate` and `db:diff` (mine, at his word).
- `.claude/settings.local.json`: a PostToolUse hook that runs `prisma validate` after any Edit or
  Write to a `.prisma` file under `packages/db/prisma/schema` and feeds the result back.

**Decided (all Andrew's words unless marked)**

- ChessDown's defaults are the rules. Draws and checkmate only from `snapshot.status`; the server
  records only a resignation. Use the package's types; the state frame carries `GameSnapshot`.
- One terminal tool `chess_submit_action({ move })`, `move` a UCI move or `resign`, unconditional.
- Nothing from an earlier turn goes back to a model. Rounds replay only inside the attempt that
  made them. A seat's code container may be reused across its turns ("resourcefulness").
- A seat is a foreground lane modelled on the chat handlers, linear like
  `xai/responses-api-linear.ts`, never on the summarizer arms. Its own class in the provider's
  chain, surfaced by the provider's index like `gemini/index.ts`. Anthropic's `index.ts` becomes a
  router; today it holds the chat handler itself.
- Player types `USER`, `MODEL`, `ENGINE` (never "human"). Pairings wanted without later
  migration: user vs model, model vs model, model vs engine.
- Status `QUEUED | IN_PROGRESS | PAUSED | FINISHED | STOPPED`. Paused reason
  `USER_DRIVEN | SESSION_ENDED | ERROR`. A pause lets the attempt in flight settle. A match pauses
  when its owner's socket closes. Events `chess_match_pause` / `_ack`, `chess_match_resume` / `_ack`.
- Matches are never deleted; `deletedAt` is a soft delete. `matchCount` on the context is required,
  no default, always the last ordinal plus one. All ordinals start at 0.
- Every table has its own cuid2 id and every relation is one column to an id.
- A turn has a match-wide `ordinal` (unique with `matchId`) and a `ply`; equal until takebacks
  exist. No takebacks on day one; history is navigable read-only.
- Engine on the server. Advantage is tracked for every position. Reference app:
  `/Users/andrew/dev/portfolio/portfolio-2025/apps/chess-v2` (nextchessbot.com). I proved
  Stockfish 19 (WASM, `single` build) runs under Node as a child process over stdin/stdout: ready
  in 240 ms, depth 12 in 44 ms locally. Scripts:
  `/private/tmp/claude-501/s/963739539925/scratchpad/sf/` (may not survive a reboot).
  `UCI_Chess960` must be on for every game; with it on, a castle is written king-square then
  rook-square, which is ChessDown's form. `bestmove (none)` only for a finished position.
- ChessDown phase two (engine conversation) is being built by another Claude session in
  `~/dev/rust/chessdown`, plan at `BRAINSTORM/phase-two/plan.md`: UCI text and a session with no
  IO in the MIT core, the process owned by a TypeScript `Engine`. I reviewed it; it is right, and
  it corrected me: a depth limit alone is not reproducible (one thread, fixed hash, `ucinewgame`
  before each position, engine name and options saved per row).
- Chess tools: `CHESS_SUBMIT_ACTION` and `CHESS_INSPECT_POSITION` always offered;
  `CHESS_EXPLORE_LINE` and `CHESS_HINT` only to a player given the capability, to measure which
  models reach for them. A hint is the engine's opinion at one depth and still has to be judged.
  **Hint depth is configurable by the player, user and model alike** (as on Lichess).

## 3. The live thread: tool tables and message citations

Plan file: `architectural-decisions/tool-tables/plan.md` (repo copy; the sidebar copy is
`~/.claude/plans/a2c8fdf5-651a-432b-9dec-94492469b026-drafts/plan-for-review.md`, keep both in
step). Starting point: his day-job Drizzle tables in `architectural-decisions/chess/reference/`.
Shape so far: one shared set for chat and chess; `ToolBlock` (one call), `ToolHit` (one source
returned, with a `lane` of SEMANTIC / FULLTEXT / DIRECT), `MessageCitation` (chat only, keeps
`sourceKind`); a `ToolName` enum of the actual tools (no origin column, raw `name` kept beside it).

**His answers to the seven decisions, received as context ran out:**

1. Strings always; never Prisma's `Json` type. Recorded in the plan and in memory.
2. He asked whether the Jaccard figure already tells us overlap. **It does.** The hybrid tools
   return `overlap: { chunkIds, jaccardSimilarity }` (`store/vector-store.ts:791`): ids in both
   sets and one number for the call. So no OVERLAP lane. Recorded in the plan. **Not yet said to
   him in chat.**
3. "elaborate" on the `CHECK` constraints. **I owe this.** Points to make: a CHECK is a rule the
   database enforces on every write; Prisma cannot declare one, so it is SQL added by hand to the
   migration file; Prisma does not see it afterwards, so `db:diff` will not show it and it should
   be noted in a schema comment. One real hazard: a CHECK that compares an enum column to a literal
   breaks the migrations Prisma writes when an enum value is removed or renamed (it recreates the
   type). Write such comparisons through text (`"sourceKind"::text = 'WEB'`), or keep enums out of
   the checks. Three of the four rules need no enum: exactly one owner on a tool block
   (`num_nonnulls(...) = 1`), exactly one target on a hit, both-or-neither offsets on a citation.
   A violation surfaces as Postgres error 23514. The alternative is enforcing in the one function
   that writes the rows. My recommendation: the three enum-free checks in the migration.
4. He wants **`TOOL_CALL` and `TOOL_OUTPUT`**, two block types, not one `TOOL_USE`: "one captures
   input the other captures output. one captures the start of a round the other captures the end
   of a round." **I owe the reshaped design.** My proposal: each block's `content` holds its text
   (input JSON on the call block, output on the output block, strings as always); `ToolBlock`
   becomes the metadata row for the pair, pointing at both (`callBlockId`, `outputBlockId`, and the
   two chess equivalents), so `input` and `output` come off it; hits hang off it. The plan still
   shows the old single-block shape and must be rewritten once he agrees.
5. A player's capabilities "should probably be well thought out and a first class data type, even
   a table of its own similar to how conversationsettings is a table of its own". **I owe a
   proposal.** My lean: one row per granted tool (`ChessPlayerCapability`: `playerId`, `tool`,
   optional use limits, and for the hint a default and deepest depth), unique on player and tool.
   `hintsAllowed` on `ChessMatchPlayer` would then go. Do not cite `ConversationSettings` as a
   model to extend; it is a dead table, he means only the shape.
6. `CHESS_HINT`: yes.
7. Hint depth: settled as above.

After those: I write `tool.prisma` and the edits to existing schema files (the hook validates,
`pnpm db:diff` shows the SQL), he migrates, then the singletons, then `chess.ts` and
`implementation.md` are brought in line. `ChessBlockType` currently has `FUNCTION_CALLED` and
`FUNCTION_OUTPUT`, and `ChessTurnBlock` has `name` and `callId`; all of that changes with item 4.

## 4. Build order once design closes (his "POC first, but first-class")

1. Anthropic router move (`anthropic/chat.ts` out of `index.ts`), as its own small change.
2. The two seat lanes, the match service with its writes, socket handlers, the page.
3. Engine on the server through ChessDown phase two when it ships.
`WSServer` resolver needs one new member for the match service: his to approve.

## 5. Working rules that matter here

- **Prisma:** only `pnpm db:validate` and `pnpm db:diff` from `packages/db`. Never migrate,
  generate, `db push`, `db execute`, `format`. He runs those.
- **Prod:** nothing without his word, each time. He declined a prod `inspect` I started on
  12-24 and ran the backfill himself.
- **Plans** go in a physical file under `architectural-decisions/<topic>/`, and he wants a plan
  or snippets before code. Draft in docs; do not write server code until he says.
- **Rows** are typed with `XSingleton<T>` from `@slipstream/types`, never raw db models.
- **Schema:** own id per table, single-column FKs, 0-based ordinals, `::`-joined strings for
  lists, strings for JSON.
- **His files:** name what I remove before removing it; "do we need X" is a question, so
  recommend and wait. Keep replies short: long option lists confused him twice this session.
- pnpm scripts can rewrite the lockfile when manifests are ahead; check its mtime after running
  one. Apps read packages through `dist`, so he rebuilds after package edits.
- Memory files written this session cover all of the above (`feedback_chessdown_defaults…`,
  `feedback_foreground_features…`, `feedback_own_id…`, `feedback_singletons_over…`,
  `feedback_no_prisma_commands`, `feedback_never_prisma_json_type`,
  `feedback_plans_go_in_architectural_decisions`, `project_chess_feature_state`).

## Addendum 1, later on 2026-12-24

This replaces what the note above says about the tool tables plan.

- **The tool model was reworked to Andrew's own shape.** `(MessageBlock | ChessTurnBlock) ->
  ToolHit[] -> ToolBlock -> one typed table per kind of tool`, a conceptual parallel to
  `Attachment -> AttachmentBlock -> Image | Video | Audio | Document`, with rows that follow the
  wire: input, then output, one row per use. `ToolHit` now means the use of a tool. What the
  day-job tables called a hit is `ToolSource` in the plan. The plan file has the whole model, the
  typed tables drafted from the code, and five open points. Read it before anything else on this.
- **I misread `ToolBlock` twice before that:** first as a single block's detail with the text moved
  into block content, then as a row tying a call block to an output block. Both are gone.
- **Decision 3 is settled:** `CHECK` constraints by hand in a `--create-only` migration.
- **`20261224204016_chess_checks` is applied on dev:** 13 value checks on seven chess tables, from
  Astra's script, two of them tightened. Prod gets them on deploy.
- **Decision 5 (`ChessPlayerCapabilities`) is still proposed,** not answered.
- **ChessDown phase two, open after step 3:** I answered both. `Limit` should become three
  optional fields (Stockfish 19 stops at the first limit reached, checked), and the session should
  read the engine's `option` lines and refuse an option the engine lacks or a value out of range
  (the engine is silent about out-of-range values, checked).
- **No schema file has been edited for the tool tables.** `tool.prisma` does not exist.

## Addendum 2, later still on 2026-12-24

Addendum 1's names are out of date. The plan file is current; this is only a pointer.

- **The parent is `ToolUse`** (Andrew's name), owned by a message or a chess attempt. `ToolBlock`
  has `kind` `INPUT | OUTPUT`, unique per use, and each block links to its own transcript block.
  The typed tables hang from `ToolBlock` through a unique `toolBlockId`, as `Image` hangs from
  `AttachmentBlock`. Astra's review is `architectural-decisions/tool-tables/plan-review.md`.
- **Gone:** `ToolHit`, `ToolSource`, any row per result, the parent and children relation.
  Results are stored together as the `OUTPUT` block's payload. `callerToolCallId` and
  `containerId` are plain strings on the use.
- **Andrew edits the plan file directly** (he set `TermOriginTooling`'s defaults). Read the file
  before any change to it and never replace a region without looking at it first.
- **Open with Andrew:** what an `OUTPUT` block's row holds in the input columns, what a tool's
  transcript block holds in `content`, the block type names, and `ChessPlayerCapabilities`.

## Addendum 3, 2026-12-24

- **Chess is its own domain for tools too** (Andrew). Chat has `ToolUse`, `ToolBlock` and eight
  typed tables, owned by a message. Chess has `ChessToolUse`, `ChessToolBlock` and `ChessTooling`
  in `chess.prisma`, owned by an attempt. No foreign key runs between the two sets, and the tool
  tables need no hand-written checks any more. The plan file has both sets.

## Addendum 4, 2026-12-24, the shape the day ended on

Addenda 1 to 3 describe shapes that are gone. Read `architectural-decisions/tool-tables/plan.md`.

- **No `ToolBlock` table.** Andrew collapsed it into `ToolUse`: a row for the call (`side` `INPUT`)
  and a row for the result (`OUTPUT`), each hanging from the `TOOL_USE` transcript block it
  appeared in, several to a block, paired by the provider's tool id. "I'm just trying to model
  reality": in SSE the two arrive separately and share an id.
- **One typed row per call,** by `toolKind`, with input and output fields together. In the plan it
  hangs from the `INPUT` row; Andrew has not confirmed that detail.
- **A search's results are rows:** `UserStoreToolResult`, unique on `[userStoreToolId, ordinal]`,
  with a `SEMANTIC | FULLTEXT` signal and every field of the query's row as a column. His call.
- **Chess mirrors it** in its own tables, `ChessToolUse` and `ChessTool`, with no link to chat's.
- **Still open:** where the typed row hangs, what a `TOOL_USE` block's `content` holds, table
  names, and `ChessPlayerCapabilities`.
