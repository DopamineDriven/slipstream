# Continuity — 2026-10-14 — Claude Fable 5.1

Branch: `sweet-summer-child` — **commit locally only when asked, NEVER push.** Andrew pushes.
Previous note: `CONTINUITY/2026-10-01/anthropic/claude-fable-5-1.md` (registry, lineage columns, media
viewing lane). This note supersedes where they overlap. Tree at `31f4e9d`, clean.

**Standing rules that bit this stretch (verbatim-ish):** no prisma CLI, ever; typecheck own edits only
(`pnpm -C apps/<pkg> typecheck`, lint via `pnpm -C apps/<pkg> exec eslint <files>`); never edit eslint/tsconfig;
Andrew's in-flight files → propose, don't edit; "wait"/"hold up"/"do we even need X?" = STOP and answer,
never remove X in the same turn (memory `feedback_do_we_need_x_is_a_question`); "keep it dormant" is a real
option; Rm/CTR/RTC over Omit/Required/Partial always; BaseButton (Base UI) over Radix Button in new web
code; icons in `@slipstream/ui` have NO intrinsic size — always pass `size-N`; formatting isn't a gate;
no code changes while he deploys (docs are fine); never echo `.env`/secrets.

---

## 1. What landed since 2026-10-01 (all committed, newest first)

- `31f4e9d` video integration plan + dep bumps (`@motionplus/core` 3.0, one `motion` catalog ^14.2, anthropic
  sdk 0.133, better-auth 1.7.7).
- `6d8555a` five models wired: gemini-nano-banana-2.1, gemini-4-argon, claude-haiku-5-5, muse-wonder-1.0,
  mistral-large-4 (ws-server lanes, img-gen validation, types codegen, web hook+context). Audit method that
  worked: grep files naming a SIBLING id, check the new id's presence per file ("coverage diff").
- `7b147d2` video-gen model roster + codegen `pregen`, `inspect-audio.ts`, title fix, client-minted-id writeup.
- `12a3ad3` lightbox + attachment page on the asset model, player polish, job canvas ratio + Eye link.
- `91d6237` chips replace `AttachmentDisplay`; `fdcb521` asset-view adapter + inline audio card w/ lyrics drawer;
  `3f6418b` playback foundation; `bda90fe` `NEXT_PUBLIC_IS_PROD`; `ae2066e` continuity + plan edits.

### Media viewing lane — DONE (plan: `grok-img-tool/2026-10-01-media-viewing-plan.md`)
- `apps/web/src/lib/asset-view.ts` — `toAssetView(AttachmentSingleton<true>) → ImageAsset|AudioAsset|DocumentAsset|null`
  (null only for deleted / no object / VIDEO). Uses `cdnUrlHandler` for sender/series/filename; lineage via
  imgCtx historic map then provider display map; `content` = lyric sheet; `playbackTrack(asset)` keyed by
  `original.src` (cdnUrl); image width/height OPTIONAL (dimensionless rows still render).
- Playback: `context/playback-context.tsx` (one `<audio>` inside `AIChatProvider`), `playback/store.ts`
  (play/pause/toggle/seek + volume/muted/setVolume/toggleMute; `stop` REMOVED), hooks `use-playback-value`,
  `use-track-playback(string | undefined)`, `use-measure`. `ui/chat/playback/audio-player.tsx` = pure
  transport (play/pause, scrubber `ui/chat/waveform/index.tsx`, times row with `accessory` slot); exported
  `VolumeControl` (inline | float) + `TrackDownload` placeable controls; `controls` prop.
- Feed: `ui/chat/audio-gen/inline-audio-gen.tsx` (column: player row + `LyricsDrawer` beneath; download +
  volume stacked under copy in the drawer); `ui/chat/lightbox/lyrics-reveal.tsx` (Andrew: LyricsToggle,
  LyricsDrawer with `actions` slot, exported `CopyLyrics`); `message-bubble/attachment-chips.tsx` (wraps, no
  horizontal scroll); bubble: AUDIO_GEN claims `w-[85%]` from first frame; AUDIO_GEN text block renders
  nothing (sheet lives in the drawer; footer copy still reads `message.content`).
- Lightbox/page: `inline-image-gen/{lightbox,lightbox-route,shallow-lightbox,attachment-page-view}.tsx` on
  `AssetView` (bodies by kind; `lightbox/asset-meta.tsx` glyph/line/specLine/eyebrow/CompatibilityBadge/
  SpecSheet with dates via cookie locale/tz; `lib/format.ts` wraps dates in `new Date` — rows arrive as JSON).
  Job canvas `ui/chat/image-gen/index.tsx`: frame takes the image ratio (`frameStyle`), Eye is a Link once
  FINAL + not generating. Old `audio-player/` and `attachment-display/` deleted.
- Title fix: façade's `document.title` effect also depends on `pathname` (Next re-renders the layout's
  static title at the recouple `router.replace`).
- Constants `WAVEFORM_PEAK_COUNT=1024` / `WAVEFORM_PEAK_SCALE=100` in `@slipstream/types contract/audio.ts`.
- Backfills: waveform-peaks ran dev+prod; imagegen/audiogen-models ran dev AND prod (per Andrew's commits
  447f855…). `packages/db/src/test/inspect-audio.ts` = read-only lyria dump (`pnpm tsx … --env dev|prod`,
  READ ONLY tx, writes `__out__/inspect-audio/<env>.json`).

### Decisions recorded as docs/memories (not built)
- `architectural-decisions/client-minted-convoId/overview.md` — proposal: client mints cuid2, `ai_chat_request_new`
  lane, `"new-chat"` keeps its "unbound row" job (assets/dictations/registry), only the "no id yet" job goes.
- `architectural-decisions/video-integration/overview.md` — plan, see §3.

---

## 2. CURRENT TASK — building `@d0paminedriven/videodown` (Rust/napi-rs), "the floor is yours"

Repo: `~/rust/videodown/videodown` (git remote DopamineDriven/videodown, one commit "first", NPM_TOKEN set in
repo secrets, yarn 4.18.1, node 26, cargo 1.94, **ffmpeg + ffprobe installed locally** so fixtures can be
generated). It is the raw `napi-rs new` template (`src/lib.rs` = `plus_100`). Nothing written yet beyond reads.

Mirror audiodown (`~/rust/audiodown`) exactly in layout + tooling; pdfdown (`~/rust/napi-rs`) for the
feature-gated superset. Andrew: "following ~/rust/audiodown/Cargo.toml for versions".

### 2.1 Versions / config to apply (from audiodown)
```toml
[package] edition = "2024"  name = "videodown"  version = "0.1.0"  license = "MIT"
repository = "https://github.com/DopamineDriven/videodown"
[lib] crate-type = ["cdylib"]
[dependencies]
napi = { version = "3.13.0", features = ["napi10", "tokio_rt"] }
napi-derive = "3.6.9"
rayon = "1.12.0"
symphonia = { version = "0.6.1", default-features = false, features = ["isomp4","mkv","aac","vorbis","pcm","adpcm","opt-simd"] }
mp4parse = "0.17.0"        # Mozilla; tracks/codecs/dims/matrix/timescale/sample tables (stts/stss)
matroska = "0.30.1"        # WebM/MKV info + tracks (video pixel dims, audio); cues NOT exposed → webm keyframes later
[build-dependencies] napi-build = "2.6.0"
[profile.release] lto = true  strip = "symbols"
```
- `.cargo/config.toml`: add audiodown's `[target.wasm32-wasip1-threads] rustflags = ["--cfg", "tokio_unstable"]`
  (async promises need it on wasm); keep windows crt-static.
- `package.json`: set description, keywords (mp4, webm, matroska, mkv, keyframes, metadata, video, symphonia,
  mp4parse), `napi.dtsHeaderFile: "scripts/dts-header.txt"`, `napi.targets` = audiodown's 14 (DROP
  `wasm32-wasip1` non-threads, `universal-apple-darwin`, `x86_64-pc-windows-gnu`, `aarch64-unknown-freebsd`
  from the template list), scripts: `build` with `--no-const-enum`, `fixtures: python3 scripts/fixtures.py`,
  `test:rs: cargo test`, `lint:rs`. Remove the `wasm32-wasip1` matrix entry + test-wasi entry from CI.yml;
  CI publish job already matches audiodown (`npm publish` on a `x.y.z` commit message, NPM_TOKEN).
- `browser.js` → `export * from '@d0paminedriven/videodown-wasm32-wasi'` (threads build publishes that name,
  as audiodown's does).
- `.gitignore` already ignores `*.node`, `*.wasm`, `/npm`, `Cargo.lock` (audiodown commits Cargo.lock? template
  ignores it — leave as template).

### 2.2 Layout to write (audiodown's: lib.rs = napi surface; types.rs = JS boundary; core/ = pure Rust)
```
src/lib.rs          napi: fail()/invalid()/integer(), promise() helper (spawn_blocking native, inline on wasm),
                    free fns + VideoService (defaults) + VideoDown (open once, call many) + __napiBindingTarget
src/types.rs        #[napi(object, object_from_js = false)] VideoSpecs, VideoTrack, AudioTrack, KeyframeIndex,
                    WaveformPeaks/WaveformChannel (COPY audiodown's shape so ws-server's waveformPeaksColumn
                    takes `Array.from(envelope)` unchanged), VideoAnalysis, options; Either<T, Null> via nullable()
src/core/mod.rs     analyze() under rayon::join (specs ‖ audio decode+peaks)
src/core/sniff.rs   magic: ftyp/moov/mdat/free/wide at offset 4 → Mp4 (brand → mov/mp4/m4v/3gp), 1A45DFA3 → Mkv (DocType webm|matroska)
src/core/mp4.rs     mp4parse::read_mp4 → tracks: video (codec from stsd, width/height, tkhd matrix → rotation 0/90/180/270,
                    display dims, timescale, duration, stts+stss → keyframe ms list, frame rate = samples/duration),
                    audio (codec, channels, sample rate), moov_before_mdat (scan top-level boxes), complete flag
                    (moov found in buffer; false ⇒ caller fetches more — the extractor's prefix contract)
src/core/mkv.rs     matroska::Matroska → info.duration/timecode scale, video track pixel/display dims, codec id
                    (V_MPEG4/ISO/AVC, V_VP9, V_AV1…), default_duration → fps; audio track; keyframes = empty (v0.1)
src/core/audio.rs   symphonia probe (isomp4|mkv) → first audio track → decode (aac|vorbis|pcm) → Pcm (copy
                    audiodown decode.rs shape) ; None when no audio track or unsupported codec (opus!)
src/core/waveform.rs COPY audiodown's waveform.rs verbatim (exhaustive buckets, rayon par_chunks_mut)
src/core/tests.rs   cargo tests over __test__/fixtures
scripts/dts-header.txt, scripts/fixtures.py (ffmpeg: h264+aac mp4 faststart & non-faststart, hevc mp4,
                    vp9+opus webm, vp9+vorbis webm, av1 mp4, rotated (-metadata:s:v rotate=90), silent mp4,
                    two-audio-track mp4; write fixture-info.json with ffprobe truths)
__test__/index.spec.ts (ava; assert specs vs fixture-info.json, keyframes vs `ffprobe -skip_frame nokey`)
benchmark/bench.ts, README.md, adr/2026-10-14-videodown-design.md
```
API (from the plan §6.3): `sniffVideo`, `parseVideo(Async)`, `keyframes(Async)`, `audioPeaks(Async)` (null when
no audio), `analyzeVideo(Async)`, `open() → VideoDown` with `metadata/keyframes/audioPeaks/analyze` (+Async).
`VideoSpecs` fields: type:'VIDEO', kind/format/ext (mp4|mov|webm|mkv), mime, container, byteSize/fetchedBytes/size,
source, durationSec/Ms, width, height, displayWidth/Height, rotation, aspectRatio, frameRate, bitrate, videoCodec,
hasAudio, audioCodec, audioChannels, audioSampleRate, moovBeforeMdat, complete, brands/majorBrand, creationTime,
keyframeCount — shaped to feed Prisma `VideoMetadata` (format, width, height, aspectRatio, duration ms,
frameRate, bitrate, codec, hasAudio, resolution "1080p", orientation, rotation, thumbnailCount, keyframeTimes Int[]).

### 2.3 Superset (phase 2, NOT yet): `@d0paminedriven/videodown-frames` = same crate, Cargo feature
`frames = ["dep:ffmpeg-the-third"]`, `#[cfg(feature="frames")]` exports `posterAsync/framesAsync/remuxFaststartAsync`
(RGBA out, sharp encodes), `frames/package.json` with `os: [darwin, linux]`, 4 targets, built via
`napi build --platform --release --no-const-enum --features frames --package-json-path frames/package.json --output-dir frames`
(pdfdown's `build:ocr` recipe). Do base first; superset after base publishes.

### 2.4 Next concrete steps
1. Write Cargo.toml → `cargo fetch` → read `~/.cargo/registry/src/*/mp4parse-0.17.0/src/lib.rs` for exact
   `Track` fields (`tkhd`, `stsd`, `stts`, `stss`, `timescale`, `duration`, `track_type`) and `matroska-0.30.1`
   (`Matroska::open`, `info`, `tracks[].settings: Video|Audio`) before writing core.
2. Write core + types + lib; `cargo build`; `cargo clippy --all-targets -- -D warnings`; `cargo fmt`.
3. `python3 scripts/fixtures.py`; `cargo test`; `yarn build` (napi, native linux x64); `yarn test`.
4. README + ADR; commit (Andrew pushes; CI publishes on a version commit).
5. Then in slipstream: `dd` catalog entries, ws-server `ExtractService` video arm (see plan §5.3), per plan §10.

---

## 3. Video integration plan (slipstream side) — `architectural-decisions/video-integration/overview.md`
Mirror the audio lane: `VideoGenJob`/`VideoGenOutput` (lineage from day one), `videoGenEnabled`+`videoGenFields`
on `ai_chat_request`, `videoGenFields` envelope on chunk+response, registry filter arm, `VideoAsset` kind,
`InlineVideoGen` card, lightbox `VideoBody`, `isVideo` branch in `cdnUrlHandler` (a generated .mp4 currently
classifies as DOCUMENT). Lanes: gemini-omni via Interactions (`case "video"` stub in `interactions-sse.ts`
~L698 is the hook; veo excluded) and grok-imagine-video via xAI's async job API in a new `xai/videos.ts`.
PROBE BOTH FIRST (omni delta shape, grok endpoints) — never guess field names into the contract. Already in
the repo: `VideoMetadata`, `AssetType.VIDEO`, `MessageType.VIDEO_GEN`, `Attachment.thumbnailKey`, video model
maps, `isGrokVideoModel/isOmniModel/isVeoModel`, `isValidVideoMime`. Dockerfile has NO ffmpeg; plan = libav
runtime libs for the frames superset, not the CLI. `handleAiChatRequest` 16 → 20 branches.

---

## 4. Workspace knowledge worth keeping
- Model wiring audit sites (per provider): gemini `base.ts` predicates (`isGemini3ChatModel`, `isGemini4ChatModel`,
  `isNanoBanana*`, `isNanoBananaFam`), `interactions.ts` (`getInteractionTools`, `interactionsThinkingConfig`,
  `nanoBananaFamTokenMax`, `convertPreviewModels`, `interactionCreate` default), `workup.ts`
  (`handleImgGenAR/Quality/handleImgGen` + `handleImgSize` 0.5K→"512"); anthropic `base.ts` (betas, ceilings),
  `vector-store.ts` (`isAdvancedToolCapable`, `handleEffort`, `handleModel`), prisma `isAnthropicAdaptiveModel`;
  meta `base.ts handleReasoning` (wonder → max/detailed), `isMetaModel`; mistral `workup.ts` (`isMistralModel`,
  `resolveModel`, `handleReasoning`), history formatter sends image_url/document_url for every mistral model.
- Per-provider model DEFAULTS are unreachable (client always targets a model) — don't flag drift.
- API listings: `packages/types/src/codegen/__out__/{anthropic,gemini}-results.json` (the gemini listing's
  inputTokenLimit for nano-banana-2.1 was WRONG; docs say 131,072 — trust Andrew's map).
- The two-tabs lesson: SWR page 0 is frozen at first fetch (`revalidateFirstPage:false`), new turns live only
  in the chat store; the façade follows the route only when its store is idle — hydration by route into the
  façade's store is a latent cross-store hazard (documented in the client-minted-id writeup §1.3).
- `window.__chatStoreSnapshot` is referenced only in comments (not wired).
- Memories minted this stretch: rm_over_omit (updated), do_we_need_x_is_a_question, is_prod (NEXT_PUBLIC),
  client_minted_convo_id_proposal, model_defaults_unreachable, video_integration_plan, meta wonder effort,
  motion-plus superseded.

---

## 5. Addendum (later on 2026-10-14) — videodown base BUILT

Everything in §2 is done except the commit. `~/rust/videodown/videodown` now holds: Cargo.toml (napi 3.14.2 /
napi-derive 3.6.12 — Andrew okayed the bump — mp4parse 0.17.0, matroska 0.30.1, symphonia 0.6.1 isomp4/mkv/aac/
vorbis/pcm/adpcm/opt-simd, rayon 1.12, napi-build 2.6), `.cargo/config.toml` with the wasm `tokio_unstable` cfg,
`src/lib.rs` + `src/types.rs`, `src/core/{sniff,boxes,meta,mp4,mkv,audio,waveform,tests}.rs`, `scripts/fixtures.py`
(ffmpeg 4.4; 12 clips + 2 f32 references + `fixture-info.json` ffprobe truths; tkhd rotation matrices stamped by hand
because ffmpeg 4.x writes a matrix only from side data), `scripts/dts-header.txt`, `__test__/index.spec.ts` (16 ava
tests), `benchmark/bench.ts`, `README.md`, `adr/2026-10-14-videodown-design.md`, `package.json` (14 targets, dtsHeaderFile,
`--no-const-enum`, fixtures/test:rs/lint:rs), `browser.js` → `-wasm32-wasi`, CI.yml (non-threaded wasm dropped, clippy
`-D warnings` + cargo test in lint). Gates: 19 `cargo test` green, clippy `-D warnings` clean, `cargo fmt`, `yarn build`
(release, linux-x64-gnu), `yarn test` 16/16, oxlint clean, bench run (parse ~42 µs, 4 s AAC peaks ~4.4 ms).

Design points worth remembering: mp4parse is fed ONLY the `moov` slice the walker found (cut mdat can't fail the parse);
`complete`/`truncated`/`declaredSize` are the header-first contract; `audioPeaks`/`decodeAudio` throw on a prefix or
undecodable codec and return null only for no-audio, `analyzeVideo.waveformStatus` reports instead; rotation = `rotate`
tag convention (clockwise; ffprobe shows the same matrix as -90); esds channel count overrides the lying stsd field;
HEVC named from the fourcc (mp4parse has no HEVC CodecType). 0.1 limitations: Opus not decoded, Matroska keyframes empty
(no Cues in the crate), Matroska prefix all-or-nothing, no frames (superset deferred).

Not done: the commit (ask Andrew; he pushes, CI publishes on an `x.y.z` message), then slipstream `dd` catalog + ws-server
`ExtractService` video arm. audiodown was NOT touched (Andrew: "we don't edit audiodown"). Memory minted:
`project_videodown_status`.

### 5.1 Addendum — WebM handler + VideoSpecs union (same day, later)

Andrew: "can we add a webm handler too please?" → `src/core/mkv.rs` rewritten as a purpose-built EBML reader (header
DocType, Info, Tracks incl. DisplayUnit, Cues, and a walk of every Cluster's block headers), the `matroska` crate
REMOVED from Cargo.toml. Matroska keyframes now come from Cues (`source: 'cues'`, exactly ffprobe's K-packet pts) or,
without Cues, from SimpleBlock keyframe flags / BlockGroups without ReferenceBlock (`'blocks'`); the walk also yields
frame count, per-track bitrate and the duration when Info has none. Unknown-size Segment/Cluster handled (MediaRecorder,
`ffmpeg -live 1`; new fixture `vp9-opus-live.webm`). `complete` requires the WHOLE Tracks element (a Vorbis
CodecPrivate is ~3 KiB, so a 4 KiB prefix is not whole); `KeyframeIndex.complete` is false when the index was read from
the blocks of a truncated buffer. `meta::is_truncated` for Matroska runs the full scan (unknown-size live files have no
declared size). Opus still not decoded (no symphonia decoder; a C link needs Andrew's call).

Andrew: "no need to do the videospecs flattening … then it's just UTR<VideoSpecs, 'kind'>" → napi emits the struct as
`VideoSpecsBase` (`js_name`), six signatures carry `ts_return_type = "VideoSpecs"` (+ `ts_type` on `VideoAnalysis.specs`),
and `scripts/dts-header.txt` ships Andrew's exact shape: `Rm`, `UTR`, `Mp4Props`/`MovProps`/`MkvProps`/`WebMProps`
(`Rm<VideoSpecsBase, kind|format|ext|mime|mimeType|contentType> & {…literals}`), `VideoUnion`, `VideoSpecsObj =
UTR<VideoUnion, 'kind'>`, plus `VideoSpecs = VideoUnion` for the return positions (my addition, flagged). The hand
aliases Mp4Meta/MovMeta/WebmMeta/MkvMeta are gone. Andrew edited tsconfig.json live (bundler + ignoreDeprecations 6.0);
I reverted it once by mistake and restored it — never touch that file. Verified with `yarn tsc --noEmit -p __test__/tsconfig.json`: the
union narrows; the remaining tsc output is the template tsconfig lacking node types (left alone, Andrew's tooling).

Gates after both: 20 cargo tests, 18 ava tests, clippy -D warnings, oxlint, release build. Still uncommitted.

### 5.2 Addendum — WASI target + publish readiness

Andrew: "I believe we had to generate the wasi targets locally in audiodown" → yes: audiodown TRACKS the five generated
loader files (`<pkg>.wasi.cjs`, `<pkg>.wasi-browser.js`, `<pkg>.wasi.d.cts`, `wasi-worker.mjs`, `wasi-worker-browser.mjs`)
from a local `yarn build --target wasm32-wasip1-threads`, gitignores `*.wasm`, and its README prescribes
`NAPI_RS_FORCE_WASI=error yarn test`. Done the same in videodown. Two gotchas found the hard way, both now in the ADR:
(1) `NAPI_RS_FORCE_WASI` is global, so ava's TS loader `@oxc-node/core` (a napi package) also demands its wasi build →
devDep `@oxc-node/core-wasm32-wasi` (audiodown has it); (2) `@emnapi/core|runtime` + `emnapi` MUST be pinned to exactly
`2.0.0-alpha.5` (audiodown pins them): the caret range pulled 2.0.0-beta.1, and with `@napi-rs/wasm-runtime` 1.2.5 the
instantiate dies at `emnapi_shared.napiModule.initWorker` on undefined. Strict WASI suite: 18/18. Native: 18/18.
Publish prep: package.json version 1.0.0 → 0.1.0 (template default; Cargo + audiodown are 0.1.0). Publish = commit with
first line exactly `0.1.0` (audiodown's publish commits are literally "0.1.0") + Andrew pushes main; NPM_TOKEN must be
able to CREATE the scoped package + 14 platform packages. LICENSE still "N-API for Rust" (audiodown's too) — flagged.
UTR doc note per Andrew: "pass `'strip-kind' | true` to drop the discriminant". Still uncommitted; waiting for the word.

Committed locally as `9d8ab40` (47 files) on 2026-10-14; Andrew makes a one-line change and commits it as `0.1.0` to publish, then pushes.

CI (clippy on stable 1.99.0) failed on `chunks_exact(4)` in tests.rs (`chunks_exact_to_as_chunks`); fixed with `as_chunks::<4>()` and committed after verifying with `cargo +1.99.0 clippy/fmt/test`. Lesson: run clippy on the toolchain CI resolves (`stable`), not just the local default. Andrew republishes with a `0.1.0` commit.

### 5.3 Addendum — videodown LIVE on npm; omni probe done

videodown 0.1.0 published (Andrew's `0.1.0` commits; a clippy-1.99 `chunks_exact_to_as_chunks` fix at `ee18b7b` in between).
Superset question answered: NOT now (both of its jobs hinge on probes). Omni text_to_video probe run via
`apps/ws-server/probe-omni.sh`, artifacts + findings in `apps/ws-server/src/test/google/interactions/omni/README.md`:
NOTHING arrives until done (63 s silence, then 17 MB in 2 s; 66 s total for 10 s 1080p) → synthetic progress clocked
from dispatch; one `step.delta {type:"video", mime_type:"video/mp4", data:<base64>}` on a `model_output` step after a
`thought` step carrying only a `thought_signature`; no uri, no thumbnail, no `outputs` on `interaction.completed`
(store:false); usage total 87764 (video out 86880, thought 251, text in 11). File: isom, `ftyp uuid(C2PA) moov free mdat`
→ moov FIRST (no remux), header in first 14.6 KB, H.264 High 1920×1080 24fps CFR 240 frames 10.0 s ~10.8 Mbps, AAC-LC
stereo 48k 128k, keyframes 0/2.5/7.417 s (scene GOP), 13.66 MB. videodown == ffprobe on every field. Raw SSE (18 MB) and
mp4 (13.7 MB) are in that dir — Andrew decides what to commit. Grok probe waits on his xAI docs.

### 5.4 Addendum — grok imagine video probe done

`apps/ws-server/src/test/xai/video/README.md`. POST /v1/videos/generations → `{request_id}` in ~1 s (x-ratelimit 1900 req);
GET /v1/videos/{id} every 5 s: pending 1% @6s, 10% @12–23s, 94% @29s, done 100% @34s (8 s clip, 480p default);
done body `{status, progress:100, model, video:{url, duration:8, respect_moderation:true}, usage:{cost_in_usd_ticks:6.4e9}}`
= $0.64; url is a PUBLIC Cloudflare object (vidgen.x.ai, cache-control max-age 14400, accept-ranges) → copy to S3 at once.
File: isom (Lavf62 = FFmpeg 8), `ftyp uuid(C2PA) moov free mdat` → moov FIRST (no remux), H.264 High 848×480 24fps CFR
193 frames 8.04 s 2.46 Mbps, AAC-LC stereo 48k 128k (near-silent), ONE keyframe @0, and a **`covr` JPEG poster
(29 KB, 848×480) under moov/udta/meta/ilst** that ffprobe shows as an attached_pic stream — videodown 0.1.0 doesn't
read ilst (trackCount 2). Lane consequences: no remux for either provider; grok poster = covr (no superset needed
for generated video; omni paints frame 0); progress real for grok, synthetic for omni; persist cost ticks.
videodown follow-up: read `ilst/covr` → `coverArt` on VideoSpecs + a bytes call. Untested: resolution/duration/aspect,
image/reference/keyframe/audio inputs, upload_url, -lite, failures.

### 5.5 Addendum — videodown 0.1.1: cover art

`coverArt` landed (committed as the 0.1.1 feature commit): boxes.rs reads `moov/udta/meta/ilst` (covr data-atom type 13/14/27,
©nam → title, ©too → writingApp); mkv.rs reads `Attachments` (AttachedFile name/mime/data; cover.* preferred, else first
image/*); meta.rs `CoverArt { mime, offset, len, width, height }` with magic sniff + header dims (JPEG SOF, PNG IHDR,
WebP VP8/VP8L/VP8X, GIF, BMP) — no decoder; types `CoverArtInfo` on `VideoSpecsBase.coverArt`, `CoverArt` (with
`data: Uint8Array`) from `coverArt(Async)` (standalone, service, VideoDown) and `analyzeVideo().coverArt`. Fixtures
`h264-aac-cover.mp4` (ffmpeg 4.4 writes covr from `-disposition:v:1 attached_pic`) and `h264-aac-cover.mkv` (`-attach`),
`cover.jpg` 320×180; fixture-info gains attachedPics/attachments/title (ava: trackCount = streams − attachedPics).
Gates: 23 cargo tests, 19 ava native + 19 strict WASI, clippy 1.99 -D warnings, tsc, lint. Version 0.1.1 in
Cargo.toml + package.json; both bindings rebuilt (the WASI loader embeds the export list — rebuild it whenever the
surface changes). Publish = Andrew's `0.1.1` commit. Then: slipstream `dd` catalog + contract.

Wrote `architectural-decisions/video-integration/implementation.md` (uncommitted): the slipstream-side implementation plan folding in both probes and videodown 0.1.1 (schema incl. costUsdTicks BigInt + providerJobId + waveformPeaks, contract/video.ts bare lines with both providers' option unions from the probe scripts, ws-server omni/grok lanes + shared tail + extractor mapping table, web mirror list, landing order, decided/open tables).
