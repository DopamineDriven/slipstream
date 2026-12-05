# Continuity — 2026-11-29 — Claude Fable 5.2

Branch `attachment-blocks` (I created it; `main` is still at `885daf0` "stash"). Checkpoint commit `f5292c1`. The repo has **no remote**. **Commit locally only when asked, NEVER push.** Previous note: `CONTINUITY/2026-10-16/anthropic/claude-fable-5-1.md`.

The running record for this work is `architectural-decisions/resume/2026-11-28.md` (gitignored by Andrew's own `.gitignore` line). Read it first: §11 schema as written, §9 ordinals, §12 backfill + to-do, §13 checkpoint, stability findings and finalize findings, §10 Gallery (deferred). It supersedes `video-integration/audible.md` where they differ.

## Standing rules that mattered this stretch

- No prisma CLI, ever. Andrew migrates and generates.
- Propose bare lines for his type / contract / schema files; do not edit them unless asked. Name exactly what you would delete before deleting his fresh lines.
- He drives his own scripts step by step. When he asks for a query, give the query. I wrote whole lanes into his file once and had to back them out.
- Do not edit eslint / tsconfig / package scripts. Report tooling problems.
- CLAUDE.md hard rules: no `any`, no bare `as` (only `as const`), `satisfies`, `Array.of<T>()`, discriminated returns, no closure helpers in handlers, logger not `console.log` in services (scripts under `src/test` do log).
- Floats, not ints, for waveform peaks ("I want float, not int").
- Generated images never go through compat: compat is for user uploads only.
- DB writes on dev: look first, and only on his say-so.

## Tooling state (his, mid-upgrade; do not fix)

- Workspace compiler is TypeScript 7.1 (`node_modules/.bin/tsc`). Every `typecheck` script calls `tsgo`, which is not installed. Typecheck with `../../node_modules/.bin/tsc --noEmit -p tsconfig.json` from the package.
- ESLint cannot start: typescript-eslint rejects TS 7. Lint is unverified everywhere.
- Apps resolve `@slipstream/types` and `@slipstream/db` through `dist`. After a types source edit, the types package must be rebuilt before ws-server or web see it.
- `packages/img-gen` runs its tests in `prebuild`.

## What exists now

### Schema (committed in `f5292c1`, migration `20261128095910_phase_one_of_attachment_backfilling`, applied on dev)

- `AttachmentBlock` (`kind` ORIGINAL | COMPAT, `@@unique([attachmentId, kind])`, `cdnUrl` required, `checksum`). `Attachment.attBlocks`.
- `Image` / `Video` / `Audio` / `Document`: `attBlockId @unique` + `attBlock` (cascade), denormalised bare `attachmentId String?` and `cdnUrl`. `Video.posterId` / `Audio.posterId` optional, `SetNull`.
- `Attachment.ordinal Int @default(0)`, not unique. No ordinal on the block.
- `Poster`: `PosterPurpose` (VIDEO_THUMBNAIL, ALBUM_ART, PROFILE_COVER), `PosterSource` (EMBEDDED, FRAME, PROVIDER, USER), `PosterDriver` (IMAGE_GEN, VIDEO_GEN, AUDIO_GEN, UPLOAD). `Poster` does not exist in prod yet and is empty on dev.
- `compatStatus` stays on `Attachment`. Legacy `*Metadata` and `Original*Metadata` tables and the `compat*` columns are all still there and still the only thing the app reads and writes.

### Dev is backfilled; prod is not

- `packages/db/src/test/attachment-backfill.ts` (Andrew's): `coalesce` builds the index and downloads bytes to `src/test/__out__/att/<env>/<userId>/<convoId>/<messageId>/<attachmentId>.json` and `…/assets/{original,compat}/<attachmentId>.<ext>`; `read` writes mimedown specs (+ waveform for audio) beside each asset. Still open in it: `read` hardcodes the dev path; `fileName` is not passed to `MimeDown`; `waveformToJson` should write `envelope: Array.from(envelope)`.
- `packages/db/src/test/attachment-block-backfill.ts` (mine): targets `plan` (read-only), `rehearse` (one transaction, rolled back), `exe`, `cross-check`, `asset-types` (opt-in), `--ids`. Idempotent. Dev result: 766 blocks, 585 Image, 164 Document, 17 Audio, cross-checks 0, then `asset-types` retyped the 30 UNKNOWN rows.
- **Pending on dev:** the script now also corrects 131 ORIGINAL blocks carrying a 1970 date (see finalize bug). Rehearsed, not committed to the DB. Andrew's next `exe` applies it. He deleted the dev asset files, so that run reports every object as "not on disk" and only the correction does anything.
- Ordinal rules: `draftId` present → its 4th segment; generated image → the number before the extension in the URL; everything else 0.
- Converted images, verified against bytes (34 of 34): row `etag` is the upload's; row `checksumAlgo` / `checksumSha256` / `s3LastModified` are the converted file's.
- Audio peaks: read from the file for every row, absolute, loudest channel per bucket, clamped 0..1, scale 0..100, two decimals. Uses `waveform.envelope` when present (mimedown ≥ 0.10).
- **Prod to-do:** build the prod tree, check converted documents (prod-only; the script assumes their row checksum and last-modified are the upload's), `rehearse`, `exe`, `asset-types`.

### Plan Andrew chose

No transitional dual shape. First make the branch stable (no errors or warnings, builds, behaves as prod). Deploy so prod has the tables. Then hard cutovers onto `attBlocks` / `Image` / `Video` / `Audio` / `Document`, server first, then client. A second backfill run (same script, `coalesce` narrowed to attachments without blocks) closes the gap after cutover. Gallery (top-level table under `User`, assets surviving conversations) is deliberately not in this work.

## Current error state (2026-11-29, against rebuilt types)

- `packages/db`, `packages/types`, `packages/img-gen`: clean. img-gen tests 70/70 after Andrew removed `gpt-5.3-codex` from `openAIFacilitatingImgGenModel`.
- `apps/ws-server`: 88 errors. Largest: `gemini/video-gen.ts` 29, `resolver/asset-complete.ts` 9, `xai/img-gen.ts` 7, `gemini/interactions-sse.ts` 7, `openai/base.ts` 6, `prisma/dto.ts` 5.
- `apps/web`: 27 errors in 9 files (13 image roster/surface, 9 attachment shape, 5 other contract). Breakdown in the resume doc §13.
- Roster turnover: `gpt-image-1`, `gpt-image-1.5`, `gpt-image-1-mini`, `grok-imagine-image-quality` removed; `gpt-image-2.6-sunburst` and `gpt-image-2.6-flare` added (SVG and GIF output).

## Open items in the server, in the order they came up

1. **Metadata discriminant: Andrew wants `type`, not `__type`.** `packages/types/src/contract/workup.ts` still declares `__type` on all four arms (as of 17:03). `type` comes free from the fs specs on the image and document arms; video and audio arms need it declared. Proposed bare lines:
   ```ts
   export interface ImageSpecs extends ExpandedImgSpecs {}
   export interface DocSpecs extends ExpandedDocSpecs {}
   export interface VideoSpecs extends OriginalVideoSingleton { type: "VIDEO"; }
   export interface AudioSpecs extends OriginalAudioSingleton { type: "AUDIO"; }
   export type MetadataTypeUnion = MetadataUnion["type"];
   export type MetadataMapper<T extends boolean = true> = UTR<MetadataUnion, "type", T>;
   ```
   Then rebuild types, and change `__type` to `type` in `apps/ws-server/src/resolver/asset-attach-or-paste.ts` (lines 104, 132, 311, 343, 390). `MetadataUnioned` strips the discriminant; events must use `MetadataUnion`. Leave the `__type` in `contract/video.ts` (ref wire types).
2. **`contract/asset-events.ts` line 83** (`asset_ready.metadata`) should be `AttachmentMetadata` again; it was swept to `MetadataUnion`. That clears 5 of the 9 errors in `asset-complete.ts`.
3. **Live bug, `asset-complete.ts:191`:** `new Date(Number.parseInt(lastModified ?? timestamp))` turns an ISO string into 1970-01-01T00:00:02.026Z. 131 dev rows affected. Fix: `new Date(lastModified ?? Number.parseInt(timestamp, 10))`. The `Attachment` rows still hold the bad value.
4. **Extraction is moving into finalize on mimedown.** Andrew wants bounded heap. I wrote class `RangedSpecs extends Fs`; on 2026-11-30 Andrew promoted it to `apps/ws-server/src/range/index.ts` and made `ExtractService extends RangedSpecs` (`src/extract/index.ts`). `ExtractService` is constructed in `exe()` (`src/index.ts`) and injected into `PrismaService`, which holds it as `extractor`; `WSServer` holds `prisma`; the resolver holds `wsServer`. So from a resolver the call is `this.wsServer.prisma.extractor.specs(cdnUrl)`, and from a provider service `this.prisma.extractor.specs(cdnUrl)`. `apps/ws-server/src/test/ranged-specs.ts` is now only a runner that imports the class from `@/range/index.ts`. The class: `specs(url, options?)` fetches 4,096 bytes then only the ranges mimedown's `needs` asks for. When the facts say audio it reads the file whole (once, into one buffer, fetching only what is not already in hand) and returns `sound: { ok: true, envelope, durationMs, channelCount }` or `sound: { ok: false, why }`; `sound` is `undefined` for every other type. There is no separate `envelope()` method any more (Andrew asked for it to be automatic). The envelope is mimedown's raw 0..1 floats; the 0..100 two-decimal column convention is the writer's job. **No size caps, at Andrew's instruction ("I don't want any size caps on anything"):** the `maxBytes` option is gone, and the waveform call passes only `{ peakCount }`. mimedown 0.13.0 (installed 2026-11-30, catalog `^0.13.0`) has no sample limit unless one is given; under 0.11.0 the default of 64,000,000 refused longer sounds and I had pinned the option, which is now removed. Re-verified on 0.13.0, including the 70M-sample WAV on defaults. `Waveform.boundaries` became a `Float64Array` in this release (unused here). A `MimeDown` holding only the start of a sound still answers `waveform` with `made` and a short waveform (240 ms for a 181 s MP3), so the waveform must only be asked of the whole-file instance. What remains: `maxRounds` 8 (a count of ranged requests, a loop guard) and one `timeoutMs` (60 s per request, body included). The ranging goes through the instance: `new MimeDown(head, options)` then `specsFromRangesAsync(pieces, size)` with only the pieces beyond the head. Typechecks clean; verified on a PNG (4 KB read), an MP3 and a 20 MB WAV (envelope identical to a whole-file download), a missing object (`{ ok: false, status: 403 }`), 2-byte and 8-byte first reads, a file smaller than the first read, a 70M-sample synthetic WAV, and a server that ignores `Range`. A sound whose size the server never states still gets `sound: { ok: false, why: { type: "unsized" } }`. Uncommitted. Next: wire it into `handleAssetUploadComplete` in place of `extractRemote`. Three things there still expect the fs specs: `handleCompatStatus(specs, extension)` in `resolver/asset-compat.ts`, `imgCompatService.convertImage({ specs })`, and the metadata mapping at lines 239–326 (its last arm writes anything that is not image or document as audio placeholders). His stub `extraction` at lines 118–122 is unfinished.
   **2026-11-30, later: `sound` now sits inside the facts** (Andrew: "stick sound inside of audio too … and video"). `found.specs.facts.audio.sound` and `found.specs.facts.video.sound` are always present on those arms; the same object is still beside `specs` as `found.sound` (`undefined` for other types). A film with a sound track is read whole like a sound; a silent film gets `{ ok: false, why: { type: "absent" } }` and is not read whole (4 KB of 13 MB when its index is at the front). The whole-file read moved into a private `soundOf(read: WholeSound)`. I also fixed a typing defect of mine: the old final return built `sound` in a ternary inside `as const`, which does not reach into ternary branches, so `ok` widened to `boolean` and `sound.ok` did not narrow; every `sound` shape is now a direct property of an `as const` return. Verified against a direct whole-file read on the dev MP3 and WAV and on two local sample videos (`src/test/xai/video/t2v-1.5-default.mp4`, `src/test/google/interactions/omni/text-to-video-16x9-1080p.mp4`).
   **Edits I made in `resolver/asset-complete.ts` at his request ("don't restructure it, just change what needs to be"):** the audio and video `waveformPeaks` lines in `handleSpecs` read the nested sound (`a.sound.ok ? a.sound.envelope.map(p => Math.round(Math.min(1, Math.max(0, p)) * 10_000) / 100) : [0]`, his `[0]` fallback kept), and the four rows in the `metadata` mapping strip `type` before they reach Prisma (`(({ type: _type, ...row }) => ({ attachmentId, ...row }))(spec)`), since none of the legacy metadata models has a `type` column. Same 9 type errors before and after. **Reported, not changed:** `format: rt.specs.ext as $Enums.ImageFormat` writes `jpg` for a JPEG while the enum has `jpeg` (mimedown's `ext` is `jpg`; `heif` also has no enum member); `updateAttachment` in `prisma/attachment.ts` has no video arm and uses its own include instead of `this.attachmentInclude`; the date bug in item 3 (now line 329); `extToContentType(metadata)` still expects fs specs.
   **Later still, at his request ("can you take care of all three"):** Andrew had fixed the type errors in `asset-complete.ts` himself. I then (a) replaced the `as $Enums.ImageFormat` cast with a lookup through a new private getter `imageFormatByExt` (mimedown ext to stored format: `jpg` to `jpeg`, `heif` to `heic`, anything the enum lacks to `unknown`; mimedown can report about twenty image types the enum does not have, camera raws among them); (b) fixed the date line to `new Date(lastModified ?? Number.parseInt(timestamp, 10))`; (c) added the video arm to `updateAttachment` in `prisma/attachment.ts`, mirroring the other three, and set the resolver's video `orientation` to `null` as `prisma/dto.ts` does (mimedown's is a word, the column is an Int, and `Number.parseInt("landscape")` is NaN). Both files compile with no errors; nothing was run through the server or written to the DB. Items 3 and 5 below are therefore closed.
5. Other `asset-complete.ts` errors: registry row lacks `originalImage` / `originalDocument` / `originalAudio` / `originalVideo`; document metadata lacks the October columns (`pageWidth`, `pageHeight`, `paperSize`, `pageSizeUniform`, …), which mimedown supplies.
6. His fs package (`~/dev/d0paminedriven/packages/fs/src/fs-fetch/index.ts`): `fetchRemoteWriteLocalLargeFiles` returns nothing, so callers cannot know the final path (it uses the sniffed extension); `pump` ignores backpressure. Reported, not changed.
7. `apps/ws-server/src/test/verification.ts` is his scratch prototype (download to tmp, MimeDown). Its cleanup line is fixed; it still passes `fileNameSansExt` and loads the whole file.

## 2026-11-30: video-gen on hold; what is left in ws-server (70 errors)

Andrew's decision: the video-gen rollout is held during stabilisation and ships with the cutover, after the prod migration ("video gen should rollout with the cutover post-prod migration"; "I just want to ship and get this working so we can cutover"). Order: stabilise and ship, migrate and backfill prod, then the hard cutover with video gen as part of it, written against the new tables. `GeminiVideoGenService` (`gemini/video-gen.ts`) is a leaf: nothing extends, constructs or calls it, and `GeminiService` extends `GeminiInteractionsSseService` directly. Its 29 errors: 21 from `AIChatRequestVideoGenFields` having moved to ref wire props (`sourceVideo`, `videoRefs`, `sourceImage`, …) while the service still reads `*AttachmentId` fields, 2 from persist args lacking `conversationId`, 6 or 7 from `ordinal` and the wire shapes. I recommended parking the file rather than fixing it; his call, not done.

The other 41, by cause:
- **Include shape, 11** (5 in `src`, 6 in `src/test`): rows typed `AttachmentSingleton<true>` built from a query without the `original*` relations. `gemini/fss.ts:684,686`, `xai/sync.ts:216,231`, `memory/workup.ts:191`, and the test scripts `adobe.ts`, `anthropic/upload-test.ts` (2), `google/normalize.ts`, `inspect-attachment.ts`, `tmp.ts`. Fix: the shared `attachmentInclude` (`prisma/utils.ts:667`).
- **`ordinal` / `attBlocks` required on generated-attachment shapes, 16:** `gemini/interactions-sse.ts` 7, `xai/responses-api.ts` 3, `xai/responses-api-linear.ts` 3, `prisma/dto.ts:172,310`, `prisma/chat-response.ts:47`. The shapes derive from `Rm<AttachmentSingleton<true>, AttachmentExcludeUnion>` (`packages/types/src/contract/index.ts:198`). Not tried: adding `"attBlocks"` (and for now `"ordinal"`) to that union and rebuilding types.
- **Image roster turnover, 10:** `xai/img-gen.ts` 7 (`grok-imagine-image-quality` is gone), `openai/responses-chat.ts:221`, `prisma/dto.ts:483` (svg / gif output formats), `prisma/dto.ts:513` (`handleInputFidelity` no longer exists).
- **One-offs, 4:** `prisma/dto.ts:404` (`"VIDEO_GEN"` is now a `PosterDriver`, not a `PosterPurpose`), `pdf/index.ts:244` (`UpdateAttachmentCompatProps` now requires `compatSize`, `compatFilename`, `image`), `tts/index.ts:641` (audio row shape), `xai/responses-api.ts:189` (`videoCounts`, `audioCounts` required).

## 2026-12-03: block-level columns positioned (schema edited, NOT migrated)

At Andrew's request I added four nullable columns to the schema files; he migrates and generates. `AttachmentBlock`: `sourceUrl String?`, `uploadDuration Float?`, `deletedAt DateTime?`. `Attachment`: `allBlocksDeletedAt DateTime?`. The existing `Attachment.deletedAt` / `sourceUrl` / `uploadDuration` stay until the cutover ("we can't move it yet … but we should position it that way now"). His intent: delete state, source and upload time belong to each stored object; the attachment keeps a rollup; the compat block's `sourceUrl` is the original's `cdnUrl`.

After he regenerates: add `"allBlocksDeletedAt"` to `AttachmentExcludeUnion` beside `"deletedAt"` (`packages/types/src/contract/index.ts:198`), or it becomes a required field on the generated-lane shapes the way `ordinal` did; and the two hand-built attachment rows that write `deletedAt: null` (`gemini/chat.ts:922`, `gemini/interactions-sse.ts:1375`) need it too. Things I raised: `@@unique([attachmentId, kind])` means a soft-deleted block must be reused, not replaced; `Attachment.sourceUrl` today holds `"buffer"`, a presigned URL, or a remote URL; `purgeDeletedAttachments` has no caller and its comparison is inverted (`gte` cutoff).

## 2026-12-05: both apps typecheck; order from here

Andrew's order: client first, then the DB work, then one more full backfill of dev. ws-server is at zero by his account (he parked `gemini/video-gen.ts` as a markdown file and fixed the rest; the roster is injected through `ModelService` / `PrismaService` and wired in `src/index.ts`). `apps/web` typechecks with 0 errors as of this date; we worked it in parallel.

My edits in `apps/web`: `orm/user-message-service.ts` (three reads now include `originalImage`, `originalDocument`, `originalAudio`, `video`, `originalVideo`, `videoGenOutput`, and convert `compatSize`); `lib/attachment-mapper.ts` and `lib/img-gen-to-attachment.ts` (the twelve keys `AttachmentSingleton<true>` now requires: `ordinal`, `compatFilename`, `compatSize`, `allBlocksDeletedAt`, `parentAttachmentId`, `rootAttachmentId` and the six relations); `context/asset-context.tsx` (`asset_ready` image size read from `metadata.width` / `height`, since the server now sends a `MetadataUnion` member and no `dimensions`); `hooks/use-send-chat.ts` (`via` narrowed to `"cli" | "web"`). Also `apps/ws-server/src/tests/store.tests.ts` (roster argument) and `apps/ws-server/src/tts/index.ts` (waveform peaks on `updateAudioPostAttCreate`, three decimals on 0..100; the superseded `audio:` block removed from `createAttachment`).

Flagged to him, not changed (his fresh lines in `apps/web/src/hooks/use-openai-img-gen.ts`): `getOpenAIAspectRatioOptions` now returns the legacy four-size list for every capable model and the large list is unreachable; `getOpenAIQualityOptions` gives `gpt-image-2` the xhigh/max ladder it does not take; `OPENAI_OUTPUT_FORMATS` offers `gif` and `svg` to every OpenAI image model though only the 2.6 models accept them. Also `use-send-chat.ts` builds `latlng` as `` `${lat},${lng}` ``, which is `"undefined,undefined"` without the cookie (the server reads the handshake cookie, not this field).

Other findings from these days, reported and left: `ProviderStore.set` in `apps/ws-server/src/providers/index.ts` never stores (guard inverted), so the store is always empty and `getInstance` returns from the mixin getters; `getModelsForProviderAudioGen` / `getDisplayNamesForProviderAudioGen` in `packages/types/src/models.ts` return indices; `AlibabaMixin` and `MiniMaxMixin` read `apiKeys.moonshotai`.

## 2026-12-05: backfill script carries two of the new block columns

At Andrew's request, `packages/db/src/test/attachment-block-backfill.ts` now runs two UPDATEs after the inserts (new and existing blocks alike, idempotent): an ORIGINAL block's `uploadDuration` from its attachment, and a COMPAT block's `sourceUrl` = its ORIGINAL's `cdnUrl`. `plan` reports how many existing blocks would change and how many attachments are soft-deleted; `crossCheck` has three new lines. Not carried: an ORIGINAL block's `sourceUrl` (the attachment column holds `"buffer"`, an expired presigned URL or a remote URL, and he has not said what should land there) and `deletedAt` (0 soft-deleted attachments on dev; the script only reports the count).

Dev rehearsal that day (rolled back, dev unchanged): 0 inserts (dev has no attachments newer than the last run; the tree holds 766 objects), 131 ORIGINAL blocks with a 1970 date corrected, 724 ORIGINAL blocks given their upload duration (8 attachments have none), 34 COMPAT blocks given their source, every cross-check 0. Dev has the new columns migrated. `exe` on dev is his to run. He rebuilt the dev tree and is building the prod tree (`coalesce`); prod still needs the migration, the converted-document check, then `plan` / `rehearse` / `exe` / `asset-types`.

## Smaller notes to carry

- Wire contracts for the cutover: one shared block wire type, add `"attBlocks"` to `AttachmentExcludeUnion`, re-add as `attBlocks: AttachmentBlockWireProps[]`. The four derived sub-fields currently inherit a required `ordinal` and a DB-shaped `attBlocks?` from `AttachmentSingleton`.
- `waveformPeaksColumn` in `apps/ws-server/src/extract/index.ts` still rounds to integers; Andrew updates downstream after the migration. TTS lane will switch to the same derivation.
- Gemini accepts GIF but not SVG (`packages/types/src/formats.ts`); a generated SVG reaches Gemini as a file only on the fresh-context branch of `formatInteractionsHistory`. Andrew's idea: send SVG as code or a markdown link. `formats.ts` lists `"image/svg"` for vercel; the real type is `image/svg+xml`.
- `isPureImgGenModel` in `packages/img-gen` returns `true` for any image-capable non-deep-research model; nothing in the apps calls it.
- To-do Andrew asked to record: remove the 10-attachments-per-message cap.
- To-do Andrew asked to record on 2026-12-05, for after this migration: capture a pasted image's source URL (paste handler reads the clipboard's HTML fragment, the paste event carries it, finalize writes it to the ORIGINAL block's `sourceUrl`). Details in the resume doc §12. Lineage (parent / root attachments, root `sourceUrl`) is staged for the studio side of the platform and is not to be touched now.
- mimedown facts: 4 KB is enough for type and most image dimensions and WAV; PDF, DOCX, Markdown, GIF and MP3 need the whole file.

## Uncommitted right now

- Mine: `apps/ws-server/src/test/ranged-specs.ts` (new); the 1970-date guard and correction in `packages/db/src/test/attachment-block-backfill.ts`; `packages/img-gen/src/test/methods.test.ts`.
- Andrew's: `packages/types/src/contract/asset-events.ts`, `packages/types/src/contract/workup.ts`, `packages/img-gen/src/provider-validation/index.ts`, `apps/ws-server/src/resolver/asset-attach-or-paste.ts`, `apps/ws-server/src/resolver/asset-complete.ts`, `apps/ws-server/src/test/verification.ts`, and whatever else he has touched since.

## Memory files touched

`project_attachment_block_resume_2026_11_28` (state, plan, tooling), `reference_assetdown_crates` (crates at `~/dev/rust/assetdown/crates`), `project_video_lane_posters` (superseding note: posters no longer generated-only; three enums).
