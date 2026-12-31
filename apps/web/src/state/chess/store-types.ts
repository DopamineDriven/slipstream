import type { GameSnapshot } from "@d0paminedriven/chessdown-wasm";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  ChessChunkBlock,
  ChessClocks,
  ChessMatchSingleton,
  ChessPositionAnalysisSingleton,
  ChessTurnSingleton,
  Rm
} from "@slipstream/types";

/** the match row itself: status, seats, capabilities, ending. Its turns and evaluations are surfaces of their own */
export type ChessMatchRow = Rm<ChessMatchSingleton<true>, "turns" | "analyses">;

export type ChessMatchSnapshot = ChessMatchRow | undefined;

export type ChessBoardSnapshot = GameSnapshot | undefined;

export type ChessTurnsSnapshot = readonly ChessTurnSingleton<true>[];

export type ChessEvaluationsSnapshot =
  readonly ChessPositionAnalysisSingleton<true>[];

/** the turn in flight: one block per ordinal, each the latest frame received for it */
export interface ChessTurnDraft {
  turnId: string;
  ply: number;
  color: $Enums.ChessColor;
  blocks: readonly ChessChunkBlock[];
}
export type ChessDraftSnapshot = ChessTurnDraft | undefined;

/** what the row does not say: a pause that is on its way, and why the server stopped the match */
export interface ChessPauseState {
  pending: boolean;
  message: string | undefined;
}

export type ChessErrorSnapshot = string | undefined;

/** each side's ms left as the server last said it. Undefined = untimed */
export interface ChessClocksState extends ChessClocks {
  /** epoch ms; set only by a rehydrate that found a turn in flight */
  claimedAt: number | undefined;
}
export type ChessClocksSnapshot = ChessClocksState | undefined;

export const EMPTY_TURNS = Object.freeze(
  Array.of<ChessTurnSingleton<true>>()
) satisfies ChessTurnsSnapshot;
export const EMPTY_EVALUATIONS = Object.freeze(
  Array.of<ChessPositionAnalysisSingleton<true>>()
) satisfies ChessEvaluationsSnapshot;

export const EMPTY_PAUSE = Object.freeze({
  pending: false,
  message: undefined
}) satisfies ChessPauseState;
