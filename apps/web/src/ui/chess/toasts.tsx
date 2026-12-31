"use client";

import { useEffect } from "react";
import { useChess } from "@/context/chess-context";
import { useToast } from "@/context/toast-context";
import {
  useChessError,
  useChessMatch,
  useChessPause
} from "@/hooks/use-chess-store-selector";

/** One toast per match, updated in place through the pause states, and one for each refused command. */
export function ChessToasts() {
  const { store, resume } = useChess();
  const match = useChessMatch(store);
  const pause = useChessPause(store);
  const error = useChessError(store);
  const { toast, dismiss } = useToast();

  const matchId = match?.id;
  const status = match?.status;
  const pausedReason = match?.pausedReason;

  useEffect(() => {
    if (typeof matchId === "undefined") return;
    const id = `chess-pause-${matchId}`;
    if (status === "IN_PROGRESS" && pause.pending) {
      toast({
        id,
        title: "Pausing after this move",
        description: "The match will pause once the current turn finishes.",
        duration: Infinity,
        action: { label: "Keep playing", onClick: () => resume(matchId) }
      });
    } else if (status === "PAUSED") {
      toast({
        id,
        variant: pausedReason === "ERROR" ? "error" : "default",
        title:
          pausedReason === "ERROR"
            ? "Match interrupted"
            : pausedReason === "SESSION_ENDED"
              ? "Your match paused when you left"
              : "Match paused",
        description: pause.message,
        duration: Infinity,
        action: { label: "Resume", onClick: () => resume(matchId) }
      });
    } else dismiss(id);
  }, [
    matchId,
    status,
    pausedReason,
    pause.pending,
    pause.message,
    toast,
    dismiss,
    resume
  ]);

  useEffect(() => {
    if (typeof error === "undefined") return;
    toast({ variant: "error", title: "Chess", description: error });
    store.clearError();
  }, [error, store, toast]);

  return null;
}
