# Continuity — 2026-10-16 — Claude Fable 5.1

Branch `sweet-summer-child`. **Commit locally only when asked, NEVER push** (Andrew pushes). Previous notes:
`CONTINUITY/2026-10-14/anthropic/claude-fable-5-1.md` (videodown build, probes, publish) and `2026-10-01` (media lane).
This note covers 2026-10-15/16: the video-lane groundwork in slipstream and the decisions reached in discussion.

**Standing rules that bit this stretch:** no prisma CLI, ever (Andrew migrates/generates; review schema by reading);
typecheck own edits only; never edit eslint/tsconfig; "do we need X?" = answer with a recommendation and WAIT; propose bare
lines for Andrew's type/schema files, don't edit them; "compat is for MODELS, not users" (client shows the original
`cdnUrl`; `compatCdnUrl` goes to providers; memory corrected 2026-10-16); formatting is not a gate; Rm/CTR/RTC over
Omit/Required/Partial; don't re-verify Andrew's builds.

---

## 1. Committed since the 10-14 note

- `5ef9bb8` — `VideoGen` provider types (`packages/types/src/video/index.ts`, Andrew's), `AtLeastOne` in `utils.ts`
  (`{ [P in K]: CTR<RTC<T>, P> }[K]`, K defaults to `keyof OnlyOptional<RTC<T>>`), `isOmniFam` + `omniFamTokenMax` +
  `_interactionOmni` scaffold (gemini/base.ts, interactions.ts; unrouted), videodown ^0.1.1 in the `dd` catalog
  (ws-server dep, db devDep), both probe scripts at `apps/ws-server/probe-omni.sh` / `probe-grok-imagine-video-1-5.sh`,
  `architectural-decisions/video-integration/implementation.md`, sourcemaps off workspace-wide, dep bumps.
- `8d0cb70` — schema: `videogen.prisma` (VideoGenJob with `costUsdTicks BigInt?`, `providerJobId`, the AudioGenJob
  five indexes + `[providerJobId]`; VideoGenOutput; enums incl. `VideoGenMode { TEXT_TO_VIDEO IMAGE_TO_VIDEO
  REFERENCE_TO_VIDEO EDIT EXTENSION }`), `VideoMetadata.waveformPeaks Int[]`, relations on Message/UserKey/Attachment,
  migration `20261015083849_videogenjob_and_videogenoutput_added` (applied dev), `VideoGenJobSingleton` over
  `SerializeBigInt`, `VideoGenOutputSingleton`, `video`/`videoGenOutput`/`videoGenJob` includes + the GENERATED/FINAL
  filter arm through every ws-server hydration site (Andrew's). NO lineage index on VideoGenOutput (one-to-one with an
  indexed job; only InlineImageGenOutput indexes lineage because it has no job table).
- videodown itself: 0.1.0 and 0.1.1 live on npm (`~/rust/videodown/videodown`, commits `9d8ab70`→`cdb2751`; 0.1.1 =
  `coverArt`). Probe artifacts are gitignored by design (`apps/ws-server/.gitignore` 22-23).

## 2. UNCOMMITTED right now (commit when asked; verified against `git status` 2026-10-16)

- Andrew's: `packages/db/prisma/schema/poster.prisma` (NEW; RESHAPED same day, see §3 posters), `videogen.prisma`
  (`VideoGenOutput.posterId @unique` + required `poster`), `attachment.prisma` (`poster` only), migrations
  `20261016085646_added_poster_table` + `20261016095822_modified_poster_relations` (both APPLIED on dev), regenerated client,
  `packages/types/src/types.ts` (`PosterSingleton { attachment?, videoGenOutput? }`, `VideoGenOutputSingleton.poster?`),
  `packages/types/src/video/index.ts` (the `VideoGen.Grok` ParamsUnion reshape), `packages/types/src/contract/{video,poster}.ts` (NEW),
  `packages/types/src/contract/ai-chat-events.ts` (`videoGenEnabled?`/`videoGenFields?` on the res entity + generic `AIChatRequest`).
- Mine: `architectural-decisions/video-integration/implementation.md` (everything in §3-§5 below + the own-service §4.3 rewrite +
  the poster pointer reshape in §2 / §4.5 / §4.7 / §7), this note.
- NOT landed / open: `posterCdnUrl` is NOT being added (superseded by the relation); the remaining §3 contract review items
  (poster.ts reviewed OK 2026-10-16; poster-row ids went OPTIONAL per Andrew's wire convention; NO pre-minting — §6 step 1).

## 3. Decisions reached 2026-10-15/16 (the doc has them; don't re-argue)

**Grok capability matrix** (from Andrew + `notes/grok-*.md`, six xAI doc pages copied into
`architectural-decisions/video-integration/notes/`): edits + extensions = `grok-imagine-video` ONLY (source ≤ 8.7 s
for edit; extension source 2–15 s, adds 2–10 s default 6, `duration` = appended part only; both inherit source AR/res
capped 720p, take no aspect/resolution, edit takes no duration); `keyframes` (≤4, 0<t<duration, snap to 1/3-s grid, ≥1/3
s apart), `reference_audios` (≤3 preset `voice_id`s = TTS roster, case-insensitive; own-clip `url` is partner-only) and
`last_frame` = 1.5 ONLY; `reference_images` 14 / 7 / none (1.5 / classic / lite); **reference generation = any of
`last_frame`, `keyframes`, `reference_audios`, `reference_images` present, with or without `image`** → 1.5 res cap
1080p→720p (duration stays 15), classic duration cap 15→10 (res 720p always); `image` ALONE is plain I2V on all three
(1.5 native 1080p, lite 1080p upscaled from 720p, classic 720p) and **`aspect_ratio` is IGNORED when `image` is set**;
classic REJECTS `image` combined with any reference input (docs sentence, `notes/grok-video-generation.md:391`);
`generate_audio?: boolean` (default true) on generations only; poll status may also be `"expired"` (treat as failed);
error codes incl. moderation blocks as `invalid_argument`; `prompt` ALWAYS required on our side (product decision).
Prompt tags `<IMAGE_0..>` (shift by one when `image` set), `<AUDIO_0..2>`.

**Andrew's `VideoGen.Grok` shape (landed in `packages/types/src/video/index.ts` lines ~388-481):**
`GenerationBaseInputs<M>` (model, prompt, user?, aspect_ratio?, output?, storage_options?, generate_audio?),
`NonReferenceParams<M>` (`kind: \`${M}:non-reference\``, image?, Resolution<M,false>, GenerateDuration<M,false>),
`GrokImagineVideoR2V` (`"grok-imagine-video:reference"`, reference_images only, NO image), `GrokImagineVideoOneDotFiveR2V`
(`"grok-imagine-video-1.5:reference"`, image?, last_frame?, keyframes?, reference_audios?, reference_images?, capped
res/duration), `EditParams`/`ExtensionParams` (`kind: \`${M}:edit|extension\``), `ParamsUnion`,
`ParamsObject = UTR<ParamsUnion, "kind", true>`, `ParamsObjectKeys`. NOT exhaustive at the type level on purpose —
the implementation narrows (reach for the R2V member when any reference field is defined). `Responses.Status` still
pending|done|failed (expired not added yet). `Resolution<M,Ref>`/`GenerateDuration<M,Ref>` conditionals encode the caps.

**Omni (Gemini) facts from `notes/gemini-api-docs-omni.md`:** inputs are content items (`{type:"image", data|uri}`,
`{type:"video", uri}`) with roles from prompt tags `<FIRST_FRAME>`/`<LAST_FRAME>`/`<IMAGE_REF_N>`/`<VIDEO_REF_N>` or a
`[# Sources …] [# References …]` preamble; NOT supported: `system_instruction`, temperature, top_p, stop sequences,
negative prompts (fold into prompt), audio references, YouTube sources; video refs ≤3 clips ≤3 s; `delivery: "inline" |
"uri"` on the `response_format` entry (default inline; uri = Files API download url, poll `GET /v1beta/files/<id>` to
ACTIVE, download with key; uri only guaranteed on the creation response / SSE); `Duration` "3".."10" (placement in body
unprobed); 1080p/4k upscaled; SynthID on every output; uploads for edit/extend ≤10 s, extension 3–10 s, total ≤40 s,
EEA/CH/UK restrictions; **conversational edit/extend needs `store: true`**.

**store decision (REVISED, memory `project_gemini_interactions_migration` updated):** EVERY omni-fam request runs
`store: true` (`isOmniFam` is the switch, no per-turn judgement) — the only exception to store:false — because
`previous_interaction_id` is the only path that keeps spoken dialogue continuous across an extension. The interaction id
is persisted on **`Message.responseOutput`** (the per-provider wildcard column) and comes back as `videoToEditOrExtend`.
Grok's `videoToEditOrExtend` is an attachment id. Files API re-upload (48 h TTL + Andrew's existing upload workup/cache
in `apps/ws-server/src/test/google`) covers never-stored clips; crossed after the rest of the lane.

**Ids on the attachment row:** `seriesId` = OURS, generated (= `VideoGenJob.id` for video; the url's 24-char cuid, the
filename stem `${jobId}.mp4`, `itemId`, the output row's `jobId`); `generationGroupId` = PROVIDER generated (omni
interaction id = same value as `Message.responseOutput`; grok `request_id`, also on `VideoGenJob.providerJobId`).
The schema comment "image_generation_call.id" on seriesId is outdated.

**Posters (Andrew's executive design; `poster.prisma` landed + migrated 2026-10-16, then RESHAPED the same day — reshape MIGRATED as
`20261016095822_modified_poster_relations`, client regenerated; `"PosterImage"` relation name kept, harmless):** `Poster` is "just a poster": `attachmentId @unique` (the image), `purpose: PosterPurpose { VIDEO_GEN
AUDIO_GEN IMAGE_GEN }`, `source: PosterSource { COVER_ART FRAME PROVIDER USER }`, `timestampMs?`, denormalised `cdnUrl` (the
ORIGINAL cdnUrl — compat is for models), `width`, `height`, lineage `generatingModel? generatingProvider? facilitatingModel?`
(generatingProvider named so because e.g. grok-imagine-image-2 could make a lyria track's art), ONE relation `attachment`
(unnamed now) with `Attachment.poster Poster?` (this row IS the image). **The poster never points at what it decorates; the
decorated record points at its poster:** `VideoGenOutput.posterId String @unique` + `poster Poster @relation(fields: [posterId],
references: [id])` — REQUIRED (default Restrict on delete; no delete surface anyway), plus Prisma's obligatory virtual
back-relation `Poster.videoGenOutput VideoGenOutput?` (no column; `AudioGenOutput.posterId` later adds `Poster.audioGenOutput`).
GONE from the first cut: `refAttachmentId`, `refAttachment`, `Attachment.posterRef`, the `"PosterImage"` / `"PosterRef"` names,
and the planned `VideoGenOutput.posterCdnUrl` (superseded: `poster.cdnUrl` is one nested include away; `thumbnailKey` on the
video row stays the hot-path url copy — video is the first lane with thumbnails; every existing write is `null`). Required is
viable because EVERY lane has a poster source on day one: grok `COVER_ART` (videodown `coverArt()`), omni `PROVIDER` via
**nano-banana-2.1 video-to-image** (Files API upload of the clip → `interactions.create` model `gemini-nano-banana-2.1`,
`input: [{type:"video", uri, mime_type}, {type:"text", text:<poster prompt>}]`, `response_format: {type:"image",
aspect_ratio:<clip's>}` → inline image). Frames superset is OUT of the poster story. **Posters are for GENERATED videos only**
(Andrew, explicit): user uploads get no Poster row, `thumbnailKey: null`. Poster attachment has `image` metadata and NO
`*GenOutput` → the hydration filter never surfaces it standalone; video rows include `videoGenOutput: { include: { poster: true } }`.
Tx order: poster attachment (nested `poster: { create }`) first, then the video attachment with
`videoGenOutput: { create: { …, poster: { connect: { id } } } }`.

**Contract files (Andrew's, `packages/types/src/contract/video.ts` + `poster.ts` + `ai-chat-events.ts`):**
`AIChatRequestVideoGenFields<I extends VideoGen.Google.Params.Task, P extends Lowercase<Provider>, M extends
VideoGenModels>` with provider/intent-conditional aspectRatio/resolution/durationSeconds, `videoToEditOrExtend`,
`videoReferences` (gemini ≤3), `imageAttachmentId`, `lastFrameAttachmentId`, `referenceAttachmentIds: string[]`,
`keyframes` (≤4 `{attachmentId, timestamp_s}` = `KeyframeWireProps`), `referenceAudios`, `generateAudio`.
`AIChatResponseVideoGenSubFields` = the full attachment row (audio parity) + `video`, `videoGenOutput`,
`generationGroupId: string`, `requestMessageId?`, `jobId`, `seriesId`, `status: $Enums.AssetStatus` (fixed from
AudioGenStage/VideoGenStage). `AIChatResponsePosterSubFields` (poster.ts) = the poster image row + `image` + `poster`.
`AIChatResponseVideoGenFields` = `*Video`/`*Poster` suffixed denormalised scalars (cdnUrl, width/height, outputMime,
generationDuration, aspectRatio, size, stage, progress) + `video?` + `poster?`. `ai-chat-events.ts`: `videoGenEnabled?`
+ `videoGenFields?` on `AIChatResEntity` and `AIChatResponseDb`; `AIChatRequest<I,P,M>` generic with
`videoGenFields?: AIChatRequestVideoGenFields<I,P,M>`.
**Open review items I raised, Andrew hasn't acted on (his call):** (a)+(b) RESOLVED 2026-10-16: poster.ts = the image row +
`image` + `poster` (Rm attachmentId/attachment/videoGenOutput), with `generationGroupId?` / `jobId?` / `seriesId?` OPTIONAL —
Andrew's standing wire convention: optional fields cover lane variants (a future USER-uploaded album-art poster has batchId/
draftId, never those ids), NEVER discriminated unions or narrowing pins, persisted shape unchanged, enum columns stay wide
(`origin: $Enums.AssetOrigin`) — memory `feedback_wire_subfields_optional_coverage`; still to strip (proposed): `"posterId" |
"poster"` from the video sub-fields' `videoGenOutput` Rm and `"id" | "createdAt" | "updatedAt"` from the poster sub-fields'
`poster` Rm, since none exist before persist; (c) `AIChatRequest` defaults are narrow ("text_to_video" /
"grok" / "grok-imagine-video") so the bare type in `AIChatEventUnion` only types grok T2V — widen defaults to
`Task` / `"gemini" | "grok"` / `VideoGenModels` (conditionals distribute); (d) `videoGenEnabled?` missing on
`AIChatRequest` (audio sends `audioGenEnabled` and chat-request gates on it; the `// enableVideoGen` TODO is still there);
(e) `resolution` on edit/extend intents should be `never`; (f) `etaSeconds` absent from the response fields (declined
twice — stop raising); (g) stale "sole case only" comment on `videoToEditOrExtend`.

## 4. EXECUTIVE DECISION (Andrew, at 2% context, 2026-10-16): video gen gets ITS OWN SERVICE — doc updated

NOT the shared `gemini/interactions.ts` (already ~1500 lines). implementation.md §4.1 / §4.3 / §6 / §7 now say (written against the
real seams): `GeminiVideoGenService` in `apps/ws-server/src/gemini/video-gen.ts`, `extends GeminiWorkupService` (same parent as
`GeminiInteractionsService`: `getClient`, `isOmniFam`, `omniFamTokenMax`, media predicates, prisma chain inherited; history formatter
and tool roster NOT inherited, not wanted); constructed in the composition root (`src/index.ts` exe(), after `GeminiService`, no
`localToolBroker`) and injected into `ResolverChatService` as a constructor arg beside `ttsService` / `sttService` — the provider registry
is `Provider`-keyed (`providers/index.ts:503`) so it cannot hold a second gemini entry; routed from `resolver/chat.ts:335` `case "gemini"`
by `event.videoGenEnabled === true && isOmniFam(model)` → `handleOmniVideoRequest`, else `routeGemini` untouched; `GeminiService` never
learns about video. One long linear method (lyria handler `interactions-sse.ts:543→1130` as the template): `store: true`, no
system_instruction/temperature/top_p/tools, current turn + media items + tag preamble, `interactions.create` + `for await` as at
`interactions-sse.ts:556`, handles only `interaction.start` / text delta / `video` delta (+ `uri` fallback) / `interaction.complete`,
then the nano-banana poster step and the shared tail. The `_interactionOmni` scaffold (`interactions.ts:463`) moves out. Grok's
`xai/videos.ts` (`GrokVideoGenService extends GrokStreamWorkupService`) was already its own service.

## 5. implementation.md — what it contains now (uncommitted)

§0 probes settled (both moov-first, no remux, poster per lane, progress real for grok / synthetic for omni, cost as
reported); §1 provider surfaces verbatim from the probe scripts + the docs (omni `delivery`, duration, tags, limits;
grok body incl. `last_frame`, `generate_audio`, matrix table, edits/extensions, poll statuses, error codes);
§2 schema (as landed + Poster reshaped: pointer on `VideoGenOutput.posterId`, no posterCdnUrl + VideoMetadata mapping table incl.
orientation codes 0/1/2);
§3 contract (points at Andrew's files; `ParamsObject` key selection; prompt always required); §4 ws-server (omni
`interactionVideo` — store:true, NO system_instruction, current turn only; `case "video"` + uri fallback; grok
`xai/videos.ts` 10-min deadline poll; shared tail with the two poster sources; extractor arm + `videoMetadataColumns`;
persist with TWO attachment creates; hydration arm); §5 web mirror list; §6 landing order (omni first); §7 decided/open
tables. Remaining untested: omni 9:16/4k/360p/720p + non-text tasks; grok res/duration/aspect sweep, inputs, upload_url,
lite, failure bodies.

## 6. Next steps (in order)

1. Poster reshape: DONE + migrated. Andrew resolves the remaining §3 review items he wants (the `posterId | poster` /
   `id | createdAt | updatedAt` strips; `AIChatRequest` wide defaults + `videoGenEnabled?`; `resolution: never` on
   edit/extend; `expired` status); then "commit everything" (descriptive message; he adds any version commit himself).
   **NO pre-minting of the Poster id** (Andrew, explicit): the persist tx creates the poster attachment (+ nested Poster)
   first, selects `poster.id` back, and connects it in the video attachment's nested `videoGenOutput` create.
2. implementation.md §4 own-service update: DONE (this session).
3. Build the omni lane in the new service: request block in chat-request.ts (four branches, `videoGenJob: { create }`),
   the dedicated service (store:true, no system_instruction, current turn + media items + tag preamble, `video` delta
   accumulate, uri fallback), extractor video arm (`analyzeVideoAsync` → `videoMetadataColumns`), nano-banana poster
   step, shared tail → `handleAiChatResponse` video arm (attachment + VideoMetadata + VideoGenOutput + poster attachment
   + Poster row in one tx, poster first so the output can connect it), hydration include
   `videoGenOutput: { include: { poster: true } }`. Verify live.
4. Grok lane (`xai/videos.ts`), then the web mirror (§5 of the doc).

## 7. Memory files touched this stretch
`project_video_integration_plan` (probe results, commits, grok rules), `project_videodown_status`,
`project_gemini_interactions_migration` (store:true for omni), `project_attachment_compat_pipeline` (display wording
corrected). `project_video_lane_posters` MINTED this session (Poster design + nano-banana source + own-service decision + the
pointer reshape, generated-only).
