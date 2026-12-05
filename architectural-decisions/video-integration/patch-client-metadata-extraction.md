# Server-side metadata extraction on the web app

Status: draft, 2026-10-22. Companion to `gemini-init.md` (video lane) and the ref-table pass of 2026-10-21.

## 1. Intent

Every upload's metadata today comes from a browser pass (`@d0paminedriven/metadata` in `use-asset-metadata`) that the ws-server's finalize then overwrites with its own `extractRemote`. The browser pass is thin, the finalize pass only knows images and documents, audio gets placeholder zeros (`asset-complete.ts:294–315`) and video has no arm at all. Meanwhile the real toolchain sits in `node_modules` of both apps, same catalog pins:

| asset | package | entry |
|---|---|---|
| PDF | `@d0paminedriven/pdfdown` 0.9.9 | `PdfDown` class |
| image, non-PDF document | `@d0paminedriven/fs` 11.0.0 | `Extract.extractRemote` |
| video | `@d0paminedriven/videodown` 0.1.1 | `VideoService.analyzeVideoAsync` |
| audio | `@d0paminedriven/audiodown` 0.1.0 | `AudioService.analyzeAudioAsync` |

The patch moves extraction to one route handler on the web app, branched by asset type, returning the row the database wants. The client relays that row on `asset_upload_complete`. The ws-server writes it. Nothing on the client extracts anything.

Non-goals: client-side WASM extraction (`ExtractClient` is not used); extraction for generated assets (the ws-server lanes keep their own `ExtractService` for those, the compat passes and the backfill).

## 2. The route

```
apps/web/src/app/api/users/[userId]/extract/[assetType]/route.ts
```

Under `api/users/[userId]/` to match the existing tree (`api-keys`, `conversations`, `chat`). `assetType` is lowercase in the URL, `image | document | audio | video`, mapped to `$Enums.AssetType`; anything else is 400.

`POST` only. Two bodies:

- **`{ attachmentId }`** (JSON), the primary path. The attachment row already exists with `bucket` and `key` from `asset_attached` / `asset_paste`, and the object exists in S3 the moment the XHR PUT returns. The route loads the row, checks `row.userId === session.user.id`, derives the CDN URL from the key the same way `S3Storage.finalize` does, fetches, extracts.
- **`FormData` with `file`**, the pre-upload path, for the cases where a buffer is in hand before any PUT (the v0 demo's `extractPdfFromFile`). Vercel functions accept request bodies up to 4.5 MB on this path, which is a platform fact rather than a design input; the `attachmentId` path has no such bound.

Auth mirrors `api-keys/route.ts`: `getSession()` from `@/utils/auth`, redirect when absent, 403 when `session.user.id !== params.userId`. `fetchCache = "force-no-store"`, `dynamic = "force-dynamic"`.

Response: `MetadataUnion` (§5), one arm, already in database shape. Errors are `{ error: string }` with the status, never a thrown 500 with no body.

## 3. The branch

```ts
switch (assetType) {
  case "DOCUMENT":
    return isPdf ? extractPdf(bytes) : extractWithFs(source);
  case "IMAGE":
    return extractWithFs(source);
  case "VIDEO":
    return extractVideo(bytes);
  case "AUDIO":
    return extractAudio(bytes);
}
```

`isPdf` keys on the row's `mime === "application/pdf"` or `ext === "pdf"`. PDFs never go through `fs`, even though `fs` lists `pdfdown` as a dependency. Pure `pdfdown`, installed directly, same version both apps.

Each package is imported with a dynamic `import()` inside its branch, the way the demo's `extractFromBuffer` does, so the native addon loads only on the branch that needs it. If Turbopack tries to bundle a `.node` file, the four packages go in `serverExternalPackages` in `next.config`; that is a loader setting, not a size concern.

### 3.1 PDF, `pdfdown`

```ts
const { PdfDown } = await import("@d0paminedriven/pdfdown");
const pdf = new PdfDown(bytes);
const [meta, structured, images, annots] = await Promise.all([
  pdf.metadataAsync(),
  pdf.structuredTextAsync(),
  pdf.imagesPerPageAsync(),
  pdf.annotationsPerPageAsync()
]);
```

Parse once, four extractions under `Arc`. The mapping to `OriginalDocumentMetadata`:

| column | source |
|---|---|
| `format` | `"pdf"` |
| `title` | the filename formatted as a title (extension off, separators to spaces) |
| `pageCount`, `isLinearized`, `pdfVersion` | `meta.pageCount`, `meta.isLinearized`, `meta.version` |
| `createdAt`, `updatedAt` | `meta.creationDate` and `meta.modificationDate ?? meta.creationDate`, each via `new Date(...)` as given. The strings are ISO with an offset, `+00:00` almost always, `-06:00` from LaTeX via pandoc (`notes/example-pandoc.md`); `Date` resolves the offset to the right instant, so no string transform. Pandoc output can arrive with no `modificationDate` (`/ModDate` unparsed), hence the fallback; the two are the same instant in practice |
| `textPreview` | page 1's `body` sliced to 500 when it is 500 or longer, else every page's `body` joined with `"\n"` and sliced to 500 |
| `wordCount`, `lineCount` | counted over the joined body |
| `isSearchable` | joined body non-empty |
| `isEncrypted` | false (an encrypted PDF fails the parse and lands in the error arm) |
| `author`, `subject`, `keywords`, `language`, `encoding` | null; neither `pdfdown` nor `fs` produces them |

`meta.creator` and `meta.producer` are available (`"Chromium"`, `"Skia/PDF m80"` in the example) but the row has no columns for them; they are dropped in v1.

`images` has one entry per image placement, not per page, keyed `page` + `imageIndex` (page 163 of `notes/example.md` carries two), and one XObject can be placed on several pages (`14 0 obj` on pages 2 and 3 of `notes/example-pandoc.md`). The page sets and the per-page `offsets` (`annotOffsetsByPage` in `apps/ws-server/src/test/pdfdown.ts`) are ingestion-lane material and are not returned by this route; every document reaches the user store, and `UserStoreDoc` plus `UserStoreDocAnnot` hold them.

#### 3.1.1 Page geometry and counts

Six columns added to `OriginalDocumentMetadata` and mirrored on `DocumentMetadata` (schema change, Andrew's):

| column | type | source |
|---|---|---|
| `pageWidth`, `pageHeight` | `Float?` | the dominant `pageBoxes` entry, PostScript points (72 per inch); `CropBox` when reported, else `MediaBox` |
| `paperSize` | `PaperSize @default(UNKNOWN)` | classified from the dominant box, orientation-insensitive, tolerance ≈ 3 pt |
| `pageSizeUniform` | `Boolean?` | `pageBoxes.length === 1`; null when the format has no pages |
| `imageCount` | `Int @default(0)` | distinct `objectId` across `images` |
| `annotCount` | `Int @default(0)` | `annots.length` |

`paperSize` answers "what sheet" for the dominant box; `pageSizeUniform` answers "every page?". A mostly-Letter document with a few rotated pages is `LETTER` with `pageSizeUniform: false`. `UNKNOWN` is both "no named match" and "not applicable", so spreadsheets and existing rows need no backfill, and the dimensions still carry the truth when a box exists but matches nothing. Ledger is Tabloid rotated, so it is `TABLOID`.

```
enum PaperSize {
  A0 
  A1 
  A2 
  A3 
  A4 
  A5 
  A6 
  A7 
  A8 
  A9 
  A10
  B0 
  B1 
  B2 
  B3 
  B4 
  B5 
  B6 
  B7 
  B8 
  B9 
  B10
  LETTER 
  LEGAL 
  TABLOID 
  EXECUTIVE 
  STATEMENT
  UNKNOWN
}
```

Reference sizes, portrait, points. ISO sizes are the millimetre sheet at 72 / 25.4, which is why A4 arrives as 595.276 × 841.89 and the match needs the tolerance.

```
A0 2384×3370  A1 1684×2384  A2 1191×1684  A3 842×1191   A4 595×842
A5 420×595    A6 298×420    A7 210×298    A8 147×210    A9 105×147   A10 74×105
B0 2835×4008  B1 2004×2835  B2 1417×2004  B3 1001×1417  B4 709×1001
B5 499×709    B6 354×499    B7 249×354    B8 176×249    B9 125×176   B10 88×125
LETTER 612×792  LEGAL 612×1008  TABLOID 792×1224  EXECUTIVE 522×756  STATEMENT 396×612
```

`fs` reports page size for the non-PDF formats it handles, so the geometry columns are not PDF-only; the counts are.

### 3.2 Image and non-PDF document, `fs`

`Extract.extractRemote(source, size?, timeout?)` accepts `Buffer | string`. It behaves better on the fetch path than on a raw buffer for anything outside the standard set, until `fs` is patched. So:

- `attachmentId` path: pass the CDN URL string. Always the fetch path.
- `FormData` path: standard image types (`webp`, `png`, `jpeg`) and standard documents pass the buffer directly. Everything else is wrapped as a `data:<mime>;base64,<bytes>` URL and passed as the string source, which puts it on the fetch path.

Mapping to `OriginalImageMetadata` is the one at `asset-complete.ts:234–261` (`colorModel` `grayscale-alpha` → `grayscale_alpha`, `exifDateTimeOriginal` → `Date`, `format` `unknown` → `jpeg`). Mapping to `OriginalDocumentMetadata` is the one at `asset-complete.ts:269–292`. Both move here and the ws-server copies retire for uploads (§6).

### 3.3 Video, `videodown`

```ts
const { VideoService } = await import("@d0paminedriven/videodown");
const video = new VideoService({ peakCount: WAVEFORM_PEAK_COUNT });
const analysis = await video.analyzeVideoAsync(bytes, undefined, source);
```

`VideoAnalysis` is `{ specs, keyframes, waveform, waveformStatus }`. The ws-server's `analyzeVideoBuffer` wraps the same call with a header-walk fallback (`parseVideoAsync` + `keyframesAsync`, `waveform: null`) when the analyzer rejects a buffer; the route does the same. The mapping to `OriginalVideoMetadata` is exactly `dto.ts` `videoPostUploadObj.originalVideo`:

| column | source |
|---|---|
| `format`, `codec`, `hasAudio`, `resolution`, `rotation`, `frameRate` | `specs.format`, `specs.videoCodec`, `specs.hasAudio`, `specs.resolution`, `specs.rotation`, `specs.frameRate` |
| `width`, `height` | `specs.displayWidth ?? specs.width`, same for height |
| `aspectRatio` | `specs.aspectRatio ?? width / height` |
| `duration` (ms) | `specs.durationMs ?? waveform.durationSec * 1000` |
| `bitrate` | `specs.bitrateKbps` |
| `waveformPeaks` | `Array.from(waveform.envelope, v => Math.min(1, Math.max(0, v)) * WAVEFORM_PEAK_SCALE)`, no rounding (the column is `Float[]`); `[]` when `waveform` is null |
| `keyframeTimes` | `Array.from(keyframes.timesMs)` |
| `thumbnailCount` | 1 |
| `orientation` | null |

### 3.4 Audio, `audiodown`

```ts
const { AudioService } = await import("@d0paminedriven/audiodown");
const audio = new AudioService({ peakCount: WAVEFORM_PEAK_COUNT });
const { specs, waveform } = await audio.analyzeAudioAsync(bytes, undefined, source);
```

Mapping to `OriginalAudioMetadata` is the README's "persist a generated track" block: `format: specs.format`, `duration: specs.durationMs ?? Math.round(waveform.durationSec * 1000)`, `bitrate: specs.bitrateKbps`, `sampleRate`, `channels`, `codec`, `title`, `artist`, `album`, `year`, `genre`, `waveformPeaks` from `waveform.envelope` scaled to `0..WAVEFORM_PEAK_SCALE`.

`WAVEFORM_PEAK_COUNT` (1024) and `WAVEFORM_PEAK_SCALE` (100) come from `@slipstream/types` `contract/audio.ts`. The envelope-to-column scaling is the ws-server's `ExtractService.waveformPeaksColumn` minus its `Math.round`: clamp each `Float32Array` value to `0..1`, multiply by the scale, keep the float. `waveformPeaks` is `Float[]` on every metadata row since the dimension pass, so rounding would throw away precision the column keeps. The ws-server copy still rounds and its `Int[]` comment is stale; that's a one-line fix on Andrew's side.

## 4. Client wiring

One insertion in `asset-context.tsx`, between the XHR resolving (line 371) and `asset_upload_complete` (line 384):

```ts
const metadata = await fetch(
  `/api/users/${userId}/extract/${assetTypeSlug(task.mime)}`,
  { method: "POST", body: JSON.stringify({ attachmentId: task.attachmentId }) }
).then(r => r.json<MetadataUnion>());
```

then `asset_upload_complete` goes out with `metadata`, which the event already carries. On a non-2xx the task sends `asset_upload_complete` with `metadata: undefined` and finalize falls back (§6). `task.attachmentId` has been on the task since `asset_upload_instructions` (line 331).

The browser pass stays only for what the preview needs before READY, `width`/`height` on `asset_attached` and `asset_paste`. Nothing else the browser extracts is read by anyone.

### 4.1 Compat status on the wire

Finalize decides ALIASED or PENDING. ALIASED means `asset_ready` is the last word for that upload. PENDING means a background transform is running (`convertImage`, `convertToPdf`) and the row will flip to ACTIVE with a `compatCdnUrl` later. The client needs to know which, for two reasons that have nothing to do with showing compat to users:

- **Send gating.** The provider formatter resolves a model-facing URL through `urlExtWorkup`, which has an ACTIVE arm and an ALIASED arm and nothing for PENDING. A request sent while a transform is in flight hands the provider an attachment with no usable URL. The gate in `chat-input` (`attachmentsReadyForSend`) extends from "READY with a resolved URL" to "READY and `compatStatus !== "PENDING"`".
- **Unrenderable originals.** HEIC, TIFF and the like don't decode in every browser. The preview can fall back to `compatCdnUrl` once it exists, which is the one UI use of compat.

Three changes:

1. `asset_ready` gains `compatStatus: $Enums.CompatStatus` (contract, `asset-events.ts`). The row already has it at line 200 of `asset-complete.ts`; the event just didn't carry it.
2. The compat passes write through to the registry and push the row. `convertImage` and the document pass end in `updateImgAttachmentCompat` / `updateAttachmentCompat` and today tell no one. Each ends with `setRegistryAttachment(userId, row)` and a `hydrate_attachment_by_id_ack` carrying the updated row, the same frame finalize sends at `asset-complete.ts:331–337`. The client's registry store does `setOne`, `compatStatus` reads ACTIVE, `compatCdnUrl` is there. No new event type: a compat pass is a write, and the registry contract is one row pushed per write.
3. The upload tracker correlates by `attachmentId`, which the task has held since `asset_upload_instructions`. When the tracker sees a by-id ack whose `attachment.id` matches a task and `compatStatus` is no longer PENDING, that task is fully done.

A dedicated `asset_compat_ready` frame is only worth adding if something needs a per-task signal that can't come from watching the registry row, which nothing does today.

## 5. Contract

`MetadataUnion` in `contract/workup.ts` becomes the four original rows, database shape, discriminated:

```ts
export interface ImageSpecs extends OriginalImageSingleton { __type: "IMAGE" }
export interface DocSpecs extends OriginalDocumentSingleton { __type: "DOCUMENT" }
export interface VideoSpecs extends OriginalVideoSingleton { __type: "VIDEO" }
export interface AudioSpecs extends OriginalAudioSingleton { __type: "AUDIO" }
```

Video and audio are already this. Image and document currently extend the `fs` extractor shapes and move over. `attachmentId`, `createdAt`, `updatedAt` are `Rm`'d off each arm since they are the relation's and the row's to set. `MetadataMapper`, `MetadataMap`, `MetadataUnioned` keep working unchanged over the new union.

`asset_upload_complete.metadata?: MetadataUnion` and the `asset_upload_complete_error` echo are the only wire positions. `asset_ready.metadata` stays the loose `AttachmentMetadata`; the registry row pushed by `hydrate_attachment_by_id_ack` is where the client reads the original rows from.

## 6. Finalize on the ws-server

`handleAssetUploadComplete`:

1. `event.metadata` present: write it to the matching `original*` relation through `updateAttachment`. No `extractRemote` call.
2. `event.metadata` absent: today's path, `extractRemote` for images and documents, written to `original*` instead of the compat twin. Audio and video with no relayed row write no metadata row rather than zeros.
3. `compatStatus` ALIASED: upsert the compat twin (`image` / `document` / `audio` / `video`) with the same row in the same update. PENDING: compat twin untouched, the pass writes it on ACTIVE.
4. `updateAttachment` includes `{ ...this.attachmentInclude }` so the registry push at lines 321–337 is the full row with no hand-nulled relations.

`UpdateAttachmentMetadata` on `types/index.ts` becomes a four-arm union on `assetType`, each arm an `Original*MetadataUncheckedCreateWithoutAttachmentInput` from the generated models, with the compat copy derived from it when ALIASED. `createAttachment`'s `XOR` over the compat relations is not involved; attach and paste write scalars only, `original*` arrives at finalize.

`handleCompatStatus` on `resolver/asset-compat.ts` reads width and height off the relayed image row instead of a fresh `specs`.

### 6.1 Non-PDF documents

Every non-PDF document (docx, xlsx, pptx, …) is PENDING at finalize and converted to PDF through Adobe's webhook API, `pdfService.convertToPdf` at `asset-complete.ts:403`. The webhook is https-only, so the conversion runs in prod only; dev has no ACTIVE documents and no Gotenberg yet. Three consequences:

- **Two extractors per document, by design.** The original row comes from `fs` on the docx at upload time (§3.2). The compat twin comes from `pdfdown` on the converted PDF when the webhook lands, inside `updateAttachmentCompat`, which today runs `fs.extractRemote` on the compat URL and should run `pdfdown` instead, same branch as §3.1. Geometry and counts on the compat twin describe the PDF Adobe produced, which is the object models see.
- **The webhook handler pushes the row.** Same as §4.1 item 2: `setRegistryAttachment` plus `hydrate_attachment_by_id_ack` at the end of `updateAttachmentCompat`. The user may have reconnected or gone by then, so the registry write-through is the durable half and the push is best-effort to the live socket.
- **Dev needs an exemption from the send gate.** In dev a docx stays PENDING forever, and blocking send on it blocks the file entirely. The gate holds on PENDING in prod and lets documents through in dev, keyed on `NEXT_PUBLIC_IS_PROD`, which the web app already reads. The row stays truthful (PENDING means PENDING) and dev keeps today's behaviour, where the provider gets the original and does what it can with it.

### 6.2 Text-based documents

Markdown is handled today by lying at attach: `asset-attach-or-paste.ts:70–81` rewrites `text/markdown` to `text/plain` and `.md` to `.txt` before the row exists, so the original is recorded as a text file it never was, and `asset-complete.ts:401` excludes `md` from the Adobe path because of it. Anthropic rejects `text/markdown` and takes `text/plain`; that is a compat concern, and the compat pipeline is where it belongs.

The rule: a text-based original is a byte-identical copy labelled `text/plain`. No transform, no Adobe, no background pass.

- **Attach keeps the original truthful.** `.md` stays `.md`, `text/markdown` stays `text/markdown`. The three rewrites at lines 71, 81, 138 and 172 go.
- **`handleCompatStatus` gets a third document arm.** `pdf` and `txt` stay ALIASED. The text family (`md`, `csv`, `tex`, `json`, `yaml`, `yml`, `xml`, `html`, `rst`, `log`, and source extensions as they get admitted) takes the copy path. Everything else stays PENDING for Adobe. `rtf` is markup, not text, so it is Adobe's.
- **The relabel runs inside finalize.** Nothing is transformed; only the served `Content-Type` changes. S3 object metadata is immutable, so the one way to change it is `CopyObject` with `MetadataDirective: REPLACE` and `ContentType: "text/plain"`, bytes untouched, no download. Target the compat key (`<stem>.txt`) rather than the original key, so the original keeps serving as `text/markdown` and the compat serves as `text/plain`. The provider fetches the compat URL and reads the response header, which is why the column alone isn't enough. Compat columns set in the same `updateAttachment` as the original row: `compatCdnUrl`, `compatKey`, `compatMime: "text/plain"`, `compatExt: "txt"`, `compatFilename: "<stem>.txt"`, `compatSize: size`, `compatStatus: "ACTIVE"`. The compat `document` twin is the original row with `format: "txt"`. The row is ACTIVE when `asset_ready` goes out, so no PENDING window, no gate hold, and it works in dev.
- **Lists to extend.** `DocumentExt` behind `isSupportedType` (`models/workup.ts:974`), `TextExtensions` in `contract/workup.ts`, and `docExtSupported` / `docMimeSupported` on `asset-compat.ts`, which split into the aliased set and the text-family set.
- **Providers already do the right thing.** The formatter prefers compat on ACTIVE, so Anthropic sees `.txt`. Providers that would have accepted the markdown see `.txt` too; the compat model is one universal object, not per-provider, and plain text is universal.
- **The original row comes from `fs`** on the text file (§3.2): `encoding`, `lineCount`, `wordCount`, `textPreview`, `language`, `format: "md"`. The lightbox renders the original, so markdown renders as markdown.

## 7. Builder notes

- Types come from the packages: `PdfMeta`, `StructuredPageText`, `PageImage`, `PageAnnotation` from `pdfdown`; `VideoAnalysis`, `VideoSpecs`, `KeyframeIndex` from `videodown`; `AudioAnalysis`, `AudioSpecs`, `WaveformPeaks` from `audiodown`; `ExpandedImgSpecs`, `ExpandedDocSpecs` from `fs`. Output types are the generated `Original*Metadata`. Nothing hand-typed.
- The route module holds the four mappings. They are copies of what the ws-server has in `asset-complete.ts` and `dto.ts`; the ws-server's upload-path copies retire with §6, the generated-asset copies in `dto.ts` stay.
- `fs` on the server needs `Extract`, not `ExtractClient`, constructed once at module scope.
- Fetch of the object goes through the CDN URL derived from `key`, the same URL finalize already fetches. S3 is read-after-write consistent for new objects, so the fetch succeeds as soon as the PUT has returned.
- `UV_THREADPOOL_SIZE` is not a concern on Vercel; the audio and video async methods run on napi's tokio pool, pdfdown on libuv.

## 8. Open

- The `FormData` path: keep it, or ship `attachmentId` only. Nothing in the current client flow has a buffer and no attachment row at the same time.
- Finalize fallback (§6 step 2): keep the ws-server's own `extractRemote` as the fallback when no row was relayed, or treat a missing row as an error and surface it.
