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

export type ChessEffortOrReasoning =
  "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max" | `${boolean}`;

export type ChessSeatCapabilities = {
  hint?: boolean;
  /**
   * 1-20
   */
  hintDepth?: number;
  /**
   * 1-20
   */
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
  /** omitted = UNLIMITED */
  timeControl?: $Enums.ChessTimeControl;
  /** 1-20; omitted = 20 */
  evaluationDepth?: number;
  allowCodeExecution?: boolean;
  allowPTC?: boolean;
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
  /** epoch ms the turn in flight was claimed; omitted = none in flight */
  turnClaimedAt?: number;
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

/** ms left per side */
export type ChessClocks = {
  white: number;
  black: number;
};

/** S→C */
export type ChessTurnReady = {
  type: "chess_turn_ready";
  matchId: string;
  color: $Enums.ChessColor;
  ply: number;
  /** omitted = untimed */
  clocks?: ChessClocks;
};

/** C→S */
export type ChessTurnRequest = {
  type: "chess_turn_request";
  matchId: string;
  ply: number;
};

export type ChessServerToClientUnion =
  | ChessEvaluation
  | ChessMatchCanceled
  | ChessMatchError
  | ChessMatchFinished
  | ChessMatchInterrupted
  | ChessMatchPaused
  | ChessMatchPausePending
  | ChessMatchRehydrated
  | ChessMatchResumed
  | ChessMatchStarted
  | ChessTurnChunk
  | ChessTurnReady
  | ChessTurnResponse;

export type ChessServerToClientRecord<T extends boolean = false> = UTR<
  ChessServerToClientUnion,
  "type",
  T
>;

export type ChessServerToClientMap<
  T extends keyof ChessServerToClientRecord,
  V extends boolean = false
> = {
  [P in T]: ChessServerToClientRecord<V>[P];
}[T];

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
  | ChessTurnReady
  | ChessTurnRequest
  | ChessTurnResponse;

export type ChessEventRecord<T extends boolean = false> = UTR<
  ChessEventUnion,
  "type",
  T
>;
export type ChessEventMap<
  T extends keyof ChessEventRecord,
  V extends boolean = false
> = {
  [P in T]: ChessEventRecord<V>[P];
}[T];
