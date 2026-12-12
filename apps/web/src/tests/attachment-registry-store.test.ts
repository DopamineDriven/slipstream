import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AttachmentRegistryStore } from "@/state/attachments/store";
import type { AttachmentSingleton } from "@slipstream/types";

const row = (id: string, createdAt: number) =>
  ({
    id,
    ordinal: 0,
    conversationId: "convo_a",
    draftId: null,
    batchId: null,
    generationGroupId: null,
    seriesId: null,
    userId: "user_1",
    messageId: null,
    origin: "UPLOAD",
    status: "READY",
    uploadMethod: "PRESIGNED",
    assetType: "IMAGE",
    compatStatus: "ALIASED",
    allBlocksDeletedAt: null,
    createdAt: new Date(createdAt),
    updatedAt: new Date(createdAt),
    messageBlockId: null,
    parentAttachmentId: null,
    rootAttachmentId: null,
    imageGenOutput: null,
    audioGenOutput: null,
    videoGenOutput: null
  }) satisfies AttachmentSingleton<true>;

describe("AttachmentRegistryStore.remove", () => {
  it("drops the row, rebuilds its bucket and notifies once", () => {
    const store = new AttachmentRegistryStore();
    store.setOne("convo_a", row("att_1", 1));
    store.setOne("convo_a", row("att_2", 2));
    let notified = 0;
    store.subscribe(() => void notified++);

    assert.equal(store.remove("att_1"), true);
    assert.equal(store.getAttachment("att_1"), undefined);
    assert.deepEqual(
      store.getBucket("convo_a").map(r => r.id),
      ["att_2"]
    );
    assert.equal(notified, 1);
  });

  it("empties the bucket when the last row goes", () => {
    const store = new AttachmentRegistryStore();
    store.setOne("new-chat", row("att_1", 1));
    assert.equal(store.remove("att_1"), true);
    assert.equal(store.getBucket("new-chat").length, 0);
  });

  it("returns false and stays quiet for an unknown id", () => {
    const store = new AttachmentRegistryStore();
    let notified = 0;
    store.subscribe(() => void notified++);
    assert.equal(store.remove("att_missing"), false);
    assert.equal(notified, 0);
  });
});
