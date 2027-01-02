"use client";

import type { ChessStore } from "@/state/chess/store";
import type { EventTypeMap } from "@slipstream/types";
import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { useChatWebSocketContext } from "@/context/chat-ws-context";
import { loadCuid2 } from "@/lib/cuid";
import { chessStore } from "@/state/chess/store";

export interface ChessStartParams {
  conversationId: string | null;
  startId: number;
  timeControl: NonNullable<EventTypeMap["chess_match_start"]["timeControl"]>;
  evaluationDepth: number;
  allowCodeExecution: boolean;
  allowPTC: boolean;
  white: EventTypeMap["chess_match_start"]["white"];
  black: EventTypeMap["chess_match_start"]["black"];
}

interface ChessContextValue {
  store: ChessStore;
  start: (params: ChessStartParams) => Promise<string>;
  pause: (matchId: string) => void;
  resume: (matchId: string) => void;
  cancel: (matchId: string) => void;
  /** ask for one match by id: a match opened by its URL that the store does not hold */
  rehydrate: (matchId: string) => void;
}

const ChessContext = createContext<ChessContextValue | undefined>(undefined);

/**
 * The store and the four commands, as one value for the life of the socket. Reading it re-renders nothing: the
 * surfaces are read through `hooks/use-chess-store-selector`.
 */
export function ChessProvider({
  children
}: Readonly<{ children: ReactNode }>) {
  const { client, isConnected, sendEvent } = useChatWebSocketContext();

  useEffect(() => chessStore.bindClient(client), [client]);

  // every connect asks what is live; sending it is also how this socket joins the owner's matches
  const askedRef = useRef(false);
  useEffect(() => {
    if (!isConnected) {
      askedRef.current = false; // a reconnect asks again
      return;
    }
    if (askedRef.current) return;
    askedRef.current = true;
    // one ask, so one answer. A reconnect with a live match on screen names that match: it may have ended
    // while the socket was down, and the unnamed ask only answers with a match that has not. A load of
    // /chess/<id> names the match in the URL. Anything else asks for whatever is live.
    const held = chessStore.getMatchSnapshot();
    sendEvent("chess_match_rehydrate", {
      type: "chess_match_rehydrate",
      matchId:
        held?.status === "IN_PROGRESS" || held?.status === "PAUSED"
          ? held.id
          : /^\/chess\/([^/]+)/.exec(window.location.pathname)?.[1]
    });
  }, [isConnected, sendEvent]);

  const value = useMemo(
    () =>
      ({
        store: chessStore,
        start: async ({
          conversationId,
          startId,
          timeControl,
          evaluationDepth,
          allowCodeExecution,
          allowPTC,
          white,
          black
        }) => {
          const createId = await loadCuid2();
          const matchId = createId();
          sendEvent("chess_match_start", {
            type: "chess_match_start",
            matchId,
            conversationId,
            startId,
            timeControl,
            evaluationDepth,
            allowCodeExecution,
            allowPTC,
            white,
            black
          });
          return matchId;
        },
        pause: matchId =>
          sendEvent("chess_match_pause", {
            type: "chess_match_pause",
            matchId
          }),
        resume: matchId =>
          sendEvent("chess_match_resume", {
            type: "chess_match_resume",
            matchId
          }),
        cancel: matchId =>
          sendEvent("chess_match_cancel", {
            type: "chess_match_cancel",
            matchId
          }),
        rehydrate: matchId =>
          sendEvent("chess_match_rehydrate", {
            type: "chess_match_rehydrate",
            matchId
          })
      }) satisfies ChessContextValue,
    [sendEvent]
  );

  return <ChessContext value={value}>{children}</ChessContext>;
}

export function useChess() {
  const context = useContext(ChessContext);
  if (!context) {
    throw new Error("useChess must be used within <ChessProvider>");
  }
  return context;
}
