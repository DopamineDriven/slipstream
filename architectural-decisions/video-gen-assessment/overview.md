# Video generation: where it stands (2026-12-17)

> Update 2026-12-18: the server side of the omni lane is now built (uncommitted, not yet run against
> Google). See `omni-text-to-video-server.md` in this folder. Everything below describes the state
> on 2026-12-17, before that.

Read against commit `6029fe5d` on `attachment-blocks`. The earlier plans are in
`architectural-decisions/video-integration/` (`overview.md`, `implementation.md`, `gemini-init.md`).
They were written in October, before the attachment-block migration. Where they describe what
exists, this note is the current one.

## Short version

- **No clip has ever been generated through the app.** A video request can be saved. Nothing picks
  the job up afterwards, nothing saves a clip, and the web app has nothing to show one with.
- **Built:** the schema, the provider types, the validation package, the request save, and the omni
  request builder.
- **Not built:** the wiring that hands a job to a lane, the step that saves the clip, the Grok lane,
  and the whole web side.
- **The tables are ahead of the code, some of them on purpose.** Nine tables and 188 columns exist
  for video jobs. All nine are empty on dev. A first text-to-video clip touches three of them: the
  job, its output, and the poster. The other six describe inputs (image, video, audio and document
  references, keyframes, trims) that no lane writes yet. Andrew's reasons for them are in 4.5. The
  real excess is duplication inside them (4.2, 4.4), not the tables themselves.
- **Nothing has to be dropped to ship a first clip.** My recommendation is to build text-to-video
  end to end on the tables as they are, and trim the input tables when the first image-input lane
  shows what they really need.
- **Posters are already solved, and not the way the parked lane does it.** videodown 0.4.0 makes a
  poster from the clip's own bytes in milliseconds. The parked lane asks a second model for one
  (section 4.3).

## 1. State by layer

| Layer | State | Where |
|---|---|---|
| Provider probes | Done for both providers in October | `apps/ws-server/probe-omni.sh`, `probe-grok-imagine-video-1-5.sh` |
| videodown 0.4.0 (clip facts, keyframes, embedded cover, poster) | Installed and constructed. The server calls `coverArtAsync` only; `posterAsync` has no caller yet | `apps/ws-server/src/index.ts:47`, `extract/index.ts:230` |
| Schema | Migrated. All video tables empty on dev | `packages/db/prisma/schema/` (section 4) |
| Provider types | `VideoGen` namespace, 638 lines | `packages/types/src/video/index.ts` |
| Wire contract | Request fields, chunk and response envelope, reference types | `packages/types/src/contract/video.ts`, `ai-chat-events.ts:41,69,74,109` |
| Validation package | About 60 methods, 132 tests pass | `packages/video-gen/` |
| Model roster | 3 omni ids, 3 Grok ids | `packages/types/src/codegen/__gen__/model-ids-by-provider-video-gen.ts` |
| Request save | Written. Creates the job and the reference rows | `prisma/chat-request.ts:137`, `prisma/dto.ts:551`, `prisma/chat-request-workup-video.ts` |
| Omni request builder | Written. No caller, not in the router | `gemini/interactions.ts:437`, router at `:744` |
| Omni lane | Parked outside the source tree. Never wired, never run | section 3 |
| Grok lane | Not written. Four URL constants only | `xai/base.ts:14` |
| Response save | No video arm | `prisma/chat-response.ts:103` |
| Read side | Video relations are in every message and attachment read | `prisma/utils.ts:595`, `:607` |
| Web | Nothing. No toggle, no fields sent, no card, no `<video>` element | `apps/web/src/lib/asset-view.ts:206` |

Server paths are under `apps/ws-server/src/`.

The web line is literal. A search of `apps/web/src` finds no video player of any kind, and
`asset-view.ts:206` returns nothing for a video row on purpose (its doc comment gives the reason:
"a video (no lane)"). The package `@slipstream/video-gen` is in the web app's dependencies and
imported nowhere.

## 2. What a video request does today

By reading the code. I did not run it, since no client can send it.

```
client                      videoGenEnabled + videoGenFields      (no client sends these)
   |
resolver/chat.ts:75         reads both, passes them on
   |
prisma/chat-request.ts:137  video branch -> handleVideoGenWorkup (dto.ts:551)
   |                          saves  Message (VIDEO_GEN) + one TEXT block
   |                                 VideoGenJob, stage QUEUED
   |                                 Keyframe / VideoRef / ImageRef / AudioRef rows from the lists
   v
provider entry              gemini: interactionCreate (interactions.ts:744) has no omni branch,
                                    so an omni model falls through to the chat builder
                            grok:   xai/index.ts:43 sends anything that is not an image model
                                    to the Responses lane
   v
                            no clip comes back, and the job row stays QUEUED
                            (videoGenJobFailed, chat-response.ts:96, has no caller)
```

The one place that would receive omni's video bytes says so itself:

```ts
// gemini/interactions-sse.ts:705
case "video":
case "document": {
  finalizeActiveBlock();
  this.logger.debug(
    { index: event.index, type: delta.type, round },
    "gemini interaction media delta — lane not wired yet"
  );
  break;
}
```

## 3. The parked omni lane

An 863-line `GeminiVideoGenService` was written in October and November. It is no longer in the
source tree.

- **Where it is now:** `architectural-decisions/attachment-normalization/reference/video-gen-placeholder.md`.
  That folder is gitignored (`.gitignore:63`), so the file exists only on this machine. It matches
  the last committed version line for line.
- **The only other copy:** commit `12beb10c` deleted it on 2026-12-05, and that commit is reachable
  only from the local branch `backup/attachment-blocks-pre-graft`, which has no remote. To read it
  from git: `git show 12beb10c^:apps/ws-server/src/gemini/video-gen.ts`.
- **It never ran.** In every commit I checked (`885daf07`, `12beb10c^`, the tip of the backup branch,
  `main`, and today), no file outside the lane itself names the service or its entry method, and the
  response save has no video arm.

### How much of it still fits

I copied it back into `apps/ws-server/src/gemini/` under a throwaway name, ran the type check, and
removed it. It has **36 type errors**:

| Lines | Count | Cause |
|---|---|---|
| 185 to 314 | 18 | Reads `sourceVideoAttachmentId`, `sourceImageAttachmentId`, `firstFrameAttachmentId`, `lastFrameAttachmentId` off the request fields. The contract now carries reference objects (`sourceVideo`, `sourceImage`, `firstFrame`, `lastFrame`) |
| 218 to 340 | 13 | Reads `cdnUrl`, `compatCdnUrl`, `mime`, `video` off the attachment. Those facts live on the attachment's blocks now |
| 193 | 1 | Calls `attachmentsByIds`, which is commented out in `prisma/attachment.ts:462` |
| 173, 369 | 2 | Reference list shapes changed |
| 686, 704 | 2 | The poster builder now expects the current extractor's `ImageFacts`, and the lane hands it the old `ExpandedImgSpecs`. And a missing `conversationId` on the video envelope |

34 of the 36 are in one section, lines 173 to 369: working out which uploaded files play which role
in the request. A text-to-video clip has no input files, so that section is not needed for a first
clip. The rest compiles: the request, the stream loop, the byte handling, the clip analysis, the S3
upload, the poster call, the frames, and the error path.

### Two things that would have stopped it even if wired

1. **The save does nothing with a video.** The lane passes `videoGenFields` to
   `handleAiChatResponse`, and the type accepts it, but the method has an image arm and an audio arm
   only. It would have saved the text block and dropped the clip.
2. **The clip and its poster would collide.** The lane gives both attachment rows the same
   `seriesId` (lines 690 and 709), and both builders write `ordinal: 0` (`dto.ts:164`, `:287`).
   `Attachment` has `@@unique([seriesId, ordinal])`. This was an open note from 2026-12-06.

## 4. The tables

Row counts are from the dev database today (read-only). I did not query prod. Prod took these
migrations with the 2026-12-05 deploy according to that day's continuity note, and since no client
sends a video request, I expect the same zeros there.

| Table | Columns | Rows on dev | Written by | Does a first text-to-video clip need it? |
|---|---|---|---|---|
| `VideoGenJob` | 34 | 0 | request save | Yes |
| `VideoGenOutput` | 19 | 0 | nothing yet | Yes |
| `Poster` | 16 | 0 | nothing yet | Yes. The output requires one, and it is a local call (4.3) |
| `ImageRef` | 26 | 0 | request save, video only | No. Image-to-video and image references |
| `VideoRef` | 29 | 0 | request save | No. Edit, extend, omni clip references |
| `AudioRef` | 20 | 0 | request save | No. Grok 1.5 audio references only |
| `DocumentRef` | 19 | 0 | nothing | No. PDF inputs to Gemini jobs (4.5) |
| `Keyframe` | 19 | 0 | request save | No. Grok 1.5 keyframes, and the planned studio (4.5) |
| `VideoTrim` | 6 | 0 | nothing | No. The planned studio's trim tool (4.5) |

Also `Attachment.parentAttachmentId` and `rootAttachmentId` (for clips derived from other clips):
always written as `null`, set on 0 rows. And `Video` (22 columns, the clip's facts on its block): 0
rows, shared with uploads, needed.

For scale: the whole audio lane stores its jobs in 29 columns (`AudioGenJob` 17, `AudioGenOutput`
12), and image generation in 51. Video has 188 before its first clip.

### 4.1 The reference tables are shared by design and used by nobody

`ImageRef`, `VideoRef` and `DocumentRef` have foreign keys for image and audio jobs too. Dev holds
114 image jobs and 10 audio jobs. Neither lane writes a reference row, and both tables are at zero.
So the sharing has not happened in the two lanes that ship.

### 4.2 The reference rows copy what the attachment already says

Each reference row stores its own `cdnUrl`, `width`, `height`, `mime`, `name`, `aspectRatio`,
`resolution`, five `compat*` columns, and four model and provider columns, beside the
`attachmentId` it points at. The reason given in October was that a reference freezes what the
provider was sent. Three things weaken that now:

- **The copy cannot outlive the attachment.** Every reference has
  `attachment ... onDelete: Cascade`. Delete the attachment and the reference row goes with it.
- **Blocks do not change after upload.** Since the attachment-block migration, the ORIGINAL and
  COMPAT blocks hold the url, size and type, and they are written once.
- **The copies are filled from the client, and some are filler.** The workup writes what the wire
  sent, not what the server knows:

```ts
// prisma/dto.ts, handleVideoGenWorkup, keyframes
compatAspectRatio: t.width / t.height,
compatCdnUrl: t.cdnUrl,          // the original url again
compatHeight: t.height,
compatMime: t.mime,
compatWidth: t.width,
// ...and on every image, video and audio reference
generatingModel: model,          // the VIDEO model, stamped as the image's generating model
```

The wire types are cut from the same rows (`ImageRefWireProps = Rm<ImageRefSingleton<true>, ...>`,
`contract/video.ts:17`), so the client has to send facts the server already holds. A reference that
was only `attachmentId`, `designation`, `ordinal`, plus the few values that belong to the use
(`start_offset`, `end_offset`, `fps`, `tick`, `voiceId`) would be about 9 columns in place of 19 to
29, and the client would send ids and roles only. That fits the direction you have held since
mid-year: the server drives.

### 4.3 The poster

**Where it comes from.** The parked lane makes omni's poster the expensive way: upload the clip to
Google's Files API, wait for it to process, and ask `gemini-nano-banana-2.1` for an image of it
(lines 615 to 653). If that call fails the lane throws (`"nano-banana returned no poster"`). Because
`VideoGenOutput.posterId` is required, a clip that was already paid for and uploaded to S3 (line
584) would then get no row.

videodown 0.4.0 does this locally. `posterAsync(bytes)` decodes one keyframe and returns it as a
JPEG, PNG or WebP at the size the video is shown at. I ran it on clips the October probes saved:

| Clip | Poster | Time |
|---|---|---|
| Grok 1.5, 848x480, 2.6 MB | 848x480 JPEG, 77 KB | 9 ms |
| omni 720p 16:9, 4.7 MB | 1280x720 JPEG, 248 KB | 19 ms |
| omni 720p 9:16, 12.6 MB | 720x1280 JPEG, 224 KB | 17 ms |
| omni 1080p, 13.7 MB | 1920x1080 JPEG, 270 KB | 28 ms |
| omni 4k, 32.3 MB | 3840x2160 JPEG, 1.6 MB | 145 ms |

All five come from the first keyframe, at time 0. I opened the Grok poster and the omni 720p 16:9
one, and both are clean opening frames. The first megabyte of each file was enough to get the same
poster. The function returns `null` only for a file with no video track or a codec other than H.264
or HEVC, and both providers send H.264.

So a first clip needs one call on bytes the lane already holds, the same call for both providers.
The row is `source: FRAME` with `timestampMs` from the result, both of which the schema already has.
That removes the second model call, its cost and wait, and the one realistic way a poster could
fail. With it, the required `posterId` is no longer a risk for generated clips. Grok's file also
carries an embedded cover of the same size, which `coverArtAsync` reads. Either works there.

**How it is linked.** There are three links between a clip and its poster:

| Link | Shape |
|---|---|
| `VideoGenOutput.posterId` | required, unique |
| `Video.posterId` | optional, unique, set null on delete |
| `Poster.videoId`, `Poster.audioId` | bare text columns, no relation |

`Poster.videoId` and `audioId` follow the same pattern as `Video.attachmentId`: a plain copy of an
id for lookups, with no foreign key. Nothing writes them yet. The poster row is created before the
video row, so filling `videoId` means minting the video row's id first.

`Video.posterId` alone covers generated clips and uploads. And the poster's url is stored four times
(`AttachmentBlock.cdnUrl`, `Image.cdnUrl`, `Poster.cdnUrl`, `VideoGenOutput.posterCdnUrl`), the
clip's three times. The read side already fetches the poster row twice per generated clip
(`videoGenOutput: { include: { poster: true } }` and the block's `video: { include: { poster: true } }`),
so the copies on `VideoGenOutput` save no read.

### 4.4 The job names its source two ways

`VideoGenJob` has four pinned pointers, each unique: `sourceImageRefId`, `firstFrameRefId`,
`lastFrameRefId`, `sourceVideoRefId`. The reference rows already carry the same fact as
`designation` (`SOURCE`, `FIRST_FRAME`, `LAST_FRAME`), unique per job with `ordinal`. No code writes
the four pointers (zero uses in the repo outside generated code). The request save also never
creates the four single references the contract carries: it saves the lists (`imageRefs`,
`videoRefs`, `audioRefs`, `keyframes`) and skips `sourceVideo`, `sourceImage`, `firstFrame` and
`lastFrame`. So today an edit or an image-to-video request would save a job with no record of its
source.

### 4.5 Tables that wait for a feature

Andrew's reasons, given 2026-12-18:

- **`VideoTrim`, `Keyframe` and the two lineage columns are for a studio** planned for the coming
  months. Trimming a clip makes a new, derived video: a new attachment that points at its parent and
  root, with the cut window in `VideoTrim`.
- **`DocumentRef` exists because a PDF is a valid input to Gemini generation jobs.** Google
  processes PDFs as images (the token breakdown shows it), so a model that takes image references
  takes PDFs too. `lyria-3-pro-preview` accepts them.

What I would still note:

- **`Keyframe` as written is a generation input.** It requires a `videoGenJobId` and sits on Grok
  1.5's 1/3-second grid (`tick`). It fits a studio timeline that feeds Grok. A broader kind of
  keyframe would need a different shape, which is free to change while the table is empty.
- **`AudioRef`** serves the same one model (Grok 1.5 audio references) and carries a hand-written
  check constraint.
- **The PDF case works today without a reference row.** The Lyria lane reads the request message's
  attachments and sends each by its asset type (`gemini/interactions.ts:84`, `:208`). Dev has 10
  audio jobs and 114 image jobs, and no reference rows. A reference row adds what the message's
  attachments cannot say: the role, the order the prompt's tags index, per-use values such as
  offsets, and files from earlier turns. Video needs those. A PDF handed to Lyria does not yet. So
  `DocumentRef` earns its place when the image and audio lanes start writing references too.
- **One slot, two tables.** A Gemini reference slot takes an image or a PDF. Here that one list
  splits across `ImageRef` and `DocumentRef`, each with its own `(job, designation, ordinal)`
  uniqueness, so the order of a mixed list is held only by convention. The attachment already says
  which type it is. This is a point for the slimming pass, not for now.

### 4.6 What it costs to leave them

- **Reads.** Every message read includes the video job and nine relations under it
  (`prisma/utils.ts:607`), and every attachment read includes `imageRefs`, `audioRefs` and the video
  output with its poster (`:595`). On empty tables this is cheap. I have not measured it.
- **Types.** Those relations are part of `MessageSingleton` and `AttachmentSingleton`, so every
  schema change runs through them and through any code that reads them. The attachment-block
  migration left the lane with 29 errors on 2026-11-29, and it was parked a few days later.
- **Nothing else.** Empty tables do not hurt, and dropping or reshaping them is free until a lane
  writes the first row.

## 5. What is not overboard

- **`VideoGenJob`'s core.** Requested and actual model, mode, aspect ratio and resolution, the three
  durations, usage, `costUsdTicks`, `providerJobId`, stage and error. This is the audit record of a
  paid job, and it is cheap.
- **`VideoGenOutput`**, apart from the poster copies in 4.3.
- **`Poster` as an idea.** A poster is its own image, and the thing it decorates points at it.
- **The validation package.** It is tested and already called by the request save and the omni
  builder. Its three keyframe-token helpers (`keyframesFlatten`, `canParseKeyframe`,
  `keyframesUnflatten`) are dead since the `Keyframe` table replaced the tokens.
- **The provider types and the probes.** Both providers' request and response shapes are known.

## 6. Shortest path to a first clip

Scope: text-to-video only, no input files, one provider first.

**Server**

1. **Bring the lane back, cut to text-to-video.** Start from the parked file. Remove or set aside
   lines 173 to 369 (input roles). Replace the nano-banana call (615 to 653) with `posterAsync` on
   the clip's bytes. Read the poster's image facts with the current extractor, in the shape
   `posterPostUploadObj` expects (the error at 686). Give the poster its own `seriesId` or a
   different `ordinal`.
2. **Write the save.** A video arm in `handleAiChatResponse`, beside the audio arm at
   `chat-response.ts:250`: the poster attachment with its block, image and poster rows, then the
   clip attachment with its block, video and output rows, then the job update to `COMPLETED` with
   the actual values. This has never existed in any version.
3. **Wire it.** Construct the service in `exe()`, and route `videoGenEnabled` with a video model to
   it. Where the route lives is yours to say: the resolver slot is one you asked me not to add to
   without raising it.
4. **Thinking.** Omni sends reasoning summaries before the clip. Your rule is that every lane
   surfaces them, so the lane emits them as thinking chunks and saves a THINKING block ahead of the
   clip.

**Web** (the larger half, and none of it exists)

5. A toggle and settings beside the image and audio ones, and `videoGenEnabled` plus
   `videoGenFields` on the send.
6. A card in the feed that goes from progress to poster to player. For comparison, the audio card is
   110 lines and its context 72, but audio had a player to reuse. Video has none.
7. A `<video>` player, a lightbox body, and the attachment page.
8. Reading saved clips back: `asset-view.ts:206` returns nothing for a video today.

**Then the second provider.** The save and the whole client are shared, so Grok is one new file
(`xai/videos.ts`: submit, poll, download). Grok's progress is real. The poster step is the same
call for both.

Every test run of either lane costs real money per clip. I will ask before each one, as with image
and audio.

## 7. Decisions that are yours

1. **Where the poster comes from.** I recommend `posterAsync` for both providers and dropping the
   nano-banana step. With that, `VideoGenOutput.posterId` can stay required for a first clip.
2. **Which provider first?** I recommend omni, because its lane and request builder are written.
   Grok's cost per test is known (the October probe: 8 seconds at 480p cost $0.64). I do not have a
   dollar figure for an omni clip.
3. **What to change in the schema.** With the studio planned, I recommend leaving the tables alone.
   The one cut I would still make is the four pinned pointers (4.4), at your next migration. The
   copied columns on the references (4.2) are best slimmed when the first image-input lane is
   written, since it will show which ones it reads. None of this stands between today and a first
   clip.
4. **Keep the parked lane somewhere safe?** It lives in one ignored file and one local branch.

## 8. Small defects seen on the way (not fixed)

- `xai/base.ts:14`: `videoGenUrl` is `.../v1/videos/generation`. The probe and the types use
  `.../v1/videos/generations`.
- `gemini/base.ts:298`: `isOmniFam` lists the preview and 1.1 models but not `gemini-omni-1.2-flash`,
  which `handleOmniModel` (`interactions.ts:428`) uses as its default. `isOmniFam` has no caller
  today.
- `interactions.ts:437`, `interactionOmni`: the duration falls back to `"10"`. Your October note
  says to leave the key out when it is not set. The third `response_format` entry (an image) was
  never probed.
- `prisma/dto.ts:551`, `handleVideoGenWorkup`: builds an `iCreate` list it never uses, and sets
  `messageBlocks.create[0].conversationId = ""` near the end.
- The October plan docs still name `VideoMetadata`, `Attachment.thumbnailKey` and the
  `*AttachmentId` request fields, all gone since the migration. They also describe the omni poster
  as a nano-banana call.

## 9. How this was checked

- Read the schema, contract, validation package, request and response saves, the Gemini and xAI
  entry points, and the web client for any video surface.
- Searched every commit and local branch for the lane file, and compared the parked copy with the
  last committed one.
- Type-checked the parked lane against today's tree with a temporary copy, then removed it.
- Ran the validation package's tests: 132 of 132 pass.
- Counted rows in the video tables on dev in a read-only transaction.
- Ran videodown's `posterAsync` on five clips the October probes saved (one Grok, four omni). The
  posters went to a scratch folder, not the repo.
- Not done: no video request was sent, no provider was called, and prod was not queried.
