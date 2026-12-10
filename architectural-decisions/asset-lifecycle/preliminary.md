# Asset lifecycle — preliminary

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

## 6. Settled, and open

**Settled (Andrew):**

- Two separate events: one for an in-flight upload, one for an asset that already uploaded. (2026-12-07)
- `AssetStatus` gains `ORPHANED`. The schema change and migration are his. (2026-12-07)
- Unsent uploads either should not exist or follow STT-style recovery. (2026-12-07)
- The STT events file is the model: paired frames, keyed by `draftId`, server's verdict in the reply. (2026-12-09)
- Event names are his to settle. `asset_upload_abort` / `asset_upload_aborted` already exist in the contract with no handler; he floated `AssetRecover` / `AssetRecovered`.

**Open:**

1. **Which recoveries exist.** Undo of a removal within a window; rebuilding the composer after a reload; both; or neither (removal is final and unsent rows are swept).
2. **Where the state lives.** More values on `AssetStatus` (`ORPHANED`, and `RECOVERABLE` if there is a window), or Dictation's shape on `Attachment` (`couplingStatus`, `terminationReason`, `recoveryExpiresAt`).
3. **What keeps a tombstoned row out of a send.** A status filter on the two batch joins (declined once, before tombstones were on the table), or taking the row out of the batch.
4. **The bytes.** Keep the object, delete it when the row is orphaned, or leave it to a bucket lifecycle rule. No S3 delete happens without Andrew's say.
5. **Late writers.** What `asset_upload_complete` and the compat step do when they find the row tombstoned.
6. **Windows.** STT uses 1 hour for a cancel and 24 hours for unsent work.
7. **Existing unsent rows.** What the first sweep does with the 28 on dev and whatever prod holds.
8. **Failed uploads.** Whether `asset_upload_complete_error` gets a handler that writes `FAILED`, which would also close case 5 in §3.
