# `GeminiVideoGenService` — the omni lane, linear (2026-10-18)

Companion to `implementation.md` §4.3 / §4.5. Code pattern = `xai/responses-api-linear.ts`; method workup = the
linear parts of `gemini/interactions-sse.ts` (the SSE switch, the client, the upload, the sub-fields envelope). What
is **not** carried over from the SSE file: the closure helpers (`finalizeActiveBlock`, `ensureActiveBlock`,
`emitTextChunk`, `collectInlineImage`), the tool-round loop, `formatInteractionsHistory`, the tool roster. One long
method, state as `let`s at the top, every frame a named `const`, `ws.send` + `redis.publishTypedEvent` inline.

---

## 1. Where it sits

Above the SSE service so it inherits `redis`, `s3`, `getClient`, `isOmniFam`, `generateId`, `localToolBroker`
(unused) — the same place `GrokResponsesApiLinearService` sits above `GrokImgGenService`.

```ts
// gemini/video-gen.ts
export class GeminiVideoGenService extends GeminiInteractionsSseService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    store: UserStoreVectorService,
    redis: EnhancedRedisPubSub,
    s3: S3Storage,
    memoryService: ConversationMemoryVectorService,
    apiKey: string,
    localToolBroker: LocalToolBroker
  ) {
    super(logger, prisma, store, redis, s3, memoryService, apiKey, localToolBroker);
  }

  protected async handleGeminiVideoGenRequest({ /* §2 */ }: ProviderGeminiChatRequestEntity) { /* §3–§10 */ }
}

// gemini/index.ts — one re-parent, one branch
export class GeminiService extends GeminiVideoGenService {
  public async routeGemini({ model, ...rest }: ProviderGeminiChatRequestEntity) {
    const m = model as GeminiModelIdUnion;
    if (rest.videoGenEnabled === true && this.isOmniFam(m)) {
      return this.handleGeminiVideoGenRequest({ model: m, ...rest });
    }
    return this.handleGeminiInteractionsRequest({ model: m, ...rest });
  }
}
```

~~The `_interactionOmni` scaffold in `interactions.ts` goes~~ — **reversed 2026-10-18 (§15):** `interactionOmni`
stays in `interactions.ts` beside the other interaction workups and builds the params object; the lane calls it.
`interactions-sse.ts` untouched. Composition root unchanged (`GeminiService` keeps its eight constructor args).

---

## 2. Inputs

Everything arrives on the entity; the resolver already threads `videoGenEnabled`, `videoGenFields`, `videoCounts`,
`audioCounts`, `jobId`, `requestMessageId`.

```ts
protected async handleGeminiVideoGenRequest({
  chunks, thinkingChunks,            // untouched arrays the resolver owns (saveStreamState parity)
  conversationId, userMsgId, streamChannel, userId, ws,
  keyId, apiKey,
  model: m = "gemini-omni-1.1-flash" satisfies GeminiModelIdUnion,
  systemPrompt, temperature, topP, title,   // ride the frames; NONE reach the omni body
  videoGenFields, videoCounts, audioCounts,
  jobId, requestMessageId
}: ProviderGeminiChatRequestEntity) {
  const provider = "gemini" as const;
  const model = m as GeminiModelIdUnion;
  if (!jobId || !videoGenFields) {
    throw new Error(`video turn without a job or fields: ${conversationId}`); // caught below → ai_chat_error
  }
```

`videoGenFields.intent` and `.setIntent` are required on the wire (the operation toggle), so routing never guesses.

---

## 3. State, once, at the top

```ts
  const tInitial = performance.now();           // generationDuration clock (dispatch → bytes in hand)
  let uploadtInitial = 0, uploadtDelta = 0;      // uploadDuration clock
  let usage = 0;
  let interactionId: string | undefined = undefined;   // store:true → real id → generationGroupId / providerJobId / responseOutput
  let actualModel: string | undefined = undefined;     // echoed on interaction.completed (alias → concrete)
  let modelText = "";                            // omni's text delta, if any → VideoGenOutput.content + the TEXT block
  const videoFragments = Array.of<string>();     // base64 pieces; Buffer.concat AFTER the stream, never string-concat
  let videoMime: string | undefined = undefined;
  let videoUri: string | undefined = undefined;  // delivery: "uri" fallback (Files API download url)
  const gemini = this.getClient(apiKey);
```

---

## 4. Validators from the package, not re-derived

Same calls the request workup made; the body and the job row agree by construction.

```ts
  const videoGen = this.prisma.videoGen;
  const { isEdit, isExtension, isR2V, isI2V } = videoGen.videoGenJobHelper(provider, model, videoGenFields);
  const aspectRatio = videoGen.handleAspectRatio(model, videoGenFields.aspectRatio) ?? "16:9";   // the LABEL (body)
  const resolution = videoGen.resolutionValidation(provider, model, videoGenFields);            // tier string
  const durationSeconds = videoGen.durationValidation(provider, model, videoGenFields);          // number | undefined
  // omni takes "3".."10" as a string if/when duration is sent (placement unprobed — §11)
```

---

## 5. Resolve the attachments — one read, ids → urls, inline

> **Superseded (§15.1):** rows come from `msgs` (the DB return) and file uris from `ensureAssetUploaded`; no
> `attachmentsByIds`, no urls. The ≤ 10 s extension gate and the parent-id derivation survive, moved to §15.3.

```ts
  const attachmentIds = [
    videoGenFields.sourceVideoAttachmentId,
    videoGenFields.sourceImageAttachmentId,
    videoGenFields.firstFrameAttachmentId,
    videoGenFields.lastFrameAttachmentId,
    ...(videoGenFields.imageRefs ?? []),
    ...(videoGenFields.videoRefs ?? [])
  ].filter((id): id is string => typeof id === "string");

  const rows = attachmentIds.length > 0
    ? await this.prisma.attachmentsByIds(userId, attachmentIds)   // findMany({ where: { id: { in }, userId }, include: { video: true, message: { select: { responseOutput: true } } } })
    : [];
  const byId = new Map(rows.map(r => [r.id, r] as const));
  // compat is for models: the provider gets the converted object when one exists
  const urlOf = (id: string) => { const r = byId.get(id); return r?.compatCdnUrl ?? r?.cdnUrl ?? undefined; };
```

(`urlOf` is a one-line lookup, not a closure over mutable state — the same category as `Math.max`. Everything with
state stays inline.) The source clip's gate uses the metadata the upload lane / the generated lane already wrote:

> **Struck 2026-10-19 (§16.3):** no source-length gate. Extension output is cumulative — the probe chain ran 10 → 20 → 30 s —
> so a 20 s clip is a valid source, and the only row-dependent check in the resolver is gone. The parent-id line stands (§15.3).

```ts
  if ((isEdit || isExtension) && videoGenFields.sourceVideoAttachmentId) {
    const src = byId.get(videoGenFields.sourceVideoAttachmentId);
    const srcMs = src?.video?.duration ?? 0;
    if (isExtension && srcMs > 10_000) {
      throw new Error(`omni extension source must be ≤ 10 s, got ${srcMs} ms`);
    }
    previousInteractionId = src?.message?.responseOutput ?? undefined;   // the stored turn that made the clip
  }
```

---

## 6. Content items + the preamble

> **Superseded (§15.2):** no base64, no `fetch`, no manual `files.upload` / poll. Every media item is
> `{ type, uri: fileUri, mime_type }` from `ensureAssetUploaded`. The tag strings and the preamble shape stand.

Images ride inline (fetch → base64, the `ImageContentBase64` arm); videos must be `uri`, so the source clip and the
video references go through the Files API first (the existing `fetchRemoteToTmp("GEMINI", att)` → `files.upload` →
poll → `cleanupTmpPostupload` flow from the test workup, inlined).

```ts
  const input = Array.of<Interactions.Content>();
  const sources = Array.of<string>();      // "<FIRST_FRAME>@Image1"
  const references = Array.of<string>();   // "<IMAGE_REF_0>@Image3", "<VIDEO_REF_0>@Video1"
  let imageN = 0, videoN = 0, refN = 0;

  if (videoGenFields.firstFrameAttachmentId ?? videoGenFields.sourceImageAttachmentId) {
    const url = urlOf(videoGenFields.firstFrameAttachmentId ?? videoGenFields.sourceImageAttachmentId ?? "");
    if (url) {
      const res = await fetch(url);
      input.push({ type: "image", data: Buffer.from(await res.arrayBuffer()).toString("base64"), mime_type: "image/png" });
      imageN += 1;
      sources.push(`<FIRST_FRAME>@Image${imageN}`);
    }
  }
  // lastFrame → "<LAST_FRAME>@ImageN" (only valid with a first frame); imageRefs → "<IMAGE_REF_k>@ImageN"
  for (const id of videoGenFields.videoRefs ?? []) {
    const url = urlOf(id); if (!url) continue;
    const tmp = await this.prisma.fetchRemoteToTmp("GEMINI", byId.get(id)!);          // ← row, not id; see §5
    const uploaded = await gemini.files.upload({ file: tmp.absTmpPath, config: { mimeType: tmp.mime, displayName: tmp.safeFilename } });
    let file = uploaded;
    while (file.state === "PROCESSING") { await new Promise(r => setTimeout(r, 2000)); file = await gemini.files.get({ name: file.name ?? "" }); }
    this.prisma.cleanupTmpPostupload("GEMINI", tmp.absTmpPath, tmp.tmpUniquename);
    input.push({ type: "video", uri: file.uri ?? "", mime_type: "video/mp4" });
    videoN += 1; references.push(`<VIDEO_REF_${refN}>@Video${videoN}`); refN += 1;
  }

  const preamble = [
    sources.length > 0 ? `[# Sources ${sources.join(" ")}]` : "",
    references.length > 0 ? `[# References ${references.join(" ")}]` : ""
  ].filter(s => s.length > 0).join(" ");
  input.push({ type: "text", text: preamble.length > 0 ? `${preamble} ${prompt}` : prompt });
```

The user's prompt is the last message's content (`msgs.at(-1)`), not the formatted history: a video generation is not
a conversation turn the model can use, and `previous_interaction_id` is the only continuity that matters.

---

## 7. The request — `satisfies`, no `system_instruction`, no tools, no sampling knobs

> **Superseded (§15):** the params object is `interactionOmni`'s return value. The shape below is the reference the
> WIP body is checked against (§15.4).

Shape from the probe body (`request-text-to-video-16x9-1080p.json`) plus the docs' `delivery`, with `store: true`:

```ts
  const params = {
    model,
    store: true,                                   // the single exception to store:false — previous_interaction_id needs it
    input,
    response_format: [
      { type: "video", aspect_ratio: aspectRatio, resolution, delivery: "inline" },
      { type: "text" }
    ],
    ...(videoGenFields.setIntent ? { generation_config: { video_config: { task: videoGenFields.intent } } } : {}),
    ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
    stream: true
  } satisfies Interactions.CreateModelInteractionParamsStreaming;
```

`aspectRatio` here is the label from `handleAspectRatio`; the float the job row holds came from the same decision.

---

## 8. The first frame, then the stream

> **Add (§15.4 / §15.7):** an `image` delta arm beside `video` — the same-stream poster lands there, typed
> `InteractionsStepDeltaMap["image"]`, collected the way the video fragments are (`data` pieces or `uri`).
>
> **Probe-confirmed 2026-10-19 (§16.1):** the clip is ONE `video` delta carrying the whole file as base64 `data`, `store: true`
> included — no `uri` seen; the 4k run is a single 43 M-char `data:` line. A `thought` step (`thought_summary` ×3 +
> `thought_signature`) precedes `model_output`; the `text` entry produced no text delta in any run.

Omni sends nothing until the clip is done (63 s of silence on the probe), so one `PROCESSING` frame goes out before
the call and the client animates from `createdAt`.

```ts
  const processingFrame = {
    type: "ai_chat_chunk", conversationId, userId, userMsgId, title, provider, model, systemPrompt, temperature, topP,
    isThinking: false, done: false, imgGenEnabled: false, videoGenEnabled: true,
    videoGenFields: { stage: "PROCESSING", progress: 0 }
  } as const satisfies EventTypeMap["ai_chat_chunk"];
  ws.send(JSON.stringify(processingFrame));
  void this.redis.publishTypedEvent(streamChannel, "ai_chat_chunk", processingFrame);

  const stream = await gemini.interactions.create(params);

  for await (const event of stream) {
    switch (event.event_type) {
      case "interaction.created": {
        if (event.interaction.id) interactionId = event.interaction.id;
        break;
      }
      case "step.delta": {
        const delta = event.delta;
        if (event.metadata?.total_usage?.total_tokens) usage = event.metadata.total_usage.total_tokens;
        if (delta.type === "text") {
          modelText += delta.text;                      // no per-token frame: the clip is the payload
        } else if (delta.type === "video") {
          if (delta.data) { videoFragments.push(delta.data); if (delta.mime_type) videoMime = delta.mime_type; }
          else if (delta.uri) { videoUri = delta.uri; videoMime = delta.mime_type ?? videoMime; }
        }
        // thought_signature / thought_summary: ignored by name — nothing to show for a video turn
        // ^ wrong for thought_summary (§16.7): the summaries flush before the render — emit them as thinking chunks
        break;
      }
      case "interaction.completed": {
        if (event.interaction.id) interactionId = event.interaction.id;
        if (event.interaction.usage?.total_tokens) usage = event.interaction.usage.total_tokens;
        if (event.interaction.model) actualModel = event.interaction.model;
        break;
      }
      case "error": {
        throw new Error(event.error?.message ?? "gemini video stream error");
      }
      default: break;   // status_update, step.start, step.stop: nothing to do
    }
  }
```

Every other event in the SSE file's switch exists for tools, thoughts or images; none applies here.

---

## 9. Bytes, specs, upload

> **Stale below:** `seriesId` is a minted cuid2 — `(await this.cuid2)()` — never the job id. The clip and the poster
> share that exact filename (`${seriesId}.${ext}`), different timestamp and extension. Same correction applies to
> §10's `${jobId}-poster` and §11's `seriesId: jobId`.

```ts
  let videoBuffer: Buffer;
  if (videoFragments.length > 0) {
    videoBuffer = Buffer.concat(videoFragments.map(f => Buffer.from(f, "base64")));
  } else if (videoUri) {
    // delivery:"uri" fallback — poll files.get to ACTIVE, then download with the key (uri only guaranteed on this response)
    const res = await fetch(videoUri, { headers: { "x-goog-api-key": apiKey ?? this.apiKey } });
    videoBuffer = Buffer.from(await res.arrayBuffer());
  } else {
    throw new Error("omni returned no video");
  }
  const generationDuration = performance.now() - tInitial;

  const { specs, keyframes, waveform, waveformStatus, coverArt } =
    await this.prisma.extractor.analyzeVideoBuffer(videoBuffer, { peakCount: WAVEFORM_PEAK_COUNT });
  const mime = videoMime ?? specs.mime;
  const ext = specs.ext;
  const filename = `${jobId}.${ext}`;                 // seriesId = jobId; the url parser keys on the 24-char cuid

  uploadtInitial = performance.now();
  const rt = await this.s3.uploadGenerated(videoBuffer, this.prisma.isProd, {
    contentType: mime, filename, userId, size: videoBuffer.byteLength, conversationId, origin: "GENERATED"
  });
  uploadtDelta = performance.now() - uploadtInitial;
```

`analyzeVideoBuffer` is the extractor's new arm (§4.6 of implementation.md): `videodown.analyzeVideoAsync` with the
parse-only fallback the audio arm has. `coverArt` is `null` on omni output (probe-verified) — the poster comes from §10.

---

## 10. The poster — `PROVIDER`, nano-banana-2.1 video-to-image, serial in the first cut

> **Conditional (§15.4):** `interactionOmni`'s `response_format` carries a third, `image` entry. If omni honours it,
> the poster arrives in the same stream and this whole section goes. Probe first; this is the fallback.

The clip goes to the Files API (bytes already in hand → tmp → upload → poll), then one non-streaming interaction.

```ts
  const posterTmp = this.prisma.extractor.uniqueTmpName(`gemini-poster-${jobId}`, ext);
  const posterTmpAbs = resolve(tmpdir(), posterTmp);
  this.prisma.extractor.withWs(posterTmpAbs, videoBuffer);
  const clipUpload = await gemini.files.upload({ file: posterTmpAbs, config: { mimeType: mime, displayName: filename } });
  let clipFile = clipUpload;
  while (clipFile.state === "PROCESSING") { await new Promise(r => setTimeout(r, 2000)); clipFile = await gemini.files.get({ name: clipFile.name ?? "" }); }
  this.prisma.cleanupTmpPostupload("GEMINI", posterTmpAbs, posterTmp);

  const posterInteraction = await gemini.interactions.create({
    model: "gemini-nano-banana-2.1",
    input: [
      { type: "video", uri: clipFile.uri ?? "", mime_type: mime },
      { type: "text", text: this.posterPrompt }     // getter: "The opening frame of this video, faithful to it, no text or captions."
    ],
    response_format: { type: "image", aspect_ratio: aspectRatio },
    store: false
  });
  let posterB64: string | undefined = undefined, posterMime: string | undefined = undefined;
  for (const step of posterInteraction.steps ?? []) {
    if (step.type !== "model_output") continue;
    for (const c of step.content) {
      if (c.type === "image" && c.data) { posterB64 = c.data; posterMime = c.mime_type; }
    }
  }
  if (!posterB64) throw new Error("nano-banana returned no poster");

  const posterBuffer = Buffer.from(posterB64, "base64");
  const posterSpecs = (await this.prisma.extractor.extractRemote(posterBuffer, 4096 * 48)) as ExpandedImgSpecs;
  const posterFilename = `${jobId}-poster.${posterSpecs.format}`;
  const posterRt = await this.s3.uploadGenerated(posterBuffer, this.prisma.isProd, {
    contentType: posterMime ?? this.prisma.getGenMime(posterSpecs.format), filename: posterFilename,
    userId, size: posterBuffer.byteLength, conversationId, origin: "GENERATED"
  });
```

Decisions baked in: blocking (the `PERSISTING` frame waits for the poster), the literal "opening frame" prompt, the
clip's aspect ratio. Measure the added seconds on the first live run before considering a second frame.

---

## 11. The envelope, the `PERSISTING` frame, the tail

`videoFinal` mirrors `audioFinal` in `interactions-sse.ts:1026-1104` field for field; `posterRow` mirrors the image
row the img-gen tail builds (`handleAssetMetadata(specs).img`).

```ts
  const posterRow = {
    /* attachment columns from posterRt, origin "GENERATED", status "READY", compat ALIASED */
    image: { ...this.prisma.handleAssetMetadata(posterSpecs).img, width: posterSpecs.width, height: posterSpecs.height, /* … */ },
    poster: {
      purpose: "VIDEO_GEN", source: "PROVIDER", timestampMs: null,
      cdnUrl: posterRt.cdnUrl, width: posterSpecs.width, height: posterSpecs.height,
      generatingModel: "gemini-nano-banana-2.1", generatingProvider: "GEMINI", facilitatingModel: model
    },
    generationGroupId: interactionId, requestMessageId, jobId, seriesId: jobId,
    createdAt: new Date(Date.now()), updatedAt: new Date(Date.now())
  } as const satisfies AIChatResponsePosterSubFields;

  const videoFinal = {
    itemId: jobId, draftId: null, batchId: null,
    /* attachment columns from rt, origin "GENERATED", status "READY", compat ALIASED, size: videoBuffer.byteLength */
    thumbnailKey: posterRt.cdnUrl,                                   // the row-level hot-path copy
    video: this.prisma.extractor.videoMetadataColumns(specs, keyframes, waveform, waveformStatus, coverArt),
    videoGenOutput: {
      jobId, kind: "FINAL", mime, ext, content: modelText.length > 0 ? modelText : null,
      provider: "GEMINI", generatingModel: actualModel ?? model, facilitatingModel: model,
      cdnUrl: rt.cdnUrl, width: specs.width, height: specs.height,
      posterCdnUrl: posterRt.cdnUrl, posterWidth: posterSpecs.width, posterHeight: posterSpecs.height
    },
    generationGroupId: interactionId ?? (await this.generateId("generationGroupId")),
    requestMessageId, jobId, seriesId: jobId,
    createdAt: new Date(Date.now()), updatedAt: new Date(Date.now())
  } as const satisfies AIChatResponseVideoGenSubFields;

  const videoGenFieldsOut = {
    outputMime: mime,
    generationDuration,
    playbackDuration: specs.durationMs,
    uploadDuration: uploadtDelta,
    size: videoBuffer.byteLength,
    stage: "PERSISTING",
    progress: 100,
    video: videoFinal,
    poster: posterRow
  } as const satisfies AIChatResponseVideoGenFields;

  const persistingFrame = {
    type: "ai_chat_chunk", conversationId, userId, userMsgId, title, provider, model, systemPrompt, temperature, topP,
    isThinking: false, done: false, imgGenEnabled: false, videoGenEnabled: true, videoGenFields: videoGenFieldsOut
  } as const satisfies EventTypeMap["ai_chat_chunk"];
  ws.send(JSON.stringify(persistingFrame));
  void this.redis.publishTypedEvent(streamChannel, "ai_chat_chunk", persistingFrame);

  const textBlock = { type: "TEXT", content: modelText.length > 0 ? modelText : prompt, ordinal: 0, conversationId, durationMs: 0 } as const;

  const d = await this.prisma.handleAiChatResponse({
    chunk: textBlock.content, conversationId, done: true, jobId, requestMessageId, usage,
    responseOutput: interactionId,          // Message.responseOutput ← the stored interaction id (edit / extend later)
    videoGenEnabled: true, videoGenFields: videoGenFieldsOut,
    actualModel, actualMode: videoGenFields.intent /* until omni is seen to report one */,
    title, provider, userId, systemPrompt, temperature, userMsgId, topP, model,
    imgGenEnabled: false, messageBlocks: [textBlock]
  });

  const responseFrame = {
    type: "ai_chat_response", conversationId, userId, userMsgId, aiMsgId: d.aiMsgId, convo: d.convo, usage,
    title, provider, model, systemPrompt, temperature, topP, chunk: textBlock.content, messageBlocks: [textBlock],
    imgGenEnabled: false, videoGenEnabled: true, videoGenFields: videoGenFieldsOut, done: true
  } as const satisfies EventTypeMap["ai_chat_response"];
  ws.send(JSON.stringify(responseFrame));
  void this.redis.publishTypedEvent(streamChannel, "ai_chat_response", responseFrame);
  void this.redis.del(`stream:state:${conversationId}`);
```

What the persist arm does with it (implementation.md §4.5 step 4 / §4.7): poster attachment with nested `poster:
{ create }` first, its id connected from the video attachment's nested `videoGenOutput` create, the job updated to
`COMPLETED` with `progress: 100`, `actualModel`, `actualMode`, `actualAspectRatio: specs.width / specs.height`,
`actualResolution` (tier from height), `playbackDurationMs`, `generationDurationMs`, `uploadDurationMs`, `usage`,
`providerJobId: interactionId`.

---

## 12. The catch

Same frame the SSE and linear files send, plus the job row's terminal state so a failed turn is not `QUEUED` forever.

```ts
  } catch (err) {
    const message = this.prisma.safeErrMsg(err);
    if (jobId) await this.prisma.videoGenJobFailed(jobId, message);   // stage: FAILED, error: message — one public method on the chain
    const errorFrame = {
      type: "ai_chat_error", provider, conversationId, model, systemPrompt, temperature, userMsgId, topP, title, userId,
      aiMsgId: undefined, imgGenEnabled: false, videoGenEnabled: true, done: true, message
    } as const satisfies EventTypeMap["ai_chat_error"];
    ws.send(JSON.stringify(errorFrame));
    void this.redis.publishTypedEvent(streamChannel, "ai_chat_error", errorFrame);
  }
```

---

## 13. New surface this lane needs elsewhere

| where | what |
|---|---|
| `prisma/attachment*.ts` | `attachmentsByIds(userId, ids)` — one `findMany` with `video: true` and the message's `responseOutput` |
| `prisma/chat-response.ts` | the `videoGenFields` persist arm (two attachment creates, poster first; job `COMPLETED` + actuals); `videoGenJobFailed(jobId, error)` |
| `extract/index.ts` | `analyzeVideoBuffer`, `videoMetadataColumns`, `handleCompatStatus("VIDEO") → ALIASED` |
| `types/index.ts` | nothing new — `videoGenEnabled` / `videoGenFields` / `videoCounts` / `audioCounts` are on the entity |
| `gemini/base.ts` | `posterPrompt` getter |

## 14. Still unprobed, decided provisionally

- ~~**Duration placement** on omni (`response_format` entry vs `generation_config.video_config`): omitted until the
  step-6 probe; the provider's default of 10 s matches the platform default.~~ — settled (§16.2): `duration` sits on the
  `response_format` video entry; 3–10 s accepted, default 10 for clips and extensions alike; the key only matters under 10 s.
- **`actualMode`** from omni: the text-to-video probe's `interaction.completed` carried `model` and `usage` but no
  `task`; written as the intent until a probe shows otherwise.
- ~~**Image items inline vs Files API**~~ — void (§15.2): no base64 to any provider, ever; every media item is a
  Files API `uri`.
- **Poster latency**: blocking in the first cut; measured on the first live run — moot if §15.4's same-stream poster
  holds.

---

## 15. `interactionOmni` is the workup — notes on the WIP (2026-10-18, no code)

The body builder lives in `interactions.ts` beside `interactionChat` / `interactionNanoBananas` / `interactionLyria`
(lines 473–603 today). The lane in `video-gen.ts` calls it once and owns everything after the params object:
PROCESSING frame, stream, bytes, specs, upload, poster, envelope, persist, catch (§8–§12 stand as written). §5–§7
described what the lane did before this split and are superseded here.

### 15.1 The formatter *is* the upload — the registry read is a repeat

`formatInteractionsHistory` calls `ensureAssetUploaded` for every attachment without a `messageBlock` on every
message, the request message included (it sits past `lastIndex`, so it is always fresh context). When it returns,
`assetCache` and `fileRegistry` both hold `files/${attachmentId}` for each of them — the key the upload names the
file by. The loop at 529–547 therefore reads a registry the previous `await` just filled: a hit by construction.

On the ACTIVE / 48 h question — settled as **caches first, then the DB for the misses**, no row in hand until one is
needed:

- **tier 1, caches.** `assetCache` (uri + `expiresAt`) and `fileRegistry` (`state` + `mimeType`), both keyed
  `files/${id}`. A hit needs both plus the expiry test — the two things a bare `fileRegistry.get` skipped. No
  attachment row is touched for a hit; the role id alone is the key.
- **tier 2, the turn's batch.** The misses that were uploaded this turn are the batch: `sourceBatchId` on the job
  row (= `batchId` whenever the turn had uploads) + `userId`, the same `findMany({ where: { batchId, userId } })`
  that `handleAiChatReqCreateConAttachments` / `handleUpdateConnectWithAttachments` reconcile attachments to
  messages with. One read, every upload of the turn.
- **tier 3, stragglers.** Anything still unresolved names a row outside this batch — a generated clip on an earlier
  AI turn, an older upload, a row from another conversation (conversations are permeable). One id read.
- **the misses go through `ensureAssetUploaded`**, which owns the upload, the registry, the DB mapping and the cache
  in one place; a tier-2 or tier-3 row that the formatter already uploaded is a cache hit inside it.

`usrMsg.attachments` on `msgs` is the same set tier 2 returns (`connectById` at persist); reading it instead of the
DB is the one place the in-memory singleton would be trusted over a read — your call, the doc shows the read.

```ts
// interactionOmni — the role ids this job names, in preamble order
const roleIds = [
  v.firstFrameAttachmentId, v.sourceImageAttachmentId, v.lastFrameAttachmentId,
  ...(v.imageRefs ?? []), v.sourceVideoAttachmentId, ...(v.videoRefs ?? [])
].filter((id): id is string => typeof id === "string");

// tier 1 — caches, keyed files/${id}; a hit needs the uri, the expiry and ACTIVE, and touches no row
const resolved = new Map<string, { fileUri: string; mimeType: string }>();
const misses = Array.of<string>();
const now = Date.now();
for (const id of roleIds) {
  const key = `files/${id}` as const;
  const cached = this.assetCache.get(key);
  const registered = this.fileRegistry.get(key);
  if (
    cached && cached.expiresAt.getTime() > now &&
    registered?.state === FileState.ACTIVE && registered.mimeType
  ) {
    resolved.set(id, { fileUri: cached.fileUri, mimeType: registered.mimeType });
  } else {
    misses.push(id);
  }
}

// tier 2 — the turn's batch: sourceBatchId + userId, the reconciliation read, rows out (§15.5)
const job = usrMsg?.videoGenJob;
let batchRows: AttachmentSingleton<true>[];
if (misses.length > 0 && job?.sourceBatchId) {
  batchRows = await this.prisma.attachmentsByBatch(job.userId, job.sourceBatchId);
} else {
  batchRows = [];
}
const byId = new Map(batchRows.map(r => [r.id, r] as const));

// tier 3 — stragglers name rows outside this batch: one id read, only if still short
const stragglers = misses.filter(id => !byId.has(id));
let stragglerRows: AttachmentSingleton<true>[];
if (stragglers.length > 0) {
  stragglerRows = await this.prisma.attachmentsByIds(job?.userId ?? "", stragglers);   // or getManyAttachments — §15.5
} else {
  stragglerRows = [];
}
for (const r of stragglerRows) byId.set(r.id, r);

// the misses, through the method that owns the key — upload, registry, DB mapping, cache, in one place
for (const id of misses) {
  const row = byId.get(id);
  if (!row) throw new Error(`role attachment ${id} resolves nowhere — job ${job?.id}`);
  const { fileUri, mimeType } = await this.ensureAssetUploaded(row, keyFingerprint, keyId ?? undefined, apiKey);
  resolved.set(id, { fileUri, mimeType });
}
```

~~The ≤ 10 s extension gate needs `video.duration`, i.e. a row; a tier-1 hit has none. Either it reads the clip off
`msgs` (a clip being extended is on this conversation) or it moves to the request workup, where the batch rows are
already in hand — your call.~~ Struck 2026-10-19 (§16.3): extension output is cumulative and a 20 s source extended
fine, so no row-dependent gate remains; a tier-1 hit is complete. The one row read left is a `videoRefs` entry with no
window (§16.4), where the ≤ 3 s cap falls on the source.

Two tier-3 regulars worth naming, both invisible to a request-message-only scan:

- the source clip of an edit / extend of a **previous generation** lives on the AI message that made it, not in
  this turn's batch;
- an inline image-gen output picked as a reference / first frame carries `messageBlock`, so the formatter skipped it
  (it rides the block aggregate as a markdown link) — it has **no** cache entry until `ensureAssetUploaded` runs for
  it here.

### 15.2 Drop the second loop; the request step is rebuilt in role order

> **videoRefs (2026-10-19, §16.4):** a ref is a ≤ 3 s *window* — each item carries `processing: { type: "static", start_offset,
> end_offset, fps }` and the same upload may appear three times with three windows; `mime_type` on a `uri` item is
> `VideoContentMimeType`, not `string` — omit it or narrow it (the snippets below wrote `mime_type: f.mimeType`).

The walk over `input` at 548–556 finds `{ type: "video", uri }` items, but a content item carries no attachment id
(`name` is the filename), so sourceVideo vs `videoRefs[k]` cannot be told apart from it. Roles come only from the
ids on `videoGenFields`; the first loop's shape (id → file) is the one that survives.

The formatter also emits the request message's items in DB attachment order with no tags, and omni's
`<FIRST_FRAME>@Image1` / `<IMAGE_REF_k>@ImageN` / `<VIDEO_REF_k>@VideoN` convention needs the content order to match
the indices. So the tail step is rebuilt, not reused:

1. run the formatter over the full `msgs` — HMEM horizon and `lastIndex` untouched ("finnicky");
2. `input.pop()` guarded on `type === "user_input"` — the request message's own step;
3. push the role-ordered items — firstFrame | sourceImage, lastFrame (only with a firstFrame), imageRefs in order,
   sourceVideo untagged first, videoRefs in order — each `{ type, uri, mime_type }` read off the §15.1 resolver map,
   which already threw for any id that resolved nowhere; then the preamble + prompt text item (§6's tag strings and
   preamble shape unchanged).

```ts
const tail = input.at(-1);
if (tail?.type !== "user_input") throw new Error("formatter returned no request step");
input.pop();                                              // history only from here; the request step is rebuilt

const content = Array.of<Interactions.Content>();
const sources = Array.of<string>();                       // "<FIRST_FRAME>@Image1"
const references = Array.of<string>();                    // "<IMAGE_REF_0>@Image2", "<VIDEO_REF_0>@Video2"
let imageN = 0, videoN = 0;

// the I2V still — a pinned first frame is tagged, a bare source image is the model's call; never both
let stillId: string | undefined;
let stillTag: "<FIRST_FRAME>" | undefined;
if (counts.firstFrame === 1 && v.firstFrameAttachmentId) {
  stillId = v.firstFrameAttachmentId;
  stillTag = "<FIRST_FRAME>";
} else if (counts.sourceImage === 1 && v.sourceImageAttachmentId) {
  stillId = v.sourceImageAttachmentId;
  stillTag = undefined;
} else {
  stillId = undefined;
  stillTag = undefined;
}
if (stillId) {
  const f = resolved.get(stillId);
  if (!f) throw new Error(`still ${stillId} did not resolve`);
  content.push({ type: "image", uri: f.fileUri, mime_type: f.mimeType } as const);   // no resolution: unprobed on omni
  imageN += 1;
  if (stillTag) sources.push(`${stillTag}@Image${imageN}`);
}
// lastFrame (only beside a firstFrame) → "<LAST_FRAME>@ImageN", the same push

for (const [k, id] of (v.imageRefs ?? []).entries()) {
  const f = resolved.get(id);
  if (!f) throw new Error(`image ref ${k} (${id}) did not resolve`);
  content.push({ type: "image", uri: f.fileUri, mime_type: f.mimeType } as const);
  imageN += 1;
  references.push(`<IMAGE_REF_${k}>@Image${imageN}`);
}

// the clip being edited / extended rides untagged, first among the videos
if (counts.sourceVideo === 1 && v.sourceVideoAttachmentId) {
  const f = resolved.get(v.sourceVideoAttachmentId);
  if (!f) throw new Error(`source video ${v.sourceVideoAttachmentId} did not resolve`);
  content.push({ type: "video", uri: f.fileUri, mime_type: f.mimeType } as const);
  videoN += 1;
}
// videoRefs in order → "<VIDEO_REF_k>@VideoN", the same push

const preamble = [
  sources.length > 0 ? `[# Sources ${sources.join(" ")}]` : "",
  references.length > 0 ? `[# References ${references.join(" ")}]` : ""
].filter(s => s.length > 0).join(" ");
const prompt = usrMsg?.content ?? "";
content.push({ type: "text", text: preamble.length > 0 ? `${preamble} ${prompt}` : prompt } as const);

const requestStep = { type: "user_input", content } as const satisfies InteractionStepMap["user_input"];
```

No base64 anywhere: images are `{ type: "image", uri }` exactly like videos. Unprobed on omni inputs: the
`resolution: "ultra_high"` / `processing: "static"` fields the formatter sets on media items — the probe sends text
only.

### 15.3 `previous_interaction_id` ⇒ the new turn is the whole input

With `store: true` and a parent id the server holds the prior turns; sending the formatted history again duplicates
every turn into the stored context and the bill. Two shapes, chosen by the caller's `previous_interaction_id`:

| parent | `input` |
|---|---|
| set | `[requestStep]` |
| absent (first omni turn in the conversation) | `[...history, requestStep]` |

```ts
// interactionOmni — `input` is the formatter's history with the tail popped (§15.2)
let omniInput: InteractionsInputProps;
if (previous_interaction_id) {
  omniInput = [requestStep];                              // the stored parent holds every earlier turn
} else {
  omniInput = [...input, requestStep];                    // first omni turn: formatted history + the request
}
```

The lane derives the parent from `msgs`: edit / extend of a generated clip → the AI message that owns
`sourceVideoAttachmentId` → its `responseOutput`; otherwise the last gemini AI message with
`messageType === "VIDEO_GEN"` → its `responseOutput`. The ordered list is `msgs.filter(AI ∧ GEMINI ∧ VIDEO_GEN ∧
responseOutput)` in ordinal order; its tail is the default parent. `responseOutput` is only ever written by this
lane's persist, so the first omni turn is parentless by construction. ~~The ≤ 10 s extension gate reads the source
clip's `video.duration` off the same row.~~ (struck — §16.3)

```ts
// video-gen.ts — msgs is the DB return; only this lane's persist ever writes responseOutput on a gemini turn
const omniTurns = msgs.filter(
  (t): t is MessageSingleton<true> & { responseOutput: string } =>
    t.senderType === "AI" &&
    t.provider === "GEMINI" &&
    t.messageType === "VIDEO_GEN" &&
    typeof t.responseOutput === "string"
);                                                         // ordinal order; .at(-1) is the default parent

let previousInteractionId: string | undefined;
if (counts.sourceVideo === 1 && videoGenFields.sourceVideoAttachmentId) {
  // editing / extending a generation → the turn that made it; an uploaded source clip has no owner here
  const owner = omniTurns.findLast(t =>
    t.attachments.some(a => a.id === videoGenFields.sourceVideoAttachmentId)
  );
  previousInteractionId = owner?.responseOutput ?? omniTurns.at(-1)?.responseOutput;
} else {
  previousInteractionId = omniTurns.at(-1)?.responseOutput;
}
```

**Evidence 2026-10-19 (§16.2):** the second extension's body was text only and `usage.input_tokens_by_modality` still
carried `{ video: 59372 }` — the server re-fed the parent clip itself. Sending the history beside a parent id pays for
it twice; the one remaining probe is the doubled count (§16.5). Stored-interaction retention and the behaviour on an
expired parent are still unprobed.

### 15.4 Line notes on the body

**513–517 duration.** `durationValidation` returns `undefined` for an edit (output length = source length — "edits
carry no duration") and the else arm sends `"10"` anyway. `undefined` ⇒ omit the key from the video entry
(conditional spread), which is what §7 / §14 planned.

**503–511 aspect_ratio / resolution.** `aspectRatioValidation` / `resolutionValidation` already apply the platform
defaults, so the else arms only narrow the type; the `"16:9"` / `"1080p"` literals duplicate the package's defaults.
Fine as narrowing; point at the package constants if it exports them.

```ts
let aspect_ratio: VideoGen.Google.Params.AspectRatio;        // 503–511 as written — the validators already applied
let resolution: VideoGen.Google.Params.Resolution;           // the platform defaults; the else arms only narrow
let duration: VideoGen.Google.Params.Duration | undefined;   // 513–517 — undefined ⇒ the key is omitted
if (dur && this.prisma.videoGen.geminiDuration(dur)) {
  duration = `${dur}` as const;
} else {
  duration = undefined;                                      // edit: output length = source length — never "10"
}
// …
{ type: "video", aspect_ratio, resolution, delivery: "inline", ...(duration ? { duration } : {}) }
```
Andrew, 2026-10-19: omni accepts 3–10 s and defaults to 10 for clips and extensions alike, so the key only matters under
10 s — the platform default `"10"` on the wire is redundant and harmless; `undefined` on an edit is right (§16.2).

**557–573 generation_config.** `tool_choice: "auto"` with no `tools` is unprobed on omni. `thinking_level: "high"` +
`thinking_summaries: "auto"` are what the probe sends and omni thinks (326–442 thought tokens, three summaries, one
signature — §16.1). **Decision 2026-10-19 (Andrew): thinking stays on by default with summaries enabled** — the WIP's
`thinking_summaries: "auto"` and `thinking_level: this.interactionsThinkingConfig(model)` stand as written (an
`undefined` level leaves the provider default, which the 18 Oct index-6 run suggests is already on). When `!isConsistent` the task is dropped silently — a `warn` with the intent and the
counts keeps a mismatched request visible. The probe chain never sent a task and extended correctly (§16.2), so the
omitted-task path is a working path; the warn is visibility, not a degradation notice.

```ts
if (!isConsistent) {
  this.logger.warn(
    { intent, setIntent, counts, requestMessageId },
    "omni: intent and the named roles disagree — task omitted, the model infers"
  );
}
let generation_config: GenerationConfig;
if (isConsistent && setIntent) {
  generation_config = {
    video_config: { task: intent },
    tool_choice: "auto",
    max_output_tokens: max_tokens,
    thinking_summaries: "auto",
    thinking_level: this.interactionsThinkingConfig(model)
  } as const;
} else {
  generation_config = {
    tool_choice: "auto",
    max_output_tokens: max_tokens,
    thinking_summaries: "auto",
    thinking_level: this.interactionsThinkingConfig(model)
  };
}
```
**575–591 response_format, third entry.** `{ type: "image", delivery: "inline", aspect_ratio, image_size: "2K",
mime_type: "image/jpeg" }` asks omni for an image in the **same** interaction — confirmed as the intent. If omni
honours it, §10 collapses: no clip upload, no nano-banana call; the poster arrives as a `step.delta` with
`delta.type === "image"` in the same stream, `generatingModel` = `actualModel ?? model`, `facilitatingModel` the
same, `source: "PROVIDER"`. Probe: add the entry to `probe-omni.sh`'s response_format and look for an image delta —
whether it is a frame of the clip or an unrelated render, and whether `image_size: "2K"` is accepted. If omni
ignores it, §10 stands, with the clip reaching the Files API through `uploadDirect` (fss.ts) named
`files/${seriesId}`; a second copy appears at the next turn under `files/${attachmentId}` once the row exists — the
48 h TTL cleans it, or `files.delete` after the poster.

```ts
// §3 state — beside videoFragments / videoMime / videoUri
const posterFragments = Array.of<string>();
let posterMime: string | undefined = undefined;
let posterUri: string | undefined = undefined;

// §8 switch — the image arm beside the video arm
case "step.delta": {
  const delta = event.delta;
  if (event.metadata?.total_usage?.total_tokens) usage = event.metadata.total_usage.total_tokens;
  if (delta.type === "text") {
    modelText += delta.text;
  } else if (delta.type === "video") {
    if (delta.data) { videoFragments.push(delta.data); if (delta.mime_type) videoMime = delta.mime_type; }
    else if (delta.uri) { videoUri = delta.uri; videoMime = delta.mime_type ?? videoMime; }
  } else if (delta.type === "image") {                      // InteractionsStepDeltaMap["image"]
    if (delta.data) { posterFragments.push(delta.data); if (delta.mime_type) posterMime = delta.mime_type; }
    else if (delta.uri) { posterUri = delta.uri; posterMime = delta.mime_type ?? posterMime; }
  }
  break;
}

// §11 poster provenance when it came from the same stream — no nano-banana, no second upload
poster: {
  purpose: "VIDEO_GEN", source: "PROVIDER", timestampMs: null,
  cdnUrl: posterRt.cdnUrl, width: posterSpecs.width, height: posterSpecs.height,
  generatingModel: actualModel ?? model, generatingProvider: "GEMINI", facilitatingModel: actualModel ?? model
}
```
**478 / 480 `videoCounts` / `imageCounts`.** The DB counts for the request message; the cross-check against
`counts` from `videoGenJobHelper` sits here next to the helper; the lane's copy of that warn goes.

```ts
const namedVideos = counts.sourceVideo + counts.videoRefs;
const namedImages = counts.firstFrame + counts.sourceImage + counts.lastFrame + counts.imageRefs;
// `>` only: a named generated clip lives on a prior AI turn, so the DB count may legitimately be lower
if (videoCounts > namedVideos || imageCounts > namedImages) {
  this.logger.warn(
    { videoCounts, namedVideos, imageCounts, namedImages, requestMessageId },
    "omni: the request message carries more media than the job names"
  );
}
```

### 15.5 What this changes in §13

| where | now |
|---|---|
| `prisma/attachment*.ts` | tier 2 wants a row-returning batch read, `attachmentsByBatch(userId, batchId)`: the `findMany({ where: { batchId, userId } })` from `handleAiChatReqCreateConAttachments`, with `attachmentInclude` and the singleton mapping, rows out instead of `withAssetInfo`. Tier 3 is either `attachmentsByIds` (mine — userId-scoped, `attachmentInclude`, `satisfies AttachmentSingleton<true>`) or the existing `getManyAttachments(ids)` on attachment-provider.ts (no userId scope; its include set is not checked against `AttachmentSingleton<true>` for `ensureAssetUploaded`). One of the two id reads goes. |
| `gemini/interactions.ts` | `interactionOmni` stays; `InteractionConfigVideoGenProps` already carries `previous_interaction_id` |
| `gemini/video-gen.ts` | §5 / §6 / §7 bodies out; one `await this.interactionOmni({ … })` in their place; `keyId` destructured off the entity (the formatter wants `keyFingerprint = keyId ?? "server"`, `keyId`, `apiKey`) |
| rest of the table | unchanged |

```ts
// video-gen.ts — §5 / §6 / §7 collapse to this; previousInteractionId from §15.3
const params = await this.interactionOmni({
  msgs, apiKey, keyId, model, systemPrompt, requestMessageId, videoGenFields,
  videoCounts, imageCounts: imgCounts,
  previous_interaction_id: previousInteractionId
  /* …the remaining InteractionConfigProps fields as the other lanes pass them */
});
/* PROCESSING frame (§8) */
const stream = await gemini.interactions.create(params);
```

### 15.6 Pending your word (raised earlier, not acted on)

- `videoPostUploadObj`: `duration` = `specs.durationMs` only, throw on `null` before the S3 upload; same for `width`
  / `height` (no `?? 0`) and `aspectRatio` (`specs.aspectRatio` only).
- `videoGenJobFailed` placement on `prisma/chat-response.ts` (§12 / §13).

```ts
// PROPOSED — the lane, right after analyzeVideoBuffer and before uploadGenerated: nothing lands on S3 for a
// clip whose header cannot say what it is, and the DB gets the header's own numbers, never a stand-in
const { specs, keyframes, waveform, waveformStatus, coverArt } = analysis;
if (
  specs.durationMs === null ||
  specs.displayWidth === null ||
  specs.displayHeight === null ||
  specs.aspectRatio === null
) {
  throw new Error(
    `omni clip ${seriesId}: header incomplete — ${specs.durationMs} ms, ${specs.displayWidth}x${specs.displayHeight}, ar ${specs.aspectRatio}`
  );
}
// videoPostUploadObj then reads them straight through — no `??`, no `0`, no waveform-derived fallback
video: { duration: specs.durationMs, width: specs.displayWidth, height: specs.displayHeight, aspectRatio: specs.aspectRatio, /* … */ }
```

```ts
// prisma/chat-response.ts — exists as of today; whether it lives here is the open question
public async videoGenJobFailed(jobId: string, error: string) {
  return await this.prismaClient.videoGenJob.update({
    where: { id: jobId },
    data: { stage: "FAILED", error }
  });
}
```

### 15.7 Types to lean on — nothing hand-rolled for a provider shape

**`ResponseFormat`** (`gemini/types.ts`) is `Exclude<CreateModelInteractionParamsStreaming["response_format"],
undefined>` over a **patched** `@google/genai` (`patches/@google__genai.patch`, registered under
`patchedDependencies` in `pnpm-workspace.yaml`): upstream's `ResponseFormat_2` union carries a `{ [k: string]: any }`
arm that swallows every literal, so `as const satisfies ResponseFormat` would never catch a wrong key or a wrong
entry shape. The patch strips that arm; the three-entry tuple at 575–591 is checked entry by entry because of it. A
`response_format` type error is the patched type doing its job — never widen or assert around it.

```diff
 export declare class ResponseFormat {
     video?: VideoResponseFormat;
 }

-declare type ResponseFormat_2 = AudioResponseFormat_2 | ImageResponseFormat_2 | TextResponseFormat_2 | VideoResponseFormat_2 | {
-    [k: string]: any;
-};
+declare type ResponseFormat_2 = AudioResponseFormat_2 | ImageResponseFormat_2 | TextResponseFormat_2 | VideoResponseFormat_2;
```

```ts
// gemini/types.ts — derived once, over the patched SDK
export type ResponseFormat = Exclude<
  Interactions.CreateModelInteractionParamsStreaming["response_format"],
  undefined
>;

// interactions.ts 575–591 — each entry is checked against its own arm now
const response_format = [
  { type: "video", aspect_ratio, resolution, delivery: "inline", ...(duration ? { duration } : {}) },
  { type: "text", mime_type: "text/plain" },
  { type: "image", delivery: "inline", aspect_ratio, image_size: "2K", mime_type: "image/jpeg" }
] as const satisfies ResponseFormat;
// { type: "video", aspect_ration: "16:9" }   ← an error with the patch; silently accepted without it
```
**`InteractionsStepDeltaMap`** = `UTR<Rm<Interactions.StepDelta, "metadata">["delta"], "type">`, the delta union
keyed by `type`. §8's switch narrows with it: `["text"]`, `["video"]` (`VideoDelta { data?, uri?, mime_type? }`) and
now `["image"]` for the same-stream poster (§15.4) — an `image` delta is collected like the video one, never dropped.
Whether an image arrives as one delta or several is unprobed; the probe's own caveat on video deltas ("without
assuming multiple deltas are complete videos or that concatenating them is valid") applies to it too.

```ts
// gemini/types.ts
export type InteractionsStepDeltaMap = UTR<
  Rm<Interactions.StepDelta, "metadata">["delta"],
  "type"
>;
// { text: TextDelta; video: VideoDelta; image: ImageDelta; audio: AudioDelta; … 25 arms }

type VideoDelta = InteractionsStepDeltaMap["video"];   // { type: "video"; data?: string; uri?: string; mime_type?: string }
type ImageDelta = InteractionsStepDeltaMap["image"];   // the same optional trio — read it off the map, not from here

// §8: `delta.type === "image"` narrows event.delta to ImageDelta — no local interface, no assertion
```

**`GenerationConfig`**, **`InputConfig`**, **`InteractionStepMap["user_input" | "model_output"]`** cover the rest of
the body. The lane declares no local interface for anything the SDK types already name.

---

## 16. Probe findings — 2026-10-19 (four stored runs, two scannable dumps)

Source: `apps/ws-server/probe-omni.sh` → `src/test/google/interactions/omni/inspect/`; the two scannable copies beside this
file. Durations and dimensions read with ffprobe and the `mvhd` atom off the extracted mp4s; sizes from the files.

### 16.1 The wire, in order

| # | event | payload |
|---|---|---|
| 0 | `interaction.created` | `interaction.id` only when `store: true` — the store:false dump has no id anywhere |
| 1 | `interaction.status_update` | `in_progress` (+ `interaction_id` when stored) |
| 2 | `step.start` index 0 | `{ type: "thought" }` |
| 3–5 | `step.delta` index 0 | `delta.type: "thought_summary"`, `delta.content: { type: "text", text }` — three summaries |
| 6 | `step.delta` index 0 | `delta.type: "thought_signature"`, `signature` (10–13 k chars) |
| 7 | `step.stop` index 0 | |
| 8 | `step.start` index 1 | `{ type: "model_output" }` |
| 9 | `step.delta` index 1 | **one** `delta.type: "video"`, `mime_type: "video/mp4"`, `data: <base64 — the whole file>` |
| 10 | `step.stop` index 1 | |
| 11 | `interaction.completed` | `interaction.{ id, status, usage, model, service_tier, created, updated }` — no outputs |
| 12 | `done` | `[DONE]` |

Not seen in any run: a `uri` on the video delta (`store: true` included); a `text` delta in `model_output` (the
`{ type: "text" }` entry was in every request); an `image` delta (the entry was never sent); `video_config.task` (never
sent — the model inferred "extend" from the parent + the prompt).

§8 consequences: the clip is one delta, so `videoFragments` holds one string and `Buffer.concat` is a formality — never
assume several; `thought_signature` stays ignored (the server keeps it under `store: true`, nothing to round-trip);
`thought_summary` is emitted as thinking chunks (§16.7 — it flushes before the render); the `text` arm stays for the day text appears; the id is in hand at first byte, a minute before
the clip.

### 16.2 Sizes, tokens, duration, the parent

Per 10 s of generated video — h264, 24 fps, moov-first (moov at ≈ 6 kB, mdat after; videodown reads the header, no remux):

| resolution | bytes / 10 s | output video tokens / 10 s | base64 chars on the one `data:` line |
|---|---|---|---|
| 720p 16:9 | 4.7 MB | 57,920 | 6.3 M |
| 1080p 16:9 | 10.5–14.6 MB | 86,880 (× 1.5) | 14–19.5 M |
| 4k 16:9 | 32.3 MB | 173,760 (× 3) | 43 M |

Thought tokens 326–442 per run with `thinking_level: "high"`. Text input: 33 tokens for a one-line prompt, 111 for the
extension prompt. `created` and `updated` on `interaction.completed` are identical — no generation clock there; the
lane's `performance.now()` is the only one.

**Extension output is cumulative.** The stored 720p 9:16 chain delivered 10.01 s → 20.01 s → 30.02 s files
(4.7 → 8.7 → 12.4 MB). Output video tokens stayed at 57,920 — the 10 s rate — so the bill is the new segment and the file
is the whole thing. The second extension's request body was text only and `usage.input_tokens_by_modality` still carried
`{ video: 59372 }`: the server re-fed the parent itself. That is §15.3's claim with numbers — history sent beside a parent
id is paid twice. (59 k ≈ one 10 s clip at the 720p rate; whether a 40 s turn re-feeds the tail or the whole 30 s at a
lower rate is the next data point.)

**Duration** (Andrew): omni accepts 3–10 s and defaults to 10 for clips and extensions alike; the `duration` key only
matters under 10 s. `durationValidation`'s platform default of 10 on the wire is redundant and harmless; `undefined` on
an edit is right.

**The id.** `v1_` + base64url of a two-field protobuf, and field 1 was identical on the parent and the child. Read off the
bytes, not documented: the chain root appears to ride inside every id. `responseOutput` stores the whole string; nothing
to do beyond knowing a chain is recognisable from its ids.

```
v1_ ChdkS19WYXJYLU9KYmR5dE1QckpIaHlBTRIX anJEVmF0bk1KcWZfeXRNUGdkZURrQXM   ← parent (the probe's hard-coded id)
v1_ ChdkS19WYXJYLU9KYmR5dE1QckpIaHlBTRIX WTdQVmFxQ2hHS1hneXRNUDNaekVrQWs   ← child  (the second extension)
    └ 0a 17 "dK_VarX-OJbdytMPrJHhyAM" 12 17 ┘ └── 23 chars, this interaction ──┘
```

### 16.3 What this changes in the lane

- **The "source ≤ 10 s" extension gate goes** (§5's snippet, §15.1's open point, §15.3's last sentence — all struck). A
  20 s clip extended to 30 s. No row-dependent check remains in the resolver; a tier-1 cache hit is complete.
- **`playbackDurationMs` vs `requestedDurationSeconds`** already say the right things: the delivered file (30,016 ms) vs
  the new segment (10). `generationDurationMs` is the lane's own clock.
- **Storage grows along a chain** — each turn's clip is a full standalone file; the client never concatenates. The §10
  fallback poster and `analyzeVideoBuffer` run on the whole file; the 48 h Files API copy (`uploadDirect`) is the whole
  file too.
- **The single `data:` line** is 43 M chars at 4k for 10 s and would be ≈ 130 M at 30 s. Node holds that string and the
  decoded Buffer; every probe so far went through curl, not `@google/genai`'s SSE reader. Before trusting §8 at 4k: one run
  through the SDK path, and one with `delivery: "uri"` — `VideoResponseFormatDelivery = "inline" | "uri"`; on Vertex `uri`
  needs `gcs_uri`, on the Gemini API it is unprobed. A Files API uri would make §9's `videoUri` arm the big-clip path and
  keep the JSON line small.
- **No `task` needed for extend.** The `!isConsistent` path (task omitted, model infers) is a working path; the warn is
  for visibility.
- **`code_execution` is rejected** — HTTP 400, `"Code execution is not enabled for this model"`. `tool_choice: "auto"`
  without `tools` is still unprobed. 360p is unanswered: that run died on the tool, not the resolution (the SDK's
  `Resolution` union lists it).
- **Recovery, unprobed.** With `store: true` the interaction completes server-side whether or not our socket survives the
  delta. A `GET /v1beta/interactions/{id}` after a stream error, before `videoGenJobFailed`, would save a 90 k–175 k token
  regeneration — if the Gemini API returns the output on a read.

### 16.4 `videoRefs` carry a window — `VideoRef` rows (as built, 2026-10-19)

A reference is a ≤ 3 s *window* of a clip, not the clip: `VideoContent.processing = { type: "static", start_offset: "2s",
end_offset: "5s", fps }` — SDK: decimal seconds with an `s` suffix, `end > start`, `fps` in (0, 24], default 1. The same
upload can appear three times with three windows; that is what the offsets are for. **Wire form: a tuple of objects**
(`readonly [VideoRefWireProps] | … ×2 | … ×3`). **Persisted form: `VideoRef` rows**
(`packages/db/prisma/schema/video-ref.prisma`), with `ImageRef` beside it — both shared across `VideoGenJob` /
`ImageGenJob` (/ `AudioGenJob` for images), `@@unique([ordinal, <job>Id])` per job kind, an optional `attachment`
relation with `Attachment.videoRefs` / `Attachment.imageRefs` back-relations, and the media **snapshotted** on the row —
`cdnUrl`, `width`, `height`, `aspectRatio`, `resolution`, `mime`, `uri` (the Files API name at request time), `name`,
`generatingModel` / `generatingProvider` / `facilitatingModel`, `sourceBatchId`. A ref records what the provider was
sent, frozen at request time; the attachment row may move on (compat finalize, metadata backfill). Offsets are seconds
(`start_offset` / `end_offset Float?`), `fps Float?`.

Three rows may share one attachment — the uniqueness is on `(ordinal, videoGenJobId)`:

| ordinal | attachmentId | start_offset | end_offset | fps |
|---|---|---|---|---|
| 0 | `u7x9…` | 0 | 3 | null |
| 1 | `u7x9…` | 5 | 8 | null |
| 2 | `u7x9…` | 12 | 15 | 12 |

```ts
// packages/types — the wire object (seconds, matching the columns); the row type is VideoRefSingleton
export type VideoRefWireProps = {
  attachmentId: string;
  start_offset?: number;   // absent = clip start
  end_offset?: number;     // absent = clip end; end − start ≤ 3
  fps?: number;            // (0, 24]
};

// @slipstream/video-gen — the window predicate
public geminiVideoRefWindow(t: VideoRefWireProps) {
  const start = t.start_offset ?? 0;
  if (t.end_offset !== undefined && (t.end_offset <= start || t.end_offset - start > 3)) return false;
  if (t.fps !== undefined && (t.fps <= 0 || t.fps > 24)) return false;
  return true;
}
```

The rows are created in the request workup (`handleVideoGenWorkup`), where the batch rows are in hand: the snapshot
columns (`cdnUrl`, `width`, `height`, `mime`, …) come off the attachment row there, `ordinal` is the tuple index, and
`uri` is filled once the resolver has it (or left for the lane to write back — your call). The hydration `videoGenJob`
include gains `videoRefs: { orderBy: { ordinal: "asc" } }`. A ref with no window is the one place the ≤ 3 s cap needs
the source's `video.duration` — the workup has the row.

```ts
// interactionOmni §15.2 — the videoRefs loop off the job rows (ordinal order);
// `resolved` is keyed by attachmentId, so three windows of one clip share one uri
for (const ref of job.videoRefs) {
  const id = ref.attachmentId;
  if (!id) throw new Error(`videoRef ${ref.ordinal} has no attachment — job ${job.id}`);
  const f = resolved.get(id);
  if (!f) throw new Error(`videoRef ${id} unresolved — job ${job.id}`);
  const hasWindow = ref.start_offset !== null || ref.end_offset !== null || ref.fps !== null;
  content.push({
    type: "video",
    uri: f.fileUri,                       // mime_type omitted: the Files API object carries it, and the field is VideoContentMimeType, not string
    name: ref.name ?? `VIDEO_REF_${ref.ordinal}`,
    ...(hasWindow
      ? {
          processing: {
            type: "static",
            ...(ref.start_offset !== null ? { start_offset: `${ref.start_offset}s` } : {}),
            ...(ref.end_offset !== null ? { end_offset: `${ref.end_offset}s` } : {}),
            ...(ref.fps !== null ? { fps: ref.fps } : {})
          }
        }
      : {})
  });
}
```

§15.1's `roleIds` reads `...job.videoRefs.map(r => r.attachmentId).filter((id): id is string => id !== null)` (the Map
dedupes). `<VIDEO_REF_n>` in the prompt indexes `ordinal`. UI: a window is two keyframe-picker points on the clip's
scrubber with the 3 s span enforced between them, up to three per clip; the upload chip carries a "3 windows" badge
rather than appearing three times.

### 16.5 `probe-omni.sh` notes

- **Lines 114–116 — jq `+` is a shallow merge.** When `TASK` is set, `{…} + { generation_config: { video_config: { task } } }`
  replaces the whole `generation_config`: `thinking_level`, `thinking_summaries`, `max_output_tokens` vanish for every
  task-mode run. `*` merges recursively. Nothing has hit it yet because no task run has been made.

```jq
} * (if $task == "" then {} else {generation_config: {video_config: {task: $task}}} end)
```

- **The parent id is hard-coded** (line 103) and the image entry is absent. `PARENT="${PARENT:-}"` →
  `previous_interaction_id` only when set; `IMAGE=1` → append the §15.4 third entry; `DELIVERY="${DELIVERY:-inline}"` on
  the video entry. The analyzer's `videos()` extracts `type: "video"` only — mirror it for `type: "image"` so a poster
  probe lands on disk.
- **Per-frame arrival times**: `curl --no-buffer` into a reader that stamps every `event:` line (`ts '%.s'` from
  moreutils, or three lines of python on stdin) puts a number on the thought-to-clip gap per resolution — the
  PROCESSING animation and `callDeadlineMs` want it. The 43 M-char `data:` line is one line either way.
- **Timing isn't persisted**: `TTFB` / `TOTAL` print and vanish. Two more argv into the python → `summary.json` carries
  `ttfbSeconds` / `totalSeconds` per resolution; the `callDeadlineMs` numbers and the `generationDurationMs`
  expectations come from exactly this.
- **Duplicate-history probe**, now cheap: same parent, `input` as an array —
  `[{ type: "user_input", content: [{ type: "video", uri: <parent clip's Files API uri> }, { type: "text", text }] }]` —
  and if `input_tokens_by_modality.video` lands near 2 × 59 k, §15.3 is closed.
- `max_output_tokens: 1040576` — a cap (CLAUDE.md: none, ever) and probably `1048576` misspelt; the product body sends
  none. The usage header says `probe-omni-video.sh`; the file is `probe-omni.sh`. The `request-1080p-1080p-16x9` dump is
  an arg-order slip (`model: "1080p"`).

### 16.6 Still open after this round

| question | how to settle |
|---|---|
| text output in `model_output` | never appeared beside video; a prompt that asks for narration, or the `text` entry first in the tuple |
| ~~thinking without `thinking_level`~~ | decided: on by default, summaries enabled (§16.7). The 18 Oct index-6 run reads as thinking on with summaries off, i.e. the provider default already thinks |
| ~~summaries before or after the render~~ | before (Andrew): the model reasons, flushes the summaries, then renders — §16.7 |
| same-stream image (§15.4) | `IMAGE=1` run; count image deltas; is `image_size: "2K"` accepted |
| `delivery: "uri"` on the Gemini API | one 4k run; what the delta carries, whether the uri is a Files API name |
| 360p | rerun without `tools` |
| third extension (40 s) | input video tokens ≈ 59 k (tail) or ≈ 120 k+ (whole parent) |
| stored-interaction retention / expired parent | an extend against a day-old id |
| read-back after a dropped stream | does `GET /interactions/{id}` carry the clip |
| PDF input (Andrew: likely, as images) | a document item on an I2V turn |

### 16.7 Thinking stays on, summaries enabled — and they flush first (Andrew, 2026-10-19)

The §15.4 config stands: `thinking_summaries: "auto"`, `thinking_level` from `interactionsThinkingConfig(model)`, ≈ 400
thought tokens a turn. Andrew: "they do flush, it's summaries then the video is returned, the model reasons through
making it." So the three summaries land in the first seconds and the clip a minute later. They are painted because reasoning is
the platform's consistency / quality bar, not a wait-filler: every lane leverages it and surfaces it — nano-banana 2.1 /
2 / pro reason extensively (surfaced as summaries) and answer with text and the generated image together. A video turn
meets the same bar, so §8's "ignored by name" line is wrong for `thought_summary`. `thought_signature` stays dropped (the
server holds it under `store: true`).

**Duration is recorded the way `xai/responses-api-linear.ts` records it** (Andrew: "a perfect example of handling
reasoning duration properly — never any dropped duration increments for individual reasoning messageBlocks, unlike other
providers with non-linear workup"). The mechanics to mirror, line for line:

| grok linear | the rule |
|---|---|
| 101–102 `trackedBlocks` / `activeBlock` | closed blocks are `ordinal === index`; one block is open at a time, with its own `startedAt` |
| 263–272 (and every close site) | a close is written inline where the wire ends a phase: `durationMs: Math.max(0, performance.now() - activeBlock.startedAt)`, `ordinal: trackedBlocks.length`, `satisfies ChatChunkAndResBlock`; a closed THINKING adds to the running sum and becomes `closedBlock` |
| 726 `activeBlock.content.length > 0` | an open block with no content is discarded with its clock — never pushed |
| 766–790 | every frame carries the open block live (`ordinal: trackedBlocks.length`, live `durationMs`); a block that closed this chunk goes out **once** with its final duration in its place (`closedFrameBlock ?? activeFrameBlock`); `thinkingDuration` = closed sum + the live THINKING clock |
| 836–844 | the artifact's frame goes out after the block that preceded it, never before |
| 1031–1057 | persist carries `messageBlocks: trackedBlocks`, `thinkingDuration`, `thinkingText` |

No closure helpers (`ensureActiveBlock` / `emitThinkingChunk` in interactions-sse.ts are the non-linear workup that drops
increments) — the closes are written out where they happen. `MessageBlockType` is `ENCRYPTED_THINKING | THINKING | TEXT
| IMAGE_GEN`: there is no video block; the clip is the attachment + `VideoGenJob` row and rides `videoGenFields`, so the
turn's blocks are the THINKING blocks and a TEXT block if text ever appears.

Omni's boundaries map onto grok's like this — a summary arrives whole, so it is the content of the block whose clock has
been running since the previous boundary, and that block closes on arrival; its `durationMs` is the reasoning that
produced it:

| omni event | grok analogue | what happens |
|---|---|---|
| `step.start` `{ type: "thought" }` | `reasoning_summary_part.added` | open THINKING, `startedAt = performance.now()` — boundary 0 |
| `step.delta` `thought_summary` (text) | `summary_text.delta` + `part.done` in one | `content += text`; close with its clock; sum += ; `closedBlock`; reopen an empty THINKING with `startedAt = now` — boundary i |
| `step.delta` `thought_signature` | — | nothing; the open empty block keeps its clock |
| `step.stop` (thought) | `part.done` with nothing open | an open block with content closes; the trailing empty one (last summary → signature → stop) is discarded with its clock, as 726 does |
| `step.delta` `text` (model_output) | `output_text.delta` | `activeBlock?.type !== "TEXT"` ⇒ close what is open, open TEXT; `content += text`; `chunk: text` frame with the live block |
| `step.delta` `video` | `output_item.added` (non-reasoning) | close what is open — text before the clip keeps its clock — then the one `data` string |
| `interaction.completed` | `response.completed` | close what is open (normally nothing) |

```ts
// §3 state — beside videoFragments / videoMime
const trackedBlocks = Array.of<ChatChunkAndResBlock>();
let activeBlock: GeminiActiveMessageBlock | undefined = undefined;   // { type: "THINKING" | "TEXT"; content: string; startedAt: number } — gemini/types.ts, the GrokActiveMessageBlock shape minus itemIds
let thinkingDurationMs = 0;
let thinkingDisplayAgg = "";

// §8 loop — per event: what closed, what streamed; frames at the bottom, exactly as grok's per-chunk `text` / `thinkingText` / `closedBlock`
for await (const event of stream) {
  let text: string | undefined = undefined;
  let thinkingText: string | undefined = undefined;
  let closedBlock: ChatChunkAndResBlock | undefined = undefined;

  switch (event.event_type) {
    case "interaction.created": { if (event.interaction.id) interactionId = event.interaction.id; break; }
    case "step.start": {
      if (event.step.type === "thought") {
        activeBlock = { type: "THINKING", content: "", startedAt: performance.now() };
      }
      break;
    }
    case "step.delta": {
      const delta = event.delta;
      if (event.metadata?.total_usage?.total_tokens) usage = event.metadata.total_usage.total_tokens;
      if (delta.type === "thought_summary") {
        const content = delta.content;
        if (content?.type === "text" && content.text) {
          if (activeBlock?.type !== "THINKING") {
            // a summary with no thought step.start before it: same as step.start
            if (activeBlock && activeBlock.content.length > 0) {
              const closed = {
                content: activeBlock.content, conversationId,
                durationMs: Math.max(0, performance.now() - activeBlock.startedAt),
                ordinal: trackedBlocks.length, type: activeBlock.type
              } satisfies ChatChunkAndResBlock;
              trackedBlocks.push(closed);
            }
            activeBlock = { type: "THINKING", content: "", startedAt: performance.now() };
          }
          activeBlock.content += content.text;
          // the summary is whole: the block closes on arrival with the clock that produced it
          const closed = {
            content: activeBlock.content, conversationId,
            durationMs: Math.max(0, performance.now() - activeBlock.startedAt),
            ordinal: trackedBlocks.length, type: "THINKING"
          } satisfies ChatChunkAndResBlock;
          trackedBlocks.push(closed);
          thinkingDurationMs += closed.durationMs;
          thinkingDisplayAgg += content.text;
          closedBlock = closed;
          thinkingText = content.text;
          // the next summary's clock starts now; if none comes, step.stop discards this empty block
          activeBlock = { type: "THINKING", content: "", startedAt: performance.now() };
        }
      } else if (delta.type === "text") {
        if (activeBlock?.type !== "TEXT") {
          if (activeBlock && activeBlock.content.length > 0) {
            const closed = {
              content: activeBlock.content, conversationId,
              durationMs: Math.max(0, performance.now() - activeBlock.startedAt),
              ordinal: trackedBlocks.length, type: activeBlock.type
            } satisfies ChatChunkAndResBlock;
            trackedBlocks.push(closed);
            if (closed.type === "THINKING") { thinkingDurationMs += closed.durationMs; closedBlock = closed; }
          }
          activeBlock = { type: "TEXT", content: "", startedAt: performance.now() };
        }
        activeBlock.content += delta.text;
        modelText += delta.text;
        text = delta.text;
      } else if (delta.type === "video") {
        // the clip ends whatever was open: text before it keeps its clock
        if (activeBlock && activeBlock.content.length > 0) {
          const closed = {
            content: activeBlock.content, conversationId,
            durationMs: Math.max(0, performance.now() - activeBlock.startedAt),
            ordinal: trackedBlocks.length, type: activeBlock.type
          } satisfies ChatChunkAndResBlock;
          trackedBlocks.push(closed);
          if (closed.type === "THINKING") { thinkingDurationMs += closed.durationMs; closedBlock = closed; }
        }
        activeBlock = undefined;
        if (delta.data) { videoFragments.push(delta.data); if (delta.mime_type) videoMime = delta.mime_type; }
        else if (delta.uri) { videoUri = delta.uri; videoMime = delta.mime_type ?? videoMime; }
      } else if (delta.type === "image") {
        /* §15.4 poster arm, unchanged */
      }
      // thought_signature: no arm — the open empty block keeps its clock until step.stop
      break;
    }
    case "step.stop": {
      if (activeBlock && activeBlock.content.length > 0) {
        const closed = {
          content: activeBlock.content, conversationId,
          durationMs: Math.max(0, performance.now() - activeBlock.startedAt),
          ordinal: trackedBlocks.length, type: activeBlock.type
        } satisfies ChatChunkAndResBlock;
        trackedBlocks.push(closed);
        if (closed.type === "THINKING") { thinkingDurationMs += closed.durationMs; closedBlock = closed; }
      }
      activeBlock = undefined;              // an empty one is discarded with its clock (grok 726)
      break;
    }
    case "interaction.completed": { /* §8 as written; close what is open the same way — normally nothing */ break; }
    case "error": { throw new Error(event.error?.message ?? "gemini omni video stream error"); }
    default: break;
  }

  // frames — grok 766–834: the open block rides live; a block that closed this event goes out once in its place
  const activeBlockDuration = activeBlock ? Math.max(0, performance.now() - activeBlock.startedAt) : 0;
  const activeFrameBlock = activeBlock
    ? { type: activeBlock.type, content: activeBlock.content, ordinal: trackedBlocks.length, conversationId, durationMs: activeBlockDuration }
    : undefined;
  const thinkingDuration = thinkingDurationMs + (activeBlock?.type === "THINKING" ? activeBlockDuration : 0);

  if (thinkingText || closedBlock) {
    const thinkingFrame = {
      type: "ai_chat_chunk", conversationId, userId, userMsgId, title, provider, model, systemPrompt, temperature, topP,
      isThinking: true, thinkingText,
      thinkingDuration: thinkingDuration > 0 ? thinkingDuration : undefined,
      messageBlocks: closedBlock ?? activeFrameBlock,
      imgGenEnabled: false, videoGenEnabled: true, done: false      // no videoGenFields: a chunk is ONE block
    } as const satisfies EventTypeMap["ai_chat_chunk"];
    ws.send(JSON.stringify(thinkingFrame));
    void this.redis.publishTypedEvent(streamChannel, "ai_chat_chunk", thinkingFrame);
  }
  if (text) {
    const textFrame = {
      type: "ai_chat_chunk", conversationId, userId, userMsgId, title, provider, model, systemPrompt, temperature, topP,
      isThinking: false, chunk: text,
      thinkingDuration: thinkingDurationMs > 0 ? thinkingDurationMs : undefined,
      messageBlocks: activeFrameBlock,
      imgGenEnabled: false, videoGenEnabled: true, done: false
    } as const satisfies EventTypeMap["ai_chat_chunk"];
    ws.send(JSON.stringify(textFrame));
    void this.redis.publishTypedEvent(streamChannel, "ai_chat_chunk", textFrame);
  }
}
```

The PROCESSING frame still goes out before the call; the client's video block sits at PROCESSING while the THINKING
blocks close one by one beside it, each with its own clock, the running `thinkingDuration` never stepping backwards.
The PERSISTING frame and the §11 persist then carry the blocks:

```ts
// §11 — the blocks replace the single placeholder TEXT block; the prompt-as-TEXT fallback keeps its place at the next ordinal
if (modelText.length === 0) {
  trackedBlocks.push({ type: "TEXT", content: prompt, ordinal: trackedBlocks.length, conversationId, durationMs: 0 });
}
const d = await this.prisma.handleAiChatResponse({
  /* §11 as written */
  chunk: modelText.length > 0 ? modelText : prompt,
  messageBlocks: trackedBlocks,
  thinkingDuration: thinkingDurationMs > 0 ? thinkingDurationMs : undefined,
  thinkingText: thinkingDisplayAgg.length > 0 ? thinkingDisplayAgg : undefined
});
// responseFrame: the same three fields beside videoGenFields
```

| ordinal | block | clock |
|---|---|---|
| 0 | THINKING "**Crafting the Vision**…" | thought `step.start` → summary 1 |
| 1 | THINKING "**Defining the Scenario**…" | summary 1 → summary 2 |
| 2 | THINKING "**Finalizing the Composition**…" | summary 2 → summary 3 |
| 3 | TEXT (model text, or the prompt) | text deltas, or 0 |
| — | the clip | `videoGenFields` + the attachment + `VideoGenJob` (`generationDurationMs`, `uploadDurationMs`) — not a block |

Same bar for text: nano-banana answers with text beside the image, so a `text` delta in `model_output` is a TEXT block
with its own clock and `chunk` frames, never a silent `modelText +=` — §8's "no per-token frame: the clip is the payload"
comment goes with the "ignored by name" one. None has appeared yet (§16.1).
