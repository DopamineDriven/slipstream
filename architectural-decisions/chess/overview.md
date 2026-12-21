# Live Chess960 matches in a Slipstream conversation

**Proposed · 2026-12-21 · Planned after Omni video generation**

This is a design for implementation. The reference points are Slipstream `6029fe5d` on
`attachment-blocks` and the working tree on December 21. Recheck the composer, provider routes
and event registrations after the [Omni work](../video-gen-assessment/overview.md) lands.
The proposal makes no changes to the video pipeline.

[User experience](#1-what-the-user-should-be-able-to-do) ·
[Turn handoff](#4-how-one-move-reaches-the-opponent) ·
[Tool definition](#5-the-player-contract) ·
[Persistence](#6-persistence-limits-and-interruptions) ·
[WebSocket events](#7-websocket-contract-and-reconnects) ·
[Build order](#9-implementation-order-and-exit-criteria) ·
[Open decisions](#10-decisions-to-confirm-before-rollout)

## 1. What the user should be able to do

Andrew opens an existing thread that has seen forty models across several providers. He picks
one OpenAI model for White, one Anthropic model for Black, position **#3**, and presses **Start**.
A board appears in that conversation. White castles on move one. Black starts thinking as soon
as the server accepts the castle. While Black is thinking, Andrew asks Gemini how castling worked.
Gemini can answer in the ordinary chat stream while the board keeps updating.

Switching the composer to another model leaves both players in their seats. The other models receive
requests only when addressed. The same controls let Andrew put Stockfish in either seat. He can
pause the game, reconnect from another tab, review an earlier position, return to live play and
download the PGN.

**The server starts the opponent's next inference request.** Between calls, a model has no
listener waiting for a WebSocket message. When the server commits a move, it checks whether the
game has ended. If play continues, the opponent can act immediately, even if the browser has
yet to receive the move.

### Proposed first release

- Support two selected models or one selected model against Stockfish. Start with OpenAI and
  Anthropic, then add providers through the same player interface. Support two models from one
  provider and even the same model in both seats.
- Start from an existing, owned conversation. Show all eligible participants previously seen in
  the thread first, then the owner's other eligible models. Offer shuffle or an ID from 0 to 959.
- Keep one live match per conversation initially. Retain every finished match under its own ID.
  The UI shows one inline board per match, with attributed moves, status, clocks for elapsed
  inference time, optional public commentary, history and an optional spectator evaluation.
- Leave ordinary chat usable throughout. Give the players isolated game context by default.
  Coaching, human players, automatic third-model commentary and tournaments can follow.

These are proposed product defaults. Section 10 lists the choices worth settling before rollout.

## 2. What we can reuse

The original `apps/chess-v2` client depended on remote engine analysis. The move to local
Stockfish separated opponent strength from hints and evaluation. ChessDown then supplied Chess960
rules and history through a Rust core, with native Node and browser worker bindings. That work
gives Slipstream an existing rules engine, a tested Stockfish protocol and a board to adapt.

| Responsibility | Owner | Boundary |
| --- | --- | --- |
| Legal positions, castling, SAN, checkmate, automatic draws, PGN | Native `@d0paminedriven/chessdown` in `apps/ws-server` | One authoritative game per match, recoverable from the move log |
| Choosing a move | A model adapter or a Stockfish process | Receives a position and returns one UCI proposal |
| Ordering, spending, cancellation and recovery | `ChessMatchCoordinator` and PostgreSQL | Only the coordinator may commit a move |
| Spectator scores | A separate Stockfish search | Asynchronous, keyed by match and position, hidden from players |
| Live presentation | Existing authenticated WebSocket and a chess store in `apps/web` | Render the server position, maintain an independent review cursor |
| Optional local exploration | `@d0paminedriven/chessdown-wasm/worker` | A disposable analysis board in the browser, with no authority over the match |

A spectator needs only the FEN, move metadata and piece artwork. The current React board already
derives its pieces from FEN. Extract that rendering surface from its game context. The browser
can show a whole match without downloading a rules worker or Stockfish.

### Why the match needs its own events

| Current behavior | Implication |
| --- | --- |
| [`handleAIChat`](../../apps/ws-server/src/resolver/chat.ts) persists a user request, resolves credentials, obtains stream state and dispatches a provider. | Replaying that handler for every ply would manufacture user prompts and trigger normal chat bookkeeping. |
| [Redis stream state](../../packages/redis-service/src/pubsub/enhanced-client.ts) uses `stream:state:${conversationId}`. The [web registry](../../apps/web/src/state/chat/store-registry.ts) routes chat frames to one [assistant draft](../../apps/web/src/state/chat/store-types.ts) per conversation. | Simultaneous chess and chat chunks would compete for the same draft and resume state. |
| [Chat response persistence](../../apps/ws-server/src/prisma/chat-response.ts) reads the two newest messages by ordinal. [Client reconciliation](../../apps/web/src/state/chat/message-workup.ts) treats them as the assistant reply and the user request. | Inserting an autonomous assistant row between a real question and its answer can pair the answer with the wrong message. |
| [`WSServer.broadcastRaw`](../../apps/ws-server/src/ws-server/index.ts) sends to every open client. | Private matches need explicit authorization and delivery to subscribed sockets. A conversation ID in a payload provides no access control. |

Use the existing connection and provider clients. Give matches their own persistence, events and
rendering state. Keep the HMEM summarizer arms dedicated to incremental conversation memory.
OpenAI's chat, image and image-generation paths keep their existing responsibilities.

## 3. Starting a match and keeping it in the thread

Add a **Chess960** action to the conversation composer. It opens a setup panel with White, Black,
position, limits and spectator options. Changing either seat changes only this panel. The start
request identifies both players explicitly, even if the composer currently targets one of them.

Use the [existing provider and model map](../../packages/types/src/models.ts) in the proposed
`packages/types/src/contract/chess-events.ts` contract.

```ts
import type { ModelMap, Provider } from "@/models.ts";

export type ChessSeat =
  | {
      [P in Provider]: {
        kind: "model";
        provider: P;
        model: ModelMap[P];
      };
    }[Provider]
  | { kind: "stockfish"; skill: 1 | 6 | 12 };

export interface ChessMatchStart {
  type: "chess_match_start";
  conversationId: string;
  requestId: string;
  white: ChessSeat;
  black: ChessSeat;
  startId: number;
  maxPlies: number;
  commentary: boolean;
  evaluation: boolean;
}
```

For shuffle, choose an ID before sending and show the resulting setup. Retrying a start uses the
same `requestId` and payload. The server returns the existing match on a duplicate and rejects
reuse with different settings. Verify the conversation belongs to the authenticated user, validate
the seat pairing, check each model against its provider and supported tool capabilities, and check
credentials and quotas. Reject out-of-policy limits before creating work. Authorize a duplicate
request before returning its existing match, too.

**Anchor the board to an existing message.** On a composer start, record the latest committed
message ID at creation. A future chat tool that proposes a match can anchor it to the initiating
message after user confirmation. Store the anchor on the match. The [chat feed](../../apps/web/src/ui/chat/chat-feed/index.tsx)
renders a sibling card after that message, keyed by `matchId`. This preserves message ordinals,
optimistic user-message reconciliation and HMEM's transcript boundaries.

If the anchor is outside the loaded history page, show a compact **Live match** control that opens
the same board. Loading the anchor later must not start a second subscription or duplicate the
game. A new thread can enable Start once its first message has persisted. A client-minted
conversation ID alone does not prove a conversation exists.

## 4. How one move reaches the opponent

```mermaid
sequenceDiagram
    actor User as Conversation owner
    participant Web as Chat and board
    participant Match as Match coordinator
    participant DB as PostgreSQL
    participant White as OpenAI
    participant Black as Anthropic
    User->>Web: Select seats and start position 3
    Web->>Match: chess_match_start
    Match->>DB: Create match with White ready
    Match-->>Web: chess_match_started
    Match->>DB: Claim White turn at revision 0
    Match->>White: Position and legal moves
    White-->>Match: chess_play_move f1g1
    Match->>Match: ChessDown accepts O-O
    Match->>DB: Commit ply 1 and make Black ready atomically
    par Spectator delivery
        Match-->>Web: chess_move_committed at revision 1
    and Opponent dispatch
        Match->>DB: Claim Black turn at revision 1
        Match->>Black: White played O-O, choose a move
    end
    User->>Web: Ask Gemini about the castle
    Note over Web,Match: Ordinary chat streams independently
    Black-->>Match: chess_play_move g7g6
    Match->>Match: ChessDown accepts g6
    Match->>DB: Commit ply 2 and make White ready atomically
    Match-->>Web: chess_move_committed at revision 2
```

### Identifying the game, position and attempt

- `conversationId` locates the thread. `matchId` identifies the game inside it. Replaying the same
  start creates a new match, so a late reply from game one cannot enter game two.
- `revision` identifies the committed board. With append-only play it advances once per accepted
  ply. Browsing history does not change it.
- `turnId` identifies one attempt to produce a move. A retry or resume gets a new ID even when the
  board is unchanged. This is why checking the board revision alone is insufficient.

Maintain a separate monotonically increasing `version` for durable match state changes, including
pause and resume at the same board revision. Clients use it to order state frames. The server
derives the player from `snapshot.live.turn` and the saved seats on every attempt.

### The commit rule

1. A runner atomically claims a ready match, assigns a fresh `turnId` and deadline, and reserves
   the attempt's budget. Only the successful claimant calls the provider. Release database locks
   before inference.
2. Build the turn from the committed position. Send a thinking event and call the selected
   provider or engine with an abort signal. No browser acknowledgement is needed.
3. Check that the attempt is still current. Validate the proposed move with native ChessDown.
   The native API is `game.play(uci)`. The browser worker's extra expected-snapshot argument
   does not exist here. The coordinator owns the stale-result check.
4. In one transaction, condition the update on the match being in flight with the same
   `turnId` and `revision`. Insert the move, settle the attempt, advance the position and version,
   clear the claim and mark the match ready for the other side or finished. A failed condition
   commits no move. A unique `(matchId, ply)` constraint is the second line of defense.
5. Publish only after commit. Wake the runner if another turn is ready. If validation mutated an
   in-memory game and the transaction lost a race or rolled back, discard that instance and replay
   the committed log before using it again.

The ready state is durable work. A startup scan and a periodic scan can recover a committed move
whose wake-up was lost. A single process can run this loop initially. Multiple instances use the
same conditional claims. Redis Pub/Sub may wake runners and distribute updates, while PostgreSQL
holds the work that must survive a restart.

## 5. The player contract

A player receives the current position, public game history, its own seat configuration and a
deadline. It returns one move proposal or a typed failure. Give each model its own context even
when the provider and model ID are identical. Provide the start ID, current FEN, side to move,
check state, last move, SAN history, repetition count, halfmove clock and legal UCI/SAN pairs.
An ASCII board is a useful experiment. Avoid sending every legal move's resulting FEN.

A typical Black request in the example contains the following information.

```text
You are Black in Chess960 position 3. Play to win.
White played O-O (f1g1). It is your turn.
FEN  bqnnrkrb/pppppppp/8/8/8/8/PPPPPPPP/BQNNRRKB b ge - 1 1
History  1. O-O
Select exactly one move with chess_play_move.
```

### One action that can change the board

Define the tool once beside the existing methods in
[`ModelToolDefsService`](../../apps/ws-server/src/models/tool-defs.ts). The example shows the
OpenAI Responses shape. The shared definition can supply the name, description and parameters
to other adapters. Only build it for an ongoing position with legal moves.

```ts
public chessMoveToolOpenAI(snapshot: GameSnapshot) {
  return {
    type: "function",
    name: "chess_play_move",
    description:
      "Choose one legal UCI move. For castling, move the king onto its rook. " +
      "Include the promotion suffix when promoting a pawn.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        uci: {
          type: "string",
          enum: snapshot.live.legalMoves.map(move => move.uci)
        }
      },
      required: ["uci"],
      additionalProperties: false
    }
  } as const satisfies OpenAI.Responses.FunctionTool;
}
```

Import `GameSnapshot` as a type from `@d0paminedriven/chessdown`. The coordinator binds identity, color and expected
revision to the request. The model only supplies `{"uci":"f1g1"}`. A dynamic enum helps with
legal selection. Always validate the decoded input and call ChessDown, including on providers
that enforce a schema. For providers with limited schema support, send the legal list in context
and apply the same server checks.

Reuse [provider resolution](../../apps/ws-server/src/providers/index.ts) and the provider's normal
credential and usage infrastructure. Add a focused `chooseChessMove` operation per supported
provider. OpenAI can force the named function and disable parallel calls. Anthropic can receive
the same parameters as `input_schema`. Normalize provider outputs at the adapter boundary.
Reject malformed, multiple, missing or unexpected calls. An accepted move ends the request.
The opponent receives a fresh request in its own provider's format. Provider tool-call IDs,
reasoning blocks and credentials never cross seats.

For a competitive game, advertise only the move tool. Keep engine scores, chat advice, memory
search, web access and unrelated tools out of player requests. If commentary is enabled, allow
one brief public remark alongside the proposal, validate its length and display it only with an
accepted move. Keep the move schema stable by collecting that remark from a separate public text
field where supported. Never render private reasoning as commentary.

An optional future `chess_explore_line` tool could call `game.line(moves)` to describe a
hypothetical variation without changing the game or returning a Stockfish evaluation. Limit line
length and tool rounds. Enable it symmetrically and record its use so matches remain comparable.

### Stockfish uses the same turn contract

Run a persistent UCI process behind a bounded pool. The Node entry point from the existing
Stockfish 19 package or a deployed native binary can supply the process. Keep a game on one
session while it is using the engine. Reset before assigning a session to another game.

```text
uci
< wait for uciok >
setoption name UCI_Chess960 value true
setoption name UCI_LimitStrength value false
setoption name Skill Level value 12
ucinewgame
isready
< wait for readyok >
position fen bqnnrkrb/pppppppp/8/8/8/8/PPPPPPPP/BQNNRKRB w GEge - 0 1 moves f1g1
go movetime 750
```

Use the starting FEN and complete UCI history to preserve repetition information. Omit
`moves` at ply zero. Route `bestmove` through the same commit rule. On cancellation send
`stop` and drain the old `bestmove` before another search, or replace a wedged process.

Start with the portfolio presets of 1, 6 and 12. A separate spectator search can use skill 20
and depth 12. Convert scores from side-to-move to White's perspective, preserve mate scores,
and attach them to the searched revision. Late scores can fill a chart point. They cannot
replace the current score, block the next move or enter a player's context. Under load, shed
analysis before delaying play.

## 6. Persistence, limits and interruptions

Use a separate Prisma schema file under [`packages/db/prisma/schema`](../../packages/db/prisma/schema/).
Record every inference attempt, including calls that incurred a charge without producing a move.

| Record | Durable information | Key constraint |
| --- | --- | --- |
| `ChessMatch` | Conversation, anchor, start request ID, pinned seats and options, start ID/FEN, state, version, revision, current FEN, active attempt/deadline, limits, outcome and timestamps | Unique `(conversationId, requestId)`. Enforce one unfinished match per thread transactionally if that default is adopted. |
| `ChessMove` | Match, ply, accepted attempt, side, UCI, SAN, resulting FEN, special-move details, public remark, optional evaluation and timestamp | Unique `(matchId, ply)` and unique accepted `turnId` |
| `ChessTurnAttempt` | Turn ID, match, expected revision, seat, provider/model or engine settings, start/deadline, outcome, provider request ID, usage and reserved budget | Unique `turnId`. Several attempts may target the same revision. |

Keep raw prompts, API keys and private reasoning out of these records. Tie match deletion and
access to the parent conversation. If the anchor message is deleted, clear its reference and keep
the match accessible from the conversation’s match list.

Rebuild with `ChessDown.start(startId)` and replay committed UCIs in ply order. Check the start
FEN, final FEN, status and revision against persisted state. Quarantine a mismatch for inspection.
Loading only the latest FEN loses repetition history. Generate PGN from the reconstructed game
with player names and the recorded result. Keep ChessDown’s board status separate from the
match outcome. A claimed draw can end a match while ChessDown still reports an ongoing position.

| State | Meaning | Next transition |
| --- | --- | --- |
| Ready | A side is owed a turn | Claim it, pause or cancel |
| In flight | Exactly one attempt may commit | Commit, retry within limits, pause or cancel |
| Paused | Position retained, no active claim | Explicit resume with a new attempt, or cancel |
| Finished | Chess result or agreed match limit recorded | Review, PGN or replay as a new match |
| Cancelled | Owner stopped play | Review or replay as a new match |

**Failure policy.** Invalidate the active claim before aborting a paused or cancelled call.
A late response can settle usage but cannot change the board. Allow a bounded retry for a
definitively invalid proposal. Pause on exhausted retries, missing credentials, a provider
outage or an expired attempt whose billing outcome is uncertain. On restart, recover ready work
and reconcile expired claims. A crashed runner may have already paid for an inference call.
Guarantee at most one committed move per ply and account for every attempted call.

**Cost policy.** Resolve keys for the owner and each seat through the existing
[`handleApiKeyLookup`](../../apps/ws-server/src/prisma/user-meta.ts) path. Recheck eligibility
when claiming work. Pause the match if a key is missing or revoked. Disable automatic fallback
to a shared key. Show the maximum plies, per-turn deadline, output allowance and total match allowance
before Start. Enforce those bounds server-side, including retries and both seats. A ply is one
side's move. Reserve capacity before calling a model and reconcile reported usage afterward.

**Game endings.** ChessDown adjudicates checkmate, stalemate, insufficient material, fivefold
repetition and the 75-move rule. Threefold repetition and the 50-move threshold are claimable.
The proposed first release discloses and automatically applies a draw claim for either side when
`live.repetitions >= 3` or `live.halfmoveClock >= 100` and the board remains ongoing. Record the
claim separately. A ply cap, cancellation or budget stop should never be misreported as checkmate.
Finish at the ply cap and pause on budget exhaustion. Use `*` in PGN for an unfinished game and
the actual result for a win or draw.

## 7. WebSocket contract and reconnects

Add `chess-events.ts` to [the shared contract](../../packages/types/src/contract/index.ts) and
re-export it from [`@slipstream/types`](../../packages/types/src/index.ts). Update the event
allowlists in [server dispatch](../../apps/ws-server/src/resolver/dispatch.ts) and the
[web client](../../apps/web/src/utils/chat-ws-client.ts), plus their handler registrations.
Check payloads at runtime and reject client attempts to submit server-only frames.

| Direction | Proposed events | Purpose |
| --- | --- | --- |
| Browser → server | `chess_match_start`, `chess_match_pause`, `chess_match_resume`, `chess_match_cancel` | Owner controls. Include a request ID and, after start, match ID and expected version. |
| Browser → server | `chess_match_hydrate`, `chess_match_leave` | Subscribe and discover matches by conversation, refresh a known match or detach this socket. |
| Server → browser | `chess_match_started`, `chess_match_hydrated` | Supply seats, anchor, options, current position, version, status and ordered history. |
| Server → browser | `chess_turn_started`, `chess_move_committed`, `chess_turn_failed` | Identify the thinking seat, deliver an accepted move or explain a retry or pause. |
| Server → browser | `chess_match_paused`, `chess_match_resumed`, `chess_match_cancelled`, `chess_match_finished`, `chess_match_error` | Reconcile controls, outcomes and rejected requests. |
| Server → browser | `chess_evaluation` | Add an optional score for a specific revision. |
| Server internal | `chess:turn_requested` | Wake the runner for a ready match. Clients have no authority to schedule turns. |

For each durable transition, send `conversationId`, `matchId`, `version`, `revision` and the
resulting state. Include `turnId` when applicable. A move carries its side, UCI, SAN, resulting
FEN, special-move metadata and elapsed time. A terminal move includes the outcome in that same
frame. A finish notification for the same version is informational. Errors before a match exists
correlate by `requestId`. Evaluation frames are independent of the state version.

- Authorize against the conversation owner on start, control and hydration. Forward changes only
  to authorized sockets subscribed to that conversation. Unsubscribe on navigation or close.
  For multiple server instances, scope Redis notifications by match and filter again on delivery.
- Keep one web store per `(conversationId, matchId)`. Subscribe through a sibling listener on
  the existing socket. Ignore duplicate or older versions. On a gap or reconnect, hydrate the
  committed snapshot and buffer newer frames until it arrives. Recheck on focus or a stalled
  turn so even a missed final frame can be recovered.
- Keep `reviewPly` local. Increment the live move count while a viewer is reviewing and offer
  **Go live**. A second tab can inspect independently. Neither tab drives the opponent's turn.
- Proposed disconnect policy for the first release is to pause after a short grace period with
  no connected owner watching the match. Track presence across tabs and instances. A connection
  resuming after that pause must explicitly restart spending.

## 8. What the other models can see

A conversation can host a game without sending every move to every participant. Use three
explicit context policies.

| Audience | Context |
| --- | --- |
| Active player | A compact game request from section 5. Only this seat can submit a move for the claimed turn. |
| Model addressed in normal chat | When the user references a match, provide a read-only position pinned to a specific revision. Attribute the players with the existing [`[provider/model]` convention](../../apps/ws-server/src/models/workup.ts). |
| Human spectator | The live card, move history, optional public remarks and evaluation. Earlier positions remain selectable while the game runs. |

For the Gemini question in section 1, attach the selected `matchId` and `ply` to the normal
user request. Resolve them server-side after checking ownership. Include the position before
and after the castle and the move's `kind`. Gemini can explain the king and rook swapping squares,
even if play has advanced to move ten by the time its answer arrives.

Later, expose read-only `chess_get_match` and `chess_get_position` through the normal conversational
tool definitions, provider adapters and [tool catalog](../../apps/ws-server/src/tool-catalog/index.ts).
Keep `chess_play_move` exclusive to claimed game turns. A chat request to start a paid match can
open a prefilled setup for explicit user selection. Automatic spectator commentary would require
its own opt-in, trigger frequency and allowance.

HMEM continues indexing ordinary conversation messages. If a later release adds a durable match
recap to the transcript, let the normal indexing path ingest that public recap once. Retrieve
exact board history from the match records. No HMEM summarizer schedules a player, receives the
turn tool or owns a match.

## 9. Implementation order and exit criteria

Start after Omni lands. Each step has a result that can be checked in isolation.

| Step | Work | Evidence to proceed |
| --- | --- | --- |
| 1. Prove the rules boundary | Add the native package to the server, wrap ChessDown and implement a scripted player in `apps/ws-server/src/chess/`. Check the [server bundle](../../apps/ws-server/tsdown.config.ts) and [pruned deployment image](../../Dockerfile) for the native binary and Stockfish assets. | The deployment runtime loads the intended binding and can replay the fixture below. No provider calls. |
| 2. Persist and schedule | Add match, move and attempt records. Implement start deduplication, atomic claims, commit, recovery, limits and cancellation. Inject dependencies in [server composition](../../apps/ws-server/src/index.ts). | Two runners racing on one turn commit one move. Killing a runner after commit still lets the opponent receive a turn. |
| 3. Put the board in chat | Add the events, authorized resolver, web store, setup panel and inline card. Use two scripted players before spending tokens. | Two tabs agree on the live game. A third model can answer an ordinary chat request while play continues. |
| 4. Connect real players | Add the Stockfish process adapter, then OpenAI and Anthropic adapters. Share the schema in [`tool-defs.ts`](../../apps/ws-server/src/models/tool-defs.ts). | A capped model versus Stockfish game and a capped cross-provider game both complete, with per-seat attribution and usage. |
| 5. Ship review and evaluation | Add history navigation, PGN, match-specific questions, optional independent scores and reconnect tests. | An earlier move remains inspectable through concurrent replies, reload and game completion. |

### Proposed file layout

```text
apps/ws-server/src/
  chess/
    coordinator.ts     claim, dispatch, settle, pause and recover turns
    match.ts           native ChessDown instance, replay and PGN
    player.ts          shared player request and result types
    stockfish.ts       UCI process lifecycle and search cancellation
    evaluation.ts      spectator scores and revision checks
  prisma/chess.ts      transactional match, move and attempt operations
  resolver/chess.ts    authenticated controls and socket subscriptions
  openai/chess.ts      OpenAI move selection
  anthropic/chess.ts   Anthropic move selection
packages/
  db/prisma/schema/chess.prisma
  types/src/contract/chess-events.ts
apps/web/src/
  state/chess/         match registry, live state and history cursor
  ui/chat/chess/       setup, board, controls and inline match card
```

### Reproducible first test

The native `0.1.0` binding was checked locally with this sequence. It also exercises an easy
Chess960 bug, treating a friendly rook as an illegal capture target.

| Revision | Input | ChessDown result | Next side |
| --- | --- | --- | --- |
| 0 | `ChessDown.start(3)` | King on f1, rook on g1, legal move `f1g1` | White |
| 1 | `game.play("f1g1")` | `O-O`, rook on f1 and king on g1 | Black |
| 2 | `game.play("g7g6")` | `g6`, PGN movetext `1. O-O g6 *` | White |

Use a scripted reply for the exact second move. A real Stockfish search may choose something
else. In the live-engine test assert that ChessDown accepts the reply. In the coordinator test,
resubmit White's first attempt after Black has been scheduled. It must produce no new move,
provider call or turn notification.

### Release checks

- **Rules.** Exercise all 960 starts, both castling wings, a stationary king or rook, promotion,
  en passant, checkmate, draw claims and automatic draws. Verify a replay preserves repetition
  counts and the PGN carries the correct Chess960 setup.
- **Isolation.** Run a match inside a long multi-provider conversation. Change the active model,
  send a normal prompt and inspect the chat draft, Redis resume state and message ordinals.
  Confirm that chess does not create fake user turns or trigger HMEM after each ply.
- **Race conditions.** Double-click Start, pause during inference, resume at the same revision,
  deliver the stale reply, cancel from another tab, drop a frame and reload. Exercise duplicate
  and out-of-order events and a crash between database commit and publication.
- **Access and cost.** Try another user's match ID, a forged move frame, a revoked key, an
  unavailable model, repeated invalid tool calls and budget exhaustion. Verify rejection happens
  before unauthorized inference or delivery. Check that the allowance covers retries.
- **Presentation.** Verify desktop and mobile layouts, black orientation, history during live
  play, a late evaluation, a collapsed card and an anchor outside the loaded history window.

Log match, turn, revision, seat, provider/model, latency, outcome and usage through the structured
logger. Track time from commit to the next claim separately from provider latency. That distinction
makes a stalled handoff diagnosable without recording credentials or private model output.

## 10. Decisions to confirm before rollout

1. **Who pays and for how long?** Start with owner-configured keys and bounded matches. Choose
   the actual spending ceiling, ply cap, attempt timeout and disconnect grace period before
   enabling autonomous provider calls.
2. **How much chat reaches the players?** Default to isolated play. Offer public table talk or
   coaching as explicit modes if desired. Record the policy on each match for fair comparisons.
3. **What ends a match?** Confirm the automatic claim policy, whether an engine or provider
   timeout ever counts as a forfeit, and whether a reached ply cap permits a manual extension.
4. **What persists in the transcript?** Start with an anchored card and structured move history.
   Decide whether completed games should also produce a searchable public recap and whether
   shared conversation links may ever include a read-only board.

A future comparison mode could run paired games from the same start with colors exchanged,
recording model versions, settings, time, tokens and evaluation changes. Keep orchestration
chess-specific until a second use case demonstrates which turn-scheduling pieces are shared.

---

## Reference checkouts

- **ChessDown** · `dcb41f2` · `~/dev/rust/chessdown/crates/chessdown-node/index.d.ts`.
  Native signatures, game snapshots, legal moves, move rejection and board status.
- **Portfolio** · `aeffb94` · `~/dev/portfolio/portfolio-2025/apps/chess-v2/src/`.
  See `utils/board.ts`, `ui/chessboard/`, `utils/engine.ts`,
  `contexts/stockfish-analysis-context.tsx` and `__e2e__/stockfish.e2e.ts`.
- **Slipstream** · [event dispatch](../../apps/ws-server/src/resolver/dispatch.ts),
  [provider selection](../../apps/ws-server/src/resolver/chat.ts),
  [socket client](../../apps/web/src/utils/chat-ws-client.ts) and
  [Redis channel helpers](../../packages/redis-service/src/pubsub/channels.ts).
