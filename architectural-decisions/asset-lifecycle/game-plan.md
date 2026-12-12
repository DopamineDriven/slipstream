# Asset removal and compat frames — game plan (slice one)

2026-12-10. Worked one task at a time with Andrew: each task ends at a stop for his review, commits happen only on his word, nothing is pushed. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a person can remove an attachment from the composer, in flight or uploaded, and it is gone from S3, the database and every cache, so it can never ride along with a send; and the client is told how a conversion ended.

**Architecture:** the contract in `packages/types/src/contract/asset-events.ts` is Andrew's and is done. Two resolver handlers (his stubs, `resolver/asset-removed-in-flight.ts` and `resolver/asset-removed-post-completion.ts`) each run one linear sequence: read the row, refuse if sent, delete the object version(s), delete the row with a guarded statement, drop the caches, ack. The client keeps the upload request so it can abort, holds a removal until it knows the attachment id, and keeps the preview on screen in a "removing" state until the ack.

**Tech stack:** TypeScript, `ws`, Prisma 7 (`@prisma/adapter-pg`), AWS SDK v3 S3, React 19 / Next, `node:test` with `tsx`.

**Spec:** `architectural-decisions/asset-lifecycle/preliminary.md` (§6 lists what is settled). Where this plan makes a call the spec does not record, it is marked **my call**.

## Global constraints

- No schema change in this slice, and no prisma CLI. `ORPHANED`, recovery on return and the sweep are slice two.
- A removal is a hard delete: object, then row. Ordinals are append-only; a deleted row leaves a gap.
- A row with a `messageId` is never removed. `REFUSED` / `ALREADY_SENT` on both stores.
- `userId` always comes from the session. Every lookup is scoped by it.
- S3 deletes go through `deleteObjectVersion` only, always with a version id. Bucket and key come from the row's blocks or from `assetDraftCacheByDraftId`, never from an event. The one exception is a late completion (Task 5), where the event's key is checked against the object's own signed metadata first.
- Handlers are linear and imperative: no closure helpers, no shared helper until the third copy. The object-then-row sequence appears twice (Tasks 3 and 4) and stays copied.
- Wire fields are optional, never unions; `undefined` over `null` except in Prisma data.
- CLAUDE.md hard rules: no `any`, no bare `as`, `satisfies` at object sites, no `.filter(Boolean)`, `Array.of<T>()`, the structured logger (not `console.log`), no TODO comments.
- Gates: `pnpm typecheck` and `pnpm lint` from the package root (`apps/ws-server`, `apps/web`, `packages/storage-s3`). Formatting is not a gate.
- `@slipstream/storage-s3` is consumed from `dist`: rebuild it (from the repo root) after Task 1 before anything that imports the new methods is run.
- `nodemon` watches `apps/ws-server/src`; a saved edit restarts the dev server.
- Dev only. Nothing here touches prod. An S3 delete on dev outside the handlers (the probe in Task 1) runs on Andrew's word.

## Review focus

The five conditions most likely to bite that no single task's check would catch on its own. Each names the task that owns it.

1. **"X", then send at once.** The send must wait for the ack, or the join can pick up a row that is deleted a moment later and the send fails. Owned by Task 8 (the task reports `REMOVING`, which the existing gate at `chat-input/index.tsx:230` already reads as not ready) and checked in Task 10 step 4.
2. **"X" before the instructions arrive, then the socket drops.** The held removal must be sent after reconnect, by `draftId`, and `NOT_FOUND` must count as removed. Owned by Task 8; checked in Task 10 step 6.
3. **An asset with a compat copy, where the second object delete fails.** The row must stay, and a second "X" must succeed even though the first object is already gone. Owned by Task 1 (a missing version counts as deleted) and Task 3; checked by the Task 1 probe deleting the same version twice.
4. **The upload finishes after the removal.** The object must be deleted and no row or frame may appear. Owned by Task 5; checked in Task 10 step 5.
5. **A conversion finishes after the removal.** The converted object must not be left behind and no frame is sent. Owned by Task 6 (`convertImage` deletes what it uploaded when its write fails; the webhook deletes the PDF when the row is gone).

---

## File map

| File | Change |
|---|---|
| `packages/storage-s3/src/s3/index.ts` | add `deleteObjectVersion`, `objectMetadata` |
| `apps/ws-server/src/test/s3-delete-version.ts` | new probe script (dev bucket) |
| `apps/ws-server/src/prisma/attachment.ts` | add `selectForRemoval`, `findRemovableAttachmentById`, `findRemovableAttachmentByDraftId`, `deleteUnsentAttachment`, `markCompatFailed` |
| `apps/ws-server/src/prisma/attachment-hydration.ts` | add `deleteRegistryAttachment` |
| `apps/ws-server/src/resolver/asset-removed-post-completion.ts` | fill the stub |
| `apps/ws-server/src/resolver/asset-removed-in-flight.ts` | fill the stub |
| `apps/ws-server/src/resolver/asset-complete.ts` | late completion; conversion outcome and frames |
| `apps/ws-server/src/resolver/asset-attach-or-paste.ts` | INIT failure cleanup; ordinal from the event |
| `apps/ws-server/src/image/index.ts` | `convertImage` returns its outcome and cleans up after a failed write |
| `apps/ws-server/src/pdf/index.ts` | webhook returns what it accepted; finalize is callable; PDF deleted when the row is gone |
| `apps/ws-server/src/ws-server/index.ts` | finish the document conversion from the webhook route |
| `packages/types/src/contract/asset-events.ts` | one line: `AssetCompatReady.compatStatus` (Andrew's file) |
| `apps/web/src/state/attachments/store.ts` | add `remove` |
| `apps/web/src/tests/attachment-registry-store.test.ts` | new test |
| `apps/web/src/context/attachment-registry-context.tsx` | drop a row on a successful removal ack |
| `apps/web/src/context/asset-context.tsx` | abortable upload, `removeAsset`, acks, instructions error |
| `apps/web/src/hooks/use-asset-metadata.ts` | preview status gains `"removing"` |
| `apps/web/src/ui/chat/chat-input/index.tsx` | "X" goes through `removeAsset` |
| `apps/web/src/ui/chat/attachment-preview/index.tsx` | "X" enabled while uploading, disabled while removing |

---

### Task 1: Storage — delete one version, read an object's metadata

**Files:**
- Modify: `packages/storage-s3/src/s3/index.ts` (beside `deleteObject`, line 973)
- Create: `apps/ws-server/src/test/s3-delete-version.ts`

**Interfaces:**
- Produces:
  - `public async deleteObjectVersion(bucket: string, key: string, versionId: string)` returning `{ ok: true } | { ok: false; reason: "NETWORK_ERROR" | "INTERNAL_ERROR"; error: string }` (inferred, `as const` on each return).
  - `public async objectMetadata(bucket: string, key: string)` returning `{ exists: true; versionId: string; metadata: Record<string, string> } | { exists: false }`.

`deleteObject` and `objectExists` stay as they are: the first swallows its error and the second caches its command and returns no metadata.

- [x] **Step 1: Implement `deleteObjectVersion`.** One `DeleteObjectCommand` with `VersionId`. Rules the signature does not decide: an `S3ServiceException` named `NoSuchKey` or `NoSuchVersion` returns `{ ok: true }` (already gone); any other error that carries an HTTP status is `INTERNAL_ERROR`; an error with no HTTP answer is `NETWORK_ERROR`. (Changed while building, 2026-12-10: the first draft also treated any 404 as already gone, but `NoSuchBucket` is a 404 too and must stay a failure.) `error` is the error's message. Delete the `commandCache` entry for `${bucket}:${key}#${versionId}` on success, as `deleteObject` does.
- [x] **Step 2: Implement `objectMetadata`.** A fresh `HeadObjectCommand` with no `VersionId` (the current version) and no command cache. 404 / `NotFound` returns `{ exists: false }`; any other error is rethrown, so a network failure is never read as "no object". A response without `VersionId` throws `Error("unversioned object")`.
- [x] **Step 3: Write the probe** `apps/ws-server/src/test/s3-delete-version.ts`, gated on `--env dev --target exe` (positional argv, as the other scripts there). It puts a 16-byte text object at `upload/<userId>/<epochMs>-s3-delete-version-probe.txt` in `ws-server-assets-dev` with metadata `{ u, draft }`, then prints one line per check:
  1. `objectMetadata` → `exists: true`, `metadata.draft` equals what was written.
  2. `deleteObjectVersion` with that version → `ok: true`.
  3. `objectMetadata` → `exists: false`.
  4. `deleteObjectVersion` with the same version again → `ok: true`.
  5. `deleteObjectVersion` on `ws-server-assets-dev-does-not-exist` → `ok: false`, `reason: "INTERNAL_ERROR"`.
- [x] **Step 4: Gates.** `pnpm typecheck` and `pnpm lint` in `packages/storage-s3`: no errors. Rebuild the package.
- [x] **Step 5: Run the probe, on Andrew's word** (it deletes the one object it created): `pnpm tsx src/test/s3-delete-version.ts --env dev --target exe` from `apps/ws-server`. Expected: the five lines above, in order.
- [ ] **Step 6: Stop for review.** Built 2026-12-10. Probe output on dev: all five checks PASS (metadata read back with the matching `draft`; version deleted; object gone; the same version deleted again is ok; a missing bucket is `INTERNAL_ERROR: NoSuchBucket`). `pnpm lint` in the storage package and `pnpm typecheck` / `pnpm lint` in `apps/ws-server`: no errors. Not committed.

---

### Task 2: Persistence — find, delete, mark, and the registry's delete lane

**Files:**
- Modify: `apps/ws-server/src/prisma/attachment.ts`
- Modify: `apps/ws-server/src/prisma/attachment-hydration.ts` (beside `rekeyRegistryAttachments`, line 78)
- Modify: `apps/ws-server/src/prisma/types.ts` (beside `PrismaFindManyAtts`): `export type PrismaFindRemovableAtt = PrismaFlexi<"attachment", "findFirst", { select: PrismaAttachmentService["selectForRemoval"] }>`. Andrew's `PrismaFlexi` helper names the row; Tasks 3 and 4 type it as `NonNullable<PrismaFindRemovableAtt>` where they need to.

**Interfaces:**
- Produces (all `public`):
  - `get attachmentSelectForRemoval()` (Andrew moved it to `prisma/utils.ts`, beside the other include and select getters) → `{ id, userId, messageId, conversationId, batchId, draftId, ordinal, status, compatStatus, origin, attBlocks: { select: { id, kind, bucket, key, versionId, cdnUrl } } }`, `as const satisfies AttachmentSelect`, so a dropped column is a compile error (checked 2026-12-10: adding `compatCdnUrl` to the block select fails with TS2353).
  - `async findRemovableAttachmentById(userId: string, attachmentId: string)` → `findUnique({ where: { id: attachmentId, userId }, select })`, row or `null` (`id` is the primary key; `userId` rides along as a filter). The result carries `satisfies PrismaFindRemovableAtt`.
  - `async findRemovableAttachmentByDraftId(userId: string, draftId: string)` → `findFirst({ where: { draftId, userId }, select })`, row or `null`. `draftId` is indexed, not unique, on `Attachment`. Same `satisfies`.
  - `async deleteUnsentAttachment(userId: string, attachmentId: string)` → `deleteMany({ where: { id: attachmentId, userId, messageId: null } })`, returns the count (0 or 1). The "not sent" check and the delete are one statement, as `dictationCancel` does it. When the count is 1 it also calls `deleteRegistryAttachment` itself (Andrew's call, 2026-12-10: one write site where every delete funnels, as `handleAiChatResponse` does for writes), so no handler touches the registry.
  - `async markCompatFailed(attachmentId: string)` → `updateMany({ where: { id: attachmentId, compatStatus: "PENDING" }, data: { compatStatus: "FAILED" } })`, returns the count.
  - `deleteRegistryAttachment(userId: string, attachmentId: string)` → removes the row from whichever bucket of `attachmentRegistry` holds it, deletes the bucket map when it empties, returns the bucket key or `undefined`.

The row delete cascades to `AttachmentBlock`, the metadata rows, `AttachmentProvider`, `UserStoreDoc` and `ProviderStoreDocument` (all `onDelete: Cascade`). Nothing else is needed in the database.

- [x] **Step 1: Add the five persistence methods and the registry method** as specified.
- [x] **Step 2: Gates.** `pnpm typecheck` and `pnpm lint` in `apps/ws-server`: no errors.
- [ ] **Step 3: Stop for review.** These have no caller yet; they are exercised from Task 3 on. Built 2026-12-10; not committed.

---

### Task 3: Server — remove an uploaded asset

**Files:**
- Modify: `apps/ws-server/src/resolver/asset-removed-post-completion.ts` (`handleAssetRemovedPostCompletion`, line 38)

**Interfaces:**
- Consumes: `findRemovableAttachmentById`, `deleteUnsentAttachment` (Task 2); `s3Service.deleteObjectVersion` (Task 1); inherited `assetDraftCacheByDraftId`.
- Produces: one `asset_removed_post_completion_ack` on the requesting socket, echoing the event's `batchId`, `draftId`, `ordinal`, `attachmentId`.

The sequence, in this order, with the ack each exit sends:

| Step | Condition | `s3Deletion` | `s3Reason` | `databaseDeletion` | `databaseReason` |
|---|---|---|---|---|---|
| 1 | row not found for this user | — | — | `FAILED` | `NOT_FOUND` |
| 2 | row has a `messageId` | `REFUSED` | `ALREADY_SENT` | `REFUSED` | `ALREADY_SENT` |
| 3 | a block has no `versionId`, or its key fails the ownership check | `FAILED` | `INTERNAL_ERROR` | — | — |
| 4 | a `deleteObjectVersion` returns `ok: false` | `FAILED` | its `reason` | — | — |
| 5 | `deleteUnsentAttachment` throws | `SUCCESS` | — | `FAILED` | `INTERNAL_ERROR` |
| 6 | count is 0 and the row now has a `messageId` | `SUCCESS` | — | `REFUSED` | `ALREADY_SENT` |
| 7 | count is 1, or count is 0 and the row is gone | `SUCCESS` | — | `SUCCESS` | — |
| 8 | count is 0 and the row is still there, unsent | `SUCCESS` | — | `FAILED` | `INTERNAL_ERROR` |
| 9 | anything throws before the row delete is reached, while deleting objects | `FAILED` | `INTERNAL_ERROR` | — | — |
| 10 | the row lookup throws | — | — | `FAILED` | `INTERNAL_ERROR` |

- Ownership check for step 3, through the existing parsers on the block's `cdnUrl` (**my call**, now that the select carries it): for an ORIGINAL block, `urlParseNonCompat(block.cdnUrl).userId === userId`; for a COMPAT block, `urlParseCompat(block.cdnUrl).attachmentId === row.id`.
- Blocks are deleted ORIGINAL first, then COMPAT. The handler stops at the first failure and leaves the row.
- Exit 6 is logged at `error` level with the attachment id: the object is gone and the row was sent.
- After exit 7 only: `assetDraftCacheByDraftId.delete(row.draftId)` when the row has one. The registry entry is dropped inside `deleteUnsentAttachment`.
- A row with no blocks (it was never finished) skips steps 3 and 4 and reports no `s3Deletion`.

- [x] **Step 1: Fill the handler** as one linear method following the table. (As built: one outer `try`, with a `stage` variable (`LOOKUP` / `S3` / `DATABASE`) so the `catch` knows which store to report; rows 8 to 10 were added while building.) Each ack is a named const with `satisfies EventTypeMap["asset_removed_post_completion_ack"]`, sent with `ws.send(JSON.stringify(...))`.
- [x] **Step 2: Gates.** `pnpm typecheck` and `pnpm lint` in `apps/ws-server`: no errors.
- [ ] **Step 3: Stop for review.** Run-time checks are in Task 10, once the client can send the frame. Built 2026-12-10; not committed, not run.

---

### Task 4: Server — remove an in-flight upload

**Files:**
- Modify: `apps/ws-server/src/resolver/asset-removed-in-flight.ts` (`handleAssetRemovedInFlight`, line 39)

**Interfaces:**
- Consumes: both `findRemovable…` methods, `deleteUnsentAttachment`; `s3Service.objectMetadata`, `s3Service.deleteObjectVersion`; inherited `assetDraftCacheByDraftId` (entries hold `attachmentId`, `bucket`, `key`, `filename`, `mime`, `batchId`, `expiresAt`).
- Produces: one `asset_removed_in_flight_ack`, echoing `batchId`, `draftId`, `ordinal`, and `attachmentId` (the row's id when a row was found, else the event's).

- The row is looked up by `attachmentId` when the event has one, otherwise by `draftId`. The `draftId` lookup is Andrew's: it parses the batch id and ordinal off the end of the `draftId` and uses `findUnique` on `batchId_ordinal`, with the session's `userId` in the same `where`.
- "In flight" is the client's view. When the row already has blocks, the handler runs the same object-then-row sequence as Task 3 (copied, per the rule of three), with this ack type.
- When the row has no blocks:
  1. `draft = assetDraftCacheByDraftId.get(row.draftId)`. No entry (the server restarted since INIT): no `s3Deletion` is reported; any object is left for slice two's sweep.
  2. With an entry whose `attachmentId` is the row's id (the cache is keyed by a client-chosen string, so an entry for another row is ignored): `objectMetadata(draft.bucket, draft.key)`. `exists: false`: no `s3Deletion`. `exists: true` with `metadata.draft === row.draftId` and `metadata.u === userId`: `deleteObjectVersion(draft.bucket, draft.key, versionId)` and report `SUCCESS` or `FAILED` with its reason (stop on `FAILED`). `exists: true` with a different `draft` or `u`: `FAILED` / `INTERNAL_ERROR`, stop.
  3. Then `deleteUnsentAttachment` and the same exits 5 to 7 as Task 3.
- After a successful row delete: `assetDraftCacheByDraftId.delete(row.draftId)`. The registry entry is dropped inside `deleteUnsentAttachment`.

- [x] **Step 1: Fill the handler** as one linear method.
- [x] **Step 2: Gates.** `pnpm typecheck` and `pnpm lint` in `apps/ws-server`: no errors.
- [ ] **Step 3: Stop for review.** Built 2026-12-10; not committed, not run.

---

### Task 5: Server — completion and INIT when the row is gone or never usable

**Files:**
- Modify: `apps/ws-server/src/resolver/asset-complete.ts` (`handleAssetUploadComplete`, line 115)
- Modify: `apps/ws-server/src/resolver/asset-attach-or-paste.ts` (`handleAssetAttached`, `handleAssetPaste`)

**Interfaces:**
- Consumes: `prisma.findUniqueAttachment` (exists, `prisma/attachment.ts:596`), `objectMetadata`, `deleteObjectVersion`, `deleteUnsentAttachment`.

**Late completion** (`asset-complete.ts`): as the first statement inside the `try`, before `s3Service.finalize`:
- `const live = await this.wsServer.prisma.findUniqueAttachment(attachmentId)`.
- When `live` is `null`, the asset was removed while its upload was finishing. The event's `key` is used only after two checks: it starts with `upload/${userId}/` or `pasted/${userId}/`, and `objectMetadata(bucket, key)` returns `exists: true` with `metadata.u === userId` (and `metadata.draft === draftId` when the event has a `draftId`). If both hold, `deleteObjectVersion(bucket, key, stored.versionId)`. (As built: a third check, `bucket === s3Service.selectBucket("UPLOAD")`, and the version deleted is the one S3 reports as current, whose metadata was just verified, not the version id in the event.) Log at `info` either way, send no frame, `return`.
- When `live.userId !== userId`: log at `warn`, send no frame, `return`.

**INIT failure** (`asset-attach-or-paste.ts`, both handlers):
- Declare `let createdId: string | undefined` before the `try`; assign it right after `createAttachment` resolves.
- In the `catch`, before building the error frame: when `createdId` is set, `await this.wsServer.prisma.deleteUnsentAttachment(userId, createdId)` and `this.assetDraftCacheByDraftId.delete(draftId)`. A throw from that delete is logged and does not stop the error frame.
- `createAttachment` takes `ordinal` from the event (already destructured) instead of parsing `draftId`.

- [x] **Step 1: Add the late-completion branch.**
- [x] **Step 2: Add the INIT cleanup and switch the ordinal source, in both handlers.** (The paste handler already read `ordinal` from the event; only the attach handler changed.)
- [x] **Step 3: Gates.** `pnpm typecheck` and `pnpm lint` in `apps/ws-server`: no errors.
- [ ] **Step 4: Stop for review.** Built 2026-12-10; not committed, not run.

---

### Task 6: Server — how a conversion ends: one attempt, `FAILED`, and the frames

**Files:**
- Modify: `packages/types/src/contract/asset-events.ts:159` (Andrew's file: `compatStatus: Extract<$Enums.CompatStatus, "ACTIVE">` on `AssetCompatReady`, now that `AssetCompatError` carries the failure)
- Modify: `apps/ws-server/src/image/index.ts` (`convertImage`, line 299)
- Modify: `apps/ws-server/src/resolver/asset-complete.ts` (the two conversion branches, lines 293 to 336)
- Modify: `apps/ws-server/src/pdf/index.ts` (`handleWebhook`, `finalizeCompatAfterWebhook`)
- Modify: `apps/ws-server/src/ws-server/index.ts` (the webhook route at line 92)

**Interfaces:**
- Consumes: `markCompatFailed`, `prisma.attachmentById(userId, attachmentId)` (exists, returns `{ conversationId, attachment } | undefined`), `setRegistryAttachment`, `deleteObjectVersion`, `objectMetadata`.
- Produces:
  - `convertImage(...)` returns `"ACTIVE"` after its write and `undefined` otherwise (inferred).
  - `PdfService.handleWebhook` resolves to `{ attachmentId: string; origin: $Enums.AssetOrigin; userId: string } | undefined` (the accepted job, after the 200 is written) and no longer schedules the finalize itself.
  - `PdfService.finalizeCompatAfterWebhook` becomes `public`.
  - `WSServer`'s `resolver` slot and `setResolver` parameter (`ws-server/index.ts:33` and `:114`, a structural type) gain `settleCompat` with the signature below.
  - `private async finishDocumentCompat(job: { attachmentId: string; origin: $Enums.AssetOrigin; userId: string })` on `WSServer`.

**A settled conversion** has three call sites (the image branch, the document submit branch, the webhook), so it is one method: `public async settleCompat(userId: string, attachmentId: string, outcome: "ACTIVE" | "FAILED", error?: string, ws?: WebSocket)` on `ResolverAssetCompleteService` (`resolver/asset-complete.ts`). It is `public` because the webhook route reaches it through the socket server's resolver slot. Every frame goes out with `ws.send`, like every other handler (Andrew, 2026-12-10: "please just use websocket, not sendToUser"; a `sendToUser` built first was removed). The two in-handler sites pass their `ws`. The webhook has none in scope, so the socket that uploaded the document is remembered in `documentCompatSocketRegistry` (attachmentId → `WebSocket`, on the same class): set when the submit to Adobe succeeds, read and cleared when the webhook settles, cleared by both removal handlers. If that socket has closed by then, no frame is sent; the row and the registry are still updated. It never throws (its body is one `try`). It does this, in order:
1. `"FAILED"` only: `markCompatFailed(attachmentId)`. Count 0 means the row is gone or already settled: return without a frame.
2. `fresh = await prisma.attachmentById(userId, attachmentId)`; `undefined` (row gone): return without a frame.
3. `setRegistryAttachment(userId, fresh.attachment)`; send `hydrate_attachment_by_id_ack` with `fresh`; then send `asset_compat_ready` (fields from the row and its two blocks) or `asset_compat_error` (`error` as given). All sent on the socket described above. A row without `batchId` or `draftId` gets the registry write and the hydrate ack but no compat frame.

**Image path** (`asset-complete.ts`): replace the bare `await this.imgCompatService.convertImage(...)` with one attempt in its own `try` / `catch`, so a conversion error can no longer reach the handler's outer `catch` and be reported as `asset_upload_complete_error` after `asset_ready` was sent. `"ACTIVE"` settles as `ACTIVE`; a throw, or a return without it, settles as `FAILED` with the error's message (or `"conversion produced no output"`). No retry (Andrew, 2026-12-10: "it should just be one try and if no dice proceed"; sharp is internal end to end, so a second run would do the same thing).

**`convertImage`** (`image/index.ts`): wrap `updateImgAttachmentCompat` in a `try`; in its `catch`, `await this.s3.deleteObjectVersion(toS3.bucket, toS3.key, toS3.versionId)` when a version id is present, then rethrow. That is what cleans up when the row was removed mid-conversion. As built it also deletes the converted object when it cannot be read back (the branch that used to write nothing and leave it).

**Document path:**
- Submit (`asset-complete.ts`): one attempt at `pdfService.convertToPdf` in its own `try` / `catch`. A throw settles as `FAILED`. A successful submit settles nothing: the webhook does.
- Webhook (`ws-server/index.ts:92`): `const job = await this.pdfService.handleWebhook(req, res)`; when a job comes back, `void this.finishDocumentCompat(job)`. That method awaits `pdfService.finalizeCompatAfterWebhook(job.attachmentId, job.origin)` and then calls `resolver.settleCompat(job.userId, job.attachmentId, "ACTIVE")`; when the finalize throws it calls `settleCompat` with `"FAILED"` and the error's message.
- Row gone (`pdf/index.ts`, the existing 404 branch): before answering, `objectMetadata` on the compat key for origin `UPLOAD` (`generateCompatKey({ attachmentId, origin: "UPLOAD", target: "pdf" })`); when it exists, `deleteObjectVersion` it.

Not in this slice: a deadline for a webhook that never arrives. Such a document stays `PENDING`.

- [ ] **Step 1: Contract line** (Andrew edits, or says go). Still open: the frames built below already send only `ACTIVE` on `asset_compat_ready`, so nothing depends on it.
- [x] **Step 2: `settleCompat` and the document socket registry.**
- [x] **Step 3: `convertImage` return and cleanup; the image branch.**
- [x] **Step 4: The document submit branch, the webhook route, the row-gone cleanup.**
- [x] **Step 5: Gates.** `pnpm typecheck` and `pnpm lint` in `apps/ws-server`: no errors. (`packages/types` not re-run: its contract line is untouched.)
- [ ] **Step 6: Stop for review.** Built 2026-12-10; not committed, not run.

---

### Task 7: Client — the registry store's delete lane

**Files:**
- Modify: `apps/web/src/state/attachments/store.ts`
- Create: `apps/web/src/tests/attachment-registry-store.test.ts`
- Modify: `apps/web/src/context/attachment-registry-context.tsx` (the `onEvent` switch, line 52)

**Interfaces:**
- Produces: `public remove(attachmentId: string)` on `AttachmentRegistryStore`, returning `true` when a row was dropped. It uses the existing private `dropFrom`, then `notify()`; an unknown id returns `false` and does not notify.

- [x] **Step 1: Write the failing test.**

```ts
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
    assert.deepEqual(store.getBucket("convo_a").map(r => r.id), ["att_2"]);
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
```

The fixture is the full row, checked with `satisfies`: the twenty `Attachment` columns and the three required relations.

- [x] **Step 2: Run it.** `pnpm test` in `apps/web`. Expected: the three new tests fail with `store.remove is not a function`.
- [x] **Step 3: Implement `remove`.**
- [x] **Step 4: Run it again.** Expected: all three pass, and the existing suites still pass.
- [x] **Step 5: Wire the acks.** In `attachment-registry-context.tsx`, add cases for `asset_removed_in_flight_ack` and `asset_removed_post_completion_ack`: when `event.databaseDeletion === "SUCCESS"` and `event.attachmentId` is set, `store.remove(event.attachmentId)`. The compat frames need no case here: the server sends a `hydrate_attachment_by_id_ack` with each.
- [x] **Step 6: Gates.** `pnpm typecheck` and `pnpm lint` in `apps/web`: no errors. (Typecheck first failed on four errors in `context/asset-context.tsx`: the two INIT frames lacked the now-required `ordinal`. One line of Task 8 was pulled forward to send it on both.)
- [ ] **Step 7: Stop for review.** Built 2026-12-10. The three new tests failed with `store.remove is not a function`, then passed; full suite 49 of 49. Not committed.

---

### Task 8: Client — abortable uploads and `removeAsset`

**Files:**
- Modify: `apps/web/src/context/asset-context.tsx`

**Interfaces:**
- Produces, on `AssetContextValue`: `removeAsset: (previewId: string) => Promise<"REMOVED" | "KEPT">`.
- `UploadTask` gains `ordinal: number`, `xhr?: XMLHttpRequest`, `removal?: "HELD" | "SENT"`, and its `status` union gains `"REMOVING"`.
- `uploadToS3`'s options gain `onStart: (xhr: XMLHttpRequest) => void`; it sets `xhr.onabort` to reject with `new DOMException("upload aborted", "AbortError")`.

**How a removal moves** (**my call**: the client holds the removal until it knows the attachment id, rather than sending at once and retrying on `NOT_FOUND`):

| Task state at the "X" | What `removeAsset` does |
|---|---|
| no task for this preview | resolves `"REMOVED"` at once |
| `READY` with an `attachmentId` | sends `asset_removed_post_completion` |
| has an `attachmentId`, not `READY` | `task.xhr?.abort()`, sends `asset_removed_in_flight` with the id |
| no `attachmentId` yet | `removal = "HELD"`, sends nothing |

In every row but the first: `task.status = "REMOVING"`, the whole `Promise.withResolvers<"REMOVED" | "KEPT">()` object is stored in `removalsRef` (a `Map` keyed by `draftId`; a second call for the same draft gets the same promise), `recompute()` runs, and the promise is returned. Both frames carry the task's `batchId`, `draftId` and `ordinal`.

Listeners:
- `asset_upload_instructions`, when `task.removal === "HELD"`: record `attachmentId`, send `asset_removed_in_flight` with it, set `removal = "SENT"`, and return before the prepare frame and the PUT.
- `asset_upload_instructions_error` (new): a held removal resolves `"REMOVED"` and the task is deleted; otherwise the task is marked `FAILED` with the frame's `error`, as `handleUploadError` does for `asset_upload_complete_error`.
- The PUT's rejection: an `AbortError`, or a task whose `removal` is set, sends neither `asset_upload_complete` nor `asset_upload_complete_error`.
- `asset_removed_in_flight_ack` and `asset_removed_post_completion_ack` (new), matched by `draftId`:
  - `databaseDeletion` is `"SUCCESS"` or `"REFUSED"`, or it is `"FAILED"` with `databaseReason: "NOT_FOUND"`: delete the task and its `previewIdToDraftIdRef` entry, resolve `"REMOVED"`.
  - anything else: restore `task.status` to what it was before the removal (`READY` when it has a `cdnUrl`, else `FAILED`, since its upload was aborted), clear `removal`, `setError("Could not remove attachment")`, resolve `"KEPT"`.
- Reconnect: when `isConnected` turns true, every task with `removal` set is sent again (by `attachmentId` when known, by `draftId` alone when not). The frames are safe to repeat. As built it fires only on the offline → online edge (a ref holds the previous value), so a held removal is never sent early by an unrelated re-render.
- Added while building: instructions that arrive for a draft this tab no longer tracks (it was removed, or its task is gone) are answered with an `asset_removed_in_flight` carrying the attachment id, so the row the server just created does not stay. And an "X" on a preview whose INIT already failed (no attachment id, `FAILED`) resolves `"REMOVED"` at once, since the server holds nothing for it.
- `registerAssets` stores `ordinal` on the task and sends it on `asset_attached` and `asset_paste`.

- [x] **Step 1: Task type, `uploadToS3`, `registerAssets`.**
- [x] **Step 2: `removeAsset` and the resolver map.**
- [x] **Step 3: The listeners and the reconnect effect;** add the three new event names to the effect's `client.on` / `client.off` pairs.
- [x] **Step 4: Gates.** `pnpm typecheck` and `pnpm lint` in `apps/web`: no errors. Web suite still 49 of 49.
- [ ] **Step 5: Stop for review.** Built 2026-12-10; not committed, not run in a browser. Nothing calls `removeAsset` until Task 9.

---

### Task 9: Client — the composer's "X"

**Files:**
- Modify: `apps/web/src/hooks/use-asset-metadata.ts:16` (`status` gains `"removing"`)
- Modify: `apps/web/src/ui/chat/chat-input/index.tsx:642`
- Modify: `apps/web/src/ui/chat/attachment-preview/index.tsx:245`

**My call:** the preview stays on screen, dimmed, until the server answers, instead of vanishing at the click. What the composer shows is then what the server holds, and the existing send gate (`attachmentsReadyForSend`, line 230) blocks a send for free, because a task in `REMOVING` is not `READY`.

- `chat-input`: replace `onRemove={assets.remove}` with a handler that reads the preview's current status, calls `assets.updateStatus(id, "removing")`, awaits `assetUpload.removeAsset(id)`, then calls `assets.remove(id)` on `"REMOVED"` or `assets.updateStatus(id, previousStatus)` on `"KEPT"`.
- `attachment-preview`: the "X" is `disabled` when `attachment.status === "removing"` and no longer when it is `"uploading"`; the card takes `opacity-50` while removing.

- [x] **Step 1: Make the three edits.** (As built: the handler is `handleRemoveAttachment` in `chat-input`, called as `onRemove={id => void handleRemoveAttachment(id)}`; it carries the preview's `progress` and `error` through both status changes; `getStatusText` shows "Removing" for a task in `REMOVING`.)
- [x] **Step 2: Gates.** `pnpm typecheck` and `pnpm lint` in `apps/web`: no errors. Web suite 49 of 49.
- [ ] **Step 3: Stop for review.** Built 2026-12-10; not committed, not run in a browser.

---

### Task 10: Run it on dev

**Run 2026-12-10, by Claude through Andrew's Chrome** (both dev servers started from the repo root, his signed-in session, the socket's frames read in the page; database checks read-only; objects checked with `ListObjectVersions` on `ws-server-assets-dev`). Test files were small generated images, a 150 MB dummy for the mid-upload case, and a public Word fixture.

| # | Check | Result |
|---|---|---|
| 1 | Uploaded, then removed | **Pass.** `asset_removed_post_completion` → ack `s3Deletion: SUCCESS`, `databaseDeletion: SUCCESS`. No attachment, block or image row left; no object version and no delete marker left. |
| 2 | Removed mid-upload (150 MB, "X" 0.9 s in) | **Pass.** "X" enabled while uploading; `asset_removed_in_flight` with the id → ack `databaseDeletion: SUCCESS`, no `s3Deletion`. No completion or error frame followed. No row, no object. |
| 3 | One of three removed, then send | **Pass.** The message was created with two attachments (ordinals 1 and 3 of the batch; 0 and 2 are the gaps left by removals). The model answered. |
| 4 | "X", then send at once | **Pass** (second run, same day). With text in the box and one ready attachment, the send button was enabled before the click, disabled 6 ms after it while the chip was still shown, and enabled again at 185 ms when the chip went. The gate is `attachmentsReadyForSend` in `chat-input`, which also guards the submit handler, so the Enter key is covered. |
| 5 | The upload wins the race | **Staged instead.** With the completion frame held back, the object landed and the row stayed `REQUESTED`; "X" → ack `s3Deletion: SUCCESS`, `databaseDeletion: SUCCESS` (found through the draft cache and the object's metadata). The stale completion sent afterwards drew no frame; the server logged "no row for this completion; nothing deleted". **Not exercised:** a late completion whose object is still there. |
| 6 | Offline "X" | **Not run.** Needs the network toggled in devtools. |
| 7 | A conversion that works (4200 × 2100 JPEG) | **Pass.** `asset_ready` with `PENDING`, then `hydrate_attachment_by_id_ack` with `ACTIVE` and both blocks, then `asset_compat_ready` with `ACTIVE`, about 2 s after the upload. |
| 7b | Removing that `ACTIVE` asset | **Pass.** Ack `SUCCESS` / `SUCCESS`; the original and the converted object are both gone. |
| 8 | A conversion that cannot work (DOCX on dev) | **Pass.** `asset_ready` with `PENDING`; Adobe refused the submit (400 `INVALID_NOTIFIER_URL`); `hydrate_attachment_by_id_ack` with `FAILED`; `asset_compat_error` with `FAILED` and Adobe's message. No `asset_upload_complete_error`. |
| 9 | Removed while converting | **Pass.** Removed the moment `asset_ready` arrived: ack `SUCCESS` / `SUCCESS`; no compat frame followed; no object under `upload/converted/att_<id>`. The server logged the failed conversion. |

Afterwards: no unsent upload row from the run is left on dev. One conversation was created (`cwheatyr06af6jsg1lwe3ylx`) with the two sent images.

**Open finding, not attributed.** While typing in the composer with attachment chips present, React threw "Maximum update depth exceeded" from the textarea's `onChange`, twice out of two tries (once a typed character was lost). Typing with no attachments did not throw. None of this slice's changes adds an effect that sets state, but I have not run the same test on the code before the slice, so I cannot say whether it was already there.

The original checklist follows.

Local server and client, signed in, browser devtools open on the socket's frames. Database checks are read-only, from `packages/db`:
`node --input-type=module -e 'import "dotenv/config"; import pg from "pg"; …'`. Object checks are a `HeadObject` on `ws-server-assets-dev`.

- [ ] **Step 1: Uploaded, then removed.** Attach a PNG under 3000px, wait for it to be ready, click "X". Expected: `asset_removed_post_completion` out; ack with `s3Deletion: "SUCCESS"`, `databaseDeletion: "SUCCESS"`; the chip dims, then goes; no row with that id; `HeadObject` on its key is a 404.
- [ ] **Step 2: Removed mid-upload.** Attach a file of 50 MB or more and click "X" while the bar moves. Expected: the PUT shows as cancelled; `asset_removed_in_flight` out with the attachment id; ack with `databaseDeletion: "SUCCESS"` and no `s3Deletion`; no row; no object.
- [ ] **Step 3: One of three removed, then send.** Expected: the message is created with two attachments; the removed one has no row.
- [ ] **Step 4: "X", then send at once.** Expected: the send button stays disabled until the ack, then the message goes with the remaining attachments.
- [ ] **Step 5: The upload wins the race.** Throttle the network, attach a small file, click "X" as the bar reaches the end. Expected, whichever frame the server handles first: no row, no object, no `asset_upload_complete_error` on the wire.
- [ ] **Step 6: Offline "X".** Attach, go offline before the instructions arrive, click "X", go online. Expected: after reconnect an `asset_removed_in_flight` goes out; the ack is `SUCCESS` or `FAILED` / `NOT_FOUND`; the chip goes either way.
- [ ] **Step 7: A conversion that works.** Attach an image wider than 3000px. Expected: `asset_ready` with `compatStatus: "PENDING"`, then a `hydrate_attachment_by_id_ack` with two blocks and `asset_compat_ready` with `compatStatus: "ACTIVE"`; the row is `ACTIVE`.
- [ ] **Step 8: A conversion that cannot work.** Attach a DOCX (Adobe's webhook is https-only, so the submit fails on dev). Expected: `asset_ready` with `PENDING`, one failed submit in the log, `asset_compat_error` with `compatStatus: "FAILED"`, the row `FAILED`, and no `asset_upload_complete_error`.
- [ ] **Step 9: Removed while converting.** Attach an image wider than 3000px and click "X" as soon as it is ready. Expected: the removal ack is `SUCCESS`; no `asset_compat_ready` follows; no object at `…/converted/att_<id>.*`.
- [ ] **Step 10: Report to Andrew** what each step showed, including any that did not match.

## Not in this slice

- Lifting the composer's upload state (the tasks in `asset-context.tsx` and the previews in `use-assets.ts`) into an external store under `apps/web/src/state`, read with `useSyncExternalStore`, with the contexts kept intact. Andrew, 2026-12-10: "that's for another feature set."

- Telling a person's other open tabs that an attachment was removed. The ack goes to the socket that asked; another tab's copy stays until it rehydrates.

- `ORPHANED`, recovery on return, the handshake housekeeping and the sweep (including finding an abandoned object by its `draft` metadata when the draft map is empty).
- A server handler for the client's `asset_upload_complete_error`, and a decision on whether a lost upload's row is deleted or kept as `FAILED`.
- A deadline for an Adobe webhook that never arrives.
- Deleting objects when a conversation is deleted.
- `asset_upload_prepare` (kept, unhandled, by Andrew's choice).
