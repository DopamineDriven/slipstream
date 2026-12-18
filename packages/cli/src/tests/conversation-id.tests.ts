import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isCuid } from "@paralleldrive/cuid2";
import { CliConversationIdService } from "@/conversation-id.ts";

class TestConversationIds extends CliConversationIdService {
  public mint() {
    return this.mintConversationId();
  }
  public unpersisted(id: string) {
    return this.isUnpersisted(id);
  }
  public settle(id: string) {
    return this.settleConversation(id);
  }
}

describe("client-minted conversation ids", () => {
  it("mints what the server accepts, and never the same one twice", () => {
    const ids = new TestConversationIds();
    const a = ids.mint();
    const b = ids.mint();
    assert.equal(isCuid(a), true);
    assert.notEqual(a, b);
  });

  it("is new until a frame proves the row exists — a retry before that still creates", () => {
    const ids = new TestConversationIds();
    const id = ids.mint();
    assert.equal(ids.unpersisted(id), true);
    assert.equal(ids.unpersisted(id), true);
    assert.equal(ids.settle(id), true);
    assert.equal(ids.unpersisted(id), false);
  });

  it("settles once, and never for a conversation that already existed", () => {
    const ids = new TestConversationIds();
    const id = ids.mint();
    assert.equal(ids.settle("attached_convo"), false);
    assert.equal(ids.unpersisted("attached_convo"), false);
    assert.equal(ids.unpersisted(id), true);
    assert.equal(ids.settle(id), true);
    assert.equal(ids.settle(id), false);
  });
});
