# Continuity: 2026-12-28 to 2026-12-29 (claude-fable-5-2)

Earlier notes: `../../2026-12-26/anthropic/claude-fable-5-2.md` and `../../2026-12-28/anthropic/claude-fable-5-2.md`. This file covers the session after the 12-28 note, which was almost entirely chess. Branch `attachment-blocks`. Andrew commits, pushes, migrates, generates, rebuilds and deploys himself. Line numbers are approximate; method names were read from the files while writing.

## 0. Where things stand in one paragraph

Chess (Chess960 only, model against model first) can be started, played and stored end to end on dev without any socket events, driven from a script. A real six-move game between two OpenAI models ran on 2026-12-29 and was then deleted at Andrew's word; **all 13 chess tables on dev are empty**, and he says prod has no chess rows. The immediate blocker is a schema decision about chess tool-use blocks (§4), which I misread three times before stating it back to him; **he has not yet confirmed my last restatement**. After that: rework the OpenAI lane for the new block types, the review read, the Anthropic and Gemini lanes, then events and the resolver, which he is deliberately leaving for last.

## 1. Rules and decisions set this session

Read these before doing anything in chess.

- **Chess960 only.** "I don't support regular chess, only the best kind." Test and measure through the package's `Engine` on 960 starts (`ChessDown.start(id)`), never raw UCI on ordinary positions.
- **Any provider's model can sit a seat.** The chess doc used to say OpenAI and Anthropic only; that was my misreading of an example pairing he gave. Fixed in the doc. Lesson saved as a memory: an example is not a decision, and nothing goes under "Settled" unless he stated it.
- **No web search and no web fetch at the board** (his words: it "opens the door to models possibly trying to search for moves/paths/strategies"). Every lane leaves them out. My reading, not his words: X search and Gemini URL context too. Code execution stays.
- **Every model is told the relative advantage on every turn**, worded as he wrote it: `+10.96 depth 12, White +7. White is winning.` The best move and line are never in it; those are the hint.
- **A hint is best move + the line that follows + depth, never the score.** It can be asked about any position the game has reached (he corrected my refusal of hints for past turns). A look-back hint is recorded but does not fill the turn's hint columns. A player without the capability gets no hints at all, look-back included.
- **His research questions:** (a) do models reach for hints, (b) when, (c) do they follow them. Reasoning is "one of the most critical pieces of evidence for us to review".
- **Units:** centipawns are written `cp`. `advantage` is `scoreCp / 100` rounded to the hundredth; both are returned.
- **Depth:** 1 to 20, default 12; ceiling 20 is settled (not 24). Elo 1320 to 3190; skill 0 to 20 (20 is off); the evaluator sets neither.
- **Explicit guards.** He writes `typeof n === "undefined"` and `n === null` as two lines and does not want them collapsed to `== null` ("I prefer explicit intent").
- **Inferred predicates.** A range comparison does not narrow; an equality chain does (`s === 1 || s === 2 …`). He uses the chain, unannotated. Never hand-annotate a predicate the compiler can infer.
- **`PrismaFlexi<model, op, args>`** (in `apps/ws-server/src/prisma/types.ts`) names any Prisma return type. Use it, as `(await …) satisfies PrismaFlexi<…>` at the query site.
- **Seat checks live in the match service**, not the Prisma layer. `USER_USER` is future-proofing only.
- **Events are last, on purpose** ("easier to reason about with the underlying machinery built out fully"). Do not build socket handlers or the resolver until he says.
- **Handlers are linear.** If a workup method is truly unavoidable in a lane, type its parameters from his maps in `openai/responses-chess.ts`: `StreamEventsObj["response.output_item.done"]`, `OutputItemsObj["function_call"]` (both are `UTR<…, "type">`). He described a duration bug in the chat lanes where a second reasoning block resets the first one's duration to a few seconds; a block's duration must be taken once, when it closes.
- **Names stay:** `REJECTED` (the board would not play the submission; reason in `rejection`: `ILLEGAL`, `MALFORMED`, `GAME_OVER`) and `REFUSED` (the provider declined to answer). He considered renaming and decided against it.
- **`wordingVersion`** (enum `ChessWordingVersion`, `v1_0`) must be bumped whenever the system text, turn text, a tool description or an outcome reason changes.
- **The Mirage** is his idea for later, not to be built yet: a hint tool that always returns `{ success: false, reason: "HINTS DISALLOWED" }`. Saved as a memory.
- **Paid provider runs need his say each time.** Two were approved and run this session (below). A failed run does not authorise a variant.
- **Destructive dev work needs his word each time.** He approved each delete this session separately.

## 2. What exists in `apps/ws-server`

Nothing constructs any of this in `exe()` yet. It is reached from scripts only.

### `src/chess-engine/index.ts` — `ChessEngineService(logger, prisma, redis, engine)`

His file; I added to it at his request. `redis` is injected and unused so far.

- **Bounds:** `isValidDepth`, `isValidSkillLevel`, `resolveDepth(n = 12)`, `resolveElo`, `resolveSkillLevel`, `isValidStartId` (0 to 959).
- **Seats:** `resolveModelSeat(seat)` switches over all 14 providers with the roster methods (`isOpenAIModel`, `isQwenModel` for alibaba, `isKimiModel` for moonshotai, `isV0Model` for vercel, …). It refuses generation-only models (OpenAI `gpt-image-*`, Grok imagine image and video, Gemini pure image, omni video and Lyria, Meta muse image and video) as `generation_only` and `grok-4.20-multi-agent-0309` as `no_function_tools`. Image-gen *facilitating* models (for example `gpt-5.6-sol`, `grok-4.7`) can play. 136 of 163 roster models pass.
- **Scoring:** `scorePosition(game, matchId, engineConfigId, ply?, depth?, elo?, skillLevel?, signal?, purpose = "EVALUATION")`. Looks for a stored row first (by purpose, and by depth too when the purpose is not `EVALUATION`), so a ply is never scored twice. Handles `found`, `over` (stores a row with WDL from the status, since mate in 0 loses its sign), `cancelled`, `failed`, and no such ply. `ensureEvaluatorConfig(depth?)` finds or creates the engine config row and caches its id in `evaluatorConfigRegistry` (depth to id).
- **Starting:** `startModelMatch({ matchId, userId, white, black, whiteCapabilities?, blackCapabilities?, wordingVersion?, startId, depth?, signal? })`. Validates, refuses a taken id, creates the match with two `MODEL` players and their capabilities rows, scores ply 0, marks `IN_PROGRESS`, returns the live `ChessDown` game.
- **Turns:** `beginTurn` (reuses the open turn for a position), `playMove`, `resign`, `stop`, `matchEnding`, `pgnTags` (White, Black, Date only).
- **Tools:** `runTool(call)` dispatches `chess_request_hint` and `chess_inspect_position`; every call, refused or not, is written through `recordChessTool`. A hint above the player's ceiling is capped; `requestedDepth` keeps what was asked. A hint at the evaluation's depth is served from the stored row with no search; any other depth is a `HINT`-purpose search, cached too.
- **Settling:** `settleAttempt({ game, match, turnId, attemptId, submissions, failure?, rounds, blocks, usage?, elapsedMs, … })` decides the outcome (`MOVE`, `RESIGN`, `NO_ACTION`, `MULTIPLE_ACTIONS`, `REJECTED`, or the lane's `REFUSED` / `INTERRUPTED` / `CANCELLED`), plays the one submission, and writes everything in one transaction. If the write fails after a move was played it takes the move back.
- **Reading back:** `rebuildGame(startId, moves)`, `reviewMatch(matchId, userId)` (moves and evaluations only; **does not yet return attempts, blocks or tool rows**).
- **Text for a model:** `materialBalance(fen)`, `relativeAdvantage(fen, row?)`, `turnContext(snapshot, advantage)`, `systemText(color)`, `turnText(context, retryReason?)`. This wording is `v1_0` and he has seen it but not explicitly signed it off.

### `src/chess-engine/match.ts` — `ChessMatchService(logger, prisma, chess, openai)`

Mine, new. `runMatch({ …StartModelMatchParams, maxPlies? })` is the loop: open the turn, look up the owner's key, build the texts, call the lane, settle, act on the outcome. One retry at the same position with the reason added to the turn text; a second failure, a refusal or an interruption pauses the match (`pauseChessMatch`, reason `ERROR`); a stop aborts the request in flight and a move that arrives late is not played. `stopMatch(matchId, userId)`, `hasLane(provider)` (only `"openai"` today), `matchRegistry` (match id to the live game). Resume, user-pressed pause and the boot sweep are not built; they wait for events.

### `src/chess-engine/types.ts`

`ChessTurnParams<P>` (what a lane is given: `chess`, `game`, `userId`, `turnId`, `attemptId`, `model`, `effortOrReasoning`, `apiKey`, `system`, `turnText`, `hint`, `signal`) and `ChessTurnProposal` (what it returns: `submissions`, `failure`, `rounds`, `blocks`, `usage`, `elapsedMs`, `containerId`).

### `src/openai/responses-chess.ts` — `OpenAIResponsesChessService extends OpenAIResponsesChatService`

Mine, new; **Andrew has since edited it**, so read it before touching it. `handleOpenaiChessTurn` is one straight sequence: tools are the provider's own minus web search and minus the function tools that read his conversations, plus the three chess tools (hint only when the seat has it); effort defaults to `xhigh` (`max` is sent as `xhigh`); it never throws, returning a failure instead. Reasoning with surfaced text becomes a `THINKING` block; reasoning with only encrypted content becomes an `ENCRYPTED_THINKING` block with its measured duration. His edits: the open-block type is `Include<$Enums.MessageBlockType, "TEXT" | "THINKING">`, the four `UTR` helper types, `maxRetries: 2` (I had 0), and three empty `if` blocks at the top of the stream loop (one for `custom_tool_call`) that he is sketching. It still writes `FUNCTION_CALLED` / `FUNCTION_OUTPUT` blocks with `name` and `callId`, which the pending schema change removes. `OpenAIActiveChessBlock` carries a redundant second clock (`startedOn`) that should go in the rework.

`src/openai/index.ts`: `OpenAIService` now extends the chess class and has `routeOpenAIChess`. The chat path is unchanged.

### `src/prisma/chess.ts` — `PrismaChessService extends PrismaConvoListService`

His file, in the chain under `PrismaCliConfigService`. Methods: `findChessMatch`, `createChessMatch` (context upsert and match in one transaction; takes the client-minted `matchId`), `startChessMatch`, `pauseChessMatch`, `findChessTurn`, `createChessTurn`, `settleChessMove`, `finishChessMatch`, `findChessMatchReview`, `findChessTurnWithPlayer`, `createChessTurnAttempt`, `recordChessTool`, `settleChessTurnAttempt`, `findOrCreateChessEngineConfig`, `findChessPositionAnalysis(matchId, ply, purpose, depth?)`, `createChessPositionAnalysis`. One shared include, `chessMatchInclude` (`players` with `capabilities`).

### `src/models/tool-defs.ts`

`chessSubmitActionTool` / `…OpenAI` (strict), `chessHintTool` / `…OpenAI` (optional `depth` 1 to 20, optional `ply`), `chessInspectPositionTool` / `…OpenAI` (non-strict). No description mentions being recorded. None has programmatic callers.

### `src/test/transcript-gen.ts`

Fixed at his request. Its attachment query now loads each attachment's blocks with image, video (+poster), audio (+poster) and document nested, the same shape as `attBlockInclude`; the empty `catch` now prints the error. Left alone: a line in `mapIt` that names an `ALIASED` document `duration: 0 min`, which reads as if meant for audio. He has not said whether to change it.

## 3. Schema as it stands (his; migrated on dev)

Chess is one file per table under `packages/db/prisma/schema/chess-*.prisma` (he split `chess.prisma`). Migrated this session: `ChessToolUse`, `ChessTool`, `ChessPlayerCapabilities` (replaces `hintsAllowed`), `ChessMatch.wordingVersion`, plus hand-written value checks. The singleton types in `packages/types/src/types.ts` match all 13 chess models (only `user` on match and player is absent, by design).

`ChessBlockType` is still `ENCRYPTED_THINKING | THINKING | TEXT | FUNCTION_CALLED | FUNCTION_OUTPUT`, and `ChessTurnBlock` still has `name`, `callId` and `@@index([attemptId, callId])`.

Not added, each offered and left: a partial unique index on `ChessPositionAnalysis ("matchId", "ply") WHERE purpose = 'EVALUATION'`; `hintLimit` on capabilities.

## 4. The open schema decision (do this first)

What I last told him, and asked him to confirm. He had not answered when this note was written.

- Regular tools live in `ToolUse` and its typed tables; that is the only place provider tools such as code execution are modelled. Chess tools live in `ChessToolUse` and `ChessTool`. His words: "the current tools are separate from chesstools", "the provider tools only exist on the regular tools", and earlier "we want to keep our worlds (domains) separate (conversation bound always vs conditionally associated (chess))".
- So code a model runs during a chess turn is a regular tool use and its rows belong in `ToolUse`. A chess block needs to reach both tables:

```prisma
enum ChessBlockType {
  ENCRYPTED_THINKING
  THINKING
  TEXT
  /// A regular tool ran here, such as a provider's code execution. Its rows are ToolUse rows.
  TOOL_USE
  /// One of chess's tools ran here: submit, hint, inspect, explore line. Its rows are ChessToolUse rows.
  CHESS_TOOL_USE
}

model ChessTurnBlock {
  // remove: name, callId, @@index([attemptId, callId])
  toolUses      ToolUse[]      @relation("ToolUseToChessTurnBlock")
  chessToolUses ChessToolUse[] @relation("ChessToolUseToChessTurnBlock")
}

model ToolUse {
  messageBlockId   String?
  chessTurnBlockId String?
  messageBlock   MessageBlock?   @relation("ToolUseToMessageBlock", fields: [messageBlockId], references: [id], onDelete: Cascade)
  chessTurnBlock ChessTurnBlock? @relation("ToolUseToChessTurnBlock", fields: [chessTurnBlockId], references: [id], onDelete: Cascade)
  @@unique([messageBlockId, ordinal])
  @@unique([chessTurnBlockId, ordinal])
}
```

```sql
ALTER TABLE "ToolUse" ADD CONSTRAINT "ToolUse_one_parent_check"
  CHECK (num_nonnulls("messageBlockId", "chessTurnBlockId") = 1);
```

- This adds one foreign key from the regular tool tables to chess. `architectural-decisions/tool-tables/plan.md` still says none runs between the two sets, and its "Changes to what exists" entry (edited this session) says both block types hold `ChessToolUse` rows. **Both lines are wrong under this reading and must be corrected once he confirms.** Do not edit the plan again before he does: I got this wrong three times (first putting provider tools in `ChessToolUse`, then proposing to drop `TOOL_USE`).
- He does the migration himself and asked for concise summaries to implement. Dev has no chess rows, so removing the two `FUNCTION` enum values will not fail.

## 5. Open work, in order

1. Get his confirmation of §4, then correct the plan.
2. After he migrates and generates: rework the OpenAI lane (tool calls open and close a block like thinking and text; type the open block from `$Enums.ChessBlockType`; drop `startedOn`; record provider tool calls as `ToolUse` rows under a `TOOL_USE` block), `settleChessTurnAttempt` (it links tool rows by `callId`, which is going) and `ChessTurnBlockInput`.
3. `reviewMatch` / `findChessMatchReview`: return attempts with their blocks and tool rows, so reasoning can be read back per turn. Offered twice, not answered.
4. Lanes for Anthropic, then Gemini ("why can't we wire up Anthropic and maybe even Gemini, too?"). For Anthropic, putting the chess class below the chat class in the chain avoids moving the chat handler out of `anthropic/index.ts`. Then `ChessMatchService` routes by provider and looks up the matching key.
5. Explore-line tool (`game.line(moves)`, capability `exploreLine`), not built.
6. `gpt-6.2-sol` reported 0 reasoning tokens on all three of its turns at `xhigh`; he thinks it may be a generation result. A small paid probe would settle it; not approved.
7. Summaries are requested as `auto`; several rounds came back with reasoning and no summary. `detailed` is an option I raised and did not apply.
8. Construct `ChessEngineService` and `ChessMatchService` in `exe()` (`new Engine(Engine.command(require.resolve("stockfish/bin/stockfish-19-single.js")))`, close it in `gracefulShutdown`). Not done; ask first.
9. Events, the resolver (`resolver/chess.ts` or similar, four socket events, needs the new member on `WSServer` that is his to approve), resume, pause, the boot sweep. Last.
10. Still open from the 12-28 note and untouched: Astra's provider-tool lane (code execution parked, X search and image generation not started), Gemini `text_annotation_delta`, tool-table writers.

## 6. Measurements worth keeping

- **Engine** (stockfish 19.0.2 `single`, his Mac): `Threads` max 1; any Elo or skill limit searches the same nodes whatever its value and costs about 2 to 6 times a full-strength search; skill 20 is identical to no limit; Elo 3190 is still limited. A new `gameId` clears the engine's table; `fresh: true` makes a stored score repeatable (not adopted in `scorePosition`).
- **First real turn** (`gpt-5.6-sol`, web search still offered): 2 requests, 14,106 tokens.
- **Real six-move game** (`gpt-5.6-sol` against `gpt-6.2-sol`, hints on for both, no web search, start 770): 33 s, 31,915 tokens, about 5,300 per turn. Both models asked for a depth-20 hint on every turn and played it every time. A tiny sample.

## 7. How the real runs were done

Scripts lived in the session scratchpad, not the repo. Pattern, should it be needed again:

- Load `apps/ws-server/.env` with dotenv before constructing anything (the key lookup needs `ENCRYPTION_KEY`), build `PrismaDbService`, `PrismaService`, `Engine`, `ChessEngineService`, `OpenAIService` (the unused dependencies can be empty stand-ins) and `ChessMatchService` directly. **Never call `Credentials.getAll()`**: it reads the deployed secrets.
- Guard before any write: all three `.env` files point at the same Prisma Postgres host, and the tenant is in the **username**. Dev is the username shared by `packages/db/.env` and `apps/ws-server/.env`; `packages/credentials-service/.env` is prod. Compare hashes, print nothing.
- The owner's key comes from `prisma.handleApiKeyLookup("openai", userId)`; never print it. His dev user id is `nrr6h4r4480f6kviycyo1zhf`.
- Run with `../../node_modules/.bin/tsx --tsconfig tsconfig.json <script>` from `apps/ws-server`.
- For no-cost checks, a subclass that overrides `getClient` can feed the lane a scripted event stream, and an in-memory stand-in for the Prisma methods lets the engine service and the loop run against the real engine.

## 8. Tooling notes

- **pnpm installs before it runs a script.** While Andrew had catalog edits in progress, each `pnpm typecheck` rewrote `pnpm-lock.yaml`. Calling the same binaries directly does not: from `apps/ws-server`, `../../node_modules/.bin/tsc --noEmit` and `../../node_modules/.bin/oxlint`. Use those when his manifests are mid-edit and tell him if a pnpm run did rewrite the lockfile. `packageManager` is now `pnpm@12.31.0`; `jiti` is gone on purpose (a relic of ESLint).
- **Prisma CLI:** only `pnpm db:validate` and `pnpm db:diff` from `packages/db`. He runs migrate and generate.
- **psql to dev:** `DATABASE_URL` from `packages/db/.env` read inside the command, the `pool` query parameter stripped, `PGSSLROOTCERT=system`; reads under `PGOPTIONS="-c default_transaction_read_only=on"`. He also uses DBeaver, where queries must be plain SQL with no psql meta-commands.
- `@slipstream/types` resolves to `dist`; he rebuilds it himself.

## 9. Standing constraints (unchanged, restated)

Never pull or push; commit only when asked. No Prisma migrate, generate, push, execute, format or studio. Schema design is drafted in markdown first and goes into `.prisma` only when he calls it ready; he does the migration. Nothing runs against prod without his word each time, reads included. `.env` contents are never printed, stored or sent anywhere. `apps/ws-server/private/`, `apps/ws-server/fonts-private/` and `.claude/settings.local.json` are never committed. No new dependencies without approval. Do not add members to the `WSServer` resolver slot without raising it first. Run code past him before writing it; he is the sole developer and the provider handlers are his hand-written territory. Never send base64 to providers. No token caps on model calls. He runs the dev servers; stop only processes I started.

## 10. Docs and memory touched

- `architectural-decisions/chess/implementation.md`: §0 (any provider's model; advantage told every turn; no web tools), §1, §5 (the advantage wording and cases), §7, §8.
- `architectural-decisions/tool-tables/plan.md`: a new section "Hints, read for three questions" with the `ChessTool` draft and the any-position hint rule; the "Changes to what exists" entry on `ChessBlockType` (**needs correcting, see §4**). The sidebar copy is kept in step with `sed '3,9d' plan.md > ~/.claude/plans/a2c8fdf5-651a-432b-9dec-94492469b026-drafts/plan-for-review.md`.
- Memory: new `feedback_explicit_null_undefined_checks`, `feedback_prismaflexi_for_return_types`, `feedback_examples_are_not_decisions`, `project_chess_mirage_experiment`; updated `project_chess_feature_state` (long; the running log of chess decisions) and `project_vercel_pnpm_11_pin` (the lockfile behaviour and the workaround).
