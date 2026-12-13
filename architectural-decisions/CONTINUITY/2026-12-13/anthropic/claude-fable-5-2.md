# Continuity note — 2026-12-13 (claude-fable-5-2)

Written at 6% context. It follows `CONTINUITY/2026-12-10/anthropic/claude-fable-5-2.md`, which covers the attachment-block cutover and slice one of the asset lifecycle (removal + compat frames). Read that one for anything before 2026-12-11.

**Next up, by Andrew's word:** the client-minted conversationId migration, after scoping all the pieces first. See the last section.

## Working rules (unchanged, still in force)

- Never pull from or push to the remote; commit only when asked. Never run prisma CLI commands.
- Nothing runs against prod without Andrew's word, each time, reads included. He gave the method on 2026-12-12: `psql` with `DATABASE_URL` read at run time from `packages/credentials-service/.env` (strip `pool=true`, add `sslrootcert=system`, wrap in `BEGIN TRANSACTION READ ONLY`). Never type, print or store the value. Treat that as the method, not a standing permission.
- Builds only through root scripts. Typecheck with `pnpm typecheck` from the package; lint is `oxlint`. Do not re-verify his builds.
- Brief him on which files a change touches before editing high-traffic files; name deletions of his lines before making them. He often edits the same file at the same time: re-read before editing and never revert his version.
- He uses the `setResolver` slot on `WSServer` sparingly; do not add members to it without raising it first.
- `apps/ws-server/private/` is gitignored and holds fonts that must never be committed (the repo is likely public).
- Check state on disk (`git status`, `git log`) before assuming what is committed: he deployed from the working tree on 2026-12-12 and I do not know what he has committed since.

## Work done 2026-12-11 to 2026-12-13

### 1. Composer metadata now comes from mimedown in a worker

- `apps/web/src/utils/mimedown-worker.ts`: `FileMimeWorker extends MimeWorker` (Andrew's file, I wrote parts).
  - `specsForFile(file, signal)` reads the file whole and calls `specsAsync` once. Each arm returns `{ specs, mime, ext, facts, detail, sound, type }` with `type` of `IMAGE | DOCUMENT | AUDIO | VIDEO | UNKNOWN`; `facts` is the narrowed mimedown facts; `sound` is the waveform outcome for audio and for video with `hasAudio`.
  - His helpers `documentDetail`, `imageDetail`, `filterForDocumentPaperSize`; my `metadataFromSpecs(got)` returning the `MetadataUnion<"C->S">` shape (mirrors `specsWorkup` in `apps/ws-server/src/prisma/attachment.ts`, minus `cdnUrl`); `export type FileSpecs`.
- `apps/web/src/hooks/use-asset-metadata.ts`: worker held in a ref, created on the first file, terminated on unmount; each attachment read once (`startedRef`); pushes wire metadata through `setAssetMetadata`.
- `apps/web/src/context/asset-context.tsx`: `setAssetMetadata(previewId, metadata)` + `metadataByPreviewIdRef`; both completion sends read from it. `UploadTask.metadata` is gone.
- `apps/web/src/ui/chat/attachment-preview/index.tsx` and `chat-input/index.tsx` updated to the new shape; the two `enriched` maps are gone.
- Nothing in `apps/web/src` imports `@d0paminedriven/metadata` any more. Still open: the dependency lines in both `package.json` files and the catalog, and five ws-server test scripts that import it.
- Why whole-file: in mimedown 0.14.0 the ranged read asks for the whole file on MP4, MOV, MP3, PDF and DOCX, and MKV/WebM answer `needs: null` with short facts. Memory: `project_mimedown_ranged_reads_whole_file`.

### 2. Contract (Andrew's)

- `packages/types/src/contract/workup.ts`: `MetadataUnion<D extends "C->S" | "S->C" = "S->C">`, with `MetadataUnionCToS` (Rm'd singletons) and `MetadataUnionSToC`.
- Open: the four client-to-server events in `asset-events.ts` (`AssetPasteEvent`, `AssetAttachedToMessage`, `AssetUploadComplete`, `AssetUploadCompleteError`) still say bare `MetadataUnion`. Once they say `"C->S"`, the two `as EventTypeMap[...]` casts on the sends in `asset-context.tsx` can become `satisfies`. The server still ignores the client's metadata.

### 3. Word documents convert in-process (docx2pdf)

- `apps/ws-server/src/index.ts`: one `DocxPdf({ maxPicturePixels: 100_000_000 })` built in `exe()` and injected into `PdfService`. The number is mine; he has not confirmed it.
- `apps/ws-server/src/pdf/index.ts`: `convertDocx` returns `{ ok: true, pages, fonts }` or `{ ok: false, why, detail }` with `why` of `FETCH | REFUSED | NOT_WORD | ENGINE | INCOMPLETE`; it throws only when the PDF was made and could not be stored or recorded.
- `apps/ws-server/src/resolver/asset-complete.ts`: `.docx` goes to `convertDocx` first and settles inline; anything not finished goes on to Adobe; xlsx, pptx and `.doc` still go to Adobe.
- `apps/ws-server/src/resolver/asset-attach-or-paste.ts`: `ordinal` falls back to the end of the draft id when the frame has none, so an older web bundle still works.
- Deployed 2026-12-12 and verified on prod: a DOCX reached `ACTIVE` in about a second, producer `docxide-pdf`, all text in Times New Roman. A PPTX went through Adobe and reached `ACTIVE`; Andrew could open its PDF, which shows `settleCompat` ran.
- Not exercised: the fallback to Adobe for a document docx2pdf does not finish. No isolation yet: conversions run in the server process.

### 4. Fonts in the image (`Dockerfile`, runner stage)

- Free set: `fonts-liberation`, `fonts-crosextra-carlito`, `fonts-crosextra-caladea`, `fonts-noto-core`, `fonts-noto-cjk`.
- Microsoft core fonts via `ttf-mscorefonts-installer` from contrib (his licence call: use, not distribution).
- `COPY apps/ws-server/private/fonts/` (Wingdings 1 to 3) into `/usr/local/share/fonts/private/`.
- Decided against: his commercial fonts and Adobe Fonts.
- Engine facts (`docxide-pdf` 0.23.0, source in the cargo registry): a font is used only when the document names it or the engine lists it. Calibri and Cambria alias to Carlito and Caladea; there is no alias for Times New Roman, Arial or Courier New (the core fonts make that moot); Wingdings needs the real font; Greek typed in the Symbol font comes out as Latin letters regardless; Thai, Hindi, Arabic, and Hebrew in Calibri or Cambria lose their text and go to Adobe.

### 5. Retired and new model ids

- He added historic display names to five rosters (`packages/types/src/providers/{openai,anthropic,gemini,xai,meta}.ts`), mixin and class.
- I added a branch at the top of `getModelDisplayName` in `apps/web/src/lib/models.ts` that reads those historic maps first, so old messages keep their own model name.
- Possibly still open (he said "fixed" about the historic names, not these): `reasoningByModel` in `apps/ws-server/src/openai/responses-chat.ts` lists retired ids, has the typo `"gpt-5.6=sol"` and lacks ten current ids; `providerModelImageGenFacilitatingApi.openai` in `packages/types/src/models.ts` lacked the two `gpt-6.3-astra` ids. Check before raising again.

### 6. Lightbox investigation (2026-12-13, dev run)

- Viewing an attachment during the reply works in an existing conversation: the chip has the real id 0.4 s after send and the lightbox opens mid-stream.
- It fails for the first message of a new chat sent from home: the optimistic message has no attachments until `ai_chat_response`. Cause: the composer on `/chat/new-chat` auto-submits from `chat.initialPrompt` only (`chat-input/index.tsx`, the mount effect near line 299) with its own empty attachment list; `dynamic/index.tsx` restores `chat.initialAttachments` but only the dormant `queuedPrompt` path consumes it.
- Before sending, the composer chip is not a link at all.
- My advice to him: keep `attachmentId` as the lightbox key, not `draftId`; and consider minting the attachment id on the client too. He has not decided. I asked whether to patch the new-chat gap now or leave it for the refactor; unanswered.
- A CSS finding from the same area: in the dev build the composer chip's facts row computes to `display: none` on desktop because `.hidden` is emitted twice in `@layer utilities` and the second copy follows `.md\:flex`. Not touched.

## Next: client-minted conversationId migration

Andrew wants to scope every piece before building. Start from his own proposal, `architectural-decisions/client-minted-convoId/overview.md` (497 lines, dated 2026-10-04; §3 covers the ripple of the `"new-chat"` sentinel, which means both "no id yet" and "unbound row"). Pieces I already know touch it:

- Web navigation to `/chat/new-chat`: three call sites (`chat-input/index.tsx` twice, `dynamic/index.tsx` once) and the `sessionStorage` handoff (`chat.initialPrompt`, `chat.initialAttachments`, `chat.initialAttachmentsBatchId`).
- The chat store's parked `"new-chat"` store, the rekey and the `history.replaceState` URL swap. Memory says this router deception must not be simplified casually, and the `queuedPrompt` path is dormant but must not be pruned.
- `AssetProvider` (`activeConversationId` defaults to `"new-chat"`), draft ids (`userId~conversationId~batchId~ordinal`), the attachment registry's `"new-chat"` key on both client and server, and STT dictations, which send `conversationId: null` for a new chat.
- The server's persist path, which mints the id today, and the CLI, which also uses `"new-chat"`.
- The lightbox gap above sits in this path and would likely be fixed by the refactor.

## Leftovers

- Dev database: one test conversation titled "Vibrant Color Bars…" (three messages, one image each), plus the earlier one from 2026-12-10.
- Memory files touched: `project_adobe_replacement_docx2pdf`, `project_mimedown_ranged_reads_whole_file`, `reference_prod_db_psql`, `feedback_composition_root_di`; the index is near its size limit, so add to topic files rather than the index.
- Scratch scripts lived in the session scratchpad and may be gone; the checks were all run by placing a temporary file in the package and removing it.
