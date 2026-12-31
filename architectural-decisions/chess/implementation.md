# Chess: implementation draft

**2026-12-23 · claude-fable-5-2 · A draft in snippets. Only the contract file exists.**

Chess is a first-class feature: a foreground lane beside chat, with its own events, its own tables
and its own page. This replaces the 2026-12-21 version of this file. Background is in
[overview.md](./overview.md) and the four review documents beside it.

**What exists.** `packages/types/src/contract/chess.ts` (Andrew's file; typechecks). Nothing else
here is applied or compiled.

## 0. Settled

- **ChessDown's defaults are the rules.** Checkmate and every draw come from `snapshot.status`.
  The server decides no draw. The one ending it records is a resignation.
- **The package's types are the contract's types.** The state frame carries `GameSnapshot` whole.
- **One tool,** `chess_submit_action({ move })`. `move` is a UCI move or the word `resign`.
  Resignation is unconditional: any side, on its own turn.
- **Nothing a model thought or did on an earlier turn is sent back to it.** Not its reasoning, not
  its tool calls, not their results, not its rounds. Each turn carries only `startId`, `startFen`,
  `currentFen`, the full `history`, `legalMoves`, `repetitions` and the engine's standing of the
  position (who is ahead and by how much). Rounds are carried back only inside the turn that made them, which is what lets one turn
  span several requests. A corrective retry is a fresh request and starts as bare as a turn's first
  one, with one added line saying why the last try failed. It belongs to the same `ChessTurn`
  (reworded 2026-12-29: this line said "a new turn", meaning a new request, and was misread as a
  new `ChessTurn` row).
- **A seat's code container may be reused across its turns** when it used programmatic tool
  calling. That is the one thing that carries over, and it is the provider's container, not text
  we send. A model that leaves itself files there to pick up on a later turn is allowed to:
  Andrew's word for it is resourcefulness.
- **A seat is a foreground lane,** modelled on the chat handlers and written in the linear style of
  `xai/responses-api-linear.ts`. Never on the summarizer arms.
- **Each provider's workup is used for computing:** its tool rounds, its code execution and
  programmatic tool calling where the model has them. A model may compute before it moves.
- **No web search and no web fetch at the board.** Andrew, 2026-12-29: "we should disallow
  web_search and web_fetch while playing chess imo. that just opens the door to models possibly
  trying to search for moves/paths/strategies". Every lane leaves those tools out, and any other
  tool that reaches the open web. The function tools that read the owner's conversations and
  documents (memory search, get-chunk, term origin, the user store) are left out too.
- **A seat is its own class in its provider's chain,** surfaced by the provider's index the way
  `gemini/index.ts` routes.
- **Effort is at least `high`,** `xhigh` where the model takes it, chosen per seat in the match
  settings and shown only for models that have the control.
- **The owner's key only.** No fallback to the server's key.
- **Every model is told who is ahead, on every turn.** Andrew, 2026-12-28: "I think relative
  advantage should be synced live to the models on each move. that's how it is for humans while
  playing chess. it seems fair to know the relative advantage (who's winning) on every move". The
  turn carries the position's stored evaluation: the score, never the best move or the line. Those
  two stay behind the hint tool. This replaces the earlier rule that no evaluation reaches a model.
- **A seat is any provider's model.** Any model-provider pairing may sit either side. Corrected
  2026-12-28: this line used to say seats were OpenAI and Anthropic models for the first version.
  That was never decided; it was read into an example pairing Andrew gave. The OpenAI and Anthropic
  classes in §3 and the two-way branch in §6 are examples of the pattern, which every provider's
  chain follows.

## 1. Database

`packages/db/prisma/schema/chess.prisma`, Andrew's, written 2026-12-23. It replaces the draft that
stood here. It covers a person, a model or an engine on either side, so a person against a model
and a model against an engine need no later migration.

### Reshape agreed 2026-12-29 (not migrated)

Agreed with Andrew on 2026-12-29 and applied to the schema files that evening at his word:
`chess-turn-attempt.prisma` and `chess-engine-search.prisma` deleted, six files changed,
`prisma validate` passing. The migration `20261230003549_chess_fixes`, which he created empty,
holds Prisma's own diff against the dev database plus the two checks below. He ran it on dev and
generated later that evening, and the server code was moved onto the new shape the same night (see
"As built" below). The table, the rules and "When each row is written" further down still describe
the old shape and are superseded by this subsection.

**As built (2026-12-29, after the migration).** Types and lint pass; exercised with a scripted
stream (eight cases), a stubbed database with the real engine (eleven cases), and a scripted pass
through the real services against the dev database, read back with SQL: three turns, fifteen
blocks, ten tool uses, six requests, a retry inside one turn, all as designed. No provider has
been called on the new shape yet.

- There is no attempt row. One run of a seat's lane returns a proposal; the engine service settles
  it (`settleProposal`), and the Prisma service writes it (`settleChessTurnProposal`).
- A run numbers its blocks and requests on from what the turn already holds
  (`findChessTurnOffsets`), so a retry stays inside the same turn.
- A hint, an inspect and a call to something that is not a tool are written when they run: the
  `TOOL_USE` block, its two rows, and the `ChessTool` row where there is one (`recordChessTool`).
- Thinking and text blocks, the requests, the submit call's block, a program the model ran and
  calls left unrun beside a submitted action are written when the proposal settles, in one
  transaction.
- A retry is still a fresh request with one added line. That behaviour was not changed.
- Every stored analysis now carries `nodesPerSec`, `hashFull` and `tbHits` as the engine reports
  them.

The chess tables mirror chat's spine. Andrew: "I'd like to have some sort of parallels between the
conversation -> message -> messageBlock -> attachment -> attachment blocks etc type of hierarchy".

```
Conversation                 ChessMatch
└── Message                  └── ChessTurn
    └── MessageBlock             ├── ChessTurnBlock[]
        └── ToolUse[]            │   └── ChessToolUse[]
            └── typed row        │       └── ChessTool
                                 └── ChessTurnRound[]    one provider request, models only
```

- **A turn is the whole of a seat's turn at one position.** Andrew: "wouldn't a turn be the
  entirety of a turn, error, retries, or otherwise", and "it's just a turn. a message is just a
  message, it isn't a message attempt". `ChessTurnAttempt` goes and nothing stands in for it. A
  refused submission is a block of the same turn, followed by whatever the seat did next.
- **A block is a direct child of its turn.** Andrew: "if ChessTurnRound is one provider request,
  then how would user requests be modeled if that's irrelevant for users? that's why chess turn
  block should be a direct child of chessturn". Its `ordinal` runs across the whole turn, as a
  message block's runs across its message.
- **A round is one provider request and holds only facts about that request:** its id, how it
  ended, how long it took and what it used. Andrew: "ChessTurnRound is handling usage, tooling,
  and analytics all in one". `containerId` and `record` go. A person's turn has no rounds.
- **One tool-use block type, `TOOL_USE`, whose rows are `ChessToolUse` rows.** `ToolUse` is never
  linked to chess. A program a model runs during its turn is a `ChessToolUse` pair with no
  `ChessTool` row, as [the tool-tables plan](../tool-tables/plan.md) already had it.
- **The hint is one record, and how it was reached is kept apart.** Andrew: "the hint is just the
  hint, a tool is what a model uses to arrive at the hint. the dom is what a user uses to arrive
  at the hint". The hint is the `ChessPositionAnalysis` row. The turn's hint columns say it was
  shown on that turn, for a person and a model alike. A model's request is also a `TOOL_USE` block
  with a `ChessTool` row. A person's toggle makes no block and no tool rows.
- **`ChessEngineSearch` folds into `ChessPositionAnalysis`.** Both store the package's `Analysis`.

| Table | Change |
| --- | --- |
| `ChessTurn` | No column changes. Parents `blocks` and `rounds`; loses `attempts` |
| `ChessTurnAttempt` | Dropped, with `ChessAttemptOutcome` and `ChessRejection` |
| `ChessTurnBlock` | `turnId` replaces `attemptId` and `roundId`. `round Int?` added. `name` and `callId` dropped. `ChessBlockType` is `ENCRYPTED_THINKING`, `THINKING`, `TEXT`, `TOOL_USE`. `@@unique([turnId, ordinal])`, `@@index([turnId, round])` |
| `ChessToolUse` | `attemptId` dropped. `turnBlockId` required. `@@index([toolCallId, side])` replaces the unique on the attempt |
| `ChessTool` | Unchanged |
| `ChessTurnRound` | `turnId` replaces `attemptId`. `containerId` and `record` dropped. `ending` and `errorMessage` added. `@@unique([turnId, round])` |
| `ChessPositionAnalysis` | A purpose for an engine seat's own move search. `nodesPerSec`, `hashFull`, `tbHits` added |
| `ChessEngineSearch` | Dropped. `ChessEngineConfig` loses `searches` |

Thirteen tables become eleven. The other five are untouched.

Where each value of `ChessAttemptOutcome` goes. Each failure sits on the thing that failed:

| Outcome | Where it lives |
| --- | --- |
| `MOVE` | The turn's `uci` and `san`; the submit call's `OUTPUT` row is `COMPLETED` |
| `RESIGN` | The match's `ending` and `winner`; the submit call's `OUTPUT` row is `COMPLETED` |
| `REJECTED` | The submit call's `OUTPUT` row: `FAILED`, `errorCode` one of `MALFORMED`, `ILLEGAL`, `GAME_OVER`, the reason in `errorMessage` |
| `MULTIPLE_ACTIONS` | Each submit call's `OUTPUT` row: `FAILED`, `errorCode` `MULTIPLE_ACTIONS` |
| `NO_ACTION`, `REFUSED`, `INTERRUPTED`, `CANCELLED` | The round's `ending`, with the detail in its `errorMessage` |

Who writes what:

| Table | Person | Model | Engine |
| --- | --- | --- | --- |
| `ChessTurn` | yes | yes | yes |
| `ChessTurnBlock` | the move | thinking, text, tool use | none |
| `ChessToolUse`, `ChessTool` | see below | yes | none |
| `ChessTurnRound` | never | one per request | never |

Details that are mine, drawn from the decisions above and not yet reviewed line by line:

- The round's two new columns, the enum's name (`ChessRoundEnding`) and its values, with
  `ending` null while a request is in flight.
- A refused submission stored through `ChessToolUse.errorCode`, a plain string as on `ToolUse`.
- The new purpose's name (`ENGINE_MOVE`), and an engine turn finding its search by match, ply and
  purpose, with no new foreign key.
- A `TOOL_USE` block's `content` is the empty string, the tool-tables plan's pick.

Hand-written checks. Six go with their tables (one on `ChessTurnAttempt`, five on
`ChessEngineSearch`). `ChessTurnRound_elapsedMs_check` and `ChessTurnBlock_durationMs_check` stay.
Two are added for the columns that move:

```sql
ALTER TABLE "ChessPositionAnalysis"
  ADD CONSTRAINT "ChessPositionAnalysis_nodesPerSec_check" CHECK ("nodesPerSec" >= 0 AND "nodesPerSec" < 'Infinity'::float8),
  ADD CONSTRAINT "ChessPositionAnalysis_hashFull_check" CHECK ("hashFull" BETWEEN 0 AND 1000);
```

Left open, none of it needed for the migration:

- **How a person's move is stored.** Andrew: "users still have message blocks, they just only
  ever have one". Offered: a `TOOL_USE` block with a submit row, or a block type of its own with
  no tool rows. The schema is the same either way until a block type is added, and person seats
  are not built.
- **What a model sees after a refused move.** Today the lane ends the try and asks again from
  scratch, so a model that took a hint and then fumbled the move no longer remembers the hint.
  Returning the refusal as the submit call's result, in the same context, is what chat does for a
  failed tool call. A lane decision; the shape holds either way.
- **Names.** Andrew: "the naming is less than ideal". `ChessTurnRound` is one provider request,
  not a round of play; `ChessTool` is the detail of one call, not a tool.

| Table | What a row is |
| --- | --- |
| `ChessMatchContext` | One per owner. Hands out the per-owner match ordinal |
| `ChessMatch` | The game: start, `currentFen`, status, pause, ending, PGN |
| `ChessMatchPlayer` | One per colour: a person, a model (provider, model, effort) or an engine |
| `ChessEngineConfig` | A reusable snapshot of engine settings |
| `ChessTurn` | One position's turn: the accepted move, timing, hint use. Stays open across retries |
| `ChessTurnAttempt` | One try at a turn: outcome, what was submitted, usage totals |
| `ChessTurnRound` | One provider request inside a model's attempt |
| `ChessTurnBlock` | One reasoning, text or function block of an attempt |
| `ChessEngineSearch` | The search behind an engine's attempt |
| `ChessPositionAnalysis` | An engine's reading of a position, for the owner: evaluation, hint, post-game |

Rules the schema follows:

- **Every table has a cuid2 id of its own, and every relation is a single column pointing at an
  id.** No table is keyed by its parent's id and no relation hangs off a shared natural key. That
  is the lesson of the attachment-block migration. Natural uniqueness is still declared
  (`[matchId, color]`, `[matchId, ply]`, `[turnId, attempt]`, `[attemptId, round]`,
  `[attemptId, ordinal]`), but nothing points at it.
- **Ordinals start at 0,** as everywhere in the codebase: the match ordinal, `ply`, `attempt`,
  `round` and a block's `ordinal`.
- **`ply` on a turn is the position before the move,** ChessDown's `live.ply`.
- **A retry is another attempt of the same turn,** not a new turn.
- **A model sees the score of the position it is to move in, and nothing else of the analysis.**
  The best move and the line of a `ChessPositionAnalysis` row reach a model only through the hint
  tool. Nothing from `ChessEngineSearch` reaches a model.
- **A block's `content` is read by its type.** THINKING and TEXT: the plain string, as in chat.
  ENCRYPTED_THINKING: the provider's opaque payload, stored and never drawn. FUNCTION_CALLED and
  FUNCTION_OUTPUT: a JSON-stringified object that always has `content: string` (the arguments, the
  code, or the output in readable form) and may carry fields particular to the provider, so it is
  read with `JSON.parse<T>` where `T` follows from the player's provider. Anything that only wants
  to show the block reads `.content` and needs no provider knowledge. `name` and `callId` sit in
  their own columns. The round's `record` remains the untouched original.

### When each row is written

| Moment | Write |
| --- | --- |
| The request is accepted | One transaction: take the owner's next ordinal, create the match and both players |
| A side's turn begins | Create the turn with `fenBefore` |
| An attempt is sent | Create the attempt, `outcome` null |
| An attempt settles | One transaction: fill the attempt, create its rounds and then their blocks; for an accepted move fill the turn (`uci`, `san`, `fenAfter`) and update the match's `currentFen` and `ply` |
| The match pauses | `status`, `pausedReason`, `pausedAt`; all three cleared again on resume |
| The game ends | Same transaction as the last settle: `status`, `ending`, `winner`, `pgn`, `endedAt` |

A block needs its round's id, so an attempt's rounds are written before its blocks. Blocks are
saved when their attempt settles, the way chat saves a turn's blocks with its response. A process
that dies mid-attempt loses that attempt's unsaved blocks and leaves an attempt with no outcome,
which a restart marks INTERRUPTED.

## 2. Wire contract

### The contract, redrafted 2026-12-29 (in `contract/chess.ts` since that night)

Andrew put the redraft below into `packages/types/src/contract/chess.ts` as written, added the
sixteen events to `AnyEvent`, and set up the resolver for them: `resolver/chess.ts`
(`ResolverChessService`, in the chain between `ResolverCliRecentConvos` and
`ResolverConnectionService`), the five dispatch cases and the `wsServer.on` bindings. The server
side was then built on it the same night:

- **Composition.** `exe()` builds the engine (`Engine.command` on the `stockfish` package's
  single-threaded WASM build, resolved with `createRequire`), `ChessEngineService` and
  `ChessMatchService`, and passes the match service to the resolver as an eleventh constructor
  parameter, forwarded by `ResolverConnectionService`, `ResolverDispatchService` and `Resolver`.
  The engine is closed in the shutdown routine. Nothing was added to `WSServer`.
- **Who gets a frame.** `ChessMatchService` keeps, per owner, the set of sockets that have spoken
  chess (`ownerSocketRegistry`). A socket joins on any chess command, and a page is expected to
  send `chess_match_rehydrate` when it connects. Every frame about a match goes to all of its
  owner's sockets. The set is live and is handed to the lane, so a socket that joins mid-turn gets
  the chunks that follow.
- **A connection that ends.** The service listens for `close` on each socket it holds. When an
  owner's last one closes, their running match is marked to pause as `SESSION_ENDED`.
- **Pause.** Never interrupts: `record.pausing` is read between two requests. `USER_DRIVEN` is
  answered with `chess_match_paused` when it takes effect. Andrew, 2026-12-30, on finding nothing
  arrives until then: "shouldn't it be match_pause_pending (immediate confirmation) and then
  match_paused once paused?" Yes: `chess_match_pause_pending` and `pausePending` on the rehydrated
  data were added to the contract file that day, he registered the event in the server, web and
  CLI, and the server now sends it: `pauseMatch` tells every socket of the owner at once, and
  `rehydrate` sets `pausePending` whenever a pause of either kind is waiting. A Resume before it
  takes effect withdraws it. Checked with fake sockets; not yet over a real socket. `SESSION_ENDED` has no frame of its
  own; if the owner is connected again by then, they are sent `chess_match_rehydrated`, the frame
  a page load gets, so the page shows its Resume toast.
- **Resume.** A pause not yet in effect is withdrawn. Otherwise the board is rebuilt from the
  stored moves (always, whether or not the server restarted) and the loop re-enters the open turn.
- **Cancel.** A running match stops through its loop; a paused one is stopped where it stands.
- **Rehydrate.** By id, or the owner's most recent match that has not ended. A match whose rows
  say IN_PROGRESS with no loop playing it is set to PAUSED, `SESSION_ENDED`, there and then; this
  stands in for a boot sweep and assumes one server instance.
- **Chunks.** The lane sends a chunk on every reasoning or text delta with the open block's text
  so far, as chat does; one for reasoning the provider kept to itself (empty content, its
  duration); one for a tool that ran, with its stored rows. What is written at settle (the
  submitted action, a program the model ran, a call left unrun) is sent by the match service right
  after, then `chess_turn_response` when the turn ended in a move or a resignation.
- **Refusals** go to the socket that asked, as `chess_match_error` with a status and a sentence.

Checked with the real handlers, services and Stockfish over fake sockets and a stubbed database
(eight scenarios: a game to checkmate seen from two tabs, pause and resume, a connection that
ends, one that drops and returns mid-request, a refused move, a provider refusal, a restart,
refused commands), and then over a real socket on dev on 2026-12-29 with the server started by
`pnpm run:ws-server`: the refusals, and one short real match (`gpt-5.6-sol` with hints against
`gpt-6.2-sol` without, three moves, 15,668 tokens) that was started, paused by the owner, watched
from a second connection, resumed, paused again when every connection closed, found paused on
return, and stopped. Every frame and every stored row came out as designed. Two things seen in
that run: the seat with no hint tool spent its first move running code to look for a Stockfish
binary in its container, and a match stopped while paused keeps its last `pausedReason`. No client
exists yet; wscat prints nothing without a terminal, so the run used a small client on the same
`ws` library.

### The redraft as proposed

Andrew, 2026-12-29: the events "are fully malleable and are currently unused", and "if there's
ever a time to make major changes, now's the time". The eleven events below predate the table
reshape: they carry `attempt`, have no tool-use block, and settle per attempt.

The division of labour the redraft assumes (settled the same day): the page sends the owner's
controls and draws what arrives; the server holds the game, calls the models, runs the only
Stockfish and stores the rows. The page runs no engine and no rules worker. `chessdown-wasm` stays
installed in the web app and unused; it would come back only for a private what-if board that
reports nothing.

Two references, each for its own half:

- **A turn's content follows chat's family** (`ai_chat_chunk`, `ai_chat_response`): one block per
  chunk, then the turn as stored.
- **The match's lifecycle follows `contract/stt-events.ts`** (Andrew: "we should look to
  stt-events.ts for conceptual modeling around pause/resume, etc"). What is taken from it:
  a command and its past-tense answer in place of a generic ack; an outcome the server caused
  named apart from one the owner asked for (`interrupted` beside `paused`); each event's stored
  enums narrowed with `Extract` to the values it can mean; one error event for a refused command;
  a rehydrate pair that answers "is anything live for me"; times as epoch ms. What is left behind
  as particular to audio: binary frames and their ordinals, `timeout` and `present`, and `recover`
  and `restore` as things separate from rehydrate and resume. There is no presence check while the
  owner is connected; a connection that ends is a pause. See "When the owner's connection ends"
  in §6.

| Direction | Event | Answers / when |
| --- | --- | --- |
| C to S | `chess_match_start` | Start is pressed. Carries the page's own match id, seats with capabilities, the start |
| S to C | `chess_match_started` | The match is running |
| C to S | `chess_match_pause` | Pause is pressed |
| S to C | `chess_match_paused` | The owner's pause took effect |
| S to C | `chess_match_interrupted` | The server paused the match: a request died, a provider refused, or two tries failed at one position |
| C to S | `chess_match_resume` | Resume is pressed |
| S to C | `chess_match_resumed` | The match is running again |
| C to S | `chess_match_cancel` | Stop is pressed |
| S to C | `chess_match_canceled` | The match was stopped |
| S to C | `chess_match_finished` | The game ended on the board or by resignation |
| S to C | `chess_match_error` | A command was refused |
| C to S | `chess_match_rehydrate` | The page loads or reconnects |
| S to C | `chess_match_rehydrated` | Whether a match is live for the owner, and its state |
| S to C | `chess_turn_chunk` | One block of the turn in flight |
| S to C | `chess_turn_response` | The turn as stored, with all its blocks, and the board after it |
| S to C | `chess_evaluation` | The engine's reading of one position |

The whole file as it would read (typechecked on 2026-12-29 against the package's own sources in a
throwaway copy; `contract/chess.ts` itself is untouched):

```ts
import type { ChatChunkAndResMsgBlock } from "@/contract/message-blocks.ts";
import type { ModelMap } from "@/models.ts";
import type {
  ChessMatchSingleton,
  ChessPositionAnalysisSingleton,
  ChessToolUseSingleton,
  ChessTurnSingleton
} from "@/types.ts";
import type { Rm, UTR } from "@/utils.ts";
import type { GameSnapshot } from "@d0paminedriven/chessdown";
import type { $Enums } from "@slipstream/db/node/generated/client";

export type ChessEffortOrReasoning = "high" | "xhigh" | "max";

export type ChessSeatCapabilities = {
  hint?: boolean;
  hintDepth?: number;
  hintMaxDepth?: number;
  exploreLine?: boolean;
};

export type ChessSeat<P extends Lowercase<$Enums.Provider>> = {
  provider: P;
  model: ModelMap[P];
  effortOrReasoning?: ChessEffortOrReasoning;
  capabilities?: ChessSeatCapabilities;
};

/** C→S */
export type ChessMatchStart<
  T extends Lowercase<$Enums.Provider> = Lowercase<$Enums.Provider>,
  P extends Lowercase<$Enums.Provider> = Lowercase<$Enums.Provider>
> = {
  type: "chess_match_start";
  matchId: string;
  /** null = started outside a thread */
  conversationId?: string | null;
  startId: number;
  white: ChessSeat<T>;
  black: ChessSeat<P>;
};

/** S→C */
export type ChessMatchStarted = {
  type: "chess_match_started";
  matchId: string;
  match: ChessMatchSingleton<true>;
  snapshot: GameSnapshot;
};

/** C→S */
export type ChessMatchPause = {
  type: "chess_match_pause";
  matchId: string;
};

/** S→C */
export type ChessMatchPausePending = {
  type: "chess_match_pause_pending";
  matchId: string;
  status: Extract<$Enums.ChessMatchStatus, "IN_PROGRESS">;
};

/** S→C */
export type ChessMatchPaused = {
  type: "chess_match_paused";
  matchId: string;
  status: Extract<$Enums.ChessMatchStatus, "PAUSED">;
  pausedReason: Extract<$Enums.ChessPausedReason, "USER_DRIVEN">;
  /** epoch ms */
  pausedAt: number;
};

/** S→C */
export type ChessMatchInterrupted = {
  type: "chess_match_interrupted";
  matchId: string;
  turnId?: string;
  status: Extract<$Enums.ChessMatchStatus, "PAUSED">;
  pausedReason: Extract<$Enums.ChessPausedReason, "ERROR">;
  message: string;
  /** epoch ms */
  pausedAt: number;
};

/** C→S */
export type ChessMatchResume = {
  type: "chess_match_resume";
  matchId: string;
};

/** S→C */
export type ChessMatchResumed = {
  type: "chess_match_resumed";
  matchId: string;
  status: Extract<$Enums.ChessMatchStatus, "IN_PROGRESS">;
  snapshot: GameSnapshot;
};

/** C→S */
export type ChessMatchCancel = {
  type: "chess_match_cancel";
  matchId: string;
};

/** S→C */
export type ChessMatchCanceled = {
  type: "chess_match_canceled";
  matchId: string;
  status: Extract<$Enums.ChessMatchStatus, "STOPPED">;
  pgn: string;
  /** epoch ms */
  endedAt: number;
};

/** S→C */
export type ChessMatchFinished = {
  type: "chess_match_finished";
  matchId: string;
  status: Extract<$Enums.ChessMatchStatus, "FINISHED">;
  ending: $Enums.ChessEnding;
  /** null = a draw */
  winner: $Enums.ChessColor | null;
  pgn: string;
  /** epoch ms */
  endedAt: number;
};

/** S→C */
export type ChessMatchError = {
  type: "chess_match_error";
  matchId: string;
  status: number;
  statusText: string;
};

/** C→S */
export type ChessMatchRehydrate = {
  type: "chess_match_rehydrate";
  /** omitted = the owner's most recent match that has not ended */
  matchId?: string;
};

export type ChessMatchRehydratedData = {
  match: ChessMatchSingleton<true>;
  snapshot: GameSnapshot;
  /** true = a pause was asked for and takes effect once the move in flight lands */
  pausePending?: boolean;
};

/** S→C */
export type ChessMatchRehydrated = {
  type: "chess_match_rehydrated";
  hasRecent: boolean;
  data?: ChessMatchRehydratedData;
};

export type ChessChunkBlock = Rm<
  ChatChunkAndResMsgBlock<
    "THINKING" | "ENCRYPTED_THINKING" | "TEXT" | "TOOL_USE"
  >,
  "conversationId" | "inlineImageData" | "genMode"
> & {
  round?: number;
  /** TOOL_USE only: the call's row, then its result's */
  toolUses?: ChessToolUseSingleton<true>[];
};

/** S→C */
export type ChessTurnChunk = {
  type: "chess_turn_chunk";
  matchId: string;
  turnId: string;
  ply: number;
  color: $Enums.ChessColor;
  block: ChessChunkBlock;
};

/** S→C */
export type ChessTurnResponse = {
  type: "chess_turn_response";
  matchId: string;
  turn: ChessTurnSingleton<true>;
  snapshot: GameSnapshot;
};

/** S→C */
export type ChessEvaluation = {
  type: "chess_evaluation";
  matchId: string;
  analysis: ChessPositionAnalysisSingleton<true>;
};

export type ChessEventUnion =
  | ChessEvaluation
  | ChessMatchCancel
  | ChessMatchCanceled
  | ChessMatchError
  | ChessMatchFinished
  | ChessMatchInterrupted
  | ChessMatchPause
  | ChessMatchPaused
  | ChessMatchPausePending
  | ChessMatchRehydrate
  | ChessMatchRehydrated
  | ChessMatchResume
  | ChessMatchResumed
  | ChessMatchStart
  | ChessMatchStarted
  | ChessTurnChunk
  | ChessTurnResponse;

export type ChessEventRecord<T extends boolean = false> = UTR<
  ChessEventUnion,
  "type",
  T
>;
```

Against the current file: `chess_match_request` becomes `chess_match_start`; the three acks, the
state frame, `chess_match_result`, `chess_turn_settled`, `ChessAttemptOutcome`, `ChessUsage`,
`ChessGameStatus` and the two string unions that repeated stored enums go; a tool call needs no
wire type of its own, since a `TOOL_USE` chunk carries the rows just stored. `started` carries the
match row so that a second tab of the same owner, which did not send the start, can draw it. A
turn's colour on the wire is the stored `ChessColor`, as on the turn row the response carries.
Only `ChessSeat` and `ChessEffortOrReasoning` are used outside the contract today (by
`ws-server`), and both keep their names. `packages/types/src/index.ts` re-exports the old names
and has to follow, and the chess events are not yet in `contract/index.ts`'s `AnyEvent`.

Open, all Andrew's:

- **The evaluation row includes the engine's best move and line.** Fine while the owner only
  watches two models. Once a person plays, their own position's best move has to stay hidden until
  they turn the hint on, which needs a trimmed shape. Proposed: the full row now, the trimmed one
  with person seats.
- **The lifecycle frames are small and flat, as STT's are, while the turn frames carry stored
  rows, as chat's response does.** If the turn frames should be hand-shaped too, they are the next
  thing to redraw.
- **`cancel` against the stored status `STOPPED`.** The event keeps his word and carries the
  status.

Not in the first version: a person's move and a person's hint toggle, which arrive with person
seats.

`packages/types/src/contract/chess.ts` as it stands. Eleven events:

| Direction | Event | When |
| --- | --- | --- |
| Client to server | `chess_match_request` | Start is pressed |
| Server to client | `chess_match_request_ack` | The request was accepted or refused |
| Client to server | `chess_match_cancel` | Stop is pressed |
| Client to server | `chess_match_pause` | Pause is pressed |
| Server to client | `chess_match_pause_ack` | The pause was accepted or refused |
| Client to server | `chess_match_resume` | Resume is pressed |
| Server to client | `chess_match_resume_ack` | The resume was accepted or refused |
| Server to client | `chess_match_state` | At start, after every accepted move, and when the match pauses or resumes |
| Server to client | `chess_turn_chunk` | The open reasoning or text block of the side thinking |
| Server to client | `chess_turn_settled` | One attempt ended, with or without a move |
| Server to client | `chess_match_result` | The game finished or was stopped |

The types that are ours, everything else being the package's:

```ts
export type ChessGameStatus =
  Status | { type: "resignation"; winner: Color } | { type: "stopped" };

export type ChessSeat<P extends Lowercase<$Enums.Provider>> = {
  provider: P;
  model: ModelMap[P];
  effortOrReasoning?: ChessEffortOrReasoning;
};

export type ChessMatchState = {
  type: "chess_match_state";
  matchId: string;
  status: ChessMatchStatus;
  white: ChessSeat<T>;
  black: ChessSeat<P>;
  snapshot: GameSnapshot;
};

export type ChessMatchResult = {
  type: "chess_match_result";
  matchId: string;
  status: Exclude<ChessGameStatus, { type: "ongoing" }>;
  pgn: string;
};
```

Two changes to that file that Astra raised and I agree with, neither applied:

- **`MULTIPLE_CALLS` becomes `MULTIPLE_ACTIONS`,** and `NO_CALL` becomes `NO_ACTION`. A model may
  now call other tools many times in a turn; what is counted is chess actions.
- **`ChessSeat` loses its pairing when the generic is left at its default.** Checked against the
  real types: a request typed as plain `ChessMatchRequest` accepts `provider: "openai"` with a
  Claude model. The mapped form below keeps the generic and the pairing both; with it the same
  value is a compile error.

```ts
export type ChessSeat<
  P extends Lowercase<$Enums.Provider> = Lowercase<$Enums.Provider>
> = {
  [K in P]: {
    provider: K;
    model: ModelMap[K];
    effortOrReasoning?: ChessEffortOrReasoning;
  };
}[P];
```

Still to add to that file:

```ts
export type ChessEventUnion =
  | ChessMatchCancel
  | ChessMatchPause
  | ChessMatchPauseAck
  | ChessMatchRequest
  | ChessMatchRequestAck
  | ChessMatchResult
  | ChessMatchResume
  | ChessMatchResumeAck
  | ChessMatchState
  | ChessTurnChunk
  | ChessTurnSettled;
```

and its line in `AnyEvent` (`contract/index.ts`) plus the exports in the package index.
`EventTypeMap` is derived from `AnyEvent`, so the web's and the CLI's exhaustive dispatch maps
both need the eleven names; the CLI's are no-ops.

## 3. Where the server code lives

One class per provider, inside that provider's chain, and one provider-free match service.

```
openai/   base -> workup -> memory -> gpt-image -> responses-img-gen -> responses-chat
          -> responses-chess (new) -> index

anthropic/ base -> workup -> vector-store -> chat (moved out of index) -> chess (new)
           -> index (a router, like gemini's)

chess/    match.ts   the loop: whose turn, attempts, ChessDown, rows, frames
          workup.ts  turn context, system and turn text, parsing the tool input
          types.ts
```

```ts
// openai/responses-chess.ts
export class OpenAIResponsesChessService extends OpenAIResponsesChatService {
  protected async handleOpenaiChessTurn(params: ProviderOpenaiChessTurnEntity) { /* §4 */ }
}

// openai/index.ts
export class OpenAIService extends OpenAIResponsesChessService {
  public async routeOpenAIChess({ model, ...rest }: ProviderOpenaiChessTurnEntity) {
    if (!this.prisma.isOpenAIModel(model)) {
      throw new Error(`non-openai model ${model} passed to routeOpenAIChess`);
    }
    return this.handleOpenaiChessTurn({ model, ...rest });
  }
}
```

```ts
// anthropic/chat.ts: what index.ts holds today, moved as it is
export class AnthropicChatService extends AnthropicVectorStoreWorkup {
  protected readonly ptcContainerRegistry = new Map<string, string>();
  protected readonly roundRegistry = new Map<string, RoundRecord[]>();
  protected finalizeBlockBuilders(blockBuilders: Map<number, BlockBuilder>) { /* unchanged */ }
  protected buildAssistantContentBlocks(blockBuilders: Map<number, BlockBuilder>) { /* unchanged */ }
  protected async handleAnthropicAiChatRequest(params: ProviderAnthropicChatRequestEntity) { /* unchanged */ }
}

// anthropic/chess.ts
export class AnthropicChessService extends AnthropicChatService {
  protected async handleAnthropicChessTurn(params: ProviderAnthropicChessTurnEntity) { /* §4 */ }
}

// anthropic/index.ts: a router and nothing else
export class AnthropicService extends AnthropicChessService {
  public async routeAnthropic(params: ProviderAnthropicChatRequestEntity) {
    return this.handleAnthropicAiChatRequest(params);
  }

  public async routeAnthropicChess({ model, ...rest }: ProviderAnthropicChessTurnEntity) {
    if (!this.prisma.isAnthropicModel(model)) {
      throw new Error(`non-anthropic model ${model} passed to routeAnthropicChess`);
    }
    return this.handleAnthropicChessTurn({ model, ...rest });
  }
}
```

On the OpenAI side no existing handler is edited; the index class gains a parent and one method.

**Anthropic gets a router, like Gemini.** Today `anthropic/index.ts` is the chat lane itself: two
registries, `finalizeBlockBuilders`, `buildAssistantContentBlocks` and
`handleAnthropicAiChatRequest`. All of it moves to `anthropic/chat.ts` with its bodies unchanged.
What changes is visibility and one call site:

- The two registries and the two block helpers go from `private` to `protected`, so the chess
  class above them can run its own tool rounds with the same replay handling.
- `handleAnthropicAiChatRequest` becomes `protected`, as `handleOpenaiChatRequest` already is, and
  is reached through `routeAnthropic`.
- `resolver/chat.ts` calls `svc.routeAnthropic({ ... })` where it calls
  `svc.handleAnthropicAiChatRequest({ ... })` today. It is the only caller.

The chess lane is still written linearly and still sends its own frames. It reuses the helpers for
replaying a round, not the chat handler's loop.

### Lanes as of 2026-12-30

| Provider | Chess method | State |
| --- | --- | --- |
| OpenAI | `openai/responses-chess.ts`, `OpenAIService.routeOpenAIChess` | Played real matches on dev in its old shape; converted to the turn-request shape and passes a scripted test |
| Anthropic | `anthropic/chess.ts`, reached through `AnthropicService.routeAnthropic("CHESS", ...)` | Passes a scripted test; no paid run yet |
| Gemini, xAI, Meta, Sakana and the rest | none | Not started |

A provider's chess method does one whole turn for the socket that asked: it streams, sends each
frame inline to that `ws`, runs the board's tools through `ChessEngineService.runTool`, calls the
shared `settleTurn`, sends the outcome and returns nothing. The provider is chosen in
`resolver/chess.ts`, in `chessTurnRequest`. `hasLane` and `seatLane` are on the engine service; on
the page, `chessLaneProviders` and the seat drawer list the same providers.

### Direction decided 2026-12-30: the page asks for each turn (built the same day)

Andrew reviewed the match loop and the Anthropic lane and found them hard to follow: the provider
routing sat in `chess-engine/match.ts`, not in the resolver where chat's sits, the lane returned a
value where chat's handlers return nothing, and the loop was a `for (;;)`. After weighing a status
loop, an async generator and server-internal events, his last word ("last high level
architectural direction") is that the page drives progression:

- The page already gets a frame after every move. It answers by asking for the next turn, so
  every turn has a real incoming socket event, and `resolver/chess.ts` routes it with a provider
  `switch` the way `handleAIChat` does (`this.providers.getRequiredInstance(...)`).
- The server stays the authority on whose move it is, the position, the model and what is legal.
  The page only says it is ready. A single-use continuation id, issued by the server and claimed
  before any provider work, keeps two tabs from starting the same turn twice.
- No background loop, no generator, no internal dispatcher. The live board stays in
  `matchRegistry` between turns (one server, locally and in prod).
- Provider tool rounds stay inside each provider's method.

As built: see `turn-request-rewrite.md`, which holds the proposal he read and what changed on
applying it. He liked the `chess_turn_ready` event type (match, colour, ply) from the internal-events
discussion. My proposal for the wire, not yet agreed: `chess_turn_ready` from the server carrying
the continuation id, answered by `chess_turn_request` from the page.

What follows from it, to settle while building: a match advances only while a page is alive to
ask (a frozen tab stalls it without pausing it); rehydrate no longer treats a playing match with
no turn in flight as orphaned; a refused move is retried by issuing `chess_turn_ready` again for
the same ply.

## 4. A seat's turn

What a seat is given and what it hands back. It sends its own `chess_turn_chunk` frames on the
socket as blocks grow. It never touches the board.

```ts
// chess/types.ts
export interface ChessTurnParams<P extends Lowercase<$Enums.Provider>> {
  ws: WebSocket;
  userId: string;
  matchId: string;
  turnId: string;
  ply: number;
  color: Color;
  attempt: number;
  model: ModelMap[P];
  effortOrReasoning: ChessEffortOrReasoning | undefined;
  apiKey: string;
  system: string;
  turnText: string;
  containerId: string | undefined;
  signal: AbortSignal;
}

export interface ChessTurnRoundFacts {
  readonly round: number;
  readonly requestId: string | undefined;
  readonly containerId: string | undefined;
  readonly record: string;
  readonly usage: ChessUsage;
  readonly elapsedMs: number;
}

export interface ChessTurnProposal {
  readonly submitted: readonly string[];
  readonly refusal: string | undefined;
  readonly containerId: string | undefined;
  readonly rounds: ChessTurnRoundFacts[];
  readonly blocks: ChessTurnBlock[];
  readonly usage: ChessUsage;
  readonly elapsedMs: number;
}
```

`submitted` is every `move` string the model sent through `chess_submit_action`, in order. The
match service reads it: none is NO_ACTION, more than one is MULTIPLE_ACTIONS, exactly one goes to
ChessDown. A model may call any of its other tools as often as it likes, across as many rounds as
it likes, before that one action.
`system` and `turnText` arrive as finished strings. The match service writes them (§5), so a seat
lane knows nothing about chess beyond the tool. On the retry the turn text ends with the one-line
reason the previous attempt failed.

The OpenAI lane, in outline. Same posture as `handleOpenaiChatRequest`: the model's own tools, its
reasoning setting, `store: false`, rounds that carry everything back.

```ts
protected async handleOpenaiChessTurn({
  ws, userId, matchId, turnId, ply, color, attempt, model, effortOrReasoning,
  apiKey, system, turnText, signal
}: ProviderOpenaiChessTurnEntity) {
  const client = this.getClient(apiKey);
  const tools = [
    ...this.handleTooling(model, false, undefined, undefined, false, undefined, false, []),
    this.chessSubmitActionFunctionTool()
  ];
  const trackedBlocks = Array.of<ChessTurnBlock>();
  let activeBlock: OpenAIActiveMessageBlock | undefined = undefined;
  const submitted = Array.of<string>();
  let roundInput = Array.of<OpenAI.Responses.ResponseInputItem>({
    role: "user",
    content: turnText
  });
  const tInitial = performance.now();

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const stream = await client.responses.create(
      {
        stream: true,
        input: roundInput,
        instructions: system,
        store: false,
        model,
        reasoning: this.openaiReasoning(
          model,
          effortOrReasoning ?? this.reasoningByModel(model),
          "auto",
          false
        ),
        include: ["reasoning.encrypted_content", "code_interpreter_call.outputs"],
        safety_identifier: userId,
        parallel_tool_calls: true,
        tools
      },
      { signal, maxRetries: 0 }
    );

    for await (const event of stream) {
      // each case opens, extends or closes the one active block, written out in place
      // (no helper closures), exactly as xai/responses-api-linear.ts does

      // whatever is open rides the frame with its live ordinal and duration
      const frame = {
        type: "chess_turn_chunk",
        matchId, turnId, ply, color, attempt,
        block: /* the active or just-closed block */
      } satisfies EventTypeMap["chess_turn_chunk"];
      ws.send(JSON.stringify(frame));
    }

    // a chess_submit_action call, or a round with no calls at all, ends the turn.
    // any other tool the model called runs here and feeds the next round. Calls made
    // alongside the action in its own round are not run: the action is terminal
    if (submitted.length > 0 || functionCalls.length === 0) break;
    roundInput = [...roundInput, ...roundOutput, ...toolOutputs];
  }

  return {
    submitted,
    refusal,
    blocks: trackedBlocks,
    usage,
    elapsedMs: performance.now() - tInitial
  } satisfies ChessTurnProposal;
}
```

Points that differ from chat:

- **No token limits of any kind,** and no deadline in the lane. Stop is the abort signal.
- **`maxRetries: 0`,** so one attempt is one request per round and a transport failure surfaces.
- **`chess_submit_action` is a direct call only.** It is not listed as callable from a program, so
  a model may compute with code and must then submit itself.
- **No history formatting and no memory assembly.** The turn text is the whole input of a turn's
  first round. Later rounds of the same turn add that turn's own output and tool results, as chat
  does. Nothing from an earlier turn is ever added.
- **The container id is the only thing passed from one of a seat's turns to its next.** The lane
  is given the seat's last container id, if it has one, and returns the one it ended with. If the
  provider no longer has that container, the turn starts a new one.

The Anthropic lane has the same outline with its own wire: `beta.messages.stream`, adaptive
thinking with summaries and `max_tokens` from `handleMaxTokensAndThinking`, `output_config.effort`
from the seat, `handleBetaHeaders`, `tool_choice` left automatic (current models refuse a forced
choice), and each round's assistant blocks returned verbatim so signed thinking survives.

## 5. What a model is told

Built from the snapshot, in `chess/workup.ts`, which the match service extends. Nothing here is
hand-kept state. The context is rendered into the turn text; the system text says which side the
model plays, that it must end its turn with one `chess_submit_action` call, and that it may resign.

```ts
export interface ChessTurnContext {
  color: Color;
  /** the sentence from `relativeAdvantage`: evaluation, depth, material and who is winning */
  advantage: string;
  startId: number | null;
  startFen: string;
  currentFen: string;
  history: Pick<Described, "uci" | "san">[];
  legalMoves: Pick<Described, "uci" | "san">[];
  repetitions: number;
}

public chessTurnContext(snapshot: GameSnapshot) {
  return {
    color: snapshot.live.turn,
    startId: snapshot.startId,
    startFen: snapshot.startFen,
    currentFen: snapshot.live.fen,
    history: snapshot.moves.map(m => ({ uci: m.uci, san: m.san })),
    legalMoves: snapshot.live.legalMoves.map(m => ({ uci: m.uci, san: m.san })),
    repetitions: snapshot.live.repetitions
  } satisfies ChessTurnContext;
}
```

`color` is my one addition to the list agreed with Astra: it is in the FEN, but saying it plainly
costs nothing. The halfmove clock is in the FEN too.

`advantage` was added on 2026-12-28 (§0). It is read from the `EVALUATION` row that was stored
when the last move was accepted, or at the start, so a turn needs no search of its own. A model is
shown what a person sees on Andrew's own platform (ChessDown, `portfolio-2025/apps/chess-v2`),
which has two separate numbers:

- **The evaluation,** the engine's score. `evaluateSearch` in `utils/stockfish-analysis.ts` words
  it as `+1.28 (White)`, `-0.65 (Black)`, `0.00` or `Black mates in 3`. The number is the engine's
  centipawns divided by 100; the screen never names a unit.
- **The material,** a point difference. `readBoard` in `utils/board.ts` adds up the pieces on the
  board (pawn 1, knight 3, bishop 3, rook 5, queen 9, king 0), White's minus Black's, and the page
  shows `+7` beside whoever is ahead, with the pieces each side has taken.

Andrew's wording for a model, 2026-12-28: `+10.96 depth 12, White +7. White is winning.` The
signed number is enough to say who is ahead (negative is Black), so the side is not repeated in
brackets after it.

Built: `relativeAdvantage(fen, row?)` in `apps/ws-server/src/chess-engine/index.ts` returns that
sentence as `text`, with the numbers beside it (`scoreCp`, `advantage`, `scoreMate`, `depth`,
`ahead`, `balance`). Both forms of the score are returned: `scoreCp` in centipawns as stored
(`cp` is the engine's own notation, `score cp 58`), and `advantage`, which is `scoreCp` divided
by 100 and rounded to the hundredth, the number the reference app's screen shows. `materialBalance(fen)` is the point difference by itself. Other cases it writes:

| Position | Text |
| --- | --- |
| Black ahead | `-0.65 depth 12, Black +9. Black is winning.` |
| Level | `0.00 depth 12, material even. The position is even.` |
| A forced mate | `White mates in 3, depth 12, White +7. White is winning.` |
| No evaluation stored | `White +7.` |

The pieces each side has taken are not listed: a model has the FEN and the move list.

Two more things the reference app shows a person:

- **A hint is the best move, the line that follows it, and the depth,** shown apart from the
  evaluation: `Hint · c5`, `Depth 12`, then `Ng6 b4 e6 e3 Be7 f4`. That is the hint tool's result.
- **The evaluation's trend over the game,** as a line under the bar. Every ply's evaluation is
  stored, so the same could ride with the move history. Not decided.

The tool, beside the others in `models/tool-defs.ts`:

```ts
public chessSubmitActionToolOpenAI() {
  return {
    type: "function",
    name: "chess_submit_action",
    description:
      "Submit your one action for this turn. Pass a legal move in UCI form exactly as it " +
      "appears in the list of legal moves, or the word resign. Call it once. A reply without " +
      "this call leaves the board unchanged.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        move: {
          type: "string",
          description: "A UCI move from the legal moves, such as g1h1 or e7e8q, or resign."
        }
      },
      required: ["move"],
      additionalProperties: false
    }
  } as const satisfies OpenAI.Responses.FunctionTool;
}
```

The Anthropic form is built from this one, the way `termOriginTool()` is.

## 6. The match service

`chess/match.ts`. Provider-free. It owns the board, the rows and every frame except the chunks.

```ts
export interface ChessMatchRecord {
  matchId: string;
  userId: string;
  white: ChessSeat<Lowercase<$Enums.Provider>>;
  black: ChessSeat<Lowercase<$Enums.Provider>>;
  game: ChessDown;
  status: ChessMatchStatus;
  whiteContainerId: string | undefined;
  blackContainerId: string | undefined;
  controller: AbortController;
}

// matchId -> the live game
protected matchRegistry = new Map<string, ChessMatchRecord>();
```

The loop, in outline:

```ts
while (record.status === "IN_PROGRESS") {
  const snapshot = record.game.snapshot();
  if (snapshot.status.type !== "ongoing") { /* finish from snapshot.status */ break; }

  const color = snapshot.live.turn;
  const seat = color === "white" ? record.white : record.black;
  const context = this.chessTurnContext(snapshot);

  // at most two attempts at one position: the first, and one corrective retry
  for (let attempt = 0; attempt <= 1; attempt++) {
    // create the turn row; the lane streams; then settle
    const proposal =
      seat.provider === "openai"
        ? await this.openai.routeOpenAIChess({ /* ... */ })
        : await this.anthropic.routeAnthropicChess({ /* ... */ });

    // exactly one submission goes to the board
    const played = record.game.play(move);   // Play, from the package
    // played.type === "played"   -> MOVE: save, send settled, send state, next side
    // played.type === "rejected" -> REJECTED with played.reason; retry once, then stop
  }
}
```

How each outcome is handled:

| Outcome | What happens |
| --- | --- |
| One submission, ChessDown plays it | MOVE. Save, then the state frame, then the other side |
| The word `resign` | RESIGN. The game ends, the other side wins, no ply is added |
| No action, several actions, or ChessDown rejects it | One retry at the same position with a one-line reason. A second failure pauses the match |
| Refusal, lost key, transport failure | The attempt is kept and the match pauses. Nothing is resent until a resume |
| Pause is pressed | The attempt in flight is left to finish. When it settles, nothing further is sent and the match is PAUSED |
| Stop is pressed | The signal aborts the request, the attempt settles CANCELLED, the match stops. Final |

### Pause and resume

A pause never interrupts a model. The request in flight runs to its end and settles as it would
have: an accepted move is played and saved, a failed attempt is saved as failed. Then the loop
sends nothing more, the row becomes PAUSED and a state frame says so. If the settled attempt
failed, its retry waits for the resume. A pause is not a result, so no result frame is sent.

`chess_match_pause_ack` answers at once: `ok` means the pause is accepted and will take effect
when the current attempt settles. It is refused when the match is not IN_PROGRESS or is not the
sender's.

A resume finds the live match in the registry. When it is not there, because the server has
restarted since, the board is rebuilt from the rows: `ChessDown.start(startId)`, then each
accepted turn's `uci` in ply order. The loop then carries on from whichever side is to move. The
seat's container id comes back the same way, from its last round row.

On boot, a match still marked IN_PROGRESS has no runner. It is set to PAUSED with reason
SESSION_ENDED, and its unsettled turn is marked INTERRUPTED.

### When the owner's connection ends (decided 2026-12-29)

Two different things, kept apart:

- **No presence check while the owner is connected.** A tab that is open keeps the match playing
  whether or not anyone is looking at it. There is no idle timer and no "still there?" probe.
  Andrew: "tehre shouldn't be some sort of AFK detection or something", "that's unique to STT
  because its using the users mic", "having chess being played is not the same".
- **A connection that ends is a pause.** Andrew: "what about if a tab closes abruptly or loss of
  internet or teh session is dropped for whatever reason on the users end? that is a pause, for
  all intents and purposes, from a user POV". When the owner's last socket closes, the match
  pauses by the same rule as the pressed button: the request in flight finishes and is saved,
  then nothing more is sent. The reason stored is `SESSION_ENDED`. The server does not read close
  codes to guess at the cause.

An earlier version of this section, written the same day, said a match keeps playing after its
owner leaves. That was a misreading of the first point as covering the second, and is withdrawn.

- **Pressed or not, a pause works the same way.** Andrew: "a user should be able to manually
  pause an in process game, the current turn finishes, and then tehy can resume said game whenever
  they'd like at their leisure". A paused match has no deadline.
- **Another open tab keeps the match playing.** Only the last socket closing pauses it.
- **No special case for a reload or a brief loss of signal.** One was proposed (withdraw the
  pause if the owner reconnects before the request in flight settles) and dropped. Andrew: "why
  would there be a reload of any sort though? you can navigate around and the session is never
  dropped", "it's in global context". The socket is held by `ChatWebSocketProvider` in
  `apps/web/src/app/(chat)/layout.tsx`, above the pages, so moving around the app never closes
  it. A chess page has to sit under that layout to share it. A refresh the owner presses is a
  connection that ended, like any other.
- **The server also pauses a match when a turn cannot complete** (reason `ERROR`), and on boot
  when a match is still marked IN_PROGRESS with no runner (`SESSION_ENDED`).
- **Every return is one rehydrate,** whether the tab was reopened, the owner signed in again or
  the connection came back. The page reads the match's stored status and acts on it: still playing
  (attach, no toast), paused by the button (the board with Resume), paused because the connection
  ended or by an error (a persistent toast with a Resume action, using the toast context STT
  uses), finished (the result).
- **A page that reconnects mid-turn has missed that turn's earlier blocks,** since thinking and
  text are stored when the turn settles. `chess_turn_response` carries every block of the turn, so
  the transcript heals when the turn ends.

Stop takes away the right to commit before it aborts, so a move that arrives late changes nothing.
The PGN is written once, after the ending is known, with a `Result` tag only for a resignation;
ChessDown writes the board's own result otherwise.

## 7. Socket handlers

Four, in the resolver.

- **`chess_match_request`:** check both seats (the provider is a roster provider, the model belongs to
  that provider, the effort is one the model takes), look up the owner's key for each provider with
  `handleApiKeyLookup`, answer with `chess_match_request_ack`, create the match row, send the first
  state frame and start the loop. A repeat of the same request for a match that is already running
  is answered with the same ack and starts nothing.
- **`chess_match_cancel`:** check the match belongs to the sender, then stop it.
- **`chess_match_pause`:** check the match belongs to the sender and is IN_PROGRESS, mark it to pause
  when the attempt in flight settles, answer with `chess_match_pause_ack`.
- **`chess_match_resume`:** check the match belongs to the sender and is PAUSED, look both seats'
  keys up again, answer with `chess_match_resume_ack`, send a state frame and continue the loop.

Reaching the match service from the resolver needs one new member on `WSServer`. That is Andrew's
to approve.

## 8. The page

**A widget first, a page second (Andrew, 2026-12-29; how it sits in the UI is to be decided).**
"not so sure it'll be a page, might be more like a widget. I intended to have this be something
you can do while in a conversation thread and messaging other models while a game is ongoing and
visible in the ui (how to incorporate that exactly is TBD, but a dedicated page is also fine, too,
I was thinking the former would be the killer feature, though)". What that asks of the design, and
what it does not:

- **The match's state lives above the pages,** in a provider mounted in `AuthedLayout`
  (`apps/web/src/app/(chat)/layout.tsx`) beside the ones for dictation, speech and playback. It
  listens on the shared socket. A widget draws from it and stays on screen while the owner moves
  between conversations; a full page, if there is one, draws from the same provider.
- **Nothing on the server or in the contract assumes a page.** Chess events are keyed by match id,
  not by conversation, and a match and a chat turn already run independently on one socket. The
  optional `conversationId` on a match records where it was started and binds nothing.
- **Rehydrate is asked per owner, not per conversation,** unlike dictation's: "is a match live for
  me", so the widget appears wherever the owner is.
- **The widget is picture-in-picture.** Andrew: "like a video that is outside of its player and
  can be moved around the ui". It floats, can be dragged, follows the owner into another
  conversation or a new chat, and leaves only with the socket (the login pages). Its expanded view
  can follow the lightbox: `@modal/(.)chess/[matchId]` over `chess/[matchId]`, as
  `@modal/(.)attachment/[id]` sits over `attachment/[id]`.
- **Dragging: `@dnd-kit/react`, probably.** Andrew: "we will probably want to use this
  https://www.npmjs.com/package/@dnd-kit/react -- I've used it before for an enterprise product I
  shipped". Not installed in the monorepo when this was written, and his to add. Its drop targets
  suit docking the board into a slot in the thread, which plain free dragging does not model.
- **A reference build exists** (2026-12-30): `/Users/andrew/dev/examples/chess-widget`, made with
  v0. Andrew: "it's not what we should port over verbatim but it does look super polished". It has
  the layout provider, the draggable window with corner and dock targets, the board, the expanded
  view and the scoresheet, and plays locally on a rules worker with made-up model moves. For the
  port: the socket and the server's rows replace its local adapter and its saved matches; class
  names go inline in the components, none in `globals.css`; the seats use a chess copy of the
  web app's model selector, with chat's left untouched (decided 2026-12-30, `chess-client.md` §12); pieces come from `@d0paminedriven/icons`. It shows nothing of what a model is
  doing during a turn and has no evaluation, both of which the server sends.
- **The board keeps the example's colours** (Andrew, 2026-12-30: "I actually like them a lot, we
  should keep that part"): ivory `#eae7db` and slate `#778fa9` squares, amber `#ffbe42` for the
  last move, `#e78a67` for a king in check, `#387afa` for a selected square. They go in as theme
  tokens with a `chess` prefix (he added them to the web app's `globals.css` that day as
  `chess-light`, `chess-dark`, `chess-last-move`, `chess-check` and `chess-selected`, in oklch);
  everything around the board uses the web app's own tokens.
- **Match state lives in a store, not a context value** (agreed 2026-12-30: "the store (state) is
  the right way to go"). A provider in `AuthedLayout` survives navigation and does not re-render
  the pages below it, but a component that reads a context re-runs whenever its value changes, and
  chunks arrive on every reasoning delta. The model is `ChatStore` in
  `apps/web/src/state/chat/store.ts`: React-free, with split-snapshot surfaces, each its own
  listener set, so a write notifies only what it touched. For chess: the match row, the board
  snapshot, the settled turns, the turn in flight (the only surface that changes per chunk), the
  evaluations, and the pause state.
- **Open:** how many matches an owner may have live at once. One keeps the widget and the
  rehydrate simple.
- **Worth knowing:** a seat and a chat reply on the same provider share the owner's key and its
  rate limits.

The web client is planned in full, with a snippet for each part, in
[chess-client.md](./chess-client.md): the store and its surfaces, the selector hooks, the provider,
the toasts, placement, the window, the board, the transcript, the evaluation, match setup, the
routes and the styling.

The text below describes the earlier idea, a route of its own.

Its own route. Two seat pickers from the model registry, across every provider, each with
an effort control shown only when the model has one. A start number for the Chess960 position.
Start and Stop.

The board is drawn from `snapshot.live.fen`. The last move's squares come from
`snapshot.live.lastMove`. Looking back at ply `n` uses `snapshot.moves[n - 1].fen`, and
`snapshot.startFen` at 0. Each side's thinking is drawn from the chunk frames with the existing
thinking UI, one group per attempt, and marked with the outcome from the settled frame.

## 9. The engine

Stockfish runs on the server. Andrew, 2026-12-24: "I think the server is a good idea. I think not
having two stockfish instances running concurrently in the browser could be beneficial." The
reference is his own app, `portfolio-2025/apps/chess-v2` (nextchessbot.com), where two Stockfish
sessions run in the browser as single-threaded WASM workers. Here the page runs none: it draws
what the server sends.

What the server's engine does:

| Job | When | Recorded as |
| --- | --- | --- |
| Score every position | Each time a move is accepted, and for the start | `ChessPositionAnalysis`, purpose EVALUATION |
| Answer a hint | A user turns hints on, or a model calls the hint tool | The same position's analysis; the turn's `hint*` columns |
| Play a seat | An ENGINE player's turn | `ChessEngineSearch` on that attempt |

Carried over from the reference app:

- **The UCI session:** `uci`, `UCI_Chess960 true`, `Skill Level`, `position`, `go`, the last full
  `info` line, `bestmove`. One search at a time, with a stop before the next position.
- **Positions are sent as the start FEN plus the moves,** which keeps castling rights and
  repetitions exact.
- **Analysis is depth-limited** (depth 12 there). A depth limit gives the same answer on any
  machine, so everything recorded uses one. A time limit does not, and is kept for nothing that is
  measured.
- **A hint is the position's evaluation,** not a second search: its best move and line.
- **Scores are stored from White's side,** as the schema says. The reference flips the engine's
  side-to-move score once, on the way in.

What changes from the reference:

- Its `Engine` class is written against the browser's `Worker`. On the server the engine is a
  child process, which is how the `stockfish` package documents Node use: the same UCI lines, over
  stdin and stdout in place of `postMessage` and `onmessage`. The queueing and the `info` parsing
  carry over unchanged. A separate process means a search never sits on the server's event loop,
  and the WASM build needs nothing installed in the image.

  ```ts
  const engine = spawn(process.execPath, [findEngine("single")], { stdio: "pipe" });
  const lines = createInterface({ input: engine.stdout });
  lines.on("line", line => { /* uciok, readyok, info ..., bestmove ... */ });
  engine.stdin.write("uci\n");
  ```

  Checked on 2026-12-24 with the reference app's own package (stockfish 19.0.2, single build) under
  Node 26: ready in about 240 ms, then Chess960 start 3 plus two moves searched to depth 12 in 44 ms
  on the development machine. The engine writes a castle as the king's square then the rook's
  (`f1g1`), which is ChessDown's form, so an engine move goes to `game.play()` as it is.
- The evaluation reaches the page as a frame of its own, sent when the engine reports on a
  position. The contract does not have that event yet.

### Hints as a capability

A hint is a tool. A model has it only when its player row grants it, and a player without it is
never shown the tool. Whether models reach for it, when, and after how much reasoning are read
from what is already stored:

| Question | Read from |
| --- | --- |
| Was it used, and how often | Turns with `hintUsedAt`, by player, model and provider |
| Only when losing | The turn's `ply` joined to that position's EVALUATION row |
| After how long | `hintElapsedMs`, and the thinking blocks ordered before the call |
| Was it followed | `uci` against `hintUci` |

How the tool is worded will move these numbers, so the wording in force has to be recorded with
the match for results to be comparable.

### History

Past positions can be looked at and never changed. Stepping back is page state only, drawn from
the snapshot's moves. There are no takebacks in the first version. The schema allows one later,
because a turn's `ordinal` and `ply` are separate, and requires nothing until then.

## 10. Open

- **Tool calls as rows.** Andrew's day-job tables in `reference/` (`ToolBlock`, `ToolHit`,
  `MessageCitation`) model a call and its result as one row with typed columns, and the sources a
  tool returned as hits. Proposed here: one shared set for chat and chess, a single `TOOL_USE`
  block type in place of FUNCTION_CALLED and FUNCTION_OUTPUT, a lane on each hit and a MESSAGE
  source kind. Not decided.
- **Chess's own tools.** Defined, deterministic and modelled in the database: a line explorer over
  ChessDown's `line()` and a position inspector over `inspect()` are the candidates. The explored
  line would be the stored result. Not decided.
- **Capabilities as a list.** Whether a player's tools are one `::`-joined column in place of
  `hintsAllowed`. Not decided.
- **A hint limit and a wording version.** An integer for scarce hints, and a label for the prompt
  and tool set in force. Neither is in the schema.
- **Watching a match again after a reload.** A resume rebuilds and continues a paused match. A
  page that reloads while a match is IN_PROGRESS still has no way to rejoin its frames or replay the
  attempts so far; that needs one more client event and a read of the tables.
- **A pending pause is only known to the tab that asked.** Between the ack and the PAUSED state
  frame the match is still IN_PROGRESS. If that should be visible elsewhere, the state frame needs an
  optional field for it.
- **Whether a state frame should name the attempt about to start** (turn id, attempt, ply), so the
  page can show whose clock is running before the first chunk.
- **The first live run.** Through the page on dev, or through a CLI command; a bare script cannot
  sign in the way a client does.
- **The Linux image.** ChessDown is installed there by the last deploy but has not been imported
  or asked to play a move there.
- **Keys on the match row,** as noted in §1.
