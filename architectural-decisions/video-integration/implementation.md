# Video generation — implementation overview (2026-10-14)

**Status: implementation plan, nothing built on the slipstream side.** Supersedes the plan in `overview.md`
wherever the probes changed an answer. Inputs: `overview.md`, the two probe write-ups
(`apps/ws-server/src/test/google/interactions/omni/README.md`, `apps/ws-server/src/test/xai/video/README.md`),
`@d0paminedriven/videodown` 0.1.1 (specs, keyframes, audio-track peaks, `coverArt`), and Andrew's provider
parameter types in `packages/types/src/video/index.ts` (`VideoGen.Grok.*`, `VideoGen.Google.*`), which are the
contract for everything a provider accepts; this document does not redefine them. The audio lane is the
spec for every step marked *mirror*; where this document names a file and a line, that is the branch point to copy.

---

## 0. What the probes settled

| | gemini-omni-1.1-flash (Interactions) | grok-imagine-video-1.5 (xAI videos API) |
|---|---|---|
| transport | one `POST /v1beta/interactions` stream | `POST /v1/videos/generations` → `{ request_id }`, then poll `GET /v1/videos/{request_id}` |
| delivery | **one** `step.delta { type: "video", mime_type: "video/mp4", data: <base64> }` on a `model_output` step; no `uri`, no partials, no `outputs` on `interaction.completed` (store:false) | `video.url`: a **public** Cloudflare object on `vidgen.x.ai` (`cache-control: public, max-age=14400`, `accept-ranges`), no auth |
| progress | **none**: zero bytes for ~63 s, then the whole stream. Synthetic, clocked from dispatch | **real but coarse**: 1 → 10 (most of the wait) → 94 → done; 5 s polls |
| wall clock observed | 66 s for 10 s @ 1080p | 34 s for 8 s @ 480p |
| usage | `usage.total_tokens 87764` (`output_tokens_by_modality: video 86880`, thought 251, text 11) | `usage.cost_in_usd_ticks 6400000000` = **$0.64** (1e10 ticks = $1); no token counts |
| file | isom, `ftyp uuid(C2PA) moov free mdat`, **moov first**, H.264 High 1920×1080 24 fps CFR, AAC-LC 48 kHz, 13.7 MB, 3 scene keyframes | isom (`Lavf62`), `ftyp uuid(C2PA) moov free mdat`, **moov first**, H.264 High 848×480 24 fps CFR, AAC-LC 48 kHz, 2.6 MB, 1 keyframe at 0 |
| poster | **none** in the response or the file → client paints frame 0 (`preload="metadata"`) | **`covr` JPEG inside the mp4** (29 KB, 848×480) → `videodown.coverArt()` → `thumbnailKey` |
| header | whole header in the first 14.6 KB | whole header in the first 50 KB |
| thought step | a `thought` step carrying only a `thought_signature` (already handled) | n/a |

Consequences, fixed for this plan:

1. **No faststart remux** and **no frames superset** in the generated-video path. Both outputs are `moov`-first. **Every generated video gets a poster**: grok's comes out of the file (`covr`, source `COVER_ART`), omni's is generated from the clip by `gemini-nano-banana-2.1` (video-to-image through the Interactions API, source `PROVIDER`). The superset is not part of the poster story at all.
2. **Both lanes converge on one tail**: bytes in hand → `uploadGenerated` → `videodown.analyzeVideoAsync` → poster upload if `coverArt` → `videoGenFields` envelope on a chunk → `handleAiChatResponse` (same transaction creates `Attachment` + `VideoMetadata` + `VideoGenOutput`).
3. **Progress transport differs by lane** but rides the same envelope: grok forwards poll bodies as `stage/progress/etaSeconds` chunks; omni sends one `etaSeconds` on the first frame and the client animates. No heartbeats, no timers on the server (memory `feedback_linear_imperative_handlers`).
4. **Cost** is persisted as the provider reports it: tokens for omni (`usage` Int like audio), ticks for grok (`BigInt`; 6.4e9 does not fit `Int`).

---

## 1. Provider parameter surfaces

Verbatim from the probe scripts; untested values are marked. Only `text_to_video` with defaults has run.

### 1.1 Omni (`probe-omni.sh`)

```jsonc
{
  "model": "gemini-omni-1.1-flash",            // | "gemini-omni-flash-preview"
  "input": "<prompt>",                          // Step[] via formatInteractionsHistory in the real lane
  "store": false,
  "stream": true,
  "response_format": {
    "type": "video",
    "aspect_ratio": "16:9",                     // "9:16" | "16:9"            (default "16:9")
    "resolution": "1080p",                      // "360p" | "720p" | "1080p" | "4k"  (default "720p")
    "delivery": "inline"                        // "inline" | "uri"           (optional, default "inline")
  },
  "generation_config": {
    "video_config": {
      "task": "text_to_video"                   // | "image_to_video" | "reference_to_video" | "edit" | "extend"
    }
  }
}
```

- The docs' own advice, carried in the script: rely on prompting and set `task` only when the model needs the hint, since `task` adds constraints.
- Verified: `aspect_ratio 16:9` + `resolution 1080p` → 1920×1080, 10 s. `delivery` sits on the `response_format` entry for `type: "video"`: `"inline"` (the default, what the probe exercised: base64 in the delta) or `"uri"` (the delta carries a `uri` instead, which is why `interactions-sse.ts` keeps that branch). `VideoGen.Google.Params.Duration` (`"3"`..`"10"` as strings, default `"10"`) also exists; where it sits in the request body is still to be probed. `4k`, `9:16`, `360p`/`720p` and the four non-text tasks are untested; `image_to_video` / `reference_to_video` / `edit` / `extend` presumably take the image or video as an input step (Files API or inline), to be probed before `sourceAttachmentId` is wired.
- In the real lane the request is `interactionVideo` (§4.3), the sibling of `interactionLyria`, and the lyric-sheet text slot becomes `response_format: [{ type: "video", … }, { type: "text", mime_type: "text/plain" }]` so the model's text beside the clip lands in `VideoGenOutput.content` like lyria's does.

**From the full docs** (`notes/gemini-api-docs-omni.md`, the Go and Java samples stripped), the parts that bind the lane:

- **Inputs are content items, roles come from the prompt.** Images go in `input` as `{ type: "image", data, mime_type }` or `{ type: "image", uri }` (Files API), videos as `{ type: "video", uri }` (or inline base64, discouraged for size). Two images plus a prompt is first-frame → last-frame interpolation by order; several images are subject references. Roles are pinned with prompt tags, `<FIRST_FRAME>`, `<LAST_FRAME>` (only with `<FIRST_FRAME>`), `<IMAGE_REF_N>`, `<VIDEO_REF_N>`, or declared up front as `[# Sources <FIRST_FRAME>@Image1 <LAST_FRAME>@Image2] [# References <IMAGE_REF_0>@Image3]`. There is no `last_frame` field on this side; the server composes the tag preamble from the attachment roles the client sends. **Reference-image cap: 10** (Andrew, 2026-10-17, per gemini-4-argon; the docs copy shows six in its example and states no ceiling, so this is model-reported until the step-6 probe confirms it). Video references stay at three clips of at most three seconds, from the docs.
- **Not supported, so `interactionVideo` must not send them:** `system_instruction`, `temperature`, `top_p`, stop sequences, negative prompts (fold negatives into the prompt text), audio references, YouTube sources, multi-video reasoning. Video references: ≤ 3 clips of ≤ 3 s, audio in them ignored.
- **`delivery: "uri"`** is the documented path for outputs over 4 MB (docs: "> 720p"). The delta then carries `uri: https://generativelanguage.googleapis.com/v1beta/files/<id>:download?alt=media`; poll `GET /v1beta/files/<id>` until `state` is `ACTIVE` (`FAILED` aborts), then download with the key. The `uri` is only guaranteed on the creation response or the SSE stream, never on a later `GET /interactions/{id}`. The probe received 13.7 MB inline at 1080p without complaint, so inline stays the default and the `uri` branch is the implemented fallback, not a log line.
- **Conversational editing needs `store: true`**, and **every request to an omni-fam model** is the one exception to the lane's `store: false` rule (`isOmniFam` is the switch, no per-turn judgement): the generating turn is stored so a later edit or extension can reference it by `previous_interaction_id`, the only path that keeps spoken dialogue continuous (extending an uploaded clip cannot add speech). The interaction id is persisted on `Message.responseOutput`, the per-provider wildcard column, on the AI message of the generating turn; an edit or extend request carries it back as `videoToEditOrExtend` and the server passes it through as `previous_interaction_id`. Every other interaction stays `store: false`; the Files API re-upload remains the path for clips that were never stored. Uploaded inputs for edit / extend must be ≤ 10 s; extension appends 3–10 s using the last 10 s as context and may retouch the final frames of the input; total length up to 40 s; dialogue cannot be added when extending an uploaded clip with speech; edits and extends of uploads are unavailable in the EEA, Switzerland and the UK.
- `1080p` and `4k` are upscaled outputs. Every output carries a SynthID watermark (on top of the C2PA manifest the probe saw). Text in prompts is rendered legibly; timing can be prompted (`[0-3s] …`); audio must be prompted if specific music or silence is wanted. The docs' fastest path is unary (`stream: false, background: false, store: false`); streaming gives nothing extra for this model, since the probe showed no bytes until completion, but it keeps the lane on the one SSE handler and its `usage` accounting.

### 1.2 Grok Imagine Video (`probe-grok-imagine-video-1-5.sh`)

```jsonc
// POST https://api.x.ai/v1/videos/generations   Authorization: Bearer <XAI_API_KEY>
{
  "model": "grok-imagine-video-1.5",             // | "grok-imagine-video" | "grok-imagine-video-1.5-lite"
  "prompt": "<prompt>",
  "aspect_ratio": "16:9",                         // "1:1" | "16:9" | "9:16" | "4:3" | "3:4" | "3:2" | "2:3" | "21:9" | "5:2"
  "resolution": "480p",                           // "480p" | "720p" | "1080p"          (default observed: 848×480)
  "duration": 8,                                  // 1..15 as number | `${number}`     (default 8, min 1, max 15)
  "image": { "url": "<public url | data url (JPEG/PNG/WebP)>" },          // image-to-video on all three models; `image_url` accepted too. Alone it is NOT a reference generation; beside any reference input it becomes the first-frame pin
  "last_frame": { "url": "<…>" },                                        // 1.5 only: pins the exact last frame (docs only, not in the REST reference); with `image` the model interpolates between the two, alone it generates the opening and lands on the pin
  "reference_images": [{ "url": "<…>" }],                                 // reference-to-video style/content anchors
  "keyframes": [{ "image": { "url": "<…>" }, "timestamp_s": 2.5 }],       // ≤ 4, strictly 0 < t < duration, between the `image` (first) and `last_frame` (last) pins
  "reference_audios": [{ "url": "<data:audio/wav;base64,… | http(s), ≤ 15 s>", "voice_id": null }],  // url XOR voice_id
  "output": { "upload_url": "<signed PUT url>" },                          // optional: xAI PUTs the mp4 there instead of hosting it
  "generate_audio": true                                                  // optional, default true; false → silent clip (all three models)
}
// → { "request_id": "<uuid>" }   (also echoed as x-request-id; x-ratelimit-limit-requests: 1900)

// GET https://api.x.ai/v1/videos/{request_id}
{
  "status": "done",                               // "done" | "pending" | "failed" (the extension doc also shows "expired": treat like failed)
  "progress": 100,                                // 0..99 while pending, 100 when done, omitted when failed
  "model": "grok-imagine-video-1.5",              // omitted when failed
  "video": { "url": "https://vidgen.x.ai/xai-vidgen-bucket/xai-video-<request_id>.mp4", "duration": 8, "respect_moderation": true },
  "usage": { "cost_in_usd_ticks": 6400000000 },   // + input_tokens / input_token_details / output_tokens / output_token_details / total_tokens, all nullable
  "error": null                                   // { code: "invalid_argument" | "permission_denied" | "failed_precondition" | "service_unavailable" | "internal_error", message } when failed
}
```

- Image and video inputs accept `{ url }` **or** `{ file_id }` from the xAI Files API (`XOR` in the types); `storage_options` stores the output as a Files API file and the done body then carries `video.file_output { file_id, public_url?, expires_at? }`.
- `voice_id` values are `VideoGen.Grok.Params.Voice`, the Grok TTS voice set (`grokVoiceIdsTTS` in `contract/audio.ts`); one list, not two. Ids are case-insensitive and an unknown one is a synchronous 400 with the roster. The `url` arm of `reference_audios` (your own clip) is **trusted-partner only** per the docs, so the validator accepts `voice_id` alone for now.
- **Prompt tags** (`notes/grok-reference-to-video.md`): reference images are `<IMAGE_0>`, `<IMAGE_1>`, … in list order; when `image` is also set it takes `<IMAGE_0>` and the references start at `<IMAGE_1>`; voices are `<AUDIO_0>`..`<AUDIO_2>`. The server composes nothing here (unlike omni's role preamble) but the settings UI should show the user which tag each attachment got.
- **Keyframes** snap to a 1/3-second grid; two that round to the same slot are rejected, so enforce ≥ 1/3 s spacing beside `0 < timestamp_s < duration` and the count of 4.
- **Image-to-video ignores `aspect_ratio`**: the output matches the input image on every model, so the validator drops the field (and the UI hides it) whenever `image` is set. Classic `grok-imagine-video` additionally **rejects `image` combined with any reference input**, so its only reference shape is `reference_images` without a first-frame pin.
- **Edits and extensions inherit the source** (`notes/grok-video-editing.md`, `grok-video-extension.md`): same aspect ratio and resolution, capped at 720p (a 1080p source is downsized); edits keep the source duration (source ≤ 8.7 s) and take no `duration` / `aspect_ratio` / `resolution`; extensions take a source of 2–15 s and `duration` 2–10 (default 6) for the **appended part only**, so a 10 s source with `duration: 5` returns 15 s. Source video must be `.mp4` in H.264 / H.265 / AV1.
- **Text-to-video on 1.5 and lite is text-to-image then image-to-video** under the hood (the intermediate still is not returned), which is why the probe clip's first frame is its one keyframe.
- **Polling defaults** the SDKs use: 10-minute timeout, 5 s interval. Auth errors, unknown models and rate limits come back synchronously on the submit, before a job exists; `error.code` on a failed poll is one of `invalid_argument` (bad params, bad media, prompt too long, conflicting modes, **or content blocked by moderation**), `permission_denied`, `failed_precondition` (mode or resolution the model cannot do), `service_unavailable` (retry later), `internal_error` (retry; escalate with the `request_id`).

**Per-model capability matrix** (the request validator enforces this; `VideoGen.Grok.Params` encodes the model-only rows, the reference-generation row depends on which inputs the request carries: a request with any of `last_frame`, `keyframes`, `reference_audios`, `reference_images` is a reference generation, `image` alone is plain image-to-video, and takes the capped `Resolution<M, true>` / `GenerateDuration<M, true>`):

| | `grok-imagine-video-1.5` | `grok-imagine-video` | `grok-imagine-video-1.5-lite` |
|---|---|---|---|
| `POST /v1/videos/generations` | yes | yes | yes |
| `POST /v1/videos/edits` (source clip ≤ 8.7 s) | no | **only this model** | no |
| `POST /v1/videos/extensions` (adds 2–10 s, default 6) | no | **only this model** | no |
| `resolution` max | 1080p, native | 720p, always | 1080p, upscaled from 720p |
| `duration` max | 15 s | 15 s | 15 s |
| `image` (image-to-video; `aspect_ratio` ignored, output matches the still) | yes, native 1080p | yes, 720p | yes, 1080p upscaled from 720p |
| `image` **combined with** a reference input (first-frame pin) | yes | **rejected** | n/a |
| `last_frame` (last-frame pin) | **only this model** | no | no |
| `reference_images` | up to **14** | up to **7** | none |
| `keyframes` (≤ 4, `0 < t < duration`) | **only this model** | no | no |
| `reference_audios` (≤ 3 preset `voice_id`s; own clips are partner-only) | **only this model** | no | no |
| audio | native, lip-synced speech; `generate_audio: false` for silence | generated audio; `generate_audio: false` | native, lip-synced speech; `generate_audio: false` |
| **reference generation** (any of `last_frame`, `keyframes`, `reference_audios`, `reference_images` present, with or without `image`) | resolution max drops to **720p**; duration stays 15 s | resolution 720p (unchanged); duration max drops to **10 s** | n/a (none of the four accepted; `image` alone stays plain I2V) |

Edits and extensions take `{ prompt, video: { url | file_id }, model: "grok-imagine-video" }` (extensions add `duration` 2–10); the response and poll shapes are the same `{ request_id }` → `GET /v1/videos/{id}`.
- `respect_moderation: false` makes `video.url` null: treat as a `REFUSAL` stage, mirror of the audio lane's.
- `output.upload_url` is a real alternative to the download step (presign a PUT into the generated prefix and hand it over). Not for the first cut: the tail still needs the bytes for videodown and the poster, so the download from `vidgen.x.ai` stays, and the 4 h cache header is the reason it happens immediately.
- Verified: defaults only (`848×480`, 8 s, one keyframe, `covr` poster). Everything else in the shape above is untested.

---

## 2. Schema (additive; `packages/db/prisma/schema/videogen.prisma`, mirror `audiogen.prisma`)

```prisma
enum VideoGenOutputKind { PARTIAL FINAL }
enum VideoGenStage      { QUEUED PROCESSING PERSISTING FINALIZING COMPLETED REFUSAL FAILED ABORTED }
enum VideoGenMode       { TEXT_TO_VIDEO IMAGE_TO_VIDEO REFERENCE_TO_VIDEO EDIT EXTENSION }   // grok: endpoint + body shape decide (image alone → I2V, any reference field → R2V, edits / extensions by path); omni `task` 1:1 (extend → EXTENSION), sent only when the user pinned an intent — the docs recommend prompting first because `task` adds strict constraints

model VideoGenJob {
  id                 String        @id @default(cuid(2))
  requestMessageId   String        @unique
  provider           Provider
  requestedModel     String                      // what the turn asked for
  actualModel        String?                     // echoed by both providers at completion (omni resolves aliases)
  userId             String
  userKeyId          String?
  keyFingerprint     String?
  prompt             String
  systemPrompt       String?
  requestedMode      VideoGenMode  @default(TEXT_TO_VIDEO)   // the user's operation toggle, always persisted
  setIntent          Boolean       @default(false)           // whether the intent reached the provider: true on grok always (the endpoint IS the intent); omni = the setIntent checkbox (`task` on the wire)
  actualMode         VideoGenMode?               // omni: from the response when it reports one; grok: endpoint + body shape
  sourceBatchId      String?                     // this turn's upload batch; attachments reachable by { batchId, userId }
  sourceVideoAttachmentId  String?               // edit / extend source clip, any earlier turn (batchId null on generated rows)
  sourceImageAttachmentId  String?               // the I2V input: on omni its role is the model's call unless tagged; on grok `image` is also the first frame, so both columns get the same id
  firstFrameAttachmentId   String?               // an explicitly pinned first frame (omni <FIRST_FRAME>, grok `image`)
  lastFrameAttachmentId    String?               // 1.5 and omni
  keyframes          String[]                    // `${attachmentId}:${timestamp_s}` per element — the schema's composite convention (`:` between fields of one item, `::` between items, cf. memory.prisma contributingProviderModelsRaw), wire order, ≤ 4 (1.5 only); empty == none, like the ref lists; canParseKeyframe guard ahead of the split
  imageRefs          String[]                    // ≤ 14 / 7 / 10; empty == none, so a scalar list is fine
  videoRefs          String[]                    // omni, ≤ 3
  audioRefs          String[]                    // grok reference_audios in wire order, ≤ 3: a roster voice_id or an attachment id (uploads); isValidVoiceId discriminates when the body is built, so <AUDIO_n> order survives
  requestedAspectRatio     Float?                // the requested label's w / h (16:9 → 1.7778), converted once at job create; the eleven labels have distinct ratios so the package maps label ↔ ratio both ways
  actualAspectRatio        Float?                // = VideoMetadata.aspectRatio at completion (the probe's 848×480 → 1.7667); requested vs actual is a plain difference under a tolerance
  requestedResolution      String?               // classic caps 1080p → 720p; extension output inherits the source capped 720p
  actualResolution         String?               // tier from height at completion: 360p / 480p / 720p / 1080p / 4k
  requestedDurationSeconds Int?
  playbackDurationMs       Int?                  // = VideoMetadata.duration; the actual for requestedDurationSeconds, unit in the name
  generationDurationMs     Int?                  // dispatch → bytes in hand (the envelope's generationDuration)
  uploadDurationMs         Int?                  // S3 put; = the output attachment's uploadDuration
  stage              VideoGenStage @default(QUEUED)
  progress           Int           @default(0)   // terminal value is meaningful (100, or where the poll last saw it); live percentages ride the envelope only — no etaSeconds column, a guess that is null at rest
  usage              Int?          // omni: usage.total_tokens
  costUsdTicks       BigInt?       // grok: usage.cost_in_usd_ticks (6.4e9 for 8 s @ 480p)
  providerJobId      String?       // grok request_id / omni interaction id (store:true); the same value lands on the attachment's generationGroupId
  error              String?
  createdAt          DateTime      @default(now())
  updatedAt          DateTime      @updatedAt
  requestMessage     Message       @relation("VideoGenJobToMessage", fields: [requestMessageId], references: [id], onDelete: Cascade)
  userKey            UserKey?      @relation("VideoGenJobToUserKey", fields: [userKeyId], references: [id], onDelete: SetNull)
  output             VideoGenOutput?

  @@index([requestMessageId, createdAt])          // parity with AudioGenJob / ImageGenJob (redundant with the @unique, kept for uniformity)
  @@index([provider, requestedModel, createdAt])  // follows the model → requestedModel rename
  @@index([stage, createdAt])                     // stuck-job sweeps
  @@index([userId, createdAt])
  @@index([userKeyId])
  @@index([providerJobId])                        // poll correlation (grok request_id / omni interaction id)
  @@index([sourceVideoAttachmentId])              // "clips derived from this one" on the source clip's page
  @@index([sourceBatchId, userId])                // resolve the job from the batch the client already holds (reconnect mid-generation, "job for this batch?"), the attachment findMany shape
}

model VideoGenOutput {
  id                String             @id @default(cuid(2))
  jobId             String             @unique
  attachmentId      String             @unique
  kind              VideoGenOutputKind @default(FINAL)
  cdnUrl            String             // denormalised hot-path copies, written in the same tx as the attachment / VideoMetadata / Poster rows (Andrew, 2026-10-17)
  width             Int
  height            Int
  posterCdnUrl      String             // original url, never compat; posterId stays the join
  posterWidth       Int
  posterHeight      Int
  mime              String?
  ext               String?
  content           String?
  provider          Provider?
  generatingModel   String?
  facilitatingModel String?
  createdAt         DateTime           @default(now())
  updatedAt         DateTime           @updatedAt
  job               VideoGenJob        @relation(fields: [jobId], references: [id], onDelete: Cascade)
  attachment        Attachment         @relation("VideoGenOutputToAttachment", fields: [attachmentId], references: [id], onDelete: Cascade)
}
```

Plus `Message.videoGenJob VideoGenJob? @relation("VideoGenJobToMessage")`, `Attachment.videoGenOutput VideoGenOutput? @relation("VideoGenOutputToAttachment")`, `UserKey.videoGenJobs VideoGenJob[]`.

**Posters are first-class** (`prisma/schema/poster.prisma`, landed 2026-10-16; pointer direction settled the same day): `Poster { attachmentId @unique (the image), purpose: VIDEO_GEN | AUDIO_GEN | IMAGE_GEN, source: COVER_ART | FRAME | PROVIDER | USER, timestampMs?, cdnUrl, width, height, generatingModel?, generatingProvider?, facilitatingModel? }` with a single relation to the image attachment (`Attachment.poster Poster?`: this row is the image). **The poster never points at what it decorates; the decorated record points at its poster**: `VideoGenOutput.posterId String @unique` + `poster Poster @relation(fields: [posterId], references: [id])`, required (every video lane has a poster source on day one: grok `COVER_ART`, omni `PROVIDER`), with Prisma's obligatory back-relation `Poster.videoGenOutput VideoGenOutput?` (a virtual field, no column; a later `AudioGenOutput.posterId` adds `Poster.audioGenOutput`). The first cut's `refAttachmentId` / `refAttachment` / `Attachment.posterRef` and the `"PosterImage"` / `"PosterRef"` relation names go; **no `posterCdnUrl`** on the output either, since `poster.cdnUrl` is one nested include away on a record that already rides the envelope. `Attachment.thumbnailKey` on the video row keeps its name and holds the poster's cdnUrl for the card's hot path (no include). The poster attachment carries `image` metadata and no `*GenOutput`, so the hydration filter never surfaces it on its own; video rows include `videoGenOutput: { include: { poster: true } }`. **Posters are for generated videos only**: user-uploaded videos get no `Poster` row and keep `thumbnailKey: null`.

`VideoMetadata` (exists) gains one column: `waveformPeaks Int[]` (adopted; same 1024 × 0..100 contract, `WAVEFORM_PEAK_COUNT` / `WAVEFORM_PEAK_SCALE` from `contract/audio.ts`). Both probe clips had near-silent ambience, so the column will often be a hairline; it is still the honest value and the scrubber decides how to show it. `Attachment.thumbnailKey` (exists) takes the poster key. Lineage columns on the output from day one, so no backfill like the image and audio ones is ever needed.

Field mapping the extractor writes (`videoMetadataColumns`, §4.6):

| `VideoMetadata` | from videodown | note |
|---|---|---|
| `format` | `specs.format` | `'mp4'` |
| `width`, `height` | `specs.width`, `specs.height` | coded; `rotation` carries the matrix |
| `aspectRatio` | `specs.aspectRatio` | display ratio as a float |
| `duration` | `specs.durationMs` | ms |
| `frameRate` | `specs.frameRate` | |
| `bitrate` | `specs.bitrateKbps` | kbps, like `AudioMetadata.bitrate` |
| `codec` | `specs.videoCodec` | `'h264'` |
| `hasAudio` | `specs.hasAudio` | |
| `resolution` | `specs.resolution` | `'1080p'`, `'480p'` |
| `orientation` | `specs.orientation` → `0` landscape, `1` portrait, `2` square | SmallInt code, decided here |
| `rotation` | `specs.rotation` | |
| `thumbnailCount` | `coverArt ? 1 : 0` | |
| `keyframeTimes` | `Array.from(keyframes.timesMs)` | |
| `waveformPeaks` | `waveformPeaksColumn(waveform)` | `[]` when `waveformStatus !== 'ok'` |

---

## 3. Contract (`@slipstream/types`; bare lines, no prose in the files)

`contract/video.ts`, mirror of `contract/audio.ts`. Provider parameter unions come from `@/video/index.ts` (`VideoGen.Grok.Params.AspectRatio` / `Resolution<M>` / `GenerateDuration` / `Keyframes<M>` / `ReferenceAudios<M>` / `ReferenceImages<M>`, `VideoGen.Google.Params.AspectRatio` / `Resolution` / `Duration` / `Task`) and are not restated:

```ts
export type AIChatRequestVideoGenFields<I, P, M>   // as landed in contract/video.ts: intent (omni Task vocabulary, both providers),
  // aspectRatio / resolution / durationSeconds conditional on provider and intent (reference caps via Resolution<M, true> /
  // GenerateDuration<M, true>, DurationExtension for extend), videoToEditOrExtend, videoReferences (gemini, ≤ 3),
  // imageAttachmentId, lastFrameAttachmentId, referenceAttachmentIds, keyframes (≤ 4 { attachmentId, timestamp_s }),
  // referenceAudios (grok 1.5, voice_id arm), generateAudio (grok)

export type AIChatResponseVideoGenSubFields = {
  // the Attachment row sans id, exactly as AIChatResponseAudioGenSubFields lays it out, with
  video: Rm<VideoSingleton, "attachmentId">;
  videoGenOutput: Rm<VideoGenOutputSingleton, "id" | "attachmentId" | "createdAt" | "updatedAt"> | null;
  requestMessageId: string;
  jobId: string;                 // VideoGenJob.id, the join key (audio parity)
  generationGroupId: string | null;  // Attachment column, provider generated: omni interaction id / grok request_id
  seriesId: string;              // Attachment column, ours: for video the same value as jobId
  thumbnailKey: string | null;   // the column keeps its name; it holds the poster attachment's cdnUrl when the file carried a covr
};

// the poster is its own IMAGE attachment (origin GENERATED, ImageMetadata, no *GenOutput): rides the envelope as
// `poster?: <image attachment row sans id>` and is created in the same transaction; the video row's thumbnailKey is the join

export type AIChatResponseVideoGenFields = {
  outputMime?: string;
  duration?: number;            // generation wall clock
  size?: number;
  stage?: $Enums.VideoGenStage;
  progress?: number;            // 0..100
  etaSeconds?: number;
  video?: AIChatResponseVideoGenSubFields;
};
```

Rides: `AIChatRequest.videoGenEnabled?: boolean` and `videoGenFields?: AIChatRequestVideoGenFields` (the commented `enableVideoGen` line in `ai-chat-events.ts` is this); `videoGenEnabled?` + `videoGenFields?: AIChatResponseVideoGenFields` on `ai_chat_chunk` / `ai_chat_response` / `AIChatResponseDb`, beside the `audioGen*` pair. `types.ts`: `VideoSingleton` (exists), `VideoGenJobSingleton`, `VideoGenOutputSingleton`, `AttachmentSingleton.videoGenOutput`, `MessageSingleton.videoGenJob`, `UserKeySingleton.videoGenJobs`. The hydration include key list gains `"videoGenOutput"` and `"video"`.

Progress rides the chunk envelope (audio precedent); one `stage`/`progress`/`etaSeconds` triple per frame, no dedicated frame.

The client never sends provider URLs: every image or video input is an attachment id the server resolves to a CDN url (or a Files API `file_id`, once that lane exists). The matrix above is enforced server-side; the settings hook only hides what a model cannot take.

On the grok side the request shapes are `VideoGen.Grok.ParamsObject` (`UTR<ParamsUnion, "kind", true>`), keyed `${model}:non-reference | :reference | :edit | :extension`: `grok-imagine-video-1.5` has a non-reference and a reference member (the latter carrying `image`, `last_frame`, `keyframes`, `reference_audios`, `reference_images` and the capped `Resolution<M, true>` / `GenerateDuration<M, true>`), `grok-imagine-video` has non-reference, reference (`reference_images` only, no `image`: the classic model rejects that combination), edit and extension, and the lite model has non-reference only. The server picks the key from the model, the client's `intent` (edit / extension), and whether any of the four reference fields is defined; `VideoGenMode` follows from the key, with `:non-reference` split into `TEXT_TO_VIDEO` / `IMAGE_TO_VIDEO` by the presence of `image`. The types are deliberately not exhaustive about "at least one reference field"; that narrowing happens in the implementation.

---

## 4. ws-server

### 4.1 Dependencies and composition root

- `pnpm-workspace.yaml` catalog `dd`: `"@d0paminedriven/videodown": ^0.1.1`; dependency in `apps/ws-server`, devDependency in `packages/db` (backfill script).
- `src/index.ts`: `const { VideoService } = await import("@d0paminedriven/videodown")` beside the audiodown import; `new ExtractService(new AudioService(), new VideoService())`.
- `src/index.ts`: `const { GeminiVideoGenService } = await import("@/gemini/video-gen.ts")` after the `GeminiService` import; `new GeminiVideoGenService(logger, prisma, userStore, redisInstance, s3, memory, cfg.GOOGLE_API_KEY)` (no `localToolBroker`: the Interactions video request takes no tools), passed to `ResolverChatService` as a constructor argument beside `ttsService` / `sttService`. The provider registry is `Provider`-keyed (`providers/index.ts:503`), so the video service is not a registry entry; it is a dedicated service injected the way TTS and STT are.

### 4.2 Identity and routing

- `src/models/index.ts`: `isOmniModel` (gemini-omni-1.1-flash | gemini-omni-flash-preview; veo stays excluded), `isVideoGenModel = isOmniModel || isGrokVideoModel`, `isVideoGenCapable(provider)` for `gemini` and `grok`. `isGrokVideoModel` exists at `models/index.ts:244`.
- `src/resolver/chat.ts`: thread `videoGenEnabled` and `videoGenFields` the way `audioGenEnabled` is threaded (`chat.ts:72, 99, 273, 322, 439, 458`).
- `src/prisma/chat-request.ts` is a dispatcher since the 2026-10-16 refactor, over a chain of lane files: `PrismaAttachmentService` → `chat-request-workup-audio.ts` (four `…WithAudioGen` branches) → `chat-request-workup-img-gen.ts` (four `…WithImgGen`) → `chat-request-workup.ts` (the four plain branches) → `chat-request.ts` (`handleAiChatRequest`: audio block, image block, plain fall-through). Video gets its own link, `chat-request-workup-video.ts`: `PrismaChatRequestWorkupVideoService extends PrismaChatRequestWorkupImgGenService`, the plain workup re-parented onto it, holding `createWithAttachmentsWithVideoGen` / `createSansAttachmentsWithVideoGen` / `updateWithAttachmentsWithVideoGen` / `updateSansAttachmentsWithVideoGen` on the audio file's exact pattern and returning `toCompatPropsExtened("video_gen_request", …, { jobId: lastMsg?.videoGenJob?.id, requestMessageId: lastMsg?.id, … })` (a `video_gen_request` arm beside `audio_gen_request` in the compat helper's event union). The dispatcher gains a third block ahead of the plain fall-through, `this.isVideoGenCapable(provider) && data.videoGenEnabled && model && this.isVideoGenModel(model)`, building one `messageData` with `videoGenJob: { create: { provider, requestedModel, userId, userKeyId, keyFingerprint, prompt, systemPrompt, requestedMode, sourceBatchId, sourceVideoAttachmentId, sourceImageAttachmentId, firstFrameAttachmentId, lastFrameAttachmentId, keyframes, imageRefs, videoRefs, audioRefs, requestedAspectRatio, requestedResolution, requestedDurationSeconds, stage: "QUEUED", progress: 0 } }` nested on the request message and handing it to the four branches; `actualModel` / `actualMode` / `actualAspectRatio` / `actualResolution` / `playbackDurationMs` / `generationDurationMs` / `uploadDurationMs` are written by the lane at completion from the response, the videodown specs and the two wall clocks. `convoInclude` already carries `videoGenJob: true` and the per-branch message serialisers already map `costUsdTicks` to a number.

### 4.3 Gemini omni (`src/gemini/video-gen.ts`, new — **its own service, executive decision 2026-10-16**)

Video generation does **not** go into `gemini/interactions.ts` (≈1500 lines already) or `interactions-sse.ts`. It is a highly specific implementation of the same Interactions API: one request shape, one SSE loop that waits for a single `video` delta, a poster image generation in the background, and the shared persist tail. `GeminiVideoGenService extends GeminiWorkupService` (the same parent `GeminiInteractionsService` has, so `getClient`, `isOmniFam`, `omniFamTokenMax`, the media predicates and the prisma chain come for free; the history formatter and the tool roster are not inherited and are not wanted). The `_interactionOmni` scaffold at `interactions.ts:463` moves into it and `interactions.ts` loses its only omni reference; `isOmniFam` stays on `gemini/base.ts`. Routing: `ResolverChatService.handleAIChat` `case "gemini"` (`resolver/chat.ts:335`) branches first — `event.videoGenEnabled === true && this.videoGen.isOmniFam(model)` → `this.videoGen.handleOmniVideoRequest({ ...commonProps, userData })`, else `routeGemini` as today. `GeminiService` never learns about video.

- `handleOmniVideoRequest(props)`: one long method, linear, the lyria handler at `interactions-sse.ts:543`→`:1130` as the template. Builds

  ```ts
  {
    model,
    store: true,
    input: [ ...mediaItems, { type: "text", text: taggedPrompt } ],
    response_format: [
      { type: "video", aspect_ratio: videoGenFields?.aspectRatio ?? "16:9", resolution: videoGenFields?.resolution ?? "720p", delivery: "inline" },
      { type: "text" }
    ],
    generation_config: videoGenFields.setIntent ? { video_config: { task: intent } } : undefined,
    stream: true
  } satisfies Interactions.CreateModelInteractionParamsStreaming
  ```

  Three departures from the chat shape: **`store: true` on every omni request** (the interaction id goes to `Message.responseOutput` for a later `previous_interaction_id` edit / extend; `videoToEditOrExtend` becomes `previous_interaction_id` when present), **no `system_instruction`, `temperature`, `top_p` or tools** (unsupported; the request would be rejected), and **current turn only** as input: the prompt text with its media items (`imageAttachmentId` → `<FIRST_FRAME>`, `lastFrameAttachmentId` → `<LAST_FRAME>`, `referenceAttachmentIds[n]` → `<IMAGE_REF_n>`, `videoReferences[n]` → `<VIDEO_REF_n>`, each resolved to its `compatCdnUrl ?? cdnUrl` as a `{ type: "image" | "video", uri }` item) and the `[# Sources …] [# References …]` preamble, never the formatted chat history, since a video generation is not a conversation turn the model can use. `Duration` placement in the body is still unprobed (§6 step 6). Validators `handleVideoAR` / `handleVideoResolution` / `handleVideoDuration` live on the new service (not `gemini/workup.ts`), allowing exactly `VideoGen.Google.Params.{AspectRatio, Resolution, Duration}`.
- The SSE loop: `gemini.interactions.create(params)` and `for await (const event of stream)` as at `interactions-sse.ts:556`, handling only `interaction.start` (capture the interaction id → `generationGroupId`, `Message.responseOutput`), `step.delta` with `type: "text"` (model text → `content` on the output row), `step.delta` with `type: "video"` (`videoFragments.push(delta.data)`, `videoMime = delta.mime_type`; a `delta.uri` is the Files API download url: poll `GET /v1beta/files/<id>` to `ACTIVE`, download with the key, continue with those bytes; accumulate fragments even though the probe delivered one), `interaction.complete` (usage total → `VideoGenJob.usage`), and errors. Every other event type is ignored by name. The first chunk of the turn carries `videoGenFields: { stageVideo: "PROCESSING", progressVideo: 0 }` once and the client animates from `createdAt`; nothing else is sent until the bytes land, because there is nothing to send.
- The poster step (§4.5 step 4, omni arm) runs on this service too: the clip to the Files API, one `interactions.create` on `gemini-nano-banana-2.1`, image bytes back. Whether it blocks the clip's chunk or rides a second frame is decided after the first live run (§7).
- `interactions-sse.ts`: `case "video"` at `:698` becomes the audio case at `:680`: `videoFragments.push(delta.data)`, `videoMime = delta.mime_type`; a `delta.uri` is the Files API download url: poll `GET /v1beta/files/<id>` to `ACTIVE`, download with the key, and continue into the same tail with those bytes. Accumulate fragments even though the probe delivered one.
- The omni tail (§4.5) is the last stretch of `handleOmniVideoRequest`, written as the lyria tail at `interactions-sse.ts:992` is written, not shared by inheritance with it.

### 4.4 Grok Imagine Video (`src/xai/videos.ts`, new)

`GrokVideoGenService extends GrokStreamWorkupService` (as `GrokImgGenService` does in `xai/img-gen.ts:30`), constructed in the composition root and injected into the chat resolver; the Responses stream workup is not touched. Direct `fetch` against `https://api.x.ai/v1/videos/...` like the files API calls in `xai/api-workup.ts:73`. One long method per the linear-handler rule:

0. `handleGrokVideoParams(model, fields)` in `xai/video-workup.ts` (the `handleImgGen*` pattern) picks the `VideoGen.Grok.ParamsObject` key (model + `intent` + whether any reference field is set), builds that member as the typed body, and enforces the matrix: endpoint by `kind` (edits / extensions → `grok-imagine-video` only), `keyframes` and `reference_audios` → 1.5 only, `reference_images` length ≤ 14 / 7 / 0, `resolution` ≤ 720p for `grok-imagine-video` and for 1.5 **when the request is a reference generation** (any of `last_frame` / `keyframes` / `reference_audios` / `reference_images` present; `image` alone is plain I2V on every model), `duration` ≤ 10 for `grok-imagine-video` **in a reference generation**, `prompt` always required on this side (the API lets I2V run from the image alone, but a turn is a prompt here, so that path is not exposed), `keyframes[].timestamp_s` strictly inside `(0, duration)` and ≥ 1/3 s apart after snapping to the 1/3-second grid, `reference_audios` ≤ 3 by `voice_id` only (own-clip `url` is partner-gated), `aspect_ratio` dropped when `image` is set (the still decides), `image` + any reference input rejected on `grok-imagine-video`, edits and extensions sent without `aspect_ratio` / `resolution` (edits also without `duration`), `generate_audio` passed through. Rejections are `invalid` errors back to the client before any provider call.
1. `tInitial = performance.now()`; `POST /v1/videos/{generations | edits | extensions}` with that body (first cut: `generation` with prompt + the three option fields); `providerJobId = request_id` written onto the job.
2. Poll loop: `GET /v1/videos/{request_id}` every 5 s under a wall-clock deadline (`callDeadlineMs`, 10 minutes by default like the SDKs, time not tokens; `expired` and `failed` both end the loop); after each poll send `ai_chat_chunk` with `videoGenFields: { stage: "PROCESSING", progress, etaSeconds }` where `etaSeconds` is the remaining estimate from the elapsed-vs-progress slope with a floor, since the body sits at 10 for most of the wait. Named `const` frames, inline sends, no helpers.
3. `status: "failed"` → `error.code` + `message` onto the job, stage `FAILED`; `video.url === null` with `respect_moderation: false` → stage `REFUSAL`. `done` → `fetch(video.url)` (public, no auth; do it at once), `costUsdTicks = usage.cost_in_usd_ticks`.
4. The shared tail (§4.5).

### 4.5 The shared tail (both lanes, one method on the prisma chain)

Mirror `interactions-sse.ts:992` to `:1130`, field for field:

1. `const { specs, keyframes, waveform, waveformStatus, coverArt } = await this.prisma.extractor.analyzeVideoBuffer(bytes, { peakCount: WAVEFORM_PEAK_COUNT })`.
2. Ids on the attachment row follow the image lane's meaning: `generationGroupId` is the provider's response id (omni interaction id, grok `request_id`; both real, omni because its requests are stored) and `seriesId` is ours, generated (the schema comment naming `image_generation_call.id` is outdated): for video it is `VideoGenJob.id`, which is also the filename stem, `itemId`, the parser branch's cuid and the output row's `jobId`. Nothing extra is minted.
3. `filename = \`${jobId}.${specs.ext}\`` → `s3.uploadGenerated(bytes, isProd, { contentType: videoMime ?? specs.mime, filename, userId, size, conversationId, origin: "GENERATED" })`. The generated url is `generated/:userId/:ms-:jobId.mp4`, the audio shape.
4. Poster, **its own attachment, always**. Bytes come from one of two sources:
   - **grok, `COVER_ART`**: `coverArt.data` from videodown (`image/jpeg`, 848×480 on the probe clip), `timestampMs: null`, no lineage columns.
   - **omni, `PROVIDER`**: upload the clip to the Gemini Files API (the existing upload workup and 48 h cache in the google test folder), then one `interactions.create` on `gemini-nano-banana-2.1` with `input: [{ type: "video", uri, mime_type: "video/mp4" }, { type: "text", text: <poster prompt> }]` and `response_format: { type: "image", aspect_ratio: <the clip's> }`; the image comes back inline on the `model_output` step. `generatingProvider: GEMINI`, `generatingModel: "gemini-nano-banana-2.1"`, `facilitatingModel: <the omni model>`. A second generation per video: budget its latency (tens of seconds) and cost beside the clip's, and keep the prompt literal ("the opening frame, faithful to the clip, no text") unless a cinematic poster is wanted.

   Then upload the poster to the generated prefix as `${jobId}-poster.${ext}`, build its IMAGE attachment row (origin GENERATED, `image` from `handleAssetMetadata(specs).img` the way `meta/responses-image.ts` does, `compatStatus` by `handleCompatStatus("IMAGE", ext)`), build the `Poster` row for it (`purpose: VIDEO_GEN`, `source`, `timestampMs`, `cdnUrl` / `width` / `height` denormalised, the lineage columns on the omni arm; no id, the DB mints it at persist), and write the same cdnUrl to the video row's `thumbnailKey` and, with its width / height, to the output row's `posterCdnUrl` / `posterWidth` / `posterHeight` beside the clip's own `cdnUrl` / `width` / `height`.
5. `videoFinal` = the attachment row sans id with `video: videoMetadataColumns(specs, keyframes, waveform, waveformStatus, coverArt)`, `videoGenOutput: { jobId, mime, ext, kind: "FINAL", content: modelText, facilitatingModel: model, generatingModel: model, provider }` (no `posterId`: the wire type strips `posterId` / `poster`, the persist connects them), `itemId: jobId`, `requestMessageId`, `jobId`, `thumbnailKey` → `satisfies AIChatResponseVideoGenSubFields`.
6. `videoGenFields = { outputMime, generationDuration: performance.now() - tInitial, videoDuration, size, stage: "PERSISTING", progress: 100, video: videoFinal, poster: posterRow } satisfies AIChatResponseVideoGenFields` (`poster` is the image attachment row sans id, always present: both lanes produce one) → one `ai_chat_chunk` (plus the redis publish), then `handleAiChatResponse({ …, videoGenFields })`.

### 4.6 Extract (`src/extract/index.ts`)

- Constructor takes `videodown: VideoDownService` beside `audiodown`.
- `analyzeVideoBuffer(bytes, options, source)`: `videodown.analyzeVideoAsync`; on failure fall back to `parseVideoAsync` + `keyframesAsync` with `waveform: null, waveformStatus: "truncated"`-style degradation, the audio `analyzeBuffer` pattern at `extract/index.ts:178`.
- `analyzeVideoRemote(url)`: header-first. Fetch `bytes=0-65535` with the existing ranged `fetchAudio` machinery generalised (`fetchMedia`), `parseVideoAsync`; if `!specs.complete` fetch the whole object. Both probe clips keep their header inside 64 KiB. The generated path never needs this (the bytes are already in hand); it is for the upload `finalize` lane later.
- `videoMetadataColumns(...)` per the table in §2; `waveformPeaksColumn` is reused as is.
- `handleCompatStatus("VIDEO", "mp4")` already returns `ALIASED` (`extract/index.ts`), so a generated `.mp4` needs no compat transform.

### 4.7 Persist and hydration

- `src/prisma/chat-response.ts`: beside the audio arm at `:254`–`:268`, `video: a.video ? { create: a.video }` and **two attachment creates in the one transaction, poster first**: `tx.attachment.create` for the poster's IMAGE row with its `image` metadata and nested `poster: { create }`, selecting `poster.id` back, then the video row with `videoGenOutput: { create: { jobId, provider, kind, content, facilitatingModel, generatingModel, mime, ext, poster: { connect: { id } } } }` (`satisfies VideoGenOutputCreateNestedOneWithoutAttachmentInput`) using the id the first create returned; nothing is minted in application code; `thumbnailKey` from the sub-fields; both rows on the AI message; job update to `COMPLETED` with `durationMs`, `usage` / `costUsdTicks`, `progress: 100`.
- `src/prisma/attachment-hydration.ts` `attachmentFilter` (`:148`): a fourth `AND: [{ origin: "GENERATED" }, { videoGenOutput: { kind: "FINAL" } }]` arm; `video: true, videoGenOutput: { include: { poster: true } }` in the includes at `:105`, `:130`, `:223` (the `videoGenOutput: true` from `8d0cb70` deepens by one level).

---

## 5. Web

Mirror the audio lane piece for piece; the file names below are the audio file's neighbour.

- **`lib/helpers.ts`**: `isVideoGenModel(m)` beside `isAudioGenModel` (`helpers.ts:40`); `isVideo(ext)` (`mp4 | webm | mov | mkv`) beside `isAudio` (`:221`); `toCdnUrlConstituents` (`:347`) gains the `VideoGenOutput` branch before the image branch: a 24-char cuid2 `filename` with `isVideo(ext)` → `{ type: "VideoGenOutput", assetType: "VIDEO", compatStatus: "ALIASED", sId: filename, … }`, so a generated `.mp4` stops reading as a document. Poster url = `${getCdnUrlBase(isProd)}/${thumbnailKey}`.
- **`context/video-gen-context.tsx`**: `isVideoGenEnabled` derived from `selectedModel.modelId` (never stored, like `audio-gen-context.tsx:1`–`:40`), milestones `hasJob` / `progress` / `etaSeconds` / `hasVideo`, reset on send in `use-send-chat`. Mounted in `(chat)/layout.tsx` beside `AudioGenProvider` (`layout.tsx:35`).
- **`hooks/use-video-gen.ts`** (settings), modelled on `use-gemini-img-gen.ts`: per-model option maps straight from §1 — omni `{ aspectRatio: "9:16" | "16:9", resolution: "360p" | "720p" | "1080p" | "4k" }` defaulting to `16:9` / `720p`; grok `{ aspectRatio: VideoGen.Grok.Params.AspectRatio, resolution: VideoGen.Grok.Params.Resolution<M>, durationSeconds: 1..15 }` defaulting to `16:9` / `480p` / `8`, with the matrix applied in the UI: the 1080p option disappears on `grok-imagine-video` and on 1.5 once any reference input is attached (a last-frame pin, a keyframe, reference audio or reference images; a first-frame image alone does not count), durations above 10 disappear on `grok-imagine-video` with a reference input, keyframes and reference audio controls exist only for 1.5, reference images cap at 14 / 7 / hidden, and edit / extend exist only for `grok-imagine-video`. `task` and the input pickers wait on the image-input probes.
- **`hooks/use-send-chat.ts`**: `videoGenEnabled: isVideoGenEnabled`, `videoGenFields` from the hook, beside `audioGenEnabled` at `use-send-chat.ts:214`.
- **`lib/draft-to-message.ts`**: `videoGenEnabled` / `videoGenFields` derived like the audio pair at `:87`–`:132`; the façade (`context/ai-chat-context.tsx`) exposes `videoGenEnabled` and `videoGenFields`.
- **Bubble (`ui/chat/message-bubble/index.tsx`)**: `VIDEO_GEN` AI messages claim `w-[85%]` from the first frame (the `AUDIO_GEN` clause at `:695`), render no markdown body (`:705`), and mount one `InlineVideoGen` for the whole turn (`:752`): compiling state while `hasJob`, morphing in place when `videoGenFields.video.cdnUrl` lands. A `videoGen` memo keyed by `cdnUrl` on both the live envelope and the committed `attachments[].videoGenOutput` row, like `audioGen` at `:182`.
- **`ui/chat/video-gen/inline-video-gen.tsx`**: a frame at the requested aspect ratio (`frameStyle` from the image canvases) holding stage, progress bar and ETA; on landing `<video controls playsInline preload="metadata" poster={posterUrl ?? undefined} src={cdnUrl}>`, the Eye into the lightbox once the committed row's id exists, a download. Omni has no poster: `preload="metadata"` paints frame 0, a keyframe in both probe clips.
- **`lib/asset-view.ts`**: `VideoAsset = AssetBase & { kind: "VIDEO"; width; height; duration; frameRate; codec; hasAudio; posterUrl; keyframes: readonly number[]; peaks: readonly number[]; content }`, built from `row.video` + `row.videoGenOutput` + `row.thumbnailKey`; the `assetType === "VIDEO"` early return at `asset-view.ts:205` goes away; `AssetView` gains the member and `playbackTrack` keeps `original.src`.
- **Lightbox and page**: `VideoBody` in `inline-image-gen/lightbox.tsx` and `attachment-page-view.tsx` sized by the image frame rule from `VideoMetadata` dimensions; `asset-meta.tsx` spec sheet gains fps, codec, audio and resolution rows; downloads unchanged (poster is a second download when present).
- **Chips**: a `VIDEO` arm in `attachment-chips.tsx`, dormant until uploads widen, like the audio arm.
- **Playback handoff**: not seamless in the first cut. The card pauses when the lightbox opens and the lightbox starts at the card's `currentTime`, carried as `lastPositionBySrc` in `playback/store.ts`. A portal that moves one `<video>` between surfaces is a later refinement.

---

## 6. Landing order

1. **videodown 0.1.1 published** (done: specs, keyframes, peaks, `coverArt`).
2. **Catalog + schema + contract**: `dd` entry; `videogen.prisma` + the three relations + `VideoMetadata.waveformPeaks`; `contract/video.ts`, the request flag and fields, the chunk/response envelope, the singletons, the hydration include keys. Migrate on dev.
3. **ws-server, omni first** (the lane with no new client): `isOmniModel` / `isVideoGenModel` / `isVideoGenCapable`; the chat-request block; `gemini/video-gen.ts` (`GeminiVideoGenService`: request shape + validators + the SSE loop + the nano-banana poster step + the tail), the composition-root construction, the resolver branch; the `_interactionOmni` scaffold removed from `interactions.ts`; `ExtractService` video arm + `videoMetadataColumns`; the shared tail; `chat-response.ts` arm; hydration filter arm. Verify live: generate with omni, confirm `VideoMetadata`, `VideoGenOutput`, `thumbnailKey: null`, and the envelope on chunk + response.
4. **ws-server, grok**: `xai/videos.ts` submit → poll → fetch, `costUsdTicks`, `providerJobId`, poster from `coverArt` → `thumbnailKey`. Verify live: progress chunks arrive, the poster is on the CDN.
5. **Client**: helpers branch, context, settings hook, send, draft derive, façade, bubble gate + width claim, card, adapter kind, lightbox + page bodies, chips arm.
6. **Probes still owed** before widening the settings: omni `9:16`, `4k`, `360p`/`720p`, and the four non-text tasks with an image input; grok `resolution` / `duration` / `aspect_ratio` sweep, `image`, `reference_images`, `keyframes`, `reference_audios`, `output.upload_url`, the `-lite` model, a failure body. Record each as a sibling of the two probe READMEs.
7. **Backfill**: `packages/db/src/test/backfill-video-metadata.ts` in the established pattern, for any `VIDEO` rows that predate the extractor. Current census is zero.

Verify live at the end of step 5 with both providers: the frame holds its size from the first progress tick through the poster to the playing clip, the lightbox opens mid-clip at the same time, a hard load of the attachment page shows the player, the spec sheet and both downloads.

---

## 7. Decisions taken here, and what stays open

| decided | |
|---|---|
| no remux, no frames superset for generated video | both probes: `moov` first; grok ships `covr`; omni's poster is generated by nano-banana-2.1 from the clip (`PROVIDER`), so no frame extraction anywhere |
| progress rides the chunk envelope | audio parity; grok real, omni one `etaSeconds` + client animation |
| `waveformPeaks Int[]` on `VideoMetadata` | adopted; same constants as audio |
| `orientation` codes | 0 landscape, 1 portrait, 2 square |
| cost persistence | omni tokens → `usage Int`, grok ticks → `costUsdTicks BigInt` |
| grok url handling | download immediately (4 h cache header), never store the `vidgen.x.ai` url |
| voice ids | reuse `grokVoiceIdsTTS` |
| identity | ours is `VideoGenJob.id` (`itemId`, filename `${jobId}.mp4`, the 24-char cuid the url parser keys on, the output row's `jobId`); the attachment's `generationGroupId` holds the provider's response id (omni interaction id / grok `request_id`) and `seriesId`, our generated id, equals `jobId` |
| `prompt` | always required, every model and mode; xAI's prompt-optional I2V is not exposed (a turn is a prompt, and the persist path assumes one) |
| poster pointer direction | the decorated record points at its poster, never the reverse (Andrew, 2026-10-16): `VideoGenOutput.posterId String @unique` + required `poster` relation; `Poster` keeps only its image-attachment relation (plus Prisma's virtual back-relations); `refAttachmentId` / `posterRef` and the planned `posterCdnUrl` are out; generated videos only, uploads get no poster |
| own service for video gen | **`GeminiVideoGenService` in `gemini/video-gen.ts`, not a method on the ≈1500-line `interactions.ts` / `interactions-sse.ts` pair** (Andrew, 2026-10-16): same Interactions API, a highly specific implementation (one request shape, one delta awaited, poster generation in the background, the tail); extends `GeminiWorkupService`, constructed in the composition root, injected into `ResolverChatService` beside TTS / STT, routed from the resolver's `case "gemini"` by `videoGenEnabled && isOmniFam(model)`; grok's `xai/videos.ts` was already its own service |
| `store` on omni requests | **`store: true` for every omni-fam request, the single exception** to the store-false rule (`isOmniFam` decides, nothing per turn): the generating turn must be stored for `previous_interaction_id` to work on a later edit / extend, and that is the only way dialogue carries across an extension. The interaction id lives on `Message.responseOutput` (the per-provider wildcard column) and comes back as `videoToEditOrExtend`. Everything else stays `store: false`. Files API re-upload (48 h TTL, existing workup + cache in the google test folder) covers clips that were never stored; both bridges come after the rest of the lane |

| open | |
|---|---|
| `output.upload_url` / `storage_options` | both skip or replace the vidgen download; the tail still needs the bytes for videodown and the poster, so parked |
| image / video inputs (`task`, `image`, `last_frame`, `reference_images`, `keyframes`, `reference_audios`, edits, extensions) | after the step-6 probes; the schema carries the requested / actual provenance pairs and the typed source columns (§2); the matrix in §1.2 is the validator's spec. The client always sends `intent` from an operation toggle (text / image / reference / edit / extend), since edit and extend are indistinguishable from the inputs alone on both providers; the toggle drives our routing on every turn and is always persisted as `requestedMode`; `setIntent Boolean` records whether it reached the provider (always on grok, the checkbox on omni). On omni, `video_config.task` is sent only when the separate `setIntent` checkbox is on (its copy quotes the docs: prompt first, `task` adds strict constraints); `actualMode` records what omni reports back, when it does |
| user video uploads | **prerequisite for edit / extend** (Andrew, 2026-10-18): an uploaded clip is a valid `sourceVideoAttachmentId` on both providers (grok by url / `file_id`, omni by Files API uri), so the upload lane's `finalize` runs `analyzeVideoRemote` header-first on video uploads and writes `VideoMetadata`; without it the source-length gates (grok edit ≤ 8.7 s, extension source 2–15 s, omni extension source ≤ 10 s) and the edit column's duration read have nothing to check. mp4 with H.264 / H.265 / AV1 only until a transcode exists; **no poster** for uploads (posters are for generated videos only), `thumbnailKey` stays null |
| seamless `<video>` handoff by portal | later |
| omni poster cost | one nano-banana-2.1 video-to-image call per omni clip, after a Files API upload of the clip; measure the added latency on the first live run and decide whether the poster waits for the clip's chunk or rides a second frame |
| `generateAudio` on `VideoGenJob` | the request field exists; no column yet (`hasAudio` on `VideoMetadata` records what came back); add `generateAudio Boolean?` only if the silent option ships in the UI |
| `expired` poll status | seen in the extension doc's samples, absent from the REST reference; the loop treats it as `failed` and the types may want it in `Responses.Status` |
