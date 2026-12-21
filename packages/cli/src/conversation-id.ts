import { createId } from "@paralleldrive/cuid2";
import { CliLocalToolsService } from "@/local-tools.ts";

/**
 * Client-minted conversation ids (the web's ConversationIdStore, React-free
 * by nature here). A fresh conversation gets its cuid2 before the first send,
 * so the id on the request, the local-tool gate and every frame that comes
 * back are the same one from the start and nothing is re-keyed mid-turn.
 *
 * Generating the id is all the client does; the server creates the row under
 * it when the request says isNewChat. Between the send and the first frame
 * that proves the row exists, the id is "unpersisted": a retry after a failed
 * create must still say isNewChat.
 */
export class CliConversationIdService extends CliLocalToolsService {
  constructor(wsUrl?: string) {
    super(wsUrl);
  }

  /** the minted id no server frame has confirmed yet — at most one exists */
  private unpersistedId?: string = undefined;

  protected mintConversationId() {
    this.unpersistedId = createId();
    return this.unpersistedId;
  }

  protected isUnpersisted(conversationId: string) {
    return this.unpersistedId === conversationId;
  }

  /**
   * a frame proved the row exists. True only the first time, for the id that
   * was waiting on it — the caller's cue that a new conversation just landed
   */
  protected settleConversation(conversationId: string) {
    if (this.unpersistedId !== conversationId) return false;
    this.unpersistedId = undefined;
    return true;
  }
}
