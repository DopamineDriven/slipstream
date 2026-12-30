import type {
  ChessAttemptFailure,
  ChessEngineService,
  ChessSubmissionCall
} from "@/chess-engine/index.ts";
import type {
  ChessTokenUsage,
  ChessTurnBlockInput,
  ChessTurnRoundInput
} from "@/prisma/chess.ts";
import type { ChessDown } from "@d0paminedriven/chessdown-stocked";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type { ChessEffortOrReasoning, ModelMap } from "@slipstream/types";

export interface ChessTurnParams<P extends Lowercase<$Enums.Provider>> {
  chess: ChessEngineService;
  game: ChessDown;
  userId: string;
  turnId: string;
  attemptId: string;
  model: ModelMap[P];
  effortOrReasoning: ChessEffortOrReasoning | undefined;
  apiKey: string;
  system: string;
  turnText: string;
  hint: boolean;
  signal: AbortSignal;
}

export interface ChessTurnProposal {
  submissions: ChessSubmissionCall[];
  failure: ChessAttemptFailure | undefined;
  rounds: ChessTurnRoundInput[];
  blocks: ChessTurnBlockInput[];
  usage: ChessTokenUsage;
  elapsedMs: number;
  containerId: string | undefined;
}
