# Omni video generation, server side: the plan (2026-12-18)

**Status, 2026-12-18 (evening): built, not yet run against Google.** Andrew approved the plan and
the six files in section 1 are written (uncommitted). The server type-checks and lints clean. A
recorded omni stream from October was replayed through the lane with Google, S3, redis and the
database stubbed: first request, follow-up, gap and a cut-off stream all behaved as sections 3 and
4 describe. Not yet exercised: the real Google call, S3, the save transaction, the request save,
and a request with attached files. One difference from 4.3: the video branch of the save does its
two updates and then falls through to the existing generic return, since it reports no extra id.

Added after the build, at Andrew's word: `interactionsThinkingConfig` (`gemini/workup.ts`) now
returns `"high"` for the three omni ids, so the request carries `thinking_level: "high"` beside
`thinking_summaries: "auto"`. Every October probe that returned summaries had set that level, and
the helper used to leave it out for omni. `"high"` is untried on `gemini-omni-1.2-flash`.

Changed after the build, at Andrew's word (2026-12-19). Sections 3.4 and 3.5 below still show the
earlier version:

- **No PROCESSING frame.** Nothing on the web reads it. In its place a THINKING block,
  `*Generating Video...*`, opens on `interaction.created`, the first event after Google accepts the
  request, and rides the loop's normal thinking frame. It closes with its own clock when omni's
  thought step starts. If omni never reasons, it stays open until the clip arrives.
- **A second block, `*Rendering Video...*`,** opens when the thought step ends and closes when the
  clip's delta arrives, so the render wait paints and is counted in `thinkingDuration`.
- **No rounding.** `handleAiChatResponse` stored `Math.round` of `thinkingDuration` and of each
  block's `durationMs`. Both lines are gone: the columns are `Float`, and durations are stored as
  measured. This is shared by every lane.
- Rehearsed again with the recorded stream: with summaries, with a thought step and no summaries,
  and with no thought step. The THINKING block durations sum exactly to `thinkingDuration` in all
  three.

This was the plan as agreed before the build. It covers one thing: a prompt
goes in, one omni clip with its poster comes out, saved and sent to the client. No explicit input
roles (tags, pinned frames, files from older turns), no Grok, no web client.

It builds on three things that already exist:

- your request save (`prisma/chat-request.ts:137`, `prisma/dto.ts:551`), which creates the job
- your request builder `interactionOmni` (`gemini/interactions.ts:437`), with one expression changed
  (3.3)
- the reasoning-block mechanics agreed on 2026-10-19 in `video-integration/gemini-init.md` §16.7,
  which map `xai/responses-api-linear.ts` onto omni's events

Paths are under `apps/ws-server/src/`.

## 1. What changes

| File | Change | Size |
|---|---|---|
| `gemini/interactions-video.ts` | New. `GeminiInteractionsVideoService`: the lane, one long method | about 600 to 700 lines (estimate) |
| `gemini/interactions-sse.ts` | Header only: it extends the video class and hands `redis` and `s3` up to it | about 6 lines |
| `gemini/index.ts` | `routeGemini` gets one branch, by model | about 5 lines |
| `gemini/interactions.ts` | `interactionOmni`: the image entry is gone (done 2026-12-18), and with a previous interaction id it sends only the current turn | 1 expression left to change |
| `prisma/chat-response.ts` | A video arm in `handleAiChatResponse` | about 100 lines |
| `prisma/dto.ts` | `posterPostUploadObj` writes `ordinal: 1` | 1 line |

Nothing else: no schema change, no contract change, no change to the composition root, the
resolver, or the validation package.

```
resolver/chat.ts              (unchanged)  saves the request, hands commonProps to the provider
        |
gemini/index.ts routeGemini                an omni model -> the video lane
        |
gemini/interactions-video.ts               1 guards            5 clip facts
                                           2 request           6 poster (videodown, local)
                                           3 PROCESSING frame  7 two S3 uploads
                                           4 stream loop       8 PERSISTING frame
                                             (blocks inline)   9 save, response frame
        |
prisma/chat-response.ts                    poster row, then message + clip, then poster tied
                                           to the message, then job COMPLETED
```

## 2. Wiring

A dedicated class that sits between `interactions.ts` and `interactions-sse.ts` (Andrew,
2026-12-18). The chat, image and audio code in `interactions-sse.ts` is not touched below its
header.

```
GeminiWorkupService
  GeminiInteractionsService          interactions.ts        the builders, interactionOmni among them
    GeminiInteractionsVideoService   interactions-video.ts  NEW: the video lane
      GeminiInteractionsSseService   interactions-sse.ts    chat, image, audio
        GeminiService                index.ts               routes by model
```

The video class needs `redis` (frames) and `s3` (uploads). Today those two enter the chain in
`interactions-sse.ts`, so they move one class down, and the header there passes them up:

```ts
// gemini/interactions-sse.ts: the header, nothing below it
import { GeminiInteractionsVideoService } from "@/gemini/interactions-video.ts";

export class GeminiInteractionsSseService extends GeminiInteractionsVideoService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    store: UserStoreVectorService,
    redis: EnhancedRedisPubSub, // was `protected redis`: the video class owns it now
    s3: S3Storage, // was `protected s3`
    memoryService: ConversationMemoryVectorService,
    apiKey: string,
    protected localToolBroker: LocalToolBroker
  ) {
    super(logger, prisma, store, redis, s3, memoryService, apiKey);
  }
```

`this.redis` and `this.s3` keep working everywhere in that file: they are `protected` on the parent.

The route is by model alone. The three omni ids are video models and nothing else.

```ts
// gemini/index.ts: the class header and constructor are unchanged
  public async routeGemini({
    model,
    ...rest
  }: ProviderGeminiChatRequestEntity) {
    const m = this.handleModel(model);
    if (this.prisma.filterForGeminiVideoGenModels(m)) {
      return this.handleGeminiVideoGenRequest({ model: m, ...rest });
    }
    return this.handleGeminiInteractionsRequest({ model: m, ...rest });
  }
```

`handleModel` already lets the three omni ids through (`filterForGemini` lists them), and
`commonProps` already carries `videoGenFields`, `jobId` and `requestMessageId`
(`resolver/chat.ts:316`). An omni model sent without `videoGenEnabled` has no job row, so the lane's
first guard throws and the client gets an error frame.

## 3. The lane

One method, state at the top, every close written where it happens, every frame a named const. No
closures. The parked file is the starting text. Three parts of it are replaced: the input-role
section (lines 173 to 369), its hand-built request (413 to 434), and the nano-banana poster (615 to
653). One part is added: the reasoning blocks, which the parked file ignored.

### 3.1 Class and state

```ts
// gemini/interactions-video.ts
interface OmniActiveMessageBlock {
  content: string;
  startedAt: number;
  type: "THINKING" | "TEXT";
}

export class GeminiInteractionsVideoService extends GeminiInteractionsService {
  protected readonly cuid2: Promise<() => string>;
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    store: UserStoreVectorService,
    protected redis: EnhancedRedisPubSub,
    protected s3: S3Storage,
    memoryService: ConversationMemoryVectorService,
    apiKey: string
  ) {
    super(logger, prisma, store, memoryService, apiKey);
    this.cuid2 = import("@paralleldrive/cuid2").then(t => t.createId);
  }

  protected async handleGeminiVideoGenRequest({
    conversationId,
    userMsgId,
    streamChannel,
    userId,
    ws,
    apiKey,
    keyId,
    msgs,
    model: m,
    systemPrompt,
    temperature,
    topP,
    max_tokens,
    audioCounts,
    videoCounts,
    imgCounts,
    docCounts,
    title,
    videoGenFields,
    jobId,
    requestMessageId
  }: ProviderGeminiChatRequestEntity) {
    if (!m || !this.prisma.filterForGeminiVideoGenModels(m)) {
      throw new Error(`non-omni model passed to handleGeminiVideoGenRequest ${m}`);
    }
    const model = m;
    const provider = "gemini" as const;

    // generationDuration clock: dispatch -> bytes in hand
    const tInitial = performance.now();
    let uploadtInitial = 0,
      uploadtDelta = 0,
      usage = 0;
    let interactionId: string | undefined = undefined;
    let actualModel: string | undefined = undefined;
    let modelText = "";
    const videoFragments = Array.of<string>();
    let videoMime: string | undefined = undefined;
    let videoUri: string | undefined = undefined;

    // block accounting, as in xai/responses-api-linear.ts 101-102: the closed
    // blocks (ordinal === index) and the one being written
    const trackedBlocks = Array.of<ChatChunkAndResBlock>();
    let activeBlock: OmniActiveMessageBlock | undefined = undefined;
    let thinkingDurationMs = 0;
    let thinkingDisplayAgg = "";

    const gemini = this.getClient(apiKey);

    try {
```

### 3.2 Guards

One guard: the turn needs its job row and its fields. There is no gate on the kind of request
(Andrew, 2026-12-18): omni infers text-to-video, image-to-video or extension from what it is given.

```ts
      if (!jobId || !requestMessageId || !videoGenFields) {
        throw new Error(
          `video turn without a job, request message, or fields: ${conversationId}`
        );
      }
      const prompt = msgs.at(-1)?.content ?? "";
```

Why no gate is needed, by reading the code:

- **Files attached to the request already reach omni.** `interactionOmni` formats the messages with
  `formatInteractionsHistory`, which uploads each attachment on the current turn and sends it as an
  image, video, audio or document part (`gemini/interactions.ts:69`). The lane needs no code of its
  own for that.
- **The task is pinned only when the user asks.** `interactionOmni` sends `video_config.task` only
  when `setIntent` is on and the request is consistent (`:516`). Otherwise omni decides.
- **Extension comes through the parent.** A follow-up right after a clip carries that clip's
  interaction id (3.3).

What this cut does not do: explicit roles. The `<FIRST_FRAME>` and `<IMAGE_REF_n>` tags, pinned
first and last frames, and files from older turns sent as media all belonged to the input-role
section of the parked lane (lines 173 to 369), which is left out here.

### 3.3 The request

Omni is the one place a previous response id is used (Andrew, 2026-12-18). The rule:

| The turn right before this request is | What goes to omni |
|---|---|
| an omni video turn (no gap in message ordinal) | its interaction id as `previous_interaction_id`, and only the current turn |
| anything else, or nothing | the whole conversation, formatted as for chat models |

Only turns in succession are chained. A stored interaction holds everything up to its own turn and
nothing after it. If other turns sit in between and only the current turn were sent, omni would
never see them. With this rule omni always sees the whole conversation, one way or the other.

The id is `Message.responseOutput` on that turn. The column is a per-provider wildcard, and for an
omni turn it holds the bare interaction id, not JSON. The lane reads it off the history the request
save already returned. No extra read.

```ts
      // the request just saved, and the turn right before it
      const current = msgs.at(-1);
      const previous = msgs.at(-2);
      let previousInteractionId: string | undefined = undefined;
      if (
        current &&
        previous &&
        previous.ordinal === current.ordinal - 1 &&
        previous.senderType === "AI" &&
        previous.provider === "GEMINI" &&
        previous.messageType === "VIDEO_GEN" &&
        previous.model != null &&
        this.prisma.filterForGeminiVideoGenModels(previous.model) &&
        previous.responseOutput != null &&
        previous.responseOutput.length > 0
      ) {
        previousInteractionId = previous.responseOutput;
      }

      const params = await this.interactionOmni({
        msgs,
        apiKey,
        keyId,
        model,
        max_tokens,
        systemPrompt,
        videoGenFields,
        videoCounts,
        imageCounts: imgCounts,
        audioCounts,
        docCounts,
        previous_interaction_id: previousInteractionId
      });
```

`interactionOmni` already passes `previous_interaction_id` through. The one expression left to
change in it is which messages it formats:

```ts
// gemini/interactions.ts, interactionOmni
    const { input } = await this.formatInteractionsHistory(
      // a stored parent already holds the earlier turns: with it, only this
      // turn goes out. Without one, the whole conversation, as for chat
      previous_interaction_id ? msgs.slice(-1) : msgs,
      keyFingerprint,
      systemPrompt,
      keyId ?? undefined,
      apiKey
    );
```

Given one message, `formatInteractionsHistory` finds no earlier Gemini turn, treats it as fresh
context, and returns a single `user_input` step. The October probe is the reason history is left
out: with a parent id, Google feeds the stored chain back in itself.

This is what makes extension possible: a follow-up sent right after a clip is chained to it, and
omni works out from the prompt whether to extend it, edit it, or make something new.

A failed attempt in between counts as a gap: it leaves a user message and no clip. And when the
extend lane arrives, a request that names an older clip as its source can use that clip's turn
directly.

Three things to know:

- **The image entry is already removed** from `response_format` (2026-12-18, at your request). The
  video and text entries are as they were.
- **`duration` still falls back to `"10"`** when unset. Your October note says to leave the key out.
- **If Google no longer holds the parent,** the request fails and the client gets an error frame.
  There is no fall back to sending history in this cut.

### 3.4 The PROCESSING frame

Omni sends nothing while it renders. One frame goes out before the call, and the client animates
from there. No heartbeats.

```ts
      const processingFrame = {
        type: "ai_chat_chunk",
        conversationId,
        userId,
        userMsgId,
        title,
        provider,
        model,
        systemPrompt,
        temperature,
        topP,
        isThinking: false,
        done: false,
        imgGenEnabled: false,
        videoGenEnabled: true,
        videoGenFields: { stage: "PROCESSING", progress: 0 }
      } as const satisfies EventTypeMap["ai_chat_chunk"];
      ws.send(JSON.stringify(processingFrame));
      void this.redis.publishTypedEvent(
        streamChannel,
        "ai_chat_chunk",
        processingFrame
      );

      const stream = await gemini.interactions.create(params);
```

### 3.5 The stream loop

Omni's order on the wire (probed 2026-10-19): a `thought` step with about three summaries, then one
`video` delta holding the whole file, then `interaction.completed`.

How omni's events map onto the Grok file:

| Omni event | Grok analogue | What happens |
|---|---|---|
| `step.start`, type `thought` | `reasoning_summary_part.added` | open a THINKING block, clock starts |
| `step.delta`, `thought_summary` | `summary_text.delta` and `part.done` in one | a summary arrives whole: add it, close the block with the clock that produced it, open an empty one for the next |
| `step.delta`, `thought_signature` | none | nothing. The empty block keeps its clock |
| `step.stop` | `part.done` | close a block that has content. An empty one is discarded with its clock |
| `step.delta`, `text` | `output_text.delta` | close what is open, open TEXT, add |
| `step.delta`, `video` | `output_item.added`, not reasoning | close what is open, then keep the bytes |
| `interaction.completed` | `response.completed` | close what is open |

```ts
      for await (const event of stream) {
        let text: string | undefined = undefined;
        let thinkingText: string | undefined = undefined;
        // a block that closed during this event; its frame carries the final
        // duration at its ordinal in place of the open block
        let closedBlock: ChatChunkAndResBlock | undefined = undefined;

        switch (event.event_type) {
          case "interaction.created": {
            if (event.interaction.id) {
              interactionId = event.interaction.id;
            }
            break;
          }
          case "step.start": {
            if (event.step.type === "thought") {
              activeBlock = {
                type: "THINKING",
                content: "",
                startedAt: performance.now()
              };
            }
            break;
          }
          case "step.delta": {
            const delta = event.delta;
            if (event.metadata?.total_usage?.total_tokens) {
              usage = event.metadata.total_usage.total_tokens;
            }
            if (delta.type === "thought_summary") {
              const content = delta.content;
              if (content?.type === "text" && content.text) {
                if (activeBlock?.type !== "THINKING") {
                  // a summary with no thought step.start before it
                  if (activeBlock && activeBlock.content.length > 0) {
                    const closed = {
                      content: activeBlock.content,
                      conversationId,
                      durationMs: Math.max(
                        0,
                        performance.now() - activeBlock.startedAt
                      ),
                      ordinal: trackedBlocks.length,
                      type: activeBlock.type
                    } satisfies ChatChunkAndResBlock;
                    trackedBlocks.push(closed);
                  }
                  activeBlock = {
                    type: "THINKING",
                    content: "",
                    startedAt: performance.now()
                  };
                }
                activeBlock.content += content.text;
                // the summary is whole: the block closes on arrival, with the
                // clock that has run since the previous boundary
                const closed = {
                  content: activeBlock.content,
                  conversationId,
                  durationMs: Math.max(
                    0,
                    performance.now() - activeBlock.startedAt
                  ),
                  ordinal: trackedBlocks.length,
                  type: "THINKING"
                } satisfies ChatChunkAndResBlock;
                trackedBlocks.push(closed);
                thinkingDurationMs += closed.durationMs;
                thinkingDisplayAgg += content.text;
                closedBlock = closed;
                thinkingText = content.text;
                // the next summary's clock starts now. If none comes,
                // step.stop discards this empty block
                activeBlock = {
                  type: "THINKING",
                  content: "",
                  startedAt: performance.now()
                };
              }
            } else if (delta.type === "text") {
              if (activeBlock?.type !== "TEXT") {
                if (activeBlock && activeBlock.content.length > 0) {
                  const closed = {
                    content: activeBlock.content,
                    conversationId,
                    durationMs: Math.max(
                      0,
                      performance.now() - activeBlock.startedAt
                    ),
                    ordinal: trackedBlocks.length,
                    type: activeBlock.type
                  } satisfies ChatChunkAndResBlock;
                  trackedBlocks.push(closed);
                  if (closed.type === "THINKING") {
                    thinkingDurationMs += closed.durationMs;
                    closedBlock = closed;
                  }
                }
                activeBlock = {
                  type: "TEXT",
                  content: "",
                  startedAt: performance.now()
                };
              }
              activeBlock.content += delta.text;
              modelText += delta.text;
              text = delta.text;
            } else if (delta.type === "video") {
              // the clip ends whatever was open; text before it keeps its clock
              if (activeBlock && activeBlock.content.length > 0) {
                const closed = {
                  content: activeBlock.content,
                  conversationId,
                  durationMs: Math.max(
                    0,
                    performance.now() - activeBlock.startedAt
                  ),
                  ordinal: trackedBlocks.length,
                  type: activeBlock.type
                } satisfies ChatChunkAndResBlock;
                trackedBlocks.push(closed);
                if (closed.type === "THINKING") {
                  thinkingDurationMs += closed.durationMs;
                  closedBlock = closed;
                }
              }
              activeBlock = undefined;
              if (delta.data) {
                // one delta is the whole file; kept as a fragment list so a
                // second delta would still be handled
                videoFragments.push(delta.data);
                if (delta.mime_type) {
                  videoMime = delta.mime_type;
                }
              } else if (delta.uri) {
                videoUri = delta.uri;
                videoMime = delta.mime_type ?? videoMime;
              }
            }
            // thought_signature: no arm
            break;
          }
          case "step.stop": {
            if (activeBlock && activeBlock.content.length > 0) {
              const closed = {
                content: activeBlock.content,
                conversationId,
                durationMs: Math.max(
                  0,
                  performance.now() - activeBlock.startedAt
                ),
                ordinal: trackedBlocks.length,
                type: activeBlock.type
              } satisfies ChatChunkAndResBlock;
              trackedBlocks.push(closed);
              if (closed.type === "THINKING") {
                thinkingDurationMs += closed.durationMs;
                closedBlock = closed;
              }
            }
            // an empty block is discarded with its clock
            activeBlock = undefined;
            break;
          }
          case "interaction.completed": {
            if (event.interaction.id) {
              interactionId = event.interaction.id;
            }
            if (event.interaction.usage?.total_tokens) {
              usage = event.interaction.usage.total_tokens;
            }
            if (event.interaction.model) {
              actualModel = event.interaction.model;
            }
            if (activeBlock && activeBlock.content.length > 0) {
              const closed = {
                content: activeBlock.content,
                conversationId,
                durationMs: Math.max(
                  0,
                  performance.now() - activeBlock.startedAt
                ),
                ordinal: trackedBlocks.length,
                type: activeBlock.type
              } satisfies ChatChunkAndResBlock;
              trackedBlocks.push(closed);
              if (closed.type === "THINKING") {
                thinkingDurationMs += closed.durationMs;
                closedBlock = closed;
              }
            }
            activeBlock = undefined;
            break;
          }
          case "error": {
            throw new Error(
              event.error?.message ?? "gemini omni video stream error"
            );
          }
          default: {
            break;
          }
        }

        // frames, as in the Grok file 773-844: the open block rides live; a
        // block that closed this event goes out once, in its place
        const activeBlockDuration = activeBlock
          ? Math.max(0, performance.now() - activeBlock.startedAt)
          : 0;
        const activeFrameBlock = activeBlock
          ? {
              type: activeBlock.type,
              content: activeBlock.content,
              ordinal: trackedBlocks.length,
              conversationId,
              durationMs: activeBlockDuration
            }
          : undefined;
        const thinkingDuration =
          thinkingDurationMs +
          (activeBlock?.type === "THINKING" ? activeBlockDuration : 0);

        if (thinkingText || closedBlock) {
          // no videoGenFields here: a chunk carries one block
          const thinkingFrame = {
            type: "ai_chat_chunk",
            conversationId,
            userId,
            userMsgId,
            title,
            provider,
            model,
            systemPrompt,
            temperature,
            topP,
            isThinking: true,
            thinkingText,
            thinkingDuration:
              thinkingDuration > 0 ? thinkingDuration : undefined,
            messageBlocks: closedBlock ?? activeFrameBlock,
            imgGenEnabled: false,
            videoGenEnabled: true,
            done: false
          } as const satisfies EventTypeMap["ai_chat_chunk"];
          ws.send(JSON.stringify(thinkingFrame));
          void this.redis.publishTypedEvent(
            streamChannel,
            "ai_chat_chunk",
            thinkingFrame
          );
        }

        if (text) {
          const textFrame = {
            type: "ai_chat_chunk",
            conversationId,
            userId,
            userMsgId,
            title,
            provider,
            model,
            systemPrompt,
            temperature,
            topP,
            isThinking: false,
            chunk: text,
            thinkingDuration:
              thinkingDurationMs > 0 ? thinkingDurationMs : undefined,
            messageBlocks: activeFrameBlock,
            imgGenEnabled: false,
            videoGenEnabled: true,
            done: false
          } as const satisfies EventTypeMap["ai_chat_chunk"];
          ws.send(JSON.stringify(textFrame));
          void this.redis.publishTypedEvent(
            streamChannel,
            "ai_chat_chunk",
            textFrame
          );
        }
      }
```

### 3.6 Bytes and clip facts

From the parked file, unchanged.

```ts
      if (!interactionId) {
        throw new Error("omni returned no interaction id (store: true)");
      }
      // ours, minted as xai/responses-api-linear.ts mints its series: one
      // cuid2 for the clip (ordinal 0) and its poster (ordinal 1)
      const seriesId = (await this.cuid2)();

      let videoBuffer: Buffer;
      if (videoFragments.length > 0) {
        videoBuffer = Buffer.concat(
          videoFragments.map(f => Buffer.from(f, "base64"))
        );
      } else if (videoUri) {
        const res = await fetch(videoUri, {
          headers: { "x-goog-api-key": apiKey ?? this.apiKey }
        });
        videoBuffer = Buffer.from(await res.arrayBuffer());
      } else {
        throw new Error("omni returned no video");
      }
      const generationDuration = performance.now() - tInitial;

      const analysis = await this.prisma.extractor.analyzeVideoBuffer(
        videoBuffer,
        { peakCount: WAVEFORM_PEAK_COUNT }
      );
      const { specs } = analysis;
      const mime = videoMime ?? specs.mime;
      const ext = specs.ext;
      const filename = `${seriesId}-0.${ext}`;
```

### 3.7 The poster

New. It replaces the Files API upload and the nano-banana call. It runs before either S3 upload, so
a clip with no usable poster leaves nothing behind in the bucket.

```ts
      // one keyframe of the clip, decoded locally (videodown 0.4.0)
      const posterShot =
        await this.prisma.extractor.videoDown.posterAsync(videoBuffer);
      if (!posterShot) {
        throw new Error(
          `no poster: the clip's codec (${specs.videoCodec ?? "unknown"}) is not H.264 or HEVC`
        );
      }
      const posterBuffer = Buffer.from(posterShot.data);
      const posterRead = await this.prisma.extractor.specsRaw(posterShot.data);
      if (!posterRead.ok || posterRead.specs.facts.type !== "image") {
        throw new Error("the poster bytes did not read as an image");
      }
      const posterFacts = posterRead.specs.facts.image;
      // the second item of the clip's series
      const posterFilename = `${seriesId}-1.${posterFacts.detail.type}`;
```

`specsRaw` is the same call the Grok image lane makes on its bytes
(`xai/responses-api-linear.ts:365`), and its `facts.image` is the `ImageFacts` shape
`posterPostUploadObj` takes.

### 3.8 Two uploads, two envelopes

```ts
      uploadtInitial = performance.now();
      const rt = await this.s3.uploadGenerated(videoBuffer, this.prisma.isProd, {
        contentType: mime,
        filename,
        userId,
        size: videoBuffer.byteLength,
        conversationId,
        origin: "GENERATED"
      });
      uploadtDelta = performance.now() - uploadtInitial;

      const posterUploadtInitial = performance.now();
      const posterRt = await this.s3.uploadGenerated(
        posterBuffer,
        this.prisma.isProd,
        {
          contentType: posterShot.mime,
          filename: posterFilename,
          userId,
          size: posterBuffer.byteLength,
          conversationId,
          origin: "GENERATED"
        }
      );
      const posterUploadtDelta = performance.now() - posterUploadtInitial;

      const poster = this.prisma.posterPostUploadObj({
        specs: posterFacts,
        s3RTHelper: posterRt,
        conversationId,
        userId,
        jobId,
        seriesId,
        requestMessageId,
        generationGroupId: interactionId,
        filename: posterFilename,
        mime: posterShot.mime,
        size: posterBuffer.byteLength,
        source: "FRAME",
        timestampMs: posterShot.timeSec * 1000,
        // a frame of the clip: no model made it
        generatingModel: null,
        generatingProvider: null,
        facilitatingModel: null,
        uploadDuration: posterUploadtDelta
      });

      const video = this.prisma.videoPostUploadObj({
        analysis,
        s3RTHelper: rt,
        conversationId,
        userId,
        jobId,
        seriesId,
        requestMessageId,
        generationGroupId: interactionId,
        filename,
        ext,
        mime,
        size: videoBuffer.byteLength,
        content: modelText.length > 0 ? modelText : null,
        generatingModel: actualModel ?? model,
        facilitatingModel: model,
        provider: "GEMINI",
        poster: {
          cdnUrl: posterRt.cdnUrl,
          width: posterShot.width,
          height: posterShot.height
        },
        uploadDuration: uploadtDelta
      });
```

How the two rows are named. The series id is a cuid2, minted the way the Grok linear lane mints
its own, and the filename is the `:seriesId-:ordinal` form that lane uses
(`xai/responses-api-linear.ts:373`):

| Row | Filename | `seriesId` | `ordinal` | `generationGroupId` |
|---|---|---|---|---|
| the clip | `<cuid2>-0.mp4` | the cuid2 | 0 | the interaction id |
| its poster | `<cuid2>-1.jpg` | the same cuid2 | 1 | the interaction id |

The database has a unique index on the pair (`Attachment_seriesId_ordinal_key`), so two rows in one
series cannot both be 0. Both builders write `ordinal: 0` today. The one-line change is in the
poster builder:

```ts
// prisma/dto.ts, posterPostUploadObj
      allBlocksDeletedAt: null,
      ordinal: 1, // was 0. The clip is 0 in the same series
      assetType: "IMAGE",
```

### 3.9 PERSISTING frame, save, response frame

```ts
      const videoGenFieldsOut = {
        outputMime: mime,
        generationDuration,
        playbackDuration: video.video.duration,
        uploadDuration: uploadtDelta,
        size: videoBuffer.byteLength,
        stage: "PERSISTING",
        progress: 100,
        video,
        poster
      } as const satisfies AIChatResponseVideoGenFields;

      const persistingFrame = {
        type: "ai_chat_chunk",
        conversationId,
        userId,
        userMsgId,
        title,
        provider,
        model,
        systemPrompt,
        temperature,
        topP,
        isThinking: false,
        done: false,
        imgGenEnabled: false,
        videoGenEnabled: true,
        videoGenFields: videoGenFieldsOut
      } as const satisfies EventTypeMap["ai_chat_chunk"];
      ws.send(JSON.stringify(persistingFrame));
      void this.redis.publishTypedEvent(
        streamChannel,
        "ai_chat_chunk",
        persistingFrame
      );

      // there is no video block type: the clip is the attachment and the job
      // row. The turn's blocks are the THINKING blocks, then TEXT. When omni
      // sent no text (it never has), the prompt takes the TEXT slot
      if (modelText.length === 0) {
        trackedBlocks.push({
          type: "TEXT",
          content: prompt,
          ordinal: trackedBlocks.length,
          conversationId,
          durationMs: 0
        });
      }

      const d = await this.prisma.handleAiChatResponse({
        chunk: modelText.length > 0 ? modelText : prompt,
        conversationId,
        done: true,
        jobId,
        requestMessageId,
        usage,
        // Message.responseOutput: the stored interaction id, which a later
        // edit or extend reads as previous_interaction_id
        responseOutput: interactionId,
        videoGenEnabled: true,
        videoGenFields: videoGenFieldsOut,
        title,
        provider,
        userId,
        systemPrompt,
        temperature,
        userMsgId,
        topP,
        model,
        imgGenEnabled: false,
        messageBlocks: trackedBlocks,
        thinkingDuration:
          thinkingDurationMs > 0 ? thinkingDurationMs : undefined,
        thinkingText:
          thinkingDisplayAgg.length > 0 ? thinkingDisplayAgg : undefined
      });

      const responseFrame = {
        type: "ai_chat_response",
        conversationId,
        userId,
        userMsgId,
        aiMsgId: d.aiMsgId,
        convo: d.convo,
        usage,
        title,
        provider,
        model,
        systemPrompt,
        temperature,
        topP,
        chunk: modelText.length > 0 ? modelText : prompt,
        messageBlocks: trackedBlocks,
        thinkingDuration:
          thinkingDurationMs > 0 ? thinkingDurationMs : undefined,
        thinkingText:
          thinkingDisplayAgg.length > 0 ? thinkingDisplayAgg : undefined,
        imgGenEnabled: false,
        videoGenEnabled: true,
        videoGenFields: { ...videoGenFieldsOut, stage: "COMPLETED" },
        done: true
      } satisfies EventTypeMap["ai_chat_response"];
      ws.send(JSON.stringify(responseFrame));
      void this.redis.publishTypedEvent(
        streamChannel,
        "ai_chat_response",
        responseFrame
      );
      void this.redis.del(`stream:state:${conversationId}`);
```

One difference from the parked file: the response frame says `stage: "COMPLETED"`. The parked file
repeated `PERSISTING` there. The save still receives the `PERSISTING` envelope.

### 3.10 The catch

From the parked file, unchanged: one error frame, then the job is marked `FAILED` so it does not sit
at `QUEUED`.

```ts
    } catch (err) {
      const message = this.prisma.safeErrMsg(err);
      const errorFrame = {
        type: "ai_chat_error",
        provider,
        conversationId,
        model,
        systemPrompt,
        temperature,
        userMsgId,
        topP,
        title,
        userId,
        aiMsgId: undefined,
        imgGenEnabled: false,
        videoGenEnabled: true,
        done: true,
        message
      } as const satisfies EventTypeMap["ai_chat_error"];
      ws.send(JSON.stringify(errorFrame));
      void this.redis.publishTypedEvent(
        streamChannel,
        "ai_chat_error",
        errorFrame
      );

      if (jobId) {
        try {
          await this.prisma.videoGenJobFailed(jobId, message);
        } catch (jobErr) {
          this.logger.warn(
            { jobId, err: this.prisma.safeErrMsg(jobErr) },
            "gemini omni video job FAILED stamp did not land"
          );
        }
      }
    }
  }
}
```

## 4. The save

`handleAiChatResponse` gets a video arm beside the audio arm at `prisma/chat-response.ts:250`. It
is provider-neutral: Grok will hand it the same envelope later.

### 4.1 The two rows, built before the transaction

Four ids are minted up front, so each row can name the others without a second write.

```ts
    // one clip and its poster. The poster row exists first so the clip's
    // output and its Video row can point at it
    const v = data.videoGenFields?.video;
    const p = data.videoGenFields?.poster;
    let mapPoster: AttachmentUncheckedCreateWithoutMessageInput | undefined;
    let mapVideo: AttachmentUncheckedCreateWithoutMessageInput | undefined;
    // read again inside the transaction, to tie the poster to its message
    let posterAttachmentId: string | undefined = undefined;
    if (v?.attBlock && v.video && v.videoGenOutput && p) {
      posterAttachmentId = createId();
      const posterRowId = createId();
      const videoAttachmentId = createId();
      const videoRowId = createId();
      mapPoster = {
        id: posterAttachmentId,
        userId,
        conversationId: p.conversationId ?? data.conversationId,
        assetType: "IMAGE",
        origin: "GENERATED",
        compatStatus: "ALIASED",
        seriesId: p.seriesId,
        ordinal: p.ordinal,
        status: "READY",
        uploadMethod: "GENERATED",
        generationGroupId: p.generationGroupId,
        attBlocks: {
          create: {
            ...p.attBlock,
            image: {
              create: { ...p.image, attachmentId: posterAttachmentId }
            }
          }
        },
        // videoId: the plain copy you keep on Poster, filled from the
        // pre-minted Video row id
        poster: {
          create: { ...p.poster, id: posterRowId, videoId: videoRowId }
        }
      } satisfies AttachmentUncheckedCreateWithoutMessageInput;
      mapVideo = {
        id: videoAttachmentId,
        userId,
        conversationId: v.conversationId ?? data.conversationId,
        assetType: "VIDEO",
        origin: "GENERATED",
        compatStatus: "ALIASED",
        seriesId: v.seriesId,
        ordinal: v.ordinal,
        status: "READY",
        uploadMethod: "GENERATED",
        generationGroupId: v.generationGroupId,
        attBlocks: {
          create: {
            ...v.attBlock,
            video: {
              create: {
                ...v.video,
                id: videoRowId,
                attachmentId: videoAttachmentId,
                posterId: posterRowId
              }
            }
          }
        },
        videoGenOutput: {
          create: { ...v.videoGenOutput, posterId: posterRowId }
        }
      } satisfies AttachmentUncheckedCreateWithoutMessageInput;
    } else {
      mapPoster = undefined;
      mapVideo = undefined;
    }
```

### 4.2 Inside the transaction

The poster attachment is created on its own, first. The clip rides the message create, as audio
does.

```ts
    const transaction = await this.prismaClient.$transaction(async t => {
      // the poster first: VideoGenOutput.posterId and Video.posterId need it
      if (mapPoster) {
        await t.attachment.create({ data: mapPoster });
      }
      const persist = await t.conversation.update({
        // include unchanged
        where: { id: data.conversationId },
        data: {
          messages: {
            create: {
              messageType:
                data?.imgGenEnabled === true
                  ? "IMAGE_GEN"
                  : data?.audioGenEnabled === true
                    ? "AUDIO_GEN"
                    : data?.videoGenEnabled === true
                      ? "VIDEO_GEN"
                      : "TEXT",
              attachments: mapImgs
                ? { create: mapImgs }
                : mapAudio
                  ? { create: [mapAudio] }
                  : mapVideo
                    ? { create: [mapVideo] }
                    : inline
                      ? { create: inline.creates }
                      : undefined,
              // the rest unchanged
```

Why the poster is not in the message's nested attachment list: it has to exist before the clip's
rows can point at it, and the message does not exist yet at that point. So it is created first with
a `conversationId`, and tied to the message once the message exists (4.3).

A side effect worth knowing: the read side hides a generated image that has no output row
(`attWhere`, `prisma/utils.ts:758`), but this transaction's own read does not apply that filter.
Because the poster is tied after that read, the live response lists one attachment, the clip, which
is what a reload shows too.

### 4.3 The poster's message, and the job

After the message exists, in the same transaction, beside the audio and image job updates.

```ts
      if (
        data.videoGenEnabled === true &&
        typeof data.videoGenFields !== "undefined"
      ) {
        // the poster was created before the message existed: tie it now
        if (posterAttachmentId) {
          await t.attachment.update({
            where: { id: posterAttachmentId },
            data: { messageId: msg.id }
          });
        }
        if (jobId) {
          await t.videoGenJob.update({
            where: { id: jobId },
            data: {
              stage: "COMPLETED",
              progress: 100,
              actualModel: v?.videoGenOutput?.generatingModel,
              actualAspectRatio: v?.video?.aspectRatio,
              actualResolution: v?.video?.resolution,
              playbackDurationMs: data.videoGenFields.playbackDuration,
              generationDurationMs: data.videoGenFields.generationDuration,
              uploadDurationMs: data.videoGenFields.uploadDuration,
              usage: data.usage,
              providerJobId: v?.generationGroupId
            }
          });
        }
        // then the same mapping and return shape as the audio branch
      }
```

`actualMode` stays null in this cut. The wire has no field for it, and omni does not report one.

## 5. Order of work, and how each step is checked

1. **`posterPostUploadObj` ordinal.** One line. Type check.
2. **The save arm.** Type check and lint. It cannot run yet, since nothing calls it with a video.
3. **The lane file, the `interactions-sse.ts` header, the route, and the one expression in
   `interactionOmni`.** Type check and lint.
4. **One real clip on dev, on your word.** The web has no toggle, so a throwaway script outside the
   repo connects the way the CLI does and sends one `ai_chat_request` with `videoGenEnabled: true`
   and `videoGenFields: { intent: "text_to_video", setIntent: false, resolution: "720p",
   durationSeconds: 3 }`. This costs one omni clip. I do not have a dollar figure for it.

What that one run proves, and what I would read afterwards:

- the request save, which has never executed (0 job rows on dev)
- the frames in order: PROCESSING, thinking, PERSISTING, response
- on dev: one `VideoGenJob` at `COMPLETED`, one `VideoGenOutput`, one `Poster`, one `Video`, two
  attachments that both carry the message's id, the interaction id in `Message.responseOutput`, and
  the THINKING blocks with non-zero durations that sum to `thinkingDuration`
- both files on the CDN

What it will not show: anything on screen. The web client is the next piece.

## 6. Settled (Andrew, 2026-12-18)

1. **Wiring.** A dedicated class by inheritance, `interactions-video.ts`, between `interactions.ts`
   and `interactions-sse.ts`, routed by model in `gemini/index.ts` (section 2).
2. **The poster attachment receives a `messageId`** (4.2, 4.3).
3. **One series, counted from 0.** The `seriesId` is a cuid2, as in `xai/responses-api-linear.ts`.
   The clip is ordinal 0 and its poster is ordinal 1 (3.8).
4. **The image entry in `interactionOmni`'s `response_format` is removed.** Done.
5. **Omni chains on the previous response id, for turns in succession only.** The turn right before
   the request is an omni clip: its id from `Message.responseOutput`, and only the current turn.
   Otherwise the whole conversation (3.3).

6. **No gate on the kind of request.** Omni infers the task from its inputs and the prompt. Files
   attached to the request reach it through the history formatter (3.2).
