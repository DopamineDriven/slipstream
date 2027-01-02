import type { ChessEngineService } from "@/chess-engine/index.ts";
import type {
  ChessToolUseRecord,
  ChessTurnBlockInput,
  ChessTurnRoundInput,
  CreateChessMatchRT
} from "@/prisma/chess.ts";
import type {
  CastlingByColor,
  ChessDown,
  Color,
  Role
} from "@d0paminedriven/chessdown-stocked";
import type { WebSocket } from "ws";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  ChessPositionAnalysisSingleton,
  ChessSeat,
  Include,
  ModelMap
} from "@slipstream/types";

export interface ChessSeatCapabilities {
  hint?: boolean;
  hintDepth?: number;
  hintMaxDepth?: number;
  exploreLine?: boolean;
}

export interface ChessToolCallParams {
  game: ChessDown;
  turnId: string;
  /** the place of the call's TOOL_USE block among the turn's blocks */
  ordinal: number;
  round?: number | null;
  startedAt?: Date;
  name: string;
  payload: string;
  toolCallId?: string | null;
  caller?: $Enums.ChessToolCaller;
  callerToolCallId?: string | null;
  containerId?: string | null;
  elapsedMs?: number;
  signal?: AbortSignal;
}

export interface ChessSubmissionCall {
  payload: string;
  /** the place of the call's TOOL_USE block among the turn's blocks */
  ordinal: number;
  round?: number | null;
  startedAt?: Date;
  toolCallId?: string | null;
  caller?: $Enums.ChessToolCaller;
  callerToolCallId?: string | null;
  containerId?: string | null;
  elapsedMs?: number;
}

/** a provider request that did not end normally */
export interface ChessRoundFailure {
  ending: Include<
    $Enums.ChessRoundEnding,
    "REFUSED" | "INTERRUPTED" | "CANCELLED" | "TIMED_OUT"
  >;
  reason?: string;
}

/** a match whose board the server holds, from its start until it ends */
export interface ChessLiveMatch {
  userId: string;
  game: ChessDown;
  match: CreateChessMatchRT;
  /** how deep each of the match's positions is searched for its evaluation */
  evaluationDepth: number;
  /** tries that failed at the position now on the board */
  failures: number;
  /** why the last one failed; the seat is told on its next try */
  retryReason?: string;
}

/** a turn in flight */
export interface ChessLiveTurn {
  controller: AbortController;
  startedAt: number;
  /** epoch ms of the claim, for a rehydrate while the turn runs */
  claimedAt: number;
  /** a pause asked for while the turn ran; it takes effect when the turn settles */
  pausing: boolean;
  /** a stop asked for while the turn ran; nothing the turn submits is played */
  stopping: boolean;
  /** what the mover had left when the turn was claimed. Absent = untimed */
  clockMs?: number;
  /** fires when that time is spent. Absent = untimed */
  deadline?: AbortSignal;
}

/** where a position's search stands: its row as first written or as finished, or why it has none */
export type ChessEvaluationStep =
  | { readonly ok: true; readonly row: ChessPositionAnalysisSingleton<true> }
  | {
      readonly ok: false;
      readonly reason: "cancelled" | "engine_gone" | "failed" | "no_position";
    };

/** what reading the clocks needs of a match, stored or live */
export interface ChessClockedMatch {
  players: { color: $Enums.ChessColor; clockMs: number | null }[];
}

/** the clocks as a seat is told them at the start of its turn */
export interface ChessTurnClock {
  baseMs: number;
  incrementMs: number;
  ownMs: number;
  opponentMs: number;
  /** moves this seat has made so far */
  movesMade: number;
  /** how long this seat's last move took. Absent on its first */
  lastMoveMs?: number;
}

export interface SettleTurnParams {
  userId: string;
  matchId: string;
  turnId: string;
  ply: number;
  /** false once the socket that asked for the turn has closed: the match pauses where it stands */
  ownerPresent: boolean;
  submissions: ChessSubmissionCall[];
  failure?: ChessRoundFailure;
  rounds: ChessTurnRoundInput[];
  blocks: ChessTurnBlockInput[];
  /** uses the provider's method recorded that are not chess tools, such as a program it ran */
  toolUses: ChessToolUseRecord[];
  depth?: number;
}

/** a turn the engine has settled: what its lane reports to the socket */
export type ChessSettledTurn = Extract<
  Awaited<ReturnType<ChessEngineService["settleTurn"]>>,
  { ok: true }
>;

export interface StartModelMatchParams {
  matchId: string;
  userId: string;
  conversationId?: string | null;
  white: ChessSeat<Lowercase<$Enums.Provider>>;
  black: ChessSeat<Lowercase<$Enums.Provider>>;
  whiteCapabilities?: ChessSeatCapabilities;
  blackCapabilities?: ChessSeatCapabilities;
  wordingVersion?: $Enums.ChessWordingVersion;
  startId: number;
  /** omitted = UNLIMITED */
  timeControl?: $Enums.ChessTimeControl;
  depth?: number;
  /** omitted = false */
  allowCodeExecution?: boolean;
  /** omitted = false */
  allowPTC?: boolean;
  signal?: AbortSignal;
}

export interface PlayMoveParams {
  game: ChessDown;
  match: CreateChessMatchRT;
  turnId: string;
  uci: string;
  elapsedMs?: number;
  activeMs?: number;
  depth?: number;
  signal?: AbortSignal;
}

export interface EndMatchParams {
  game: ChessDown;
  match: CreateChessMatchRT;
  turnId?: string;
}

/** what a provider's chess method is handed for one turn: the chess counterpart of a chat request's props */
export interface ChessTurnParams<P extends Lowercase<$Enums.Provider>> {
  chess: ChessEngineService;
  game: ChessDown;
  userId: string;
  matchId: string;
  turnId: string;
  ply: number;
  color: $Enums.ChessColor;
  /** the socket that asked for the turn; every frame of the turn goes to it */
  ws: WebSocket;
  /** where this run numbers its blocks from: the turn may already hold some */
  blockOffset: number;
  /** where this run numbers its requests from */
  roundOffset: number;
  model: ModelMap[P];
  effortOrReasoning: string | undefined;
  apiKey: string;
  system: string;
  turnText: string;
  hint: boolean;
  /** a match on a clock: the seat is offered chess_check_clock */
  timed: boolean;
  /** the match lets its seats run code in the provider's sandbox */
  allowCodeExecution: boolean;
  /** the match lets that code call tools */
  allowPTC: boolean;
  signal: AbortSignal;
}

export type TurnContextRT = {
  color: Color;
  /** White's material less Black's, in pawns */
  material: number;
  /** what each side has taken, in the order it took it */
  captured: { white: Role[]; black: Role[] };
  startFen: string;
  currentFen: string;
  history: {
    uci: string;
    san: string;
  }[];
  legalMoves: {
    uci: string;
    san: string;
  }[];
  repetitions: number;
  /** the move that gave this position; null at the start */
  lastMove: { uci: string; san: string } | null;
  castling: CastlingByColor;
  /** absent = untimed */
  clock?: ChessTurnClock;
};
export type OutcomeUnion =
  | "MOVE"
  | "MULTIPLE_ACTIONS"
  | "NO_ACTION"
  | "REJECTED"
  | "RESIGN"
  | Include<
      $Enums.ChessRoundEnding,
      "CANCELLED" | "INTERRUPTED" | "REFUSED" | "TIMED_OUT"
    >;
export type ChessErrorCode =
  | "GAME_OVER"
  | "ILLEGAL"
  | "MALFORMED"
  | "MULTIPLE_ACTIONS"
  | "TIMED_OUT"
  | undefined;
