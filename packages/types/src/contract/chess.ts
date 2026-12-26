import type { ChatChunkAndResMsgBlock } from "@/contract/message-blocks.ts";
import type { ModelMap } from "@/models.ts";
import type { Rm } from "@/utils.ts";
import type {
  Color,
  GameSnapshot,
  Rejection,
  Status
} from "@d0paminedriven/chessdown";
import type { $Enums } from "@slipstream/db/node/generated/client";

export type ChessEffortOrReasoning = "high" | "xhigh" | "max";

export type ChessMatchStatus =
  "QUEUED" | "IN_PROGRESS" | "PAUSED" | "FINISHED" | "STOPPED";

export type ChessPausedReason = "USER_DRIVEN" | "SESSION_ENDED" | "ERROR";

export type ChessGameStatus =
  Status | { type: "resignation"; winner: Color } | { type: "stopped" };

export type ChessAttemptOutcome =
  | "MOVE"
  | "RESIGN"
  | "NO_CALL"
  | "MULTIPLE_CALLS"
  | "REJECTED"
  | "REFUSED"
  | "INTERRUPTED"
  | "CANCELLED";

export type ChessSeat<P extends Lowercase<$Enums.Provider>> = {
  provider: P;
  model: ModelMap[P];
  effortOrReasoning?: ChessEffortOrReasoning;
};

export type ChessUsage = {
  input?: number;
  output?: number;
  reasoning?: number;
  cached?: number;
  total?: number;
};

export type ChessTurnBlock = Rm<
  ChatChunkAndResMsgBlock<"THINKING" | "ENCRYPTED_THINKING" | "TEXT">,
  "conversationId" | "inlineImageData"
>;

export type ChessMatchRequest<
  T extends Lowercase<$Enums.Provider> = Lowercase<$Enums.Provider>,
  P extends Lowercase<$Enums.Provider> = Lowercase<$Enums.Provider>
> = {
  type: "chess_match_request";
  matchId: string;
  white: ChessSeat<T>;
  black: ChessSeat<P>;
  startId: number;
};

export type ChessMatchRequestAck = {
  type: "chess_match_request_ack";
  matchId: string;
  ok: boolean;
  reason?: string;
};

export type ChessMatchCancel = {
  type: "chess_match_cancel";
  matchId: string;
};

export type ChessMatchPause = {
  type: "chess_match_pause";
  matchId: string;
};

export type ChessMatchPauseAck = {
  type: "chess_match_pause_ack";
  matchId: string;
  ok: boolean;
  reason?: string;
};

export type ChessMatchResume = {
  type: "chess_match_resume";
  matchId: string;
};

export type ChessMatchResumeAck = {
  type: "chess_match_resume_ack";
  matchId: string;
  ok: boolean;
  reason?: string;
};

export type ChessMatchState<
  T extends Lowercase<$Enums.Provider> = Lowercase<$Enums.Provider>,
  P extends Lowercase<$Enums.Provider> = Lowercase<$Enums.Provider>
> = {
  type: "chess_match_state";
  matchId: string;
  status: ChessMatchStatus;
  pausedReason?: ChessPausedReason;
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

export type ChessTurnChunk = {
  type: "chess_turn_chunk";
  matchId: string;
  turnId: string;
  ply: number;
  color: Color;
  attempt: number;
  block: ChessTurnBlock;
};

export type ChessTurnSettled = {
  type: "chess_turn_settled";
  matchId: string;
  turnId: string;
  ply: number;
  color: Color;
  attempt: number;
  outcome: ChessAttemptOutcome;
  rejection?: Rejection;
  reason?: string;
  elapsedMs: number;
  usage: ChessUsage;
};
