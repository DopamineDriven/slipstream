"use client";

import type { ChessStore } from "@/state/chess/store";
import { useSyncExternalStore } from "react";

export function useChessMatch(store: ChessStore) {
  return useSyncExternalStore(
    store.subscribeMatch,
    store.getMatchSnapshot,
    store.getMatchServerSnapshot
  );
}

export function useChessBoard(store: ChessStore) {
  return useSyncExternalStore(
    store.subscribeBoard,
    store.getBoardSnapshot,
    store.getBoardServerSnapshot
  );
}

export function useChessTurns(store: ChessStore) {
  return useSyncExternalStore(
    store.subscribeTurns,
    store.getTurnsSnapshot,
    store.getTurnsServerSnapshot
  );
}

export function useChessDraft(store: ChessStore) {
  return useSyncExternalStore(
    store.subscribeDraft,
    store.getDraftSnapshot,
    store.getDraftServerSnapshot
  );
}

export function useChessEvaluations(store: ChessStore) {
  return useSyncExternalStore(
    store.subscribeEvaluations,
    store.getEvaluationsSnapshot,
    store.getEvaluationsServerSnapshot
  );
}

export function useChessPause(store: ChessStore) {
  return useSyncExternalStore(
    store.subscribePause,
    store.getPauseSnapshot,
    store.getPauseServerSnapshot
  );
}

export function useChessError(store: ChessStore) {
  return useSyncExternalStore(
    store.subscribeError,
    store.getErrorSnapshot,
    store.getErrorServerSnapshot
  );
}

export function useChessReady(store: ChessStore) {
  return useSyncExternalStore(
    store.subscribeReady,
    store.getReadySnapshot,
    store.getReadyServerSnapshot
  );
}

export function useChessClocks(store: ChessStore) {
  return useSyncExternalStore(
    store.subscribeClocks,
    store.getClocksSnapshot,
    store.getClocksServerSnapshot
  );
}
