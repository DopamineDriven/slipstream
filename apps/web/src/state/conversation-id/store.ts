type Listener = () => void;

/**
 * The client's side of conversation ids. React-free, one per client runtime (like `chatStoreRegistry`), and never
 * touched during server render.
 *
 * It does two small things:
 *   - keeps one id minted ahead of time, so starting a chat never awaits anything;
 *   - remembers which ids this tab minted and whether the server has persisted the conversation yet. Between the
 *     send and that moment the id is real on the client (store key, URL, optimistic bubble) but no row exists for
 *     an upload or a recording to point at, so those are still told the chat is unbound.
 *
 * Generating the id is all the client does. Every write stays on the server.
 */
export class ConversationIdStore {
  /** ids minted in this tab → whether the server has persisted the conversation */
  private readonly minted = new Map<string, boolean>();
  /** minted ahead and handed out once */
  private nextId: string | undefined = undefined;
  private mint: (() => string) | undefined = undefined;
  private readonly listeners = new Set<Listener>();

  public readonly subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** minted here and not yet persisted: nothing in the database can reference it */
  public readonly isUnpersisted = (conversationId: string) =>
    this.minted.get(conversationId) === false;

  /** once the cuid chunk is in, minting is synchronous; a second call keeps the id already waiting */
  public setMinter(mint: () => string) {
    this.mint = mint;
    this.nextId ??= mint();
  }

  /** the id for the next new chat, or undefined if the minter has not loaded yet; refills itself */
  public take() {
    const id = this.nextId;
    this.nextId = this.mint?.();
    return id;
  }

  public markMinted(conversationId: string) {
    this.minted.set(conversationId, false);
    this.notify();
  }

  /** the server has persisted it; a no-op for an id this tab did not mint or has already settled */
  public settle(conversationId: string) {
    if (this.minted.get(conversationId) !== false) return;
    this.minted.set(conversationId, true);
    this.notify();
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }
}

export const conversationIdStore = new ConversationIdStore();
