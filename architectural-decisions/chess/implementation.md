# Chess POC: types

**2026-12-21 · claude-fable-5-2 · Nothing here is applied.**

The types for the smallest build that lets Andrew pick two models in the UI, start a Chess960
game and watch it from the tab that started it. Background is in [overview.md](./overview.md),
[overview-review.md](./overview-review.md), [overview-review-response.md](./overview-review-response.md)
and [overview-review-response-reply.md](./overview-review-response-reply.md).

**What was checked.** Section 1 was compiled against the real `@slipstream/types` in a throwaway
file, with sample values, then removed. Sections 2 to 4 are not compiled, because they import
`@d0paminedriven/chessdown`, which no package depends on yet.

**Defaults assumed, all still Andrew's to change:**

- A page of its own, not a card inside a conversation.
- Seats for OpenAI and Anthropic models.
- One combined tool, `chess_submit_action`, whose single field is a move or `"resign"`.
- No tables. A live game is held in memory.
- Keys resolved the way chat resolves them.

## 1. Wire contract

`packages/types/src/contract/chess-events.ts`. Six events. Two more than I listed in chat, because
of two standing rules for this contract: an ack has one field set on success and failure, and a
frame does one thing. So the start gets its own ack, and an attempt's outcome gets its own frame
in place of riding on the state.

| Direction | Event | When |
| --- | --- | --- |
| Client to server | `chess_match_start` | Start is pressed |
| Server to client | `chess_match_start_ack` | The server accepted or refused the start |
| Client to server | `chess_match_cancel` | Stop is pressed |
| Server to client | `chess_match_state` | At start, after every committed move, and at the end |
| Server to client | `chess_turn_chunk` | One reasoning or text block from the side that is thinking |
| Server to client | `chess_turn_settled` | One attempt ended, with or without a move |

```ts
import type { ChatChunkAndResMsgBlock } from "@/contract/message-blocks.ts";
import type { AllModelsUnion, Provider } from "@/models.ts";
import type { Include, Rm, UTR } from "@/utils.ts";

export type ChessColor = "white" | "black";

export type ChessSeatProvider = Include<Provider, "openai" | "anthropic">;

export type ChessEffort =
  "minimal" | "low" | "medium" | "high" | "xhigh" | "max";

export type ChessSeat = {
  provider: ChessSeatProvider;
  model: AllModelsUnion;
  effort: ChessEffort;
};

export type ChessMatchStatus = "PLAYING" | "FINISHED" | "STOPPED" | "PAUSED";

export type ChessResult = "1-0" | "0-1" | "1/2-1/2" | "*";

export type ChessTermination =
  | "CHECKMATE"
  | "STALEMATE"
  | "INSUFFICIENT_MATERIAL"
  | "FIVEFOLD_REPETITION"
  | "SEVENTY_FIVE_MOVES"
  | "THREEFOLD_CLAIM"
  | "FIFTY_MOVE_CLAIM"
  | "RESIGNATION";

export type ChessAttemptOutcome =
  | "MOVE"
  | "RESIGN"
  | "NO_CALL"
  | "MULTIPLE_CALLS"
  | "MALFORMED"
  | "ILLEGAL"
  | "REFUSED"
  | "INTERRUPTED"
  | "CANCELLED";

export type ChessUsage = {
  input?: number;
  output?: number;
  reasoning?: number;
  cached?: number;
  total?: number;
};

export type ChessMoveWire = {
  ply: number;
  color: ChessColor;
  uci: string;
  san: string;
  fen: string;
  turnId: string;
  elapsedMs: number;
};

export type ChessTurnBlock = Rm<
  ChatChunkAndResMsgBlock<"THINKING" | "ENCRYPTED_THINKING" | "TEXT">,
  "conversationId" | "inlineImageData"
>;

export type ChessMatchStart = {
  type: "chess_match_start";
  matchId: string;
  white: ChessSeat;
  black: ChessSeat;
  startId: number;
};

export type ChessMatchStartAck = {
  type: "chess_match_start_ack";
  matchId: string;
  ok: boolean;
  reason?: string;
};

export type ChessMatchCancel = {
  type: "chess_match_cancel";
  matchId: string;
};

export type ChessMatchState = {
  type: "chess_match_state";
  matchId: string;
  status: ChessMatchStatus;
  white: ChessSeat;
  black: ChessSeat;
  startId: number;
  startFen: string;
  ply: number;
  fen: string;
  turn: ChessColor;
  check: boolean;
  moves: ChessMoveWire[];
  result?: ChessResult;
  termination?: ChessTermination;
  pgn?: string;
};

export type ChessTurnChunk = {
  type: "chess_turn_chunk";
  matchId: string;
  turnId: string;
  ply: number;
  color: ChessColor;
  attempt: number;
  block: ChessTurnBlock;
};

export type ChessTurnSettled = {
  type: "chess_turn_settled";
  matchId: string;
  turnId: string;
  ply: number;
  color: ChessColor;
  attempt: number;
  outcome: ChessAttemptOutcome;
  reason?: string;
  elapsedMs: number;
  usage: ChessUsage;
};

export type ChessEventUnion =
  | ChessMatchCancel
  | ChessMatchStart
  | ChessMatchStartAck
  | ChessMatchState
  | ChessTurnChunk
  | ChessTurnSettled;

export type ChessEventRecord<T extends boolean = false> = UTR<
  ChessEventUnion,
  "type",
  T
>;
```

Notes on the choices, kept out of the file itself:

- **`ChessSeat` is flat.** Provider and model always arrive as a matched pair, so there is no
  mapped union tying one to the other. Stockfish would later add optional fields, not a second arm.
- **`ChessEffort` is the union of what both providers name.** Each seat narrows it on the server:
  Anthropic has no `minimal`, OpenAI has no `max`.
- **`ChessMatchState` carries every move, each with its FEN.** The client replaces its state with
  each frame, and stepping back through a game needs no rules engine in the browser.
- **`ChessTurnBlock` is the chat block shape** without the conversation id, so the existing
  thinking UI can draw it. `ordinal` is authoritative within one attempt, as it is in chat.
- **`ChessUsage` fields are optional** because a provider may not report one. A missing value
  stays unknown and nothing reads these to decide anything.
- **`elapsedMs` is not rounded.**
- **`PAUSED` has no reason on the state frame.** The reason is the last `chess_turn_settled`.
- **`attempt` is 0 for the first try** and 1 for the one corrective retry.

### Registering them

```ts
// packages/types/src/contract/index.ts
import type { ChessEventUnion } from "@/contract/chess-events.ts";

export type AnyEvent =
  // ...
  | ChessEventUnion;
```

```ts
// packages/types/src/index.ts
export type {
  ChessAttemptOutcome,
  ChessColor,
  ChessEffort,
  ChessEventRecord,
  ChessEventUnion,
  ChessMatchCancel,
  ChessMatchStart,
  ChessMatchStartAck,
  ChessMatchState,
  ChessMatchStatus,
  ChessMoveWire,
  ChessResult,
  ChessSeat,
  ChessSeatProvider,
  ChessTermination,
  ChessTurnBlock,
  ChessTurnChunk,
  ChessTurnSettled,
  ChessUsage
} from "@/contract/chess-events.ts";
```

`EventTypeMap` is derived from `AnyEvent`, so it gains the six keys on its own. That is also why
the web and CLI event lists both need the names: their dispatch maps are exhaustive.

## 2. Server types

`apps/ws-server/src/chess/types.ts`. Not compiled.

```ts
import type { ChessDown } from "@d0paminedriven/chessdown";
import type {
  ChessAttemptOutcome,
  ChessColor,
  ChessMatchStatus,
  ChessMoveWire,
  ChessSeat,
  ChessTurnBlock,
  ChessUsage
} from "@slipstream/types";
import type { WebSocket } from "ws";

export type ChessAction =
  | { readonly kind: "move"; readonly uci: string }
  | { readonly kind: "resign" };

export interface ChessTurnParams {
  ws: WebSocket;
  matchId: string;
  turnId: string;
  ply: number;
  color: ChessColor;
  attempt: number;
  seat: ChessSeat;
  apiKey: string;
  system: string;
  turnText: string;
  signal: AbortSignal;
}

export interface ChessTurnFacts {
  readonly elapsedMs: number;
  readonly usage: ChessUsage;
  readonly blocks: ChessTurnBlock[];
}

export type ChessTurnResult = ChessTurnFacts &
  (
    | { readonly outcome: "MOVE"; readonly uci: string }
    | { readonly outcome: "RESIGN" }
    | {
        readonly outcome: Exclude<ChessAttemptOutcome, "MOVE" | "RESIGN">;
        readonly reason: string;
      }
  );

export interface ChessMatchRecord {
  matchId: string;
  userId: string;
  white: ChessSeat;
  black: ChessSeat;
  startId: number;
  game: ChessDown;
  moves: ChessMoveWire[];
  status: ChessMatchStatus;
  controller: AbortController;
}
```

How they connect:

```ts
// apps/ws-server/src/chess/match.ts

// matchId -> the live game. In memory only: a restart drops them.
protected matchRegistry = new Map<string, ChessMatchRecord>();

// each seat service has one method with this shape, and returns the union above
public async chooseChessAction(params: ChessTurnParams) { /* ... */ }
```

`ChessTurnResult` is a discriminated union because it stays inside the server. It is flattened to
the uniform `chess_turn_settled` frame at the socket. The seat sends `chess_turn_chunk` frames on
`ws` itself as blocks close, the way the chat lanes send their own chunks, so there is no callback
passed in.

The tool input is parsed into `ChessAction` without throwing:

```ts
public parseChessAction(parsed: Record<string, unknown>) {
  if (typeof parsed.move !== "string" || parsed.move.length === 0) {
    return {
      ok: false,
      reason: `chess_submit_action input missing "move"`
    } as const;
  }
  if (parsed.move === "resign") {
    return { ok: true, action: { kind: "resign" } } as const;
  }
  return { ok: true, action: { kind: "move", uci: parsed.move } } as const;
}
```

Whether the move is legal is ChessDown's answer, not the parser's.

## 3. The tool

Beside the other definitions in `apps/ws-server/src/models/tool-defs.ts`. Not compiled.

```ts
public chessSubmitActionToolOpenAI() {
  return {
    type: "function",
    name: "chess_submit_action",
    description:
      "Submit your one action for this turn. Pass a legal move in UCI form exactly as listed " +
      "in the position (for a castle, the king's square then its rook's), or the word resign. " +
      "Call it once. A reply without this call leaves the board unchanged.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        move: {
          type: "string",
          description: "A legal UCI move from the list, such as f1g1 or e7e8q, or resign."
        }
      },
      required: ["move"],
      additionalProperties: false
    }
  } as const satisfies OpenAI.Responses.FunctionTool;
}
```

The Anthropic seat builds its form from this one, the way `termOriginTool()` does in
`anthropic/vector-store.ts`: same name, description and properties, under `input_schema`.
`strict: true` differs from the other definitions in the file on purpose; here a malformed call
costs a paid retry.

## 4. Web types

`apps/web/src/` for the page. Not compiled.

```ts
import type {
  AllModelsUnion,
  ChessSeatProvider,
  ChessTurnBlock,
  EventTypeMap
} from "@slipstream/types";

export type ChessSeatOption = {
  provider: ChessSeatProvider;
  model: AllModelsUnion;
  displayName: string;
};

export interface ChessTurnView {
  turnId: string;
  ply: number;
  color: EventTypeMap["chess_turn_chunk"]["color"];
  attempt: number;
  blocks: ChessTurnBlock[];
  settled: EventTypeMap["chess_turn_settled"] | undefined;
}

export interface ChessMatchView {
  startAck: EventTypeMap["chess_match_start_ack"] | undefined;
  state: EventTypeMap["chess_match_state"] | undefined;
  turns: ChessTurnView[];
  reviewPly: number | undefined;
}
```

- **`ChessSeatOption`** comes from the model registry, filtered to the two seat providers.
- **`state` is the last frame as it arrived.** The page draws the board from `state.fen`. When
  looking back at ply `n` it draws `state.moves[n - 1].fen`, or `state.startFen` at ply 0.
- **`turns` is built from the chunk and settled frames,** one entry per attempt. A chunk replaces
  the block with the same ordinal in its attempt, as `mergeBlock` does for chat.
- **`reviewPly` never leaves the browser.**

## 5. From ChessDown to the wire

| ChessDown gives | Wire field |
| --- | --- |
| `snapshot.live.ply`, `.fen`, `.turn`, `.check` | `ply`, `fen`, `turn`, `check` on the state |
| `snapshot.startFen` | `startFen` |
| A played `Described`: `uci`, `san`, `fen` | One `ChessMoveWire` |
| `status.type === "checkmate"`, with `winner` | `FINISHED`, `CHECKMATE`, `1-0` or `0-1` |
| `status.type === "draw"`, with `reason` | `FINISHED`, the matching termination, `1/2-1/2` |
| `live.repetitions >= 3` while ongoing | `FINISHED`, `THREEFOLD_CLAIM`, `1/2-1/2` |
| `live.halfmoveClock >= 100` while ongoing | `FINISHED`, `FIFTY_MOVE_CLAIM`, `1/2-1/2` |
| A resignation by the side to move | `FINISHED`, `RESIGNATION`, the win to the other side |
| Stop pressed | `STOPPED`, result `*` |
| The retry also failed | `PAUSED`, result `*` |
| `game.pgn(tags)` | `pgn` on the final state |

`ChessColor` is declared in the contract, not imported from ChessDown, so `@slipstream/types`
does not take on the native package. The two are the same pair of strings.

## 6. Open, and Andrew's to settle

- Whether the six events are the right six, in particular the separate ack and settled frames.
- Whether `ChessSeat` should carry the effort, or the server should pick one per model.
- The resolver needs one new member to reach the match service.
- The CLI needs no-op handlers for the six names.
- Which key resolution the POC uses.
