# Continuity note, 2026-12-21 (claude-fable-5-2)

Read first: this note, then `CONTINUITY/2026-12-17/anthropic/claude-fable-5-2.md` (mint, CLI, OpenAI
program calling), then the four docs in `architectural-decisions/video-gen-assessment/`. Where they
differ, this note wins. Branch `attachment-blocks`. Andrew commits and deploys himself.

Last commit: `6029fe5d` "cli mint + openai programmatic tool calling" (2026-12-17, made by me at his
word, with the Co-Authored-By line). It holds everything the 12-17 note called uncommitted.
Everything below under "Built" is in the working tree only.

This whole stretch was one job: **get video generation working**. The server side works end to end.
Two real clips exist on dev. The web sends video requests but cannot show a clip yet. The player is
planned and waiting on his go.

## Working rules (all in force)

- **Show a change before writing it.** He said it again this stretch: "I want to plan before code
  is written." Plan with code snippets throughout ("I'm very visual"), wait for an explicit go
  ("yes please"), then build. He often answers the design points and skips the "shall I build"
  line; ask again rather than assume. Small edits to his own functions also wait for a yes.
- **No closures in lanes.** State as `let`s at the top, every block close written inline where the
  wire ends a phase, every frame a named const. `apps/ws-server/src/xai/responses-api-linear.ts` is
  the model. No heartbeats.
- **Durations are never rounded.** "The time measured for one or more thinking blocks should always
  be preserved to the decimal no rounding." Exact clocks, a closed block goes out once, the block
  durations sum to `thinkingDuration`.
- **A generation lane paints from its first frame** with a THINKING placeholder block, emitted on
  the first stream event after the provider accepts the request, never before the call.
- **A generation toggle can never be turned off for a pure generation model.** Only a facilitator
  model (generation through a tool) can toggle. Same for image and video.
- **The client sets and sends the intent.** I proposed letting the server infer a video request from
  the model alone; he said no. `videoGenEnabled: true` comes from the web, the way image gen does.
- **Omni infers the task.** No gate on text-to-video vs image-to-video vs extension.
- Never pull or push. Commit only when asked. Never run prisma CLI commands. Never touch eslint or
  tsconfig. `pnpm typecheck` from the package root, never the tsc binary. Builds and dev only via
  named root scripts. Formatting is not a gate. Do not edit `ThinkingSection`.
- Nothing runs against prod without his word, each time, reads included. Dev database writes
  outside the app only on his say; read-only dev queries were fine all stretch.
- Spending on his provider keys needs his say per run. Free validation probes are fine (see
  "How I tested without spending").
- **He runs the dev servers himself now**, ws-server and web in a split terminal, to watch the logs.
  I stopped mine (task `bd00ysvxa`). Do not start a server on port 4000 or the web port without
  asking.
- CLAUDE.md hard rules as always: no `any`, `satisfies` over `as`, no `.filter(Boolean)`,
  `Array.of<T>()`, no token caps, structured logger.

## Where video generation stands

| Layer | State |
|---|---|
| Schema, provider types, wire contract | Existed before. Unchanged |
| Validation package `@slipstream/video-gen` | He fixed it and rebuilt. Knows `gemini-omni-1.2-flash`. Tests 132/132 |
| Request save | Existed. Ran for real for the first time on 12-20 and works |
| Omni lane (server) | Built by me. Works: two clips made on dev |
| Response save (video arm) | Built by me. Works |
| Web: context, toggle, settings drawer, send | Built by me. He sent from it successfully |
| Web: the player | **Planned, not built.** Waiting on his go |
| Grok video lane | Not written |
| Lightbox / attachment page for video | Not started |

## Built this stretch (uncommitted)

### Server, `apps/ws-server/src/`

- **`gemini/interactions-video.ts`** (new, 833 lines). `GeminiInteractionsVideoService extends
  GeminiInteractionsService`, one method `handleGeminiVideoGenRequest`. It owns `redis` and `s3` as
  constructor parameter properties. Order inside the method:
  1. guard: `jobId`, `requestMessageId`, `videoGenFields` must exist
  2. previous response id, for turns in succession only:
     `msgs.at(-2)` must be an AI / GEMINI / `VIDEO_GEN` / omni message with
     `ordinal === current.ordinal - 1` and a non-empty `responseOutput`
  3. `const params = await this.interactionOmni({...})` (his builder)
  4. `gemini.interactions.create(params)`, then the loop
  5. `interaction.created`: open a THINKING block `*Generating Video...*` (`this.generatingTag`)
  6. `step.start` thought: close what is open, open an empty THINKING block, remember
     `thoughtStepIndex`
  7. `thought_summary`: append, close on arrival with the block's clock, open an empty block
  8. `step.stop` for the thought step: discard the empty block, open `*Rendering Video...*`
     (`this.renderingTag`)
  9. `video` delta: close what is open, keep the base64 fragment
  10. after the loop: cuid2 `seriesId`, bytes, `extractor.analyzeVideoBuffer`, poster via
      `extractor.videoDown.posterAsync` (before either upload), `extractor.specsRaw` for the poster's
      image facts, two `s3.uploadGenerated` calls, `posterPostUploadObj` / `videoPostUploadObj`
  11. PERSISTING frame with the envelope, `handleAiChatResponse`, response frame with
      `stage: "COMPLETED"`
  12. catch: `logger.error("gemini omni video turn failed")`, error frame, `videoGenJobFailed`
- **`gemini/interactions-sse.ts`**: header only. `extends GeminiInteractionsVideoService`; `redis`
  and `s3` are plain constructor params passed up in `super(...)`.
- **`gemini/index.ts`**: `routeGemini` sends a model that passes
  `this.prisma.filterForGeminiVideoGenModels(m)` to the video lane. Route is by model alone.
- **`gemini/interactions.ts`**, `interactionOmni` (his builder, edited only at his word):
  the image entry is gone from `response_format`; history is
  `previous_interaction_id ? msgs.slice(-1) : msgs`; duration is `` `${dur}s` `` with fallback
  `"10s"` and the local type `` `${VideoGen.Google.Params.Duration}s` ``.
- **`gemini/workup.ts`**: `interactionsThinkingConfig` returns `"high"` for the omni ids.
- **`prisma/chat-response.ts`**, `handleAiChatResponse`:
  - video arm: four ids minted (`posterAttachmentId`, `posterRowId`, `videoAttachmentId`,
    `videoRowId`); `mapPoster` and `mapVideo` built before the transaction
  - in the transaction: `t.attachment.create({ data: mapPoster })` first, then the message create
    with `attachments: { create: [mapVideo] }`, then the poster gets `messageId`, then
    `t.videoGenJob.update` to `COMPLETED`; it then falls through to the generic return
  - `messageType` gains the `VIDEO_GEN` arm
  - **the two `Math.round` calls on `thinkingDuration` and block `durationMs` are removed.** Shared
    by every lane
- **`prisma/dto.ts`**: `posterPostUploadObj` writes `ordinal: 1` (the clip is 0 in the same series).

Naming of the two rows: one cuid2 `seriesId` for both; files `<cuid2>-0.mp4` and `<cuid2>-1.jpeg`;
`generationGroupId` and `Message.responseOutput` hold the interaction id.

### Web, `apps/web/src/`

- **`lib/video-ctx.ts`**: his file. `videoCtx` plus `videoGenCapableModel` (which includes Grok ids;
  I do not use it for `supported`).
- **`hooks/use-omni-video-gen.ts`** (new): `useOmniVideoSettings(modelId)`. Options 16:9 / 9:16;
  360p / 720p / 1080p / 4k; duration range 3 to 10. Defaults 16:9, 720p, 10. Local storage key
  `omni-video-settings:<modelId>`. Validated inline with `videoCtx.geminiValidAspectRatio`,
  `geminiOmniResolution`, `geminiDuration`.
- **`context/video-gen-context.tsx`** (new): `VideoGenProvider` / `useVideoGen`, shaped like
  `ImageGenProvider`: `supported`, `enabled`, `setEnabled`, `fields`, `settings`, `aspectRatios`,
  `resolutions`, `durationRange`, `updateSettings`, `resetSettings`, a switch on the provider.
  `supported = videoCtx.isGeminiVideoGenModel(...)`; `effectiveEnabled = pure video model ||
  enabled`. `fields` is `{ intent: "text_to_video", setIntent: false, aspectRatio, resolution,
  durationSeconds }`. Lines marked `GROK` show the three additions Grok needs.
- **`app/(chat)/layout.tsx`**: `VideoGenProvider` mounted inside `ImageGenProvider`.
- **`ui/chat/chat-input/video-gen-controls.tsx`** (new): `ChatInputVideoGenSettingsDrawer`. Aspect
  ratio and resolution selects, duration `Slider` from `@slipstream/ui`.
- **`ui/chat/chat-input/index.tsx`**: `Play` toggle after the image toggle (locked on for a pure
  video model); the existing tools icon opens Video Settings when video is on (he wanted one
  settings icon); payload gains `videoGenEnabled` / `videoGenFields`.
- **`hooks/use-send-chat.ts`**: the two fields on `SendChatPayload` and on the request; the
  optimistic message is `VIDEO_GEN`.

### Packages

- **`packages/video-gen/src/provider-validation/index.ts`** (his edits): `gemini-omni-1.2-flash`
  added to `isGeminiVideoGenModel`; counts read `props.sourceVideo?.attachmentId` and friends; the
  dead `keyframesFlatten` / `keyframesUnflatten` removed. `canParseKeyframe` remains, unused. He
  rebuilt the package.
- **`packages/video-gen/src/test/methods.test.ts`** (mine, at his word): fixtures rewritten to the
  current wire rows (`imgA`, `vidA`, `keyframeA`, typed with `ImageRefWireProps`,
  `VideoRefWireProps`, `KeyframeWireProps`). No assertion changed.

### Docs, `architectural-decisions/video-gen-assessment/`

- `overview.md`: the assessment he asked for (where video stands, did the tables go overboard).
- `omni-text-to-video-server.md`: the server plan, with status notes at the top for what changed
  after the build. Sections 3.4 and 3.5 show the pre-kickoff version.
- `web-video-gen-context.md`: the client context plan, built.
- `web-video-display.md`: **the player plan, not built.** Start here.

Not mine: `packages/db/.gitignore`, `packages/db/erd/out.svg`.

## Checks, and what they showed

- ws-server `pnpm typecheck` 0 errors, lint clean for touched files, after every change.
- web `pnpm typecheck` 0, lint clean for touched files, tests 49/49.
- video-gen package typecheck 0, tests 132/132.
- **Free rehearsal:** I replayed
  `apps/ws-server/src/test/google/interactions/omni/inspect/events-gemini-omni-1.1-flash-720p-16x9.ndjson`
  through the lane with Google, S3, redis and the database stubbed (throwaway `.mjs` under the
  gitignored `src/test/google/`, removed each time). First request, follow-up, gap, cut-off stream,
  no summaries, no thought step: all correct.
- **Real runs from his browser, 2026-12-20:**
  - 21:08: `400 Invalid input at 'response_format[0]'`. Job marked `FAILED`. Cause: `duration: "10"`.
  - 21:14 and 21:17: `COMPLETED`. `gemini-omni-1.2-flash`, 720p, 16:9, 10.027 s, about 29 s to
    generate, about 58.5k tokens. Clip 5.9 MB and poster on the dev CDN. Poster ordinal 1 with
    `messageId`. `Message.thinkingDuration` 9019.770042000018, exactly the block sum.
    `thinking_level: "high"` was accepted on 1.2.
- The web client was never looked at in a browser by me. He used it and it sent correctly.

### How I tested without spending

Send the same `response_format` video entry to a text model (`gemini-3.5-flash-lite`). A text model
cannot make a clip. A malformed entry fails with `Invalid input at 'response_format[0]'`; a
well-formed one fails later with "Video response format is not supported". Do not use a bad `type`
in another entry as the blocker: it is checked first and masks entry 0. The key is read from
`apps/ws-server/.env` (`GOOGLE_API_KEY`) at run time and never printed.

## Facts learned about omni

- `duration` is seconds with an `s`: `"10s"`. `"10"` is rejected. `delivery: "inline"` is fine.
- The types in `packages/types/src/video/index.ts` still list `Duration` as `"3"` to `"10"`. His to
  change.
- Omni 1.2 sends real reasoning summaries (four in the 21:17 run) with `thinking_level: "high"`.
- **Omni ends its thought step only when the clip is ready.** So `*Rendering Video...*` lasted
  0.53 s, and about 20 s of render sat in an empty, unpainted block whose time was dropped.
- The first summary arrives about 1 ms after the thought step starts, so its block shows as
  "Thought for 0.0 seconds".
- Omni sends no text of its own.
- videodown 0.4.0 has `poster` / `posterAsync` (one keyframe to JPEG, H.264 and HEVC). 9 to 145 ms
  on the saved probe clips. My older notes said it could not; read the installed `index.d.ts`.

## On the docket

1. **Build the player** from `web-video-display.md`, on his go. He asked for it: "similar to the
   image generation renderer in ui/chat ... the whole issue is the display layer." I asked two
   things and have no answer yet: the browser's own controls (my recommendation) or a custom
   player, and no autoplay. Files: new `ui/chat/video-gen/index.tsx` (`InlineVideoGen`),
   `lib/draft-to-message.ts`, `context/ai-chat-context.tsx`, `ui/chat/dynamic/index.tsx`,
   `ui/chat/chat-feed/index.tsx`, `ui/chat/message-bubble/index.tsx`. It mirrors the audio path:
   `deriveDraft` to the context to `dynamic` to `chat-feed` (streaming bubble only) to the bubble's
   memo to the card.
2. **Remove the echoed prompt** (part of that plan, so it also waits for the go). In the lane,
   delete the `if (modelText.length === 0) trackedBlocks.push({ type: "TEXT", content: prompt ...
   })` block and send `chunk: modelText`. He was clear: "I've never seen my own text echoed back at
   me", and Grok image turns have no text. `xai/img-gen.ts` sends an empty `chunk` in that case.
3. **The placeholder timing rule. Proposed, not answered.** One rule: the open block shows
   `*Generating Video...*` while the lane waits; a summary replaces the tag in that same block
   (same ordinal) and closes it with the full clock. The web's `mergeBlock` in
   `lib/draft-to-message.ts` replaces by ordinal, so it paints. His 21:17 run would then save four
   summaries (1.3, 0.9, 1.6, 4.6 s) and a `*Generating Video...*` block of about 21 s, live through
   the render. No 0.0 block and no dropped time.
4. After the player: the lightbox and attachment page for video (`lib/asset-view.ts:206` returns
   null for a video; the web `cdnUrlHandler` in `lib/helpers.ts` has no video arm), and uploaded
   videos.
5. **Grok video lane** (`xai/videos.ts`: submit, poll, download). Web side is three additions marked
   `GROK` in `context/video-gen-context.tsx`. `xai/base.ts:14` has `videoGenUrl` ending in
   `/generation`; the probe and the types use `/generations`.
6. Explicit input roles in the omni lane (`<FIRST_FRAME>`, `<IMAGE_REF_n>` tags, pinned frames,
   older-turn files as media). The parked lane's lines 173 to 369 did this against the old contract.
   The parked copy is `architectural-decisions/attachment-normalization/reference/video-gen-placeholder.md`
   (gitignored) and `git show 12beb10c^:apps/ws-server/src/gemini/video-gen.ts`.
7. Schema, his decision: leave the tables alone (a studio is planned: `VideoTrim`, `Keyframe`,
   lineage; `DocumentRef` because Gemini takes PDFs as images). The one cut I still suggest is the
   four `*RefId` pointers on `VideoGenJob`, at his next migration. Slim the copied columns on
   `ImageRef` / `VideoRef` when the first image-input lane is written.
8. Known and left alone: the response frame's `convo` shows the video job as `QUEUED` (the save
   reads before it updates the job, as the audio arm does); eight other lanes round durations
   in-lane; the request save never writes the four single refs or the pinned pointers; nothing fills
   `Poster.audioId`.
9. Carried from 12-17 and untouched: local tools from an OpenAI program, Anthropic program calling,
   the compat PENDING race, the composer's update-depth notice (pinpointed, not to be fixed without
   a planned incision).

## Environment notes

- Dev database now holds 3 `VideoGenJob` rows (1 `FAILED`, 2 `COMPLETED`), 2 `VideoGenOutput`,
  2 `Poster`, 2 `Video`. The two saved AI messages carry the echoed prompt as a TEXT block.
  Conversation `mizinipcef3hchs8y91gx7m6` has a dangling user message from the first failed send
  (12-18, before the client sent the flag).
- Dev database reads: `psql` with `DATABASE_URL` from `apps/ws-server/.env` read at run time,
  `pool` parameter stripped, `PGSSLROOTCERT=system`, inside `BEGIN TRANSACTION READ ONLY`. That
  file has the `IS_PROD` local marker, so it is the dev one. Never print the url.
- The server reads `@slipstream/video-gen` and `@slipstream/types` from their built output:
  `pnpm build:video-gen`, `pnpm build:types` after source changes there.
- zsh: `$?` after a pipe is the last command's status, and `grep -c` exits 1 on zero matches, which
  short-circuits an `&&` chain. Use `;` between steps.
- Memory files written this stretch: `project_video_gen_assessment_2026_12_17.md` (the running
  log), `project_studio_planned.md`, `feedback_gen_lane_thinking_placeholder.md`, and additions to
  `feedback_block_duration_accounting_grok_linear.md`, `project_gemini_omni_wire_shape.md`,
  `project_videodown_status.md`, `project_video_lane_posters.md`.
