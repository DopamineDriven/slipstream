"use client";

import type { ConversationIdStore } from "@/state/conversation-id/store";
import type { ReactNode } from "react";
import { createContext, useContext, useEffect } from "react";
import { loadCuid2 } from "@/lib/cuid";
import { conversationIdStore } from "@/state/conversation-id/store";

const ConversationIdContext = createContext<ConversationIdStore | undefined>(
  undefined
);

/**
 * The mint, as one thin layer above every provider that deals in conversation ids. The context value is the store
 * itself — one object for the life of the tab — and the provider holds no state and no route hook, so it never
 * re-renders on its own and nothing below it re-renders because of it.
 */
export function ConversationIdProvider({
  children
}: Readonly<{ children: ReactNode }>) {
  // an effect, never render: render also runs on the server, and twice under StrictMode. `setMinter` keeps the
  // id already waiting if this runs twice.
  useEffect(() => {
    void loadCuid2().then(
      createId => conversationIdStore.setMinter(createId),
      (err: unknown) => console.warn("[conversation id] cuid2 failed to load", err)
    );
  }, []);

  return (
    <ConversationIdContext.Provider value={conversationIdStore}>
      {children}
    </ConversationIdContext.Provider>
  );
}

export function useConversationIdStore() {
  const store = useContext(ConversationIdContext);
  if (!store) {
    throw new Error(
      "useConversationIdStore must be used within ConversationIdProvider"
    );
  }
  return store;
}
