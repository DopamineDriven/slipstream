import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type { ImageGenPartialArr } from "@/openai/types.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type {
  ProviderOpenaiRequestEntity,
  S3FinalizePayload
} from "@/types/index.ts";
import type { ImageFacts, Mime, Specs } from "@d0paminedriven/mimedown";
import type { OpenAI } from "openai";
import { OpenAIGPTImageService } from "@/openai/gpt-image.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type { S3Storage } from "@slipstream/storage-s3";
import type {
  AIChatResponseImgGenSubFields,
  ChatChunkAndResBlock,
  ChatChunkAndResMsgBlock,
  EventTypeMap,
  GptImageAndFacilitatorsImgGenWorkupRT
} from "@slipstream/types";

interface OpenAIImgGenActiveMessageBlock {
  content: string;
  startedAt: number;
  type: "THINKING" | "TEXT";
}

interface OpenAIImgGenFinalizedMessageBlock {
  content: string;
  durationMs: number;
  ordinal: number;
  type: $Enums.MessageBlockType;
}

export class OpenAIResponsesImgGenService extends OpenAIGPTImageService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    userStoreVector: UserStoreVectorService,
    s3: S3Storage,
    redis: EnhancedRedisPubSub,
    apiKey: string,
    memoryStore: ConversationMemoryVectorService
  ) {
    super(logger, prisma, userStoreVector, s3, redis, apiKey, memoryStore);
  }

  protected async executeFunctionToolCall(
    userId: string,
    conversationId: string,
    toolCall: OpenAI.Responses.ResponseFunctionToolCall
  ) {
    const toolName = toolCall.name;
    try {
      if (toolName === "user_store_search") {
        const input = this.userStoreVector.parseUserStoreInput(
          toolCall.arguments,
          toolName
        );
        const output = await this.userStoreVector.executeFileSearch(
          userId,
          input
        );
        return {
          type: "function_call_output",
          call_id: toolCall.call_id,
          output
        } as const satisfies OpenAI.Responses.ResponseInputItem.FunctionCallOutput;
      }

      if (toolName === "conversation_memory_search") {
        const parsed = this.userStoreVector.parseUserStoreArgs(
          toolCall.arguments,
          toolName
        );
        const output = await this.memoryService.searchMemoryFromToolInput(
          userId,
          conversationId,
          parsed
        );
        return {
          type: "function_call_output",
          call_id: toolCall.call_id,
          output
        } as const satisfies OpenAI.Responses.ResponseInputItem.FunctionCallOutput;
      }

      if (toolName === "conversation_memory_get_chunk") {
        const parsed = this.userStoreVector.parseUserStoreArgs(
          toolCall.arguments,
          toolName
        );
        const output = await this.memoryService.getMemoryChunkFromToolInput(
          userId,
          parsed
        );
        return {
          type: "function_call_output",
          call_id: toolCall.call_id,
          output
        } as const satisfies OpenAI.Responses.ResponseInputItem.FunctionCallOutput;
      }

      if (toolName === "term_origin") {
        const parsed = this.userStoreVector.parseUserStoreArgs(
          toolCall.arguments,
          toolName
        );
        const output = await this.memoryService.findTermOriginFromToolInput(
          userId,
          parsed
        );
        return {
          type: "function_call_output",
          call_id: toolCall.call_id,
          output
        } as const satisfies OpenAI.Responses.ResponseInputItem.FunctionCallOutput;
      }

      return {
        type: "function_call_output",
        call_id: toolCall.call_id,
        output: `Unknown tool: ${toolName}`
      } as const satisfies OpenAI.Responses.ResponseInputItem.FunctionCallOutput;
    } catch (error) {
      this.logger.error(
        {
          toolName,
          callId: toolCall.call_id,
          error: this.prisma.safeErrMsg(error)
        },
        "OpenAI function tool execution failed"
      );
      return {
        type: "function_call_output",
        call_id: toolCall.call_id,
        output: `${toolName} error: ${this.prisma.safeErrMsg(error)}`
      } as const satisfies OpenAI.Responses.ResponseInputItem.FunctionCallOutput;
    }
  }
      private handleGptImageFacilitatingModel(s: string | undefined){
    if (!s || !this.prisma.filterForOpenAIImgFacilitatingModel(s)) return "gpt-6.2-sol" as const;
    else return s;
  }

  protected async handleOpenaiResponsesImgGen({
    chunks,
    conversationId,
    isNewChat,
    msgs,
    streamChannel,
    docCounts,
    thinkingChunks,
    userId,
    ws,
    userMsgId,
    apiKey,
    max_tokens,
    jobId,
    requestMessageId,
    model,
    systemPrompt,
    temperature,
    title,
    topP,
    currentMsgBoundAssets,
    imgGenEnabled,
    imgGenFields,
    user_location
  }: ProviderOpenaiRequestEntity) {
    const mod =this.handleGptImageFacilitatingModel(model);

    const provider = "openai" as const;

    const partialImgArr = Array.of<ImageGenPartialArr>();

    let finalImgObj:
        OpenAI.Responses.ResponseOutputItem.ImageGenerationCall | undefined,
      openaiThinkingDuration = 0,
      openaiThinkingAgg = "",
      tInitial = 0,
      openaiResId: string | undefined = undefined,
      openaiAgg = "",
      partialImgsRequested = false,
      outputFormat: "png" | "jpeg" | "webp" |"svg" | "gif"= "png",
      partialImgAgg:
        | [
            number,
            string,
            string,
            number,
            number,
            string,
            Mime,
            ImageFacts,
            Specs
          ]
        | undefined = undefined,
      uploadtInitial = 0,
      uploadtDelta = 0,
      usage = 0;
    const trackedBlocks = Array.of<OpenAIImgGenFinalizedMessageBlock>();
    const trackedEncryptedReasoningItemIds = new Set<string>();
    let activeBlock: OpenAIImgGenActiveMessageBlock | undefined = undefined;
    let nextOrdinal = 0;

    const roundTrack = Array.of<ChatChunkAndResMsgBlock>();

    const finalizeActiveBlock = () => {
      if (!activeBlock) {
        return;
      }

      if (activeBlock.content.length === 0) {
        activeBlock = undefined;
        return;
      }

      const durationMs = Math.max(
        0,
        Math.round(performance.now() - activeBlock.startedAt)
      );

      trackedBlocks.push({
        content: activeBlock.content,
        durationMs,
        ordinal: nextOrdinal,
        type: activeBlock.type
      });

      if (activeBlock.type === "THINKING") {
        openaiThinkingDuration += durationMs;
      }

      nextOrdinal += 1;
      activeBlock = undefined;
    };

    const appendEncryptedReasoningBlock = (itemId: string) => {
      if (trackedEncryptedReasoningItemIds.has(itemId)) {
        return;
      }

      finalizeActiveBlock();
      trackedBlocks.push({
        content: "",
        durationMs: 0,
        ordinal: nextOrdinal,
        type: "ENCRYPTED_THINKING"
      });
      trackedEncryptedReasoningItemIds.add(itemId);
      nextOrdinal += 1;
    };

    const ensureActiveBlock = (
      type: OpenAIImgGenActiveMessageBlock["type"]
    ) => {
      if (activeBlock?.type !== type) {
        finalizeActiveBlock();
        activeBlock = {
          content: "",
          startedAt: performance.now(),
          type
        };
        return activeBlock;
      }

      return activeBlock;
    };

    const currentThinkingDuration = () => {
      const activeThinkingDuration =
        activeBlock?.type === "THINKING"
          ? Math.round(performance.now() - activeBlock.startedAt)
          : 0;

      return openaiThinkingDuration + activeThinkingDuration;
    };

    const currentChunkMessageBlock = () => {
      if (!activeBlock) {
        return undefined;
      }

      return {
        type: activeBlock.type,
        content: activeBlock.content,
        ordinal: nextOrdinal,
        conversationId,
        durationMs: Math.max(
          0,
          Math.round(performance.now() - activeBlock.startedAt)
        )
      } as const;
    };

    const client = this.getClient(apiKey ?? undefined);

    const formatted = await this.formatOpenAiWithUploads(
      isNewChat,
      msgs,
      client,
      userId,
      { onlyMostRecentUser: true }
    );

    const loc = this.normalizeLocation(user_location);

    const hasFiles = docCounts > 0;
    const hasExistingOpenAIAssets =
      hasFiles || (await this.prisma.hasProviderMessages(userId, "OPENAI"));

    const fileIds = this.fileIds(formatted);

    let vectorStoreId: string | undefined;
    if (hasExistingOpenAIAssets) {
      vectorStoreId = await this.ensureUserVectorStoreId(client, null, userId);
      if (fileIds.length > 0) {
        await client.vectorStores.fileBatches.createAndPoll(vectorStoreId, {
          file_ids: fileIds
        });
      }
    }

    const resImg =
      this.responsesImgGen(
        imgGenEnabled ?? false,
        mod,
        imgGenFields,
        currentMsgBoundAssets
      ) ?? {};

    const r = resImg as GptImageAndFacilitatorsImgGenWorkupRT;

    partialImgsRequested = true
    outputFormat = r.output_format;
    const tools = this.handleTooling(
      mod,
      hasExistingOpenAIAssets,
      loc,
      vectorStoreId ? [vectorStoreId] : undefined,
      true,
      {
        action: "auto",
        complexity: "high",
        type: "image_generation",
        background: r.output_background,
        model: this.generatingModel,
        moderation: "low",
        output_format: r.output_format,
        partial_images:  r.partialImagesRequested ?? 3,
        quality: "xhigh",
        size: r.output_size ?? "auto"
      } satisfies OpenAI.Responses.Tool.ImageGeneration
    );

    const MAX_TOOL_ROUNDS = 5;
    let roundInput = Array.of<OpenAI.Responses.ResponseInputItem>(...formatted);
    let finished = false;

    // tool round-trip (mirrors responses-chat): facilitators can call the
    // memory/user-store function tools mid-image-flow; each round re-streams
    // with function_call + output items appended
    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const streamRes = await client.responses.create(
        {
          stream: true,
          stream_options: { include_obfuscation: false },
          input: roundInput,
          instructions: this.prisma.formatSysNote(systemPrompt),
          store: false,
          reasoning: this.openaiReasoning(mod, "xhigh", "auto", true),
          model: mod,
          text: this.openAiVerbosity(mod, "medium", imgGenEnabled),
          max_output_tokens: max_tokens,
          safety_identifier: userId,
          include: [
            "message.input_image.image_url",
            "web_search_call.action.sources",
            "reasoning.encrypted_content"
          ],
          tool_choice: "required",
          tools
        },
        { stream: true }
      );
      const functionCalls =
        Array.of<OpenAI.Responses.ResponseFunctionToolCall>();
      // the round's output, replayed whole (see responses-chat.ts) except the
      // image calls: those carry base64, which never goes back to a provider
      let roundOutput = Array.of<OpenAI.Responses.ResponseInputItem>();
      for await (const s of streamRes) {
        let text: string | undefined = undefined,
          thinkingText: string | undefined = undefined,
          partialIndex: number | undefined,
          done = false;
        let rt: S3FinalizePayload | undefined = undefined;

        if (s.type === "response.created" && tInitial === 0) {
          if (imgGenEnabled) text = "Image generation in progress...";
          tInitial = performance.now();
        }

        if (s.type === "response.output_item.added") {
          if (s.item.type === "reasoning") {
            ensureActiveBlock("THINKING");
          } else {
            finalizeActiveBlock();
          }
        }

        if (
          s.type === "response.reasoning_text.delta" ||
          s.type === "response.reasoning_summary_text.delta"
        ) {
          const block = ensureActiveBlock("THINKING");
          block.content += s.delta;
          thinkingText = s.delta;
        }
        if (
          partialImgsRequested &&
          s.type === "response.image_generation_call.partial_image"
        ) {
          if (!partialIndex || partialIndex !== s.partial_image_index) {
            partialIndex = s.partial_image_index;

            const raw = await this.prisma.extractor.specsRaw(
              new Uint8Array(Buffer.from(s.partial_image_b64, "base64"))
            );
            if (!raw) continue;
            if (raw.specs.facts.type !== "image") continue;
            partialImgAgg = [
              s.partial_image_index,
              s.partial_image_b64,
              s.item_id,
              raw.specs.facts.image.width,
              raw.specs.facts.image.height,
              raw.specs.ext,
              raw.specs.mime,
              raw.specs.facts.image,
              raw.specs
            ];
          }
        }

        if (s.type === "response.output_text.delta") {
          const block = ensureActiveBlock("TEXT");
          block.content += s.delta;
          text = s.delta;
        }

        if (
          s.type === "response.output_item.done" &&
          s.item.type === "reasoning" &&
          typeof s.item.encrypted_content === "string" &&
          s.item.encrypted_content.length > 0
        ) {
          appendEncryptedReasoningBlock(s.item.id);
        }

        if (s.type === "response.completed") {
          openaiResId = s.response.id;
          finalizeActiveBlock();
          roundOutput = this.replayableOutput(s.response.output).filter(
            o => o.type !== "image_generation_call"
          );
          for (const output of s.response.output) {
            if (output.type === "function_call") {
              functionCalls.push(output);
            }
          }
          for (const output of s.response.output) {
            if (
              output.type === "reasoning" &&
              typeof output.encrypted_content === "string" &&
              output.encrypted_content.length > 0
            ) {
              appendEncryptedReasoningBlock(output.id);
            }
          }
          for (const r of s.response.output) {
            if (r.type === "image_generation_call" && r.result) {
              if (r.result !== null) {
                finalImgObj = r;
                const rrr =
                  r satisfies OpenAI.Responses.ResponseOutputItem.ImageGenerationCall;
                done = true;
                console.log(
                  `yes this item contains more fields than is reported in docs ` +
                    rrr.revised_prompt || rrr.id
                );
              }
            }
          }
          if (s.response.usage?.total_tokens) {
            usage = s.response.usage.total_tokens;
          }
        }
        if (imgGenEnabled) {
          if (partialImgAgg) {
            const p = partialImgAgg;

            const [
              partialIndex,
              b64,
              itemId,
              width,
              height,
              ext,
              mime,
              img,
              specs
            ] = [p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8]];
            if (specs.facts.type !== "image") continue;
            const mimeType = mime;

            const filename = itemId
              .concat("-")
              .concat(partialIndex.toString(10))
              .concat(`.${ext}`);

            const b64Buff = Buffer.from(b64, "base64");

            uploadtInitial = performance.now();

            rt = await this.s3.uploadGenerated(b64Buff, this.prisma.isProd, {
              contentType: mimeType,
              filename,
              origin: "GENERATED",
              userId,
              size: b64Buff.byteLength,
              conversationId
            });

            uploadtDelta = performance.now() - uploadtInitial;

            partialImgArr.push([
              partialIndex,
              rt.cdnUrl,
              itemId, // itemId
              width,
              height,
              specs.mime,
              rt.bucket,
              rt.key,
              rt.versionId,
              rt.s3ObjectId,
              filename,
              rt.extension,
              rt?.etag,
              b64Buff.byteLength,
              rt?.lastModified,
              rt?.contentDisposition,
              rt?.cacheControl,
              rt?.checksum,
              rt?.storageClass,
              itemId, // generation group id
              {
                animated: img.animated,
                aspectRatio: width / height,
                cameraMake: img.cameraMake,
                cameraModel: img.cameraModel,
                colorSpace: img.colorSpace,
                colorModel: img.colorModel,
                dominantColorHex: null,
                exifDateTimeOriginal: img.exifDateTimeOriginal
                  ? new Date(img.exifDateTimeOriginal)
                  : null,
                format: specs.ext,
                frames: img.frames,
                gpsLat: img.gpsLat,
                gpsLon: img.gpsLon,
                hasAlpha: img.hasAlpha ?? false,
                height: img.height,
                width: img.width,
                iccProfile: img.iccProfile ?? null,
                lensModel: img.lensModel,
                orientation: img.orientation
              },
              uploadtDelta,
              requestMessageId,
              jobId, // jobId
              undefined, // revised_prompt (only available for final output)
              rt, // payload
              specs
            ]);
            console.log(partialImgArr);
            uploadtInitial = 0;
            uploadtDelta = 0;
            partialImgAgg = undefined;
          }
          ws.send(
            JSON.stringify({
              type: "ai_chat_chunk",
              conversationId,
              done: false,
              userId,
              model,
              userMsgId,
              provider,
              imgGenEnabled: true,
              imgGenFields: {
                partialImagesActual: partialImgArr.length,
                partialImages:
                  partialImgArr.length > 0
                    ? this.mapPersistenceImgGenArr(userId, partialImgArr, mod)
                    : undefined,
                activeImage:
                  partialImgArr.length > 0
                    ? this.mapPersistenceImgGenArr(
                        userId,
                        partialImgArr,
                        mod
                      ).find(t => t.index === partialImgArr.length - 1)
                    : undefined
              },
              systemPrompt,
              temperature,
              title,
              topP,
              messageBlocks: currentChunkMessageBlock(),
              thinkingDuration:
                currentThinkingDuration() > 0
                  ? currentThinkingDuration()
                  : undefined,
              isThinking: true
            } satisfies EventTypeMap["ai_chat_chunk"])
          );
          void this.redis.publishTypedEvent(streamChannel, "ai_chat_chunk", {
            type: "ai_chat_chunk",
            conversationId,
            userId,
            userMsgId,
            model,
            thinkingDuration:
              currentThinkingDuration() > 0
                ? currentThinkingDuration()
                : undefined,
            title,
            imgGenEnabled: true,
            systemPrompt,
            imgGenFields: {
              partialImagesActual: partialImgArr.length,
              partialImages:
                partialImgArr.length > 0
                  ? this.mapPersistenceImgGenArr(userId, partialImgArr, mod)
                  : undefined,
              activeImage:
                partialImgArr.length > 0
                  ? this.mapPersistenceImgGenArr(
                      userId,
                      partialImgArr,
                      mod
                    ).find(t => t.index === partialImgArr.length - 1)
                  : undefined
            },
            temperature,
            topP,
            provider,
            thinkingText: thinkingText,
            messageBlocks: currentChunkMessageBlock(),
            isThinking: true,
            done: false
          });
        }
        if (thinkingText) {
          openaiThinkingAgg += thinkingText;
          thinkingChunks.push(thinkingText);

          ws.send(
            JSON.stringify({
              type: "ai_chat_chunk",
              conversationId,
              done: false,
              userId,
              userMsgId,
              model,
              provider,
              imgGenEnabled,
              imgGenFields: {
                partialImagesActual: partialImgArr.length,
                partialImages:
                  partialImgArr.length > 0
                    ? this.mapPersistenceImgGenArr(userId, partialImgArr, mod)
                    : undefined,
                activeImage:
                  partialImgArr.length > 0
                    ? this.mapPersistenceImgGenArr(
                        userId,
                        partialImgArr,
                        mod
                      ).find(t => t.index === partialImgArr.length - 1)
                    : undefined
              },
              systemPrompt,
              temperature,
              title,
              topP,
              thinkingText: thinkingText,
              messageBlocks: currentChunkMessageBlock(),
              thinkingDuration:
                currentThinkingDuration() > 0
                  ? currentThinkingDuration()
                  : undefined,
              isThinking: true
            } satisfies EventTypeMap["ai_chat_chunk"])
          );
          void this.redis.publishTypedEvent(streamChannel, "ai_chat_chunk", {
            type: "ai_chat_chunk",
            conversationId,
            userId,
            model,
            thinkingDuration:
              currentThinkingDuration() > 0
                ? currentThinkingDuration()
                : undefined,
            userMsgId,
            title,
            systemPrompt,
            imgGenFields: {
              partialImagesActual: partialImgArr.length,
              partialImages:
                partialImgArr.length > 0
                  ? this.mapPersistenceImgGenArr(userId, partialImgArr, mod)
                  : undefined,
              activeImage:
                partialImgArr.length > 0
                  ? this.mapPersistenceImgGenArr(
                      userId,
                      partialImgArr,
                      mod
                    ).find(t => t.index === partialImgArr.length - 1)
                  : undefined
            },
            temperature,
            topP,
            provider,
            thinkingText: thinkingText,
            messageBlocks: currentChunkMessageBlock(),
            isThinking: true,
            done: false
          });
        }

        if (text) {
          openaiAgg += text;
          chunks.push(text);
          ws.send(
            JSON.stringify({
              type: "ai_chat_chunk",
              conversationId,
              userId,
              provider,
              title,
              imgGenEnabled,
              userMsgId,
              model,
              systemPrompt,
              imgGenFields: {
                partialImagesActual: partialImgArr.length,
                partialImages:
                  partialImgArr.length > 0
                    ? this.mapPersistenceImgGenArr(userId, partialImgArr, mod)
                    : undefined,
                activeImage:
                  partialImgArr.length > 0
                    ? this.mapPersistenceImgGenArr(
                        userId,
                        partialImgArr,
                        mod
                      ).find(t => t.index === partialImgArr.length - 1)
                    : undefined
              },
              temperature,
              topP,
              chunk: text,
              isThinking: false,
              messageBlocks: currentChunkMessageBlock(),
              thinkingDuration:
                openaiThinkingDuration > 0 ? openaiThinkingDuration : undefined,
              done: false
            } satisfies EventTypeMap["ai_chat_chunk"])
          );
          void this.redis.publishTypedEvent(streamChannel, "ai_chat_chunk", {
            type: "ai_chat_chunk",
            conversationId,
            userId,
            model,
            userMsgId,
            isThinking: false,
            title,
            imgGenEnabled,
            systemPrompt,
            temperature,
            topP,
            imgGenFields: {
              partialImagesActual: partialImgArr.length,
              partialImages:
                partialImgArr.length > 0
                  ? this.mapPersistenceImgGenArr(userId, partialImgArr, mod)
                  : undefined,
              activeImage:
                partialImgArr.length > 0
                  ? this.mapPersistenceImgGenArr(
                      userId,
                      partialImgArr,
                      mod
                    ).find(t => t.index === partialImgArr.length - 1)
                  : undefined
            },
            provider,
            thinkingText:
              openaiThinkingAgg.length > 0 ? openaiThinkingAgg : undefined,
            messageBlocks: currentChunkMessageBlock(),
            thinkingDuration:
              openaiThinkingDuration > 0 ? openaiThinkingDuration : undefined,

            chunk: text,
            done: false
          });
          if (chunks.length % 10 === 0) {
            void this.redis.saveStreamState(
              conversationId,
              chunks,
              {
                model,
                provider,
                title,
                totalChunks: chunks.length,
                completed: false,
                systemPrompt,
                temperature,
                topP
              },
              thinkingChunks
            );
          }
        }

        if (done && openaiResId && finalImgObj?.result) {
          console.log(openaiResId);

          const duration = performance.now() - tInitial;

          const b64 = Buffer.from(finalImgObj.result, "base64");

          const getSpecs = await this.prisma.extractor.specsRaw(
            new Uint8Array(b64)
          );
          if (!getSpecs.ok || getSpecs.specs.facts.type !== "image") continue;
          const specs = getSpecs.specs;
          const img = getSpecs.specs.facts.image;
          const filename = finalImgObj.id
            .concat("-")
            .concat(partialImgArr.length.toString(10))
            .concat(`.png`);

          uploadtInitial = performance.now();

          const rt = await this.s3.uploadGenerated(b64, this.prisma.isProd, {
            contentType: specs.mime,
            filename: filename,
            userId,
            size: b64.byteLength,
            conversationId,
            origin: "GENERATED"
          });

          uploadtDelta = performance.now() - uploadtInitial;

          const generationGroupId = openaiResId;

          const imgFinal = {
            cdnUrl: rt.cdnUrl,
            index: partialImgArr.length,
            itemId: finalImgObj.id,
            width: img.width,
            height: img.height,
            mime: specs.mime,
            bucket: rt.bucket,
            key: rt.key,
            versionId: rt.versionId,
            s3ObjectId: rt.s3ObjectId,
            filename,
            ext: specs.ext,
            etag: rt.etag ?? null,
            size: getSpecs.size,
            s3LastModified: rt?.lastModified ? new Date(rt.lastModified) : null,
            contentDisposition: rt.contentDisposition ?? null,
            cacheControl: rt.cacheControl ?? null,
            checksumAlgo: rt.checksum?.algo ?? "CRC32",
            checksumSha256: rt.checksum?.value ?? null,
            storageClass: rt.storageClass ?? null,
            generationGroupId,
            image: {
              cdnUrl: rt.cdnUrl,
              width: img.width,
              height: img.height,
              isAnimated: img.animated,
              colorModel: img.colorModel,
              aspectRatio: img.width / img.height,
              cameraMake: img.cameraMake,
              cameraModel: img.cameraModel,
              colorSpace: img.colorSpace,
              dominantColorHex: null,
              exifDateTimeOriginal: img.exifDateTimeOriginal
                ? new Date(img.exifDateTimeOriginal)
                : null,
              frames: img.frames,
              gpsLat: img.gpsLat,
              gpsLon: img.gpsLon,
              hasAlpha: img.hasAlpha,
              iccProfile: img.iccProfile,
              lensModel: img.lensModel,
              orientation: img.orientation,
              format: specs.ext ?? "jpeg"
            },
            document: null,
            uploadDuration: uploadtDelta,
            requestMessageId,
            jobId: jobId ?? "",
            jobIndex: 0,
            seriesId: finalImgObj.id,
            seriesIndex: partialImgArr.length,
            kind: "FINAL",
            revisedPrompt: finalImgObj.revised_prompt
              ? finalImgObj.revised_prompt
              : undefined,
            region: "us-east-1",
            batchId: null,
            compatCdnUrl: rt.cdnUrl,
            compatExt: rt.extension ?? img.detail.type,
            compatKey: rt.key,
            compatMime: specs.mime,
            compatReadyAt: null,
            compatStatus: "ALIASED",
            compatS3ObjectId: rt.s3ObjectId,
            compatVersionId: rt.versionId,
            contentEncoding: null,
            createdAt: new Date(Date.now()),
            updatedAt: new Date(Date.now()),
            deletedAt: null,
            origin: "GENERATED",
            publicUrl: rt.publicUrl,
            sourceUrl: "buffer",
            sseAlgorithm: null,
            sseKmsKeyId: null,
            status: "READY",
            thumbnailKey: null,
            userId,
            draftId: null,
            expiresAt: rt.expires,
            imageGenOutput: {
              facilitatingModel: mod,
              generatingModel: this.generatingModel,
              provider: "OPENAI",
              ext: img.detail.type,
              height: img.height,
              width: img.width,
              isPartial: false,
              jobId: jobId ?? "",
              jobIndex: 0,
              kind: "FINAL",
              mime: specs.mime,
              revisedPrompt: finalImgObj.revised_prompt
                ? finalImgObj.revised_prompt
                : null,
              seriesId: finalImgObj.id,
              seriesIndex: partialImgArr.length
            }
          } as const satisfies AIChatResponseImgGenSubFields;

          const remapPartials = this.mapPersistenceImgGenArr(
            userId,
            partialImgArr,
            mod
          ).map(v => {
            const {
              generationGroupId: _placeholder,
              revisedPrompt: _r,
              ...rest
            } = v;
            return {
              ...rest,

              revisedPrompt: finalImgObj?.revised_prompt
                ? finalImgObj.revised_prompt
                : undefined,
              generationGroupId
            };
          });

          const height = img.height,
            width = img.width;

          for (const block of trackedBlocks) {
            roundTrack.push({
              type: block.type,
              content: block.content,
              durationMs: block.durationMs,
              ordinal: block.ordinal,
              conversationId
            });
          }

          // the final image joins the block system the way grok's does: the
          // revised prompt is its content, the paint facts ride with it
          roundTrack.push({
            type: "IMAGE_GEN",
            genMode: "JOB",
            content: finalImgObj.revised_prompt ?? "",
            durationMs: 0,
            ordinal: nextOrdinal,
            conversationId,
            inlineImageData: { width, height, cdnUrl: rt.cdnUrl, kind: "FINAL" }
          } satisfies ChatChunkAndResBlock<"IMAGE_GEN">);
          nextOrdinal += 1;

          const d = await this.prisma.handleAiChatResponse({
            chunk: openaiAgg,
            conversationId,
            done: true,
            title,
            temperature,
            responseOutput: imgFinal.generationGroupId,
            userMsgId,
            topP,
            uploadDuration: imgFinal.uploadDuration,
            provider,
            mime: specs.mime,
            userId,
            systemPrompt,
            usage,
            jobId,
            requestMessageId,
            model,
            imgGenEnabled: true,
            imgGenFields: {
              duration,
              revisedPrompt: finalImgObj.revised_prompt
                ? finalImgObj.revised_prompt
                : undefined,
              outputQuality: finalImgObj.quality
                ? finalImgObj.quality
                : undefined,
              actualCount: partialImgArr.length,
              outputAspectRatio: width / height,
              outputFormat: finalImgObj.output_format
                ? finalImgObj.output_format
                : outputFormat,
              outputBackground: finalImgObj.background
                ? finalImgObj.background
                : undefined,
              outputCompression: imgGenFields?.output_compression ?? undefined,
              seed: imgGenFields?.seed ?? undefined,
              partialImagesRequested:
                imgGenFields?.output_partial_images ?? undefined,
              requestedCount: imgGenFields?.n ?? 1,
              outputSize: getSpecs.size.toString(10) ?? "0",
              outputMime: specs.mime,
              outputWidth: width,
              outputHeight: height,
              size: getSpecs.size,
              partialImagesActual: partialImgArr.length,
              activeImage: imgFinal,
              partialImages: remapPartials,
              images: [{ ...imgFinal }]
            },
            thinkingText:
              openaiThinkingAgg.length > 0 ? openaiThinkingAgg : undefined,
            thinkingDuration:
              openaiThinkingDuration > 0 ? openaiThinkingDuration : undefined,
            messageBlocks: roundTrack.length > 0 ? roundTrack : undefined
          });
          ws.send(
            JSON.stringify({
              type: "ai_chat_response",
              conversationId,
              userId,
              provider,
              model,
              userMsgId,
              convo: d.convo,
              aiMsgId: d.aiMsgId,
              imgGenAttachmentId: d.imgGenAttachmentId,
              title,
              imgGenEnabled: true,
              usage,
              systemPrompt,
              temperature,
              imgGenFields: {
                duration,
                actualCount: partialImgArr.length,
                outputAspectRatio: width / height,
                outputSize: getSpecs.size.toString(10),
                outputMime: specs.mime,
                revisedPrompt: finalImgObj.revised_prompt
                  ? finalImgObj.revised_prompt
                  : undefined,
                outputFormat: finalImgObj.output_format
                  ? finalImgObj.output_format
                  : outputFormat,
                requestedCount: imgGenFields?.n,

                partialImagesRequested: partialImgArr.length,
                outputBackground: finalImgObj.background
                  ? finalImgObj.background
                  : undefined,
                outputCompression: imgGenFields?.output_compression,
                seed: imgGenFields?.seed,
                outputWidth: width,
                outputQuality: finalImgObj?.quality
                  ? finalImgObj.quality
                  : undefined,
                outputHeight: height,
                size: getSpecs.size,
                partialImagesActual: partialImgArr.length,
                partialImages: remapPartials,
                activeImage: imgFinal,
                images: [imgFinal]
              },
              topP,
              chunk: openaiAgg,
              thinkingText:
                openaiThinkingAgg.length > 0 ? openaiThinkingAgg : undefined,
              messageBlocks: roundTrack.length > 0 ? roundTrack : undefined,
              thinkingDuration:
                openaiThinkingDuration > 0 ? openaiThinkingDuration : undefined,
              done: true
            } satisfies EventTypeMap["ai_chat_response"])
          );
          void this.redis.publishTypedEvent(streamChannel, "ai_chat_response", {
            type: "ai_chat_response",
            conversationId,
            userId,
            systemPrompt,
            userMsgId,
            aiMsgId: d.aiMsgId,
            imgGenAttachmentId: d.imgGenAttachmentId,
            temperature,
            convo: d.convo,
            usage,
            imgGenEnabled: true,
            imgGenFields: {
              duration,
              actualCount: partialImgArr.length,
              outputAspectRatio: width / height,
              outputSize: getSpecs.size.toString(10),
              outputMime: specs.mime,
              revisedPrompt: finalImgObj.revised_prompt
                ? finalImgObj.revised_prompt
                : undefined,
              outputFormat: finalImgObj.output_format
                ? finalImgObj.output_format
                : outputFormat,
              requestedCount: imgGenFields?.n,

              partialImagesRequested: partialImgArr.length,
              outputBackground: finalImgObj.background
                ? finalImgObj.background
                : undefined,
              outputCompression: imgGenFields?.output_compression,
              seed: imgGenFields?.seed,
              outputWidth: width,
              outputQuality: finalImgObj?.quality
                ? finalImgObj.quality
                : undefined,
              outputHeight: height,
              size: getSpecs.size,
              partialImagesActual: partialImgArr.length,
              partialImages: remapPartials,
              activeImage: imgFinal,
              images: [imgFinal]
            },
            title,
            thinkingText:
              openaiThinkingAgg.length > 0 ? openaiThinkingAgg : undefined,
            messageBlocks: roundTrack.length > 0 ? roundTrack : undefined,
            thinkingDuration:
              openaiThinkingDuration > 0 ? openaiThinkingDuration : undefined,
            topP,
            provider,
            model,
            chunk: openaiAgg,
            done: true
          });
          void this.redis.del(`stream:state:${conversationId}`);
          finished = true;
          break;
        }
      }
      if (finished) break;
      if (functionCalls.length === 0) break;
      if (round === MAX_TOOL_ROUNDS) {
        this.logger.warn(
          { round, functionCallCount: functionCalls.length },
          "img-gen tool loop reached max rounds without a final image"
        );
        break;
      }
      const toolOutputs =
        Array.of<OpenAI.Responses.ResponseInputItem.FunctionCallOutput>();
      for (const call of functionCalls) {
        const output = await this.executeFunctionToolCall(
          userId,
          conversationId,
          call
        );
        toolOutputs.push({
          ...output,
          caller: call.caller
        } satisfies OpenAI.Responses.ResponseInputItem.FunctionCallOutput);
      }
      roundInput = [...roundInput, ...roundOutput, ...toolOutputs];
    }
  }
}
