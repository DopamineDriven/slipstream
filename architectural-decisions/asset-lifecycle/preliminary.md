# Asset lifecycle — preliminary

The plan for the first slice (removal and compat frames) is `game-plan.md` in this folder, written 2026-12-10.

2026-12-09. Groundwork only: how uploads behave today, what the STT lane does that this should follow, what is settled, and what is still open. Nothing here is built. The design doc comes after the open decisions in §6 are made.

## 1. Why

Andrew, 2026-12-07 and 2026-12-09: an attachment needs a real lifecycle. Canceling an upload mid-flight, removing an asset after it uploaded, and recovering one are separate things, and none of them exists. `packages/types/src/contract/stt-events.ts` is the guide. Uploads that were never sent "shouldn't exist or they should utilize a similar approach to recover and recovered STT dictation", and `AssetStatus` should gain `ORPHANED`.

## 2. How it works today

### Client (`apps/web/src`)

- **Add.** `hooks/use-assets.ts` holds the composer's previews in React state. `context/asset-context.tsx` `registerAssets` sends `asset_attached` or `asset_paste` with a `draftId` (`userId~conversationId~batchId~ordinal`) and the `batchId`.
- **Upload.** On `asset_upload_instructions` it PUTs the file with an `XMLHttpRequest` (`asset-context.tsx:211`), then sends `asset_upload_complete`, or `asset_upload_complete_error` if the PUT failed. The request object is created inside a promise and kept nowhere, so nothing can abort it.
- **Remove.** The "X" calls `assets.remove` (`use-assets.ts:118`, wired at `ui/chat/chat-input/index.tsx:642`). It filters the preview out of local state. No event is sent and the upload is not stopped.
- **Send.** `chat-input/index.tsx:417` sends the `batchId` when at least one preview is still shown, then clears the previews and ends the batch. Send is gated on the shown previews being ready (`:231`), so removing an in-flight one unblocks the send while its upload carries on.
- **Reload.** Previews are React state and are gone. The rows stay.

### Server (`apps/ws-server/src`)

- **INIT** (`resolver/asset-attach-or-paste.ts`): creates the base row (`status: REQUESTED`, `compatStatus: PENDING`, `batchId`, `draftId`, ordinal from the draft id) and returns a presigned PUT. The expiry passed is `604800`, which is 7 days in seconds; the comment beside it says 1 hour.
- **Complete** (`resolver/asset-complete.ts`): finalize, one specs read, the ORIGINAL block and its metadata row, `status: READY`, registry write, `asset_ready`, then the compat trigger.
- **Send** (`prisma/utils.ts:777` and `:835`): the message takes every row of the batch, `where: { batchId, userId }` (new chat) or `{ batchId, userId, conversationId, messageId: null }`. There is no status filter.
- **Handled asset events** (`resolver/dispatch.ts:78`): `asset_attached`, `asset_paste`, `asset_upload_complete`, `asset_upload_progress`, `asset_fetch_request`. `asset_upload_abort`, `asset_upload_complete_error` and `asset_upload_prepare` have no handler; the client sends the last two.
- **Statuses written:** `REQUESTED` and `READY`, nothing else. `attachmentFilter` (`prisma/utils.ts:753`) excludes `FAILED`, which no lane writes. The other seven values of `AssetStatus` are unused.
- **Deletes:** none. No attachment row is ever deleted or marked. The hydration registry (`prisma/attachment-hydration.ts`) has no delete lane, and it hydrates unsent rows on every connection, under their conversation or in the new-chat bucket.

## 3. What goes wrong today

| # | What the person does | What happens |
|---|---|---|
| 1 | Removes one of several attachments, then sends | The removed one is still in the batch, so it is attached to the message and sent to the model. |
| 2 | Removes an attachment mid-upload | The upload finishes, the row goes `READY`, and case 1 applies. |
| 3 | Removes every attachment, then sends or leaves | No `batchId` is sent. The rows stay `READY` and unsent for good. |
| 4 | Removes everything, then adds new files | The batch id is reused, so the removed rows ride along with the new ones. |
| 5 | An upload fails or never completes | The row stays `REQUESTED` with no block. `attBlockConvoHistory` throws on it, so the whole send fails. |
| 6 | Reloads with attachments in the composer | The previews are lost; the rows stay unsent and unreachable. |

Dev today (uploads and pastes only): 446 sent rows, 28 unsent (26 `READY`, 2 `REQUESTED`), the oldest from 2025-08-29. Prod is uncounted.

## 4. The STT lane, as built

Source: `packages/types/src/contract/stt-events.ts`, `apps/ws-server/src/prisma/stt.ts`, `resolver/stt.ts`.

**Two columns, not one.** `status` says how the job went (`QUEUED` → `GENERATING` → `COMPLETED` / `INTERRUPTED` / `FAILED` / `CANCELED`). `couplingStatus` says where the row stands with its message:

| `couplingStatus` | Meaning |
|---|---|
| `PENDING` | recording, nothing to couple yet |
| `DECOUPLED` | done, waiting for a message |
| `COUPLED` | terminal: sent with its message |
| `RECOVERABLE` | canceled or interrupted, can be brought back until `recoveryExpiresAt` |
| `ORPHANED` | terminal: will never be sent |
| `FAILED` | terminal: provider or internal error |

**Events, always a pair keyed by `draftId`, the reply carrying the server's verdict:**

| C→S | S→C | What it does |
|---|---|---|
| `stt_user_cancel` | `stt_user_canceled` | Finished with text → `RECOVERABLE` for 1 hour. Anything else → `ORPHANED`. The keep-or-drop decision and the write are one guarded `updateMany`. |
| `stt_user_restore` | `stt_user_restored` | `RECOVERABLE` and unexpired → `DECOUPLED`. `status` is left alone as a record of what happened. |
| `stt_user_recover` | `stt_user_recovered` | Lists what is recoverable: all, new-chat only, or one conversation. |
| `stt_user_rehydrate` | `stt_user_rehydrated` | After a reload: the most recent unsent batch from the last 24 hours, so the composer can rebuild. |
| — | `stt_user_interrupted` | Server-side failure: kept text → `RECOVERABLE`, none → `FAILED`. |

**Housekeeping.** Rows are append-only: tombstoned, never deleted, so a batch's ordinals stay contiguous. Per user at handshake, plus an interval sweep: expired `RECOVERABLE` → `ORPHANED`; unsent `DECOUPLED` older than 24 hours → `ORPHANED`; `PENDING` older than 24 hours → `FAILED`. Sending couples the whole batch with `where: { batchId, userId, couplingStatus: "DECOUPLED" }`, so a tombstoned row can never be sent.

## 5. Where assets differ from dictations

- **There are bytes.** A dictation's tombstone blanks `content`. An asset's object stays in a versioned S3 bucket until something deletes it, and `(upload|pasted)/…` keys are public through the CDN.
- **An abort cannot stop the bytes.** The presigned URL stays valid after the row is tombstoned, and an XHR abort can lose the race with the PUT. The server has to expect `asset_upload_complete` for a row it already marked, and decide what to do with the object.
- **"In flight" is the client's view.** By the time an abort arrives the row may already be `READY`. The handler has to read the row, as `dictationCancel` does, not trust the event's name.
- **Work continues after `READY`.** The compat step (sharp, or Adobe's webhook for documents) can finish after a removal and write a COMPAT block onto a tombstoned row.
- **One status column.** `Attachment` has `status` only, with ten values of which two are written. `Dictation` separates job from coupling and has `terminationReason` and `recoveryExpiresAt`.
- **`(batchId, ordinal)` is unique** on `Attachment` since the prune, as it is on `Dictation`. A tombstoned row keeps its ordinal; a deleted one frees it.
- **Caches.** The attachment registry, `assetDraftCacheByDraftId` and the client's hydrated store would each need a way to drop or re-status a row. None has one.

## 5a. How an upload ends up unsent

Andrew's list (2026-12-10): the connection drops (lost service); the person navigates to another page; the tab or window is closed; the session expires and they are sent to sign in. Today "nothing currently associates any input typed or attachments with a given route": it is dropped, and "only dictations are preserved and offered to be restored on return".

What the server can see of those:

| Cause | What the server observes |
|---|---|
| Lost service, tab closed, session expired, reload | The socket closes. The four look alike. |
| Navigation inside the app | Nothing. The socket stays open. |

In none of them can it tell "gone for good" from "coming back". So unlike a removal, orphaning is not an event: it is a clock running on an unsent row. STT works the same way for unsent dictations: per-user housekeeping at handshake (`resolver/connection.ts:53`) and a 5-minute sweep (`src/index.ts:509`). The socket's `close` handler does nothing for assets today.

The state the upload was in when the person left decides what is left behind:

- **Finished** (`READY`, has its block): the row holds everything needed to offer it back.
- **Not finished** (`REQUESTED`, no block): nothing to offer back. The upload goes straight to S3 and does not depend on the socket, so the object can land after the person is gone, with no `asset_upload_complete` to follow.
- **The server can tie that object back to its row, but has no direct pointer to it.** Andrew, 2026-12-10: the base row is created when the URL is signed, so `draftId` and `batchId` are persisted from the start. The same two values are stamped on the object: `generatePresignedUpload` (`packages/storage-s3/src/s3/index.ts`) signs the metadata `u`, `conv`, `batch`, `draft`, `origin` and `filename` into the upload, and a `HeadObject` on a dev paste shows all six on the stored object. What the row lacks since the prune is the key. The key is `:origin/:userId/:epochMs-:filename`, and the fast path to it is `assetDraftCacheByDraftId` (`resolver/asset-attach-or-paste.ts:23`), an in-memory map cleared on completion and lost on a restart or deploy. Without the map: list the user's prefix narrowed by the row's `createdAt` (the key's epoch is taken a few milliseconds before the row is written) and match the object's `draft` metadata. S3 cannot search by metadata, so it is a short listing plus a head per candidate.
- **What that makes possible:** an in-flight removal can delete an object that landed, even after a restart, and a sweep can find the bytes of an abandoned upload.
- **Not wanted:** the server finishing an interrupted upload on the person's behalf. I proposed it; Andrew, 2026-12-10: "if it's interrupted mid-upload and never completes due to loss of service on the client (which results in a disconnect from the server) then it's lost. that's that."

## 6. Settled, and open

**Settled (Andrew):**

- Two separate events: one for an in-flight upload, one for an asset that already uploaded. (2026-12-07)
- `AssetStatus` gains `ORPHANED`. The schema change and migration are his. (2026-12-07)
- Unsent uploads either should not exist or follow STT-style recovery. (2026-12-07)
- The STT events file is the model: paired frames, keyed by `draftId`, server's verdict in the reply. (2026-12-09)
- Event names are his to settle. `asset_upload_abort` / `asset_upload_aborted` already exist in the contract with no handler; he floated `AssetRecover` / `AssetRecovered`.
- First draft of the frames, his, in `packages/types/src/contract/asset-events.ts` (2026-12-10): `asset_removed_in_flight` / `_ack`, `asset_removed_post_completion` / `_ack`, `asset_compat_init`, `asset_compat_complete`. The acks report `deletedFromS3` and `deletedFromDatabase`, so a removal deletes the object and the row.
- `ordinal` is its own field on the frames, although `draftId` contains it. (2026-12-10)
- Ordinals are append-only. A deleted row leaves a gap; the number is never reused. (2026-12-10) Consequence: anything that works out the next ordinal takes the highest plus one, never a count.
- A sent asset cannot be removed on its own: "if it's already sent then that's that." Deleting the whole conversation is the only way. The removal events are for the composer only and refuse a row that has a `messageId`. (2026-12-10)
- Ack shape as it stands in discussion (2026-12-10): each store reports for itself, `s3Deletion?` / `databaseDeletion?` as `"SUCCESS" | "FAILED" | "REFUSED"` (`REFUSED` is Andrew's addition: the server chose not to delete, as for a sent asset) with a reason beside each; absent means nothing to do there or not reached. The removal took effect exactly when `databaseDeletion` is `"SUCCESS"`. Handler order proposed: read the row, delete the object, delete the row.

- No separate `asset_compat_init`: the compat verdict rides on `asset_ready` as a field. (2026-12-10) It is known when that frame is built: `handleCompatStat` (`resolver/asset-compat.ts:60`) returns `ALIASED` or `PENDING` before the row is written. `asset_compat_complete` stays its own frame for when a `PENDING` one resolves. Two facts that frame depends on: the compat writers (`image/index.ts`, `pdf/index.ts`) send the client nothing and do not touch the registry when they finish, and no lane writes `compatStatus: "FAILED"`, so a failed conversion stays `PENDING` for good.

- A conversion gets one attempt. If it fails it stops at `FAILED`; there is no retry. (2026-12-10; he first allowed "maybe once" and then dropped it: "not sure what retrying would do especially for the image service which is controlled internally end-to-end".) Andrew first leaned to flipping it back to `ALIASED` and then agreed to keep `FAILED`: every reader already takes the ORIGINAL block for anything that is not `ACTIVE` (`models/index.ts:126`, `apps/web/src/lib/att-blocks.ts:21`), `ALIASED` keeps meaning that the original is fit for a model, the document store lane already has a `SKIP_COMPAT_FAILED` arm (`store/workup.ts:161`), and the rows stay findable.

- An upload that never completes is lost. It is not finished by the server and not offered back. (2026-12-10) His reason: user uploads happen on the client, straight to S3, "never on the websocket server, because we're not transmitting asset bytes over the wire". The server signs the URL and is told the outcome; it never holds the bytes. So it learns an upload's fate from exactly two things: a frame from the client (`asset_upload_complete` or `asset_upload_complete_error`), or silence.
- What becomes of a lost upload's row, my default until he says otherwise: deleted like a removal (a gap in the ordinals, no filter on the batch joins), on the client's error frame while the page is open and by handshake housekeeping for `REQUESTED` rows past a cutoff. The alternative is keeping it as `FAILED` with a status filter on both joins.
- Scope, my assumption until he says otherwise: attachments only. Restoring typed text after navigation is not part of this work (asked twice, not taken up).

- **First slice (2026-12-10):** only the frames Andrew added: the two removal pairs, `compatStatus` on `asset_ready`, `asset_compat_ready` and its failure frame. Recovery on return, `ORPHANED` and the sweep come after.
- **Contract cleanup alongside it, his to do (2026-12-10):** remove `asset_deleted`; the fetch lane (`asset_fetch_request` / `_response` / `_error`, never used); the two deprecated frames (`asset_upload_request` / `_response`). Tied to those: `resolver/asset-fetch.ts` sits in the resolver class chain (`asset-complete.ts:13` extends it, and it extends `asset-attach-or-paste.ts`), so removing it re-parents `ResolverAssetCompleteService`; the `on("asset_fetch_request")` binding (`resolver/dispatch.ts:347`) and the switch case (`:81`); a stub per event in both client registries (`apps/web/src/utils/chat-ws-client.ts`, `packages/cli/src/chat-ws-client.ts`); the re-exports in `packages/types/src/contract/index.ts` and `packages/types/src/index.ts`; the name list at `resolver/dispatch.ts:178`. `asset_uploaded` is only sent from the fetch file. Also dead, not on his list: `asset_upload_abort` / `asset_upload_aborted` (replaced by the in-flight pair) and `asset_batch_upload`. `asset_upload_prepare` is sent by the client (`context/asset-context.tsx:343`) and handled by nothing.

- **Adobe is being replaced for document conversion, format by format** (Andrew, 2026-12-10): Word first, then Excel, then PowerPoint. The Word converter is `docx2pdf` in the assetdown workspace (`~/dev/rust/assetdown/BRAINSTORM/phase-three/docx-to-pdf.md` and its plan beside it), to be published as `@d0paminedriven/docx2pdf`; it is being built now and is not wired into this repo. What it means here, once it lands: a Word document converts inside `handleAssetUploadComplete`, awaited like an image, with the handler's `ws` in scope, so it settles through `settleCompat(..., ws)` directly. Its report says whether the PDF is `complete`; when it is not, the platform can still send that document to Adobe. The webhook path and `documentCompatSocketRegistry` then serve only that fallback and the formats not yet covered. It also runs on a development machine, so the dev check that expects a DOCX to end `FAILED` holds only until then. One thing for slice two: a hostile file can abort the server process mid-conversion (measured in that plan's ledger), which leaves a row at `PENDING`; the same deadline that covers a webhook that never arrives would cover it.
  The measurements, from that work (2026-12-10): tables nested 997 or more deep abort the process with a stack overflow, which cannot be caught; a 2 KB file whose picture header claims 100,000 pixels square converts using 29 GiB; a 1 MB file with a part inflating to 1 GiB uses 9.7 GiB. The server task has 5 GB (`infra/ws-server-taskdef.json`), so the last two get the container killed as well. Andrew judged the nested-table case unrealistic and kept the crate free of any gate; the spec leaves isolation to the platform. My recommendation for the day it is wired in, not decided: convert in a separate long-lived process (a worker thread shares the process and does not help), with a wall-clock deadline, and settle a dead or late conversion as `FAILED` or hand it to Adobe. The image converter is in the same position today: sharp runs in the server process with `limitInputPixels: false` (`image/index.ts:215`).
  Andrew's direction (2026-12-10): the reader looks first and he refuses to convert what it flags. `docxdown` already refuses content nested more than 64 levels (`MAX_DEPTH`, `body.rs`) and a part past 64 MiB, and it reports each picture's claimed width and height from its header (`ooxmldown::image_info`). On this side a refused document is one more failed conversion: `settleCompat` with `FAILED` and the reason, one attempt, `asset_compat_error` to the client, the original to the model.

**Open:**

1. **Which recoveries exist.** A removal is a delete, so there is no undo for a removed asset (my reading of the draft acks; not yet said in so many words). Still open: rebuilding the composer after a reload, and what happens to uploads that are never sent.
2. **Where the state lives.** More values on `AssetStatus` (`ORPHANED`, and `RECOVERABLE` if there is a window), or Dictation's shape on `Attachment` (`couplingStatus`, `terminationReason`, `recoveryExpiresAt`).
3. **What keeps a tombstoned row out of a send.** A status filter on the two batch joins (declined once, before tombstones were on the table), or taking the row out of the batch.
4. **The bytes.** A composer removal deletes the object (settled above). Still open for an orphaned row: keep the object, delete it, or leave it to a bucket lifecycle rule. Also open: a conversation delete (`apps/web/src/orm/user-message-service.ts:442`) removes rows only; the attachment rows cascade and every object stays in S3 with nothing pointing at it. Neither app calls the storage package's `deleteObject(bucket, key, versionId?)` today. No S3 delete happens without Andrew's say.
   Permissions are not a blocker: the server signs S3 calls with `AWS_ACCESS_KEY_S3`, which Andrew confirmed (2026-12-10) holds the same values as `AWS_ACCESS_KEY`, his admin user's key. The other side of that: IAM will not stop a mistaken delete, so the handler's own checks are the only guard (bucket and key taken from the row, never from the event; the key's user segment matched to the session's user; the version id always given).
5. **Late writers.** What `asset_upload_complete` and the compat step do when they find the row tombstoned.
6. **Windows.** STT uses 1 hour for a cancel and 24 hours for unsent work.
7. **Existing unsent rows.** What the first sweep does with the 28 on dev and whatever prod holds.
8. **Failed uploads.** Whether `asset_upload_complete_error` gets a handler that writes `FAILED`, which would also close case 5 in §3.
