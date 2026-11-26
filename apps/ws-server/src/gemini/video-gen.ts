import { tmpdir } from "node:os";
import { resolve } from "node:path";
import type {
  ModelOutputImage,
  ProviderGeminiChatRequestEntity
} from "@/gemini/types.ts";
import type { LocalToolBroker } from "@/local-tools/local-tool-broker.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { ExpandedImgSpecs } from "@d0paminedriven/fs";
import type { Interactions } from "@google/genai";
import { GeminiInteractionsSseService } from "@/gemini/interactions-sse.ts";
import { FileState } from "@google/genai";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type { S3Storage } from "@slipstream/storage-s3";
import type {
  AIChatResponseVideoGenFields,
  AttachmentSingleton,
  ChatChunkAndResBlock,
  EventTypeMap
} from "@slipstream/types";
import { WAVEFORM_PEAK_COUNT } from "@slipstream/types";

/**
 * the omni lane, linear — the pattern of xai/responses-api-linear.ts over
 * the SSE service: one long method, state as lets at the top, every frame a
 * named const, ws.send + redis.publishTypedEvent inline. Nothing from the
 * SSE file's round loop, tool roster, closure helpers, or history formatter
 * applies: a video generation is not a conversation turn the model can use,
 * and previous_interaction_id (store: true) is the only continuity that
 * matters
 */
export class GeminiVideoGenService extends GeminiInteractionsSseService {
  protected readonly cuid2: Promise<() => string>;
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
    super(
      logger,
      prisma,
      store,
      redis,
      s3,
      memoryService,
      apiKey,
      localToolBroker
    );
    this.cuid2 = import("@paralleldrive/cuid2").then(t => t.createId);
  }

  protected async handleGeminiVideoGenRequest({
    conversationId,
    userMsgId,
    streamChannel,
    userId,
    ws,
    apiKey,
    msgs,
    model: m = "gemini-omni-1.1-flash",
    // these ride the frames; none reach the omni body
    systemPrompt,
    temperature,
    topP,
    // attachments bound to the persisted request message, by asset type —
    // read off the DB return, not the client
    audioCounts,
    videoCounts,
    imgCounts,
    title,
    videoGenFields,
    jobId,
    requestMessageId
  }: ProviderGeminiChatRequestEntity) {
    if (!this.isOmniFam(m)) {
      throw new Error(
        `non-omni model passed to handleGeminiVideoGenRequest ${m}`
      );
    }
    const model = m;
    const provider = "gemini" as const;

    // generationDuration clock: dispatch → bytes in hand
    const tInitial = performance.now();
    let uploadtInitial = 0,
      uploadtDelta = 0,
      usage = 0;
    // store: true → a real id → generationGroupId / providerJobId / responseOutput
    let interactionId: string | undefined = undefined;
    // echoed on interaction.completed (alias → concrete)
    let actualModel: string | undefined = undefined;
    // omni's text delta, if any → VideoGenOutput.content + the TEXT block
    let modelText = "";
    // base64 pieces; Buffer.concat AFTER the stream, never string-concat
    const videoFragments = Array.of<string>();
    let videoMime: string | undefined = undefined;
    // delivery: "uri" fallback (Files API download url)
    let videoUri: string | undefined = undefined;
    const gemini = this.getClient(apiKey);

    try {
      if (!jobId || !requestMessageId || !videoGenFields) {
        throw new Error(
          `video turn without a job, request message, or fields: ${conversationId}`
        );
      }
      // the user's prompt is the last message's content, not the formatted
      // history
      const prompt = msgs.at(-1)?.content ?? "";

      // validators from the package, not re-derived — the same calls the
      // request workup made, so the body and the job row agree by construction
      const videoGen = this.prisma.videoGen;
      const {
        isExtension,
        isConsistent,
        intent,
        setIntent,
        requestedMode,
        counts
      } = videoGen.videoGenJobHelper(provider, model, videoGenFields);
      // the job row holds the float; the body takes the label — one decision,
      // epimerized
      const aspectRatio = videoGen.epimerizeAR(
        videoGen.aspectRatioValidation(provider, model, videoGenFields)
      );

      // the roles the request names can point at any earlier turn's rows, so
      // the request message's own counts cannot gate the read — but an asset
      // bound to this message that no role names is a client bug worth seeing
      const namedVideos = counts.sourceVideo + counts.videoRefs;
      const namedImages =
        counts.sourceImage +
        counts.firstFrame +
        counts.lastFrame +
        counts.imageRefs;
      if (
        videoCounts > namedVideos ||
        imgCounts > namedImages ||
        audioCounts > counts.audioRefs
      ) {
        this.logger.warn(
          {
            jobId,
            attached: { videoCounts, imgCounts, audioCounts },
            named: { namedVideos, namedImages, audioRefs: counts.audioRefs }
          },
          "video turn attached assets the request does not name"
        );
      }
      const resolution = videoGen.resolutionValidation(
        provider,
        model,
        videoGenFields
      );
      const durationSeconds = videoGen.durationValidation(
        provider,
        model,
        videoGenFields
      );

      // the attachments: the counts the workup computed say what to expect —
      // the same numbers that gated the job row. One read, then every named
      // asset must resolve; a miss is an error, not a skip
      const imageRefs: readonly string[] = videoGenFields.imageRefs ?? [];
      const videoRefs = videoGenFields.videoRefs ?? [];
      const expectedAssets =
        counts.sourceVideo +
        counts.sourceImage +
        counts.firstFrame +
        counts.lastFrame +
        counts.imageRefs +
        counts.videoRefs;
      const rows = Array.of<AttachmentSingleton<true>>();
      if (expectedAssets > 0) {
        const attachmentIds = [
          videoGenFields.sourceVideoAttachmentId,
          videoGenFields.sourceImageAttachmentId,
          videoGenFields.firstFrameAttachmentId,
          videoGenFields.lastFrameAttachmentId,
          ...imageRefs,
          ...videoRefs
        ].filter(id => typeof id === "string");
        rows.push(
          ...((await this.prisma.attachmentsByIds(
            userId,
            attachmentIds
          )) satisfies AttachmentSingleton<true>[])
        );
        const uniqueIds = new Set(attachmentIds).size;
        if (rows.length !== uniqueIds) {
          throw new Error(
            `job ${jobId} names ${uniqueIds} attachments, ${rows.length} resolved`
          );
        }
      }
      const byId = new Map(rows.map(r => [r.id, r] as const));

      // the source clip (edit / extend): its length gate reads the metadata
      // the upload lane / the generated lane already wrote, and the turn
      // that made a generated clip is the previous_interaction_id
      let sourceVideo: AttachmentSingleton<true> | undefined;
      if (counts.sourceVideo === 1 && videoGenFields.sourceVideoAttachmentId) {
        sourceVideo = byId.get(videoGenFields.sourceVideoAttachmentId);
        if (!sourceVideo) {
          throw new Error(
            `source video ${videoGenFields.sourceVideoAttachmentId} did not resolve for job ${jobId}`
          );
        }
        const srcMs = sourceVideo.video?.duration ?? 0;
        if (isExtension && srcMs > 10_000) {
          throw new Error(
            `omni extension source must be ≤ 10 s, got ${srcMs} ms`
          );
        }
      } else {
        sourceVideo = undefined;
      }

      // previous_interaction_id comes out of the history already in hand —
      // msgs is the conversation as the request persistence returned it.
      // Message.responseOutput is a per-provider wildcard, so only a gemini
      // AI turn's value is an interaction id: the turn that made the source
      // clip when the request names one, else the last omni video turn
      let previousInteractionId: string | undefined;
      if (counts.sourceVideo === 1 && videoGenFields.sourceVideoAttachmentId) {
        const sourceTurn = msgs.findLast(
          t =>
            t.senderType === "AI" &&
            t.provider === "GEMINI" &&
            t.attachments.some(
              a => a.id === videoGenFields.sourceVideoAttachmentId
            )
        );
        previousInteractionId = sourceTurn?.responseOutput ?? undefined;
      } else {
        const lastOmniTurn = msgs.findLast(
          t =>
            t.senderType === "AI" &&
            t.provider === "GEMINI" &&
            t.messageType === "VIDEO_GEN" &&
            typeof t.model === "string" &&
            this.isOmniFam(t.model)
        );
        previousInteractionId = lastOmniTurn?.responseOutput ?? undefined;
      }

      // content items + the preamble. Images ride inline (fetch → base64);
      // videos must be uri, so the source clip and the video references go
      // through the Files API first. compat is for models: the provider gets
      // the converted object when one exists
      const input = Array.of<Interactions.Content>();
      const sources = Array.of<string>();
      const references = Array.of<string>();
      let imageN = 0,
        videoN = 0;

      // the I2V still: a pinned first frame is tagged; a bare source image's
      // role is the model's call
      if (counts.firstFrame === 1 && videoGenFields.firstFrameAttachmentId) {
        const row = byId.get(videoGenFields.firstFrameAttachmentId);
        const url = row?.compatCdnUrl ?? row?.cdnUrl;
        if (!row || !url) {
          throw new Error(
            `first frame ${videoGenFields.firstFrameAttachmentId} did not resolve for job ${jobId}`
          );
        }
        const res = await fetch(url);
        input.push({
          type: "image",
          data: Buffer.from(await res.arrayBuffer()).toString("base64"),
          mime_type: row.mime ?? "image/png"
        });
        imageN += 1;
        sources.push(`<FIRST_FRAME>@Image${imageN}`);
      } else if (
        counts.sourceImage === 1 &&
        videoGenFields.sourceImageAttachmentId
      ) {
        const row = byId.get(videoGenFields.sourceImageAttachmentId);
        const url = row?.compatCdnUrl ?? row?.cdnUrl;
        if (!row || !url) {
          throw new Error(
            `source image ${videoGenFields.sourceImageAttachmentId} did not resolve for job ${jobId}`
          );
        }
        const res = await fetch(url);
        input.push({
          type: "image",
          data: Buffer.from(await res.arrayBuffer()).toString("base64"),
          mime_type: row.mime ?? "image/png"
        });
        imageN += 1;
      }

      // <LAST_FRAME> is only valid with a <FIRST_FRAME>
      if (
        counts.lastFrame === 1 &&
        counts.firstFrame === 1 &&
        videoGenFields.lastFrameAttachmentId
      ) {
        const row = byId.get(videoGenFields.lastFrameAttachmentId);
        const url = row?.compatCdnUrl ?? row?.cdnUrl;
        if (!row || !url) {
          throw new Error(
            `last frame ${videoGenFields.lastFrameAttachmentId} did not resolve for job ${jobId}`
          );
        }
        const res = await fetch(url);
        input.push({
          type: "image",
          data: Buffer.from(await res.arrayBuffer()).toString("base64"),
          mime_type: row.mime ?? "image/png"
        });
        imageN += 1;
        sources.push(`<LAST_FRAME>@Image${imageN}`);
      }

      if (counts.imageRefs > 0) {
        for (const [k, id] of imageRefs.entries()) {
          const row = byId.get(id);
          const url = row?.compatCdnUrl ?? row?.cdnUrl;
          if (!row || !url) {
            throw new Error(
              `image ref ${k} (${id}) did not resolve for job ${jobId}`
            );
          }
          const res = await fetch(url);
          input.push({
            type: "image",
            data: Buffer.from(await res.arrayBuffer()).toString("base64"),
            mime_type: row.mime ?? "image/png"
          });
          imageN += 1;
          references.push(`<IMAGE_REF_${k}>@Image${imageN}`);
        }
      }

      // the clip being edited or extended rides untagged, first
      if (sourceVideo) {
        const tmp = await this.prisma.fetchRemoteToTmp("GEMINI", sourceVideo);
        let file = await gemini.files.upload({
          file: tmp.absTmpPath,
          config: { mimeType: tmp.mime, displayName: tmp.safeFilename }
        });
        while (file.state === FileState.PROCESSING) {
          await new Promise<void>(r => setTimeout(r, 2000));
          file = await gemini.files.get({ name: file.name ?? "" });
        }
        this.prisma.cleanupTmpPostupload(
          "GEMINI",
          tmp.absTmpPath,
          tmp.tmpUniquename
        );
        input.push({ type: "video", uri: file.uri ?? "", mime_type: tmp.mime });
        videoN += 1;
      }

      if (counts.videoRefs > 0) {
        for (const [k, id] of videoRefs.entries()) {
          const row = byId.get(id);
          if (!row) {
            throw new Error(
              `video ref ${k} (${id}) did not resolve for job ${jobId}`
            );
          }
          const tmp = await this.prisma.fetchRemoteToTmp("GEMINI", row);
          let file = await gemini.files.upload({
            file: tmp.absTmpPath,
            config: { mimeType: tmp.mime, displayName: tmp.safeFilename }
          });
          while (file.state === FileState.PROCESSING) {
            await new Promise<void>(r => setTimeout(r, 2000));
            file = await gemini.files.get({ name: file.name ?? "" });
          }
          this.prisma.cleanupTmpPostupload(
            "GEMINI",
            tmp.absTmpPath,
            tmp.tmpUniquename
          );
          input.push({
            type: "video",
            uri: file.uri ?? "",
            mime_type: tmp.mime
          });
          videoN += 1;
          references.push(`<VIDEO_REF_${k}>@Video${videoN}`);
        }
      }

      const preamble = [
        sources.length > 0 ? `[# Sources ${sources.join(" ")}]` : "",
        references.length > 0 ? `[# References ${references.join(" ")}]` : ""
      ]
        .filter(s => s.length > 0)
        .join(" ");
      input.push({
        type: "text",
        text: preamble.length > 0 ? `${preamble} ${prompt}` : prompt
      });

      // the request — no system_instruction, no tools, no sampling knobs.
      // store: true is the single exception to store: false —
      // previous_interaction_id needs it
      const params = {
        model,
        store: true,
        input,
        response_format: [
          {
            type: "video",
            aspect_ratio: aspectRatio,
            resolution,
            delivery: "inline",
            ...(durationSeconds ? { duration: `${durationSeconds}` } : {})
          },
          { type: "text" }
        ],
        ...(setIntent
          ? { generation_config: { video_config: { task: intent } } }
          : {}),
        ...(previousInteractionId
          ? { previous_interaction_id: previousInteractionId }
          : {}),
        stream: true
      } satisfies Interactions.CreateModelInteractionParamsStreaming;

      // omni sends nothing until the clip is done, so one PROCESSING frame
      // goes out before the call and the client animates from createdAt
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

      this.logger.info(
        {
          jobId,
          model,
          intent,
          setIntent,
          requestedMode,
          isConsistent,
          counts,
          attached: { videoCounts, imgCounts, audioCounts },
          aspectRatio,
          resolution,
          durationSeconds,
          imageItems: imageN,
          videoItems: videoN,
          previousInteractionId
        },
        "gemini omni video request dispatched"
      );

      const stream = await gemini.interactions.create(params);

      for await (const event of stream) {
        switch (event.event_type) {
          case "interaction.created": {
            if (event.interaction.id) {
              interactionId = event.interaction.id;
            }
            break;
          }
          case "step.delta": {
            const delta = event.delta;
            if (event.metadata?.total_usage?.total_tokens) {
              usage = event.metadata.total_usage.total_tokens;
            }
            if (delta.type === "text") {
              // no per-token frame: the clip is the payload
              modelText += delta.text;
            } else if (delta.type === "video") {
              if (delta.data) {
                videoFragments.push(delta.data);
                if (delta.mime_type) {
                  videoMime = delta.mime_type;
                }
              } else if (delta.uri) {
                videoUri = delta.uri;
                videoMime = delta.mime_type ?? videoMime;
              }
            }
            // thought_summary / thought_signature: nothing to show for a
            // video turn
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
            if (event.interaction.status !== "completed") {
              this.logger.warn(
                { status: event.interaction.status, jobId },
                "gemini omni video interaction finished in a non-completed status"
              );
            }
            break;
          }
          case "error": {
            throw new Error(
              event.error?.message ??
                `gemini omni video stream error${event.error?.code ? ` (${event.error.code})` : ""}`
            );
          }
          default: {
            // status_update, step.start, step.stop: nothing to do
            break;
          }
        }
      }

      // store: true → the interaction id is real. It is generationGroupId on
      // both rows here and Message.responseOutput at persist, which is how the
      // next edit / extend turn reads its previous_interaction_id
      if (!interactionId) {
        throw new Error("omni returned no interaction id (store: true)");
      }
      // seriesId is ours: the 24-char cuid2 the url parser keys on — the
      // filename stem, itemId, and Attachment.seriesId on both rows
      const seriesId = (await this.cuid2)();

      // bytes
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

      // specs, keyframes, waveform (coverArt is null on omni output — the
      // poster comes from nano-banana below)
      const analysis = await this.prisma.extractor.analyzeVideoBuffer(
        videoBuffer,
        { peakCount: WAVEFORM_PEAK_COUNT }
      );
      const { specs } = analysis;
      const mime = videoMime ?? specs.mime;
      const ext = specs.ext;
      const filename = `${seriesId}.${ext}`;

      uploadtInitial = performance.now();
      const rt = await this.s3.uploadGenerated(
        videoBuffer,
        this.prisma.isProd,
        {
          contentType: mime,
          filename,
          userId,
          size: videoBuffer.byteLength,
          conversationId,
          origin: "GENERATED"
        }
      );
      uploadtDelta = performance.now() - uploadtInitial;

      this.logger.info(
        {
          jobId,
          seriesId,
          interactionId,
          actualModel,
          generationDuration,
          uploadDuration: uploadtDelta,
          bytes: videoBuffer.byteLength,
          durationMs: specs.durationMs,
          width: specs.displayWidth ?? specs.width,
          height: specs.displayHeight ?? specs.height,
          waveformStatus: analysis.waveformStatus
        },
        "gemini omni clip persisted to s3"
      );

      // the poster — PROVIDER, nano-banana-2.1 video-to-image, blocking in
      // the first cut: the clip goes to the Files API (bytes already in hand
      // → tmp → upload → poll), then one non-streaming interaction
      const posterTmpName = this.prisma.extractor.uniqueTmpName(
        `gemini-poster-${seriesId}`,
        ext
      );
      const posterTmpAbs = resolve(tmpdir(), posterTmpName);
      this.prisma.extractor.withWs(posterTmpAbs, videoBuffer);
      let clipFile = await gemini.files.upload({
        file: posterTmpAbs,
        config: { mimeType: mime, displayName: filename }
      });
      while (clipFile.state === FileState.PROCESSING) {
        await new Promise<void>(r => setTimeout(r, 2000));
        clipFile = await gemini.files.get({ name: clipFile.name ?? "" });
      }
      this.prisma.cleanupTmpPostupload("GEMINI", posterTmpAbs, posterTmpName);

      const posterInteraction = await gemini.interactions.create({
        model: "gemini-nano-banana-2.1",
        input: [
          { type: "video", uri: clipFile.uri ?? "", mime_type: mime },
          { type: "text", text: this.posterPrompt }
        ],
        response_format: { type: "image", aspect_ratio: aspectRatio },
        store: false
      });
      let posterImage: ModelOutputImage | undefined = undefined;
      for (const step of posterInteraction.steps ?? []) {
        if (step.type !== "model_output") continue;
        for (const c of step.content ?? []) {
          if (c.type === "image" && c.data) {
            posterImage = c;
          }
        }
      }
      if (!posterImage?.data) {
        throw new Error("nano-banana returned no poster");
      }

      const posterBuffer = Buffer.from(posterImage.data, "base64");
      const posterSpecs = (await this.prisma.extractor.extractRemote(
        posterBuffer,
        4096 * 48
      )) as ExpandedImgSpecs;
      const posterMime =
        posterImage.mime_type ??
        posterSpecs.contentType ??
        this.prisma.getGenMime(posterSpecs.format);
      // the same filename as the clip; the timestamp and the extension differ
      const posterFilename = `${seriesId}.${posterSpecs.format}`;

      const posterUploadtInitial = performance.now();
      const posterRt = await this.s3.uploadGenerated(
        posterBuffer,
        this.prisma.isProd,
        {
          contentType: posterMime,
          filename: posterFilename,
          userId,
          size: posterBuffer.byteLength,
          conversationId,
          origin: "GENERATED"
        }
      );
      const posterUploadtDelta = performance.now() - posterUploadtInitial;

      // the envelope — both rows sans ids, the persist mints the poster first
      // and connects it from the video's nested create
      const poster = this.prisma.posterPostUploadObj({
        specs: posterSpecs,
        s3RTHelper: posterRt,
        userId,
        jobId,
        seriesId,
        requestMessageId,
        generationGroupId: interactionId,
        filename: posterFilename,
        mime: posterMime,
        size: posterBuffer.byteLength,
        source: "PROVIDER",
        timestampMs: null,
        generatingModel: "gemini-nano-banana-2.1",
        generatingProvider: "GEMINI",
        facilitatingModel: model,
        uploadDuration: posterUploadtDelta
      });

      const video = this.prisma.videoPostUploadObj({
        analysis,
        s3RTHelper: rt,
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
          width: posterSpecs.width,
          height: posterSpecs.height
        },
        uploadDuration: uploadtDelta
      });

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

      // one TEXT block: omni's text when it sent any, else the prompt
      const textBlock = {
        type: "TEXT",
        content: modelText.length > 0 ? modelText : prompt,
        ordinal: 0,
        conversationId,
        durationMs: 0
      } satisfies ChatChunkAndResBlock<"TEXT">;

      const d = await this.prisma.handleAiChatResponse({
        chunk: textBlock.content,
        conversationId,
        done: true,
        jobId,
        requestMessageId,
        usage,
        // Message.responseOutput ← the stored interaction id (edit / extend later)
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
        messageBlocks: [textBlock]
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
        chunk: textBlock.content,
        messageBlocks: [textBlock],
        imgGenEnabled: false,
        videoGenEnabled: true,
        videoGenFields: videoGenFieldsOut,
        done: true
      } satisfies EventTypeMap["ai_chat_response"];
      ws.send(JSON.stringify(responseFrame));
      void this.redis.publishTypedEvent(
        streamChannel,
        "ai_chat_response",
        responseFrame
      );
      void this.redis.del(`stream:state:${conversationId}`);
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

      // the job row's terminal state, so a failed turn is not QUEUED forever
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
