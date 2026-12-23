import type { ProviderGeminiChatRequestEntity } from "@/gemini/types.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import { GeminiInteractionsService } from "@/gemini/interactions.ts";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type { S3Storage } from "@slipstream/storage-s3";
import type {
  AIChatResponseVideoGenFields,
  ChatChunkAndResBlock,
  EventTypeMap
} from "@slipstream/types";
import { WAVEFORM_PEAK_COUNT } from "@slipstream/types";

interface OmniActiveMessageBlock {
  content: string;
  startedAt: number;
  type: "THINKING" | "TEXT";
}

/**
 * the omni video lane, linear — the pattern of xai/responses-api-linear.ts:
 * one long method, state as lets at the top, every block close written where
 * the wire ends a phase, every frame a named const. interactionOmni builds
 * the request; this owns everything after it
 */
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

  // the two placeholder THINKING blocks: one from the moment Google accepts
  // the request until omni starts reasoning, one from the end of its
  // reasoning until the clip arrives. Each is a real block with a real clock
  protected generatingTag = "*Generating Video...*" as const;
  protected renderingTag = "*Rendering Video...*" as const;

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
      throw new Error(
        `non-omni model passed to handleGeminiVideoGenRequest ${m}`
      );
    }
    const model = m;
    const provider = "gemini" as const;

    // generationDuration clock: dispatch -> bytes in hand
    const tInitial = performance.now();
    let uploadtInitial = 0,
      uploadtDelta = 0,
      usage = 0;
    // store: true -> a real id -> generationGroupId / Message.responseOutput
    let interactionId: string | undefined = undefined;
    // echoed on interaction.completed (alias -> concrete)
    let actualModel: string | undefined = undefined;
    // omni's text delta, if any -> VideoGenOutput.content + the TEXT block
    let modelText = "";
    // base64 pieces; Buffer.concat AFTER the stream, never string-concat
    const videoFragments = Array.of<string>();
    let videoMime: string | undefined = undefined;
    // delivery: "uri" fallback (Files API download url)
    let videoUri: string | undefined = undefined;

    // block accounting, as in xai/responses-api-linear.ts: the closed blocks
    // (ordinal === index) and the one being written. Closing is written out
    // inline wherever the wire ends a phase
    const trackedBlocks = Array.of<ChatChunkAndResBlock>();
    let activeBlock: OmniActiveMessageBlock | undefined = undefined;
    let thinkingDurationMs = 0;
    let thinkingDisplayAgg = "";
    // the SSE index of omni's thought step; its step.stop is where the render
    // wait begins
    let thoughtStepIndex: number | undefined = undefined;

    const gemini = this.getClient(apiKey);

    try {
      if (!jobId || !requestMessageId || !videoGenFields) {
        throw new Error(
          `video turn without a job, request message, or fields: ${conversationId}`
        );
      }
      // omni chains on the previous response id, for turns in succession only:
      // the turn right before this request must be an omni clip. Its stored
      // interaction (Message.responseOutput, a bare id) already holds every
      // earlier turn, so only this turn is sent with it. Any gap -> no parent,
      // and interactionOmni sends the whole conversation, as for chat models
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

      // the request: validators, input, response_format, generation_config.
      // No gate on the kind of request: omni infers text-to-video,
      // image-to-video or extension from its inputs and the prompt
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

      this.logger.info(
        {
          jobId,
          model,
          previousInteractionId,
          attached: { videoCounts, imgCounts, audioCounts, docCounts },
          responseFormat: params.response_format,
          task: params.generation_config.video_config?.task
        },
        "gemini omni video request dispatched"
      );

      const stream = await gemini.interactions.create(params);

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
            // Google has accepted the request. A THINKING block opens here so
            // the turn paints from its first frame even if omni never
            // reasons; its clock runs like any other block's
            thinkingText = this.generatingTag;
            activeBlock = {
              type: "THINKING",
              content: thinkingText,
              startedAt: performance.now()
            };
            // the flat thinkingText keeps a blank line between the tag and
            // whatever reasoning follows it
            thinkingDisplayAgg += `${thinkingText}\n\n`;
            break;
          }
          case "step.start": {
            if (event.step.type === "thought") {
              thoughtStepIndex = event.index;
              // omni has started reasoning: whatever is open (the generating
              // block) closes with its clock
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
              // the first summary's block; its clock runs from here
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
                if (
                  activeBlock?.type !== "THINKING" ||
                  activeBlock.content.length > 0
                ) {
                  // a summary with no thought step.start before it, so the
                  // open block is not the empty one a summary lands in: close
                  // it with its clock, same as step.start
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
                    }
                  }
                  activeBlock = {
                    type: "THINKING",
                    content: "",
                    startedAt: performance.now()
                  };
                }
                activeBlock.content += content.text;
                // a summary arrives whole: the block closes on arrival, with
                // the clock that has run since the previous boundary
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
                // step.stop discards this empty block with its clock
                activeBlock = {
                  type: "THINKING",
                  content: "",
                  startedAt: performance.now()
                };
              }
            } else if (delta.type === "text") {
              if (activeBlock?.type !== "TEXT") {
                // text after a THINKING opens a fresh TEXT block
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
            // thought_signature: no arm. The open empty block keeps its clock
            // until step.stop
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
            // an empty block is discarded with its clock, never pushed
            activeBlock = undefined;
            if (event.index === thoughtStepIndex) {
              // omni's reasoning is over and the render begins: about a
              // minute with nothing on the wire. A THINKING block is held
              // open through it so the wait paints and its time is counted;
              // the clip's delta closes it
              thinkingText = this.renderingTag;
              activeBlock = {
                type: "THINKING",
                content: thinkingText,
                startedAt: performance.now()
              };
              thinkingDisplayAgg +=
                thinkingDisplayAgg.length > 0 &&
                !thinkingDisplayAgg.endsWith("\n")
                  ? `\n\n${thinkingText}`
                  : thinkingText;
            }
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
            // the turn is over: close whatever is open (normally nothing)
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
              event.error?.message ??
                `gemini omni video stream error${event.error?.code ? ` (${event.error.code})` : ""}`
            );
          }
          default: {
            // status_update: nothing to do
            break;
          }
        }

        // frames: whatever is open rides on every frame with a live ordinal
        // and duration; a block that closed this event goes out once with its
        // final duration in place of it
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

      // store: true -> the interaction id is real. It is generationGroupId on
      // both rows and Message.responseOutput at persist, which is how a
      // follow-up right after this turn reads its previous_interaction_id
      if (!interactionId) {
        throw new Error("omni returned no interaction id (store: true)");
      }
      // ours, minted as xai/responses-api-linear.ts mints its series: one
      // cuid2 for the clip (ordinal 0) and its poster (ordinal 1)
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

      // specs, keyframes, waveform
      const analysis = await this.prisma.extractor.analyzeVideoBuffer(
        videoBuffer,
        { peakCount: WAVEFORM_PEAK_COUNT }
      );
      const { specs } = analysis;
      const mime = videoMime ?? specs.mime;
      const ext = specs.ext;
      const filename = `${seriesId}-0.${ext}`;

      // the poster: one keyframe of the clip, decoded locally. Before either
      // upload, so a clip with no usable poster leaves nothing in the bucket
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

      this.logger.info(
        {
          jobId,
          seriesId,
          cdnUrl: rt.cdnUrl,
          posterCdnUrl: posterRt.cdnUrl,
          interactionId,
          actualModel,
          generationDuration,
          uploadDuration: uploadtDelta,
          posterUploadDuration: posterUploadtDelta,
          bytes: videoBuffer.byteLength,
          posterBytes: posterBuffer.byteLength,
          durationMs: specs.durationMs,
          width: specs.displayWidth ?? specs.width,
          height: specs.displayHeight ?? specs.height,
          waveformStatus: analysis.waveformStatus,
          thinkingBlocks: trackedBlocks.length,
          thinkingDurationMs
        },
        "gemini omni clip and poster persisted to s3"
      );

      // the envelopes: both rows sans ids. The persist creates the poster
      // first and connects it from the clip's rows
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

      // the clip joins the block system the way an image does: one closed
      // VIDEO_GEN block after the THINKING blocks and omni's own TEXT. It
      // carries no url here; the persist reads the clip's url and size from
      // videoGenFields and ties the clip and its poster to the block
      trackedBlocks.push({
        type: "VIDEO_GEN",
        genMode: "JOB",
        content: "",
        durationMs: 0,
        ordinal: trackedBlocks.length,
        conversationId
      } satisfies ChatChunkAndResBlock);

      const d = await this.prisma.handleAiChatResponse({
        chunk: modelText,
        conversationId,
        done: true,
        jobId,
        requestMessageId,
        usage,
        // Message.responseOutput <- the stored interaction id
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
        chunk: modelText,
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
    } catch (err) {
      const message = this.prisma.safeErrMsg(err);
      // the one place a failed video turn shows up in the server log
      this.logger.error(
        { jobId, conversationId, model, err: message },
        "gemini omni video turn failed"
      );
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
