# Continuity — 2026-12-10 (late) — Claude Fable 5.2

Read first, in this order: this note; `architectural-decisions/asset-lifecycle/game-plan.md` (slice one: every task ticked, deviations and the dev-run table recorded per task); `architectural-decisions/asset-lifecycle/preliminary.md` (current state, the STT lane as built, everything settled, what is open); `CONTINUITY/2026-12-09/anthropic/claude-fable-5-2.md` (the attachment-block cutover, done). Where they differ, this note wins. This file replaces the earlier 2026-12-10 note.

## Working rules (all still in force)

- Branch `attachment-blocks`. Never pull or push. Commit only when Andrew asks. He commits when he chooses; check `git log` and `git status` for what he has taken.
- **Prod: nothing without his word, each time, reads included.** Dev DB reads are fine; dev writes and S3 deletes outside the app's own handlers on his say.
- Gates: `pnpm typecheck` and `pnpm lint` from the package root (`apps/ws-server`, `apps/web`). Builds only by root script (`pnpm build:storage-s3`), never `--filter`, never inside a package. No prisma CLI. Formatting is not a gate.
- He edits the same files while I work: re-read before a scripted edit (asserted replacements have aborted several times because he had already changed the text). Never revert his version.
- A "why …?" from him is usually a correction: answer, recommend, change on his yes. Name any line of his I remove.
- His helpers first: `PrismaFlexi` (`prisma/types.ts`), `urlParseNonCompat` / `urlParseCompat`, the include / select getters in `prisma/utils.ts`.
- Handlers stay linear: one method, named const frames with `satisfies EventTypeMap[…]`, no closure helpers, copy twice before sharing. Every frame goes out with `ws.send` (he had my `sendToUser` removed).
- No size caps. Redis resumability is his and deferred.
- Driving Chrome: allowed ("my session is still valid"). I start the dev servers from the repo root (`pnpm run:ws-server`, `pnpm run:web`; web is port 3030, ws 4000), hook `WebSocket.prototype.send` in the page to read frames, attach files by building a `File` in page JS and setting it on `input[type=file]` (index 0 documents, 1 images) with a `change` event. Stop the servers and close the tab afterwards (`pkill -f "turbo dev --filter=@slipstream/…"`, then kill the port).

## Done and live

- **Attachment-block cutover on prod** (2026-12-09): gap backfill, prune, deploy, two `ALIASED` flips, TTS tags. He redeployed after the `...getIt` spread fix (`gemini/interactions-sse.ts`, `gemini/chat.ts`, `meta/responses-image.ts`). Still not run on prod, each needs his word: `conversationId` on 200 generated rows; real compat copies for three `PENDING` rows (HEIC, GIF, DOCX); 3 TTS ordinal ties; the peaks' third decimal.

## Asset lifecycle, slice one: built and run on dev, nothing committed by me

All ten tasks of `game-plan.md` are done. Files I touched:

- `packages/storage-s3/src/s3/index.ts`: `deleteObjectVersion`, `objectMetadata` (package rebuilt). Probe: `apps/ws-server/src/test/s3-delete-version.ts`.
- `apps/ws-server/src/prisma/attachment.ts`: `findRemovableAttachmentById` (`findUnique`), `deleteUnsentAttachment` (guarded `deleteMany`, drops the registry entry itself), `markCompatFailed`. His: `findRemovableAttachmentByDraftId` (parses batch id + ordinal off the `draftId`, `findUnique` on `batchId_ordinal` with `userId`). `prisma/attachment-hydration.ts`: `deleteRegistryAttachment`. `prisma/types.ts`: `PrismaFindRemovableAtt`. The select is his `attachmentSelectForRemoval` in `prisma/utils.ts`.
- `resolver/asset-removed-post-completion.ts`, `resolver/asset-removed-in-flight.ts`: the two handlers (object version(s) first, then the row; sent rows refused; a `stage` variable picks which store the `catch` reports).
- `resolver/asset-complete.ts`: one early row read (removed row → delete the object, no frame; another user's row → ignored); `settleCompat(userId, attachmentId, outcome, error?, ws?)`; `documentCompatSocketRegistry` (attachmentId → uploader's socket, for the Adobe webhook); one conversion attempt, then `FAILED`; a Redis publish beside the two compat sends (added before he said to leave Redis; still there).
- `resolver/asset-attach-or-paste.ts`: INIT failure deletes the row it created; attach reads `ordinal` from the event.
- `image/index.ts` (`convertImage` returns `"ACTIVE"`, deletes its upload on a failed write), `pdf/index.ts` (webhook returns the job, deletes the PDF when the row is gone), `ws-server/index.ts` (`finishDocumentCompat`, `settleCompat` on the resolver slot).
- Web: `state/attachments/store.ts` (`remove`) + `tests/attachment-registry-store.test.ts`; `context/attachment-registry-context.tsx`; `context/asset-context.tsx` (abortable XHR, `removeAsset(previewId): Promise<"REMOVED" | "KEPT">`, held removals, ack / instructions-error listeners, reconnect resend, unknown-draft instructions answered with a removal); `hooks/use-asset-metadata.ts` (`"removing"`); `ui/chat/chat-input/index.tsx` (`handleRemoveAttachment`); `ui/chat/attachment-preview/index.tsx` (dim + disabled rule).
- Also at his request: the ten-attachment cap removed (`hooks/use-assets.ts` `max` option and `max: 10` in `chat-input`).

**Dev run (through his Chrome), all verified against the dev DB and S3:** remove uploaded, remove mid-upload (150 MB), one of three removed then send, send gate (disabled 6 ms after the click, enabled at 185 ms), conversion to `ACTIVE` with both frames, removing an `ACTIVE` asset, DOCX → `FAILED` + `asset_compat_error` on dev, removed while converting, upload landed without completion: all pass. Not run: offline "X"; a late completion whose object is still there. One conversation left on dev: `cwheatyr06af6jsg1lwe3ylx`.

**Open finding, not attributed (he said to leave it):** React "Maximum update depth exceeded" from the composer textarea's `onChange` when typing with chips present; not without. `useAssetMetadata` is mounted twice and re-reads files when its state changes.

**Contract line still his:** `AssetCompatReady.compatStatus` allows `FAILED`; the server only sends `ACTIVE`.

## Decisions from this stretch

Hard delete, no undo; ordinals append-only with gaps, `ordinal` on the frames; sent assets never removable; ack = `s3Deletion?` / `databaseDeletion?` (`SUCCESS | FAILED | REFUSED`) + `s3Reason?` / `databaseReason?`; `FAILED` kept distinct from `ALIASED`; one conversion attempt, no retry; an upload that never completes is lost; typed text out of scope; registry drop inside `deleteUnsentAttachment`; `asset_upload_prepare` kept unhandled; send is gated while a removal is pending (existing `attachmentsReadyForSend`).

## Slice two (not planned)

`ORPHANED` on `AssetStatus` (his schema change); recovery of finished unsent uploads on return (my 24-hour proposal is unanswered); handshake housekeeping + sweep; a handler for the client's `asset_upload_complete_error` (my default: delete the lost row); a deadline for a conversion that never settles (Adobe webhook, or a crashed process); deleting objects on conversation delete; other tabs.

## Threads opened after the run

1. **Audio uploads (mp3, wav).** Assessed, not started. Pipeline, `Audio` row with peaks, and Gemini's formatter (`gemini/interactions.ts:108`) already handle `AUDIO`. Missing: the composer's file inputs and `allowedTypes`; an audio chip; provider gating (nothing reads the tables in `packages/types/src/formats.ts`); thirteen other formatters have no audio arm (fallback: markdown link, as `meta/workup.ts` does); Meta native binding; OpenAI needs a docs check (table lists none; he believes it accepts; base64 would break his rule). Order proposed: Gemini only → link fallback → Meta → OpenAI.
2. **Previews on mimedown-wasm.** He wants better composer previews. Use `MimeWorker` from `@d0paminedriven/mimedown-wasm/worker` (threadless build in a Web Worker). His script `apps/web/src/scripts/mimedown-worker.ts` copies `worker.js` + `worker.wasm` to `apps/web/public/workers/mimedown/`, wired into `predev` / `prebuild` (`mimedown:worker`). Verified: files identical to the package's, served 200 with `max-age=0` + ETag, worker ready in 170 ms in Chrome, `specs` and `waveform` (1024 peaks) answered on a generated WAV. To do: gitignore `public/workers/mimedown/`; the bundled `MimeWorker` import through Next is untested; prod build, Firefox, Safari untested. Reuse `ui/chat/playback/audio-player.tsx` (`size="sm"`, ghosted pending state) and `ui/chat/waveform/index.tsx`. Sequencing against audio uploads is unanswered.
3. **`FileMimeWorker extends MimeWorker`** (Astra's sketch, `specsForFile(file, signal)` ranged loop). He asked my take; I agree class-based, one shared instance. My review, owed to him: pass `{ fileName: file.name, retryOnUnknown: true }` as the server does; cap the rounds (server: 8) and return whether the answer is complete (`needs === null`), since two branches return a partial answer silently; for audio stop ranging and read the file once, and add a waveform method (`waveformAsync(bytes, { peakCount: 1024 })`); `readPiece` should be a private method, not a closure; the signal only stops between steps, and `terminate()` must never be used to cancel one file on the shared worker; construct it only in the browser (not at module scope, SSR has no `Worker`); `fromEnd` is only set when the size is unknown, so ignoring it is fine with `file.size`. The server's reference loop is `apps/ws-server/src/range/index.ts:206`.
4. **Upload state store.** Planned, another feature set: composer tasks + previews into `apps/web/src/state` with `useSyncExternalStore`, contexts kept as facades. Memory: `project_asset_upload_state_store_planned`.
5. **docx2pdf replacing Adobe** (assetdown workspace, another session). Spec and plan in `~/dev/rust/assetdown/BRAINSTORM/phase-three/`. When wired in: convert inside `handleAssetUploadComplete`, settle through `settleCompat`; he will refuse to convert what `docxdown` flags (depth over 64, part over 64 MiB, a raster picture with no stated size or one that claims more than its bytes hold); SVG and TIFF sizes are not read by `ooxmldown::image_info` yet. I recommended a child process on the platform; undecided. Memory: `project_adobe_replacement_docx2pdf`.

## Memory notes added today

`project_adobe_replacement_docx2pdf`, `project_asset_upload_state_store_planned`; `project_asset_cancel_events_post_refactor` updated (it still says "nothing built yet" in the index line: slice one is built).
