import type { PrismaDbService } from "@slipstream/db/factory";
import type {
  AttachmentUncheckedCreateWithoutMessageInput,
  AudioGenOutputCreateNestedOneWithoutAttachmentInput,
  AudioMetadataCreateNestedOneWithoutAttachmentInput,
  ImageGenOutputCreateNestedOneWithoutAttachmentInput
} from "@slipstream/db/node/generated/models";
import type {
  AIChatResponse,
  AIChatResponseDb,
  AttachmentSingleton,
  CTR,
  ProviderRosters,
  Rm,
  VideoGenJobSingleton
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { InlineImageGenAggWorkupRT } from "@/prisma/types.ts";
import { PrismaChatRequestService } from "@/prisma/chat-request.ts";

export class PrismaChatResponseService extends PrismaChatRequestService {
  constructor(
    prisma: PrismaDbService,
    extractor: ExtractService,
    logger: LoggerService,
    videoGen: VideoGenValidation,
    roster: ProviderRosters,
    isProd: boolean
  ) {
    super(prisma, extractor, logger, videoGen, roster, isProd);
  }

  protected inlineImageGenAggWorkup({
    inlineImageGenAgg,
    messageBlocks
  }: {
    inlineImageGenAgg?: AIChatResponseDb["inlineImageGenAgg"];
    messageBlocks: AIChatResponseDb["messageBlocks"];
  }) {
    const createArr = Array.of<AttachmentUncheckedCreateWithoutMessageInput>();
    const links = Array.of<{ cdnUrl: string; ordinal: number }>();
    if (!inlineImageGenAgg || !messageBlocks) return;
    for (const inlineGen of inlineImageGenAgg) {
      const { image, inlineImageGenOutput, size, compatSize, ...rest } =
        inlineGen;

      createArr.push({
        ...rest,

        compatSize: compatSize ? BigInt(compatSize) : null,
        size: size ? BigInt(size) : null,
        attBlocks: {
          create: {
            bucket: rest.bucket,
            cdnUrl: image.cdnUrl,
            contentDisposition: rest.contentDisposition,
            etag: rest.etag,
            image: { create: { ...image } },
            s3LastModified: rest.s3LastModified,
            region: rest.region,
            uploadDuration: rest.uploadDuration,
            s3ObjectId: rest.s3ObjectId,
            ext: rest.ext,
            filename: rest.filename,
            mime: rest.mime,
            readyAt: rest.s3LastModified,
            sourceUrl: "buffer",
            size: size ? BigInt(size) : null,
            versionId: rest.versionId,
            key: rest.key,
            kind: "ORIGINAL",
            cacheControl: rest.cacheControl,
            checksumAlgo: rest.checksumAlgo,
            checksum: rest.checksumSha256
          }
        },
        inlineImageGenOutput: { create: inlineImageGenOutput }
      } as const);

      for (const block of messageBlocks) {
        if (block.type !== "IMAGE_GEN" || !block.inlineImageData) continue;
        const { cdnUrl } = block.inlineImageData;
        const base = cdnUrl.slice(cdnUrl.lastIndexOf("/") + 1);
        const seriesIdDashOrdinal = base.slice(14, base.lastIndexOf("."));
        const [blockSId, blockSOrdinal] = [
          seriesIdDashOrdinal.slice(0, seriesIdDashOrdinal.lastIndexOf("-")),
          seriesIdDashOrdinal.slice(seriesIdDashOrdinal.lastIndexOf("-") + 1)
        ];
        if (
          inlineGen.seriesId === blockSId &&
          Number.parseInt(blockSOrdinal) ===
            inlineGen.inlineImageGenOutput.seriesOrdinal
        ) {
          links.push({ cdnUrl, ordinal: block.ordinal });
        }
      }
    }
    return { creates: createArr, links };
  }

  /** a failed video turn is not QUEUED forever: stage FAILED + the message */
  public async videoGenJobFailed(jobId: string, error: string) {
    return await this.prismaClient.videoGenJob.update({
      where: { id: jobId },
      data: { stage: "FAILED", error }
    });
  }

  public async handleAiChatResponse({
    userId,
    provider,
    jobId,
    requestMessageId,
    ...data
  }: Rm<CTR<AIChatResponseDb, "provider">, "type"> & {
    uploadDuration?: number;
    requestMessageId?: string;
    jobId?: string;
    mime?: string;
  }) {
    let inline: InlineImageGenAggWorkupRT | undefined;
    if (data.inlineImageGenAgg && data.inlineImageGenAgg.length > 0) {
      inline = this.inlineImageGenAggWorkup({
        messageBlocks: data.messageBlocks,
        inlineImageGenAgg: data.inlineImageGenAgg
      });
    } else {
      inline = undefined;
    }

    const { keyId } = await this.handleApiKeyLookup(provider, userId);
    const persistedThinkingDuration =
      typeof data.thinkingDuration === "number"
        ? Math.round(data.thinkingDuration)
        : undefined;
    const persistedMessageBlocks = data.messageBlocks?.map((block) => ({
      content: block.content,
      conversationId: data.conversationId,
      durationMs: Math.round(block.durationMs),
      ordinal: block.ordinal,
      type: block.type,
      // IMAGE_GEN only — the FINAL frame's paint facts, copied onto the row
      cdnUrl: block.inlineImageData?.cdnUrl,
      width: block.inlineImageData?.width,
      height: block.inlineImageData?.height
    }));

    const mapImgs = data.imgGenFields?.images
      ?.concat(data.imgGenFields?.partialImages ?? [])
      ?.map((t) => {
        const p = t.cdnUrl?.split(/\//gm);
        const filename = p?.at(-1);
        const pathFragments = filename?.split(/-/gm);
        const seriesId = t.itemId ?? t.seriesId ?? pathFragments?.[1] ?? "";
        const da = {
          bucket: t.bucket,
          key: t.key,
          versionId: t.versionId,
          s3ObjectId: t.s3ObjectId,
          cdnUrl: t.cdnUrl,
          // every builder (meta, openai, gemini, grok) carries these off the
          // upload result; the enumeration here was dropping them for the
          // whole job lane
          publicUrl: t.publicUrl,
          sourceUrl: t.sourceUrl,
          userId,
          expiresAt: t.expiresAt,
          assetType: "IMAGE",
          storageClass: t.storageClass ?? undefined,
          origin: "GENERATED",
          compatMime: t.mime,
          etag: t.etag,
          compatCdnUrl: t.cdnUrl,
          compatStatus: "ALIASED",
          uploadDuration: t.uploadDuration,
          compatS3ObjectId: t.s3ObjectId,
          compatVersionId: t.versionId,
          compatKey: t.key,
          compatExt: t.ext,
          contentDisposition: t.contentDisposition,
          cacheControl: t.cacheControl,
          ext: t.ext,
          mime: t.mime,
          seriesId: t.itemId,
          region: "us-east-1",
          status: "READY",
          uploadMethod: "GENERATED",
          generationGroupId: t.generationGroupId,
          size: t.size ? BigInt(t.size) : undefined,
          s3LastModified: t.s3LastModified
            ? new Date(t.s3LastModified)
            : new Date(Date.now()),
          filename: t.filename,
          compatReadyAt: new Date(Date.now()),
          checksumAlgo: t?.checksumAlgo,
          checksumSha256: t.checksumSha256,
          image: t.image ? { create: t.image } : undefined,
          imageGenOutput: t.jobId
            ? ({
                create: {
                  mime: t.mime,
                  revisedPrompt: data.imgGenFields?.revisedPrompt,
                  kind: t.kind,
                  ext: t.ext,
                  height: t.image?.height,
                  facilitatingModel: t.imageGenOutput?.facilitatingModel,
                  generatingModel: t.imageGenOutput?.generatingModel,
                  provider: t.imageGenOutput?.provider,
                  width: t.image?.width,
                  jobId: t.jobId,
                  isPartial: t.kind === "FINAL" ? false : true,
                  jobIndex: 0,
                  seriesId: t.itemId ?? t.imageGenOutput?.seriesId ?? seriesId,
                  seriesIndex: t.index
                }
              } satisfies ImageGenOutputCreateNestedOneWithoutAttachmentInput)
            : jobId
              ? ({
                  create: {
                    mime: t.mime,
                    facilitatingModel: t.imageGenOutput?.facilitatingModel,
                    generatingModel: t.imageGenOutput?.generatingModel,
                    provider: t.imageGenOutput?.provider,
                    revisedPrompt: data.imgGenFields?.revisedPrompt,
                    kind: t.kind,
                    ext: t.ext,
                    height: t.image?.height,
                    width: t.image?.width,
                    jobId,
                    isPartial: t.kind === "FINAL" ? false : true,
                    jobIndex: 0,
                    seriesId: t.itemId ?? seriesId,
                    seriesIndex: t.index
                  }
                } satisfies ImageGenOutputCreateNestedOneWithoutAttachmentInput)
              : undefined
        } as const satisfies AttachmentUncheckedCreateWithoutMessageInput;
        return {
          ...da,
          user: { connect: { id: userId } }
        };
      });

    // lyria audio — n=1, no partials: one envelope, one nested create; the
    // audio + audioGenOutput relations ride the same transaction the message
    // is born in (imgGen parity, singular)
    const a = data.audioGenFields?.audio;
    const mapAudio = a
      ? ({
          bucket: a.bucket,
          key: a.key,
          versionId: a.versionId,
          s3ObjectId: a.s3ObjectId,
          cdnUrl: a.cdnUrl,
          publicUrl: a.publicUrl,
          sourceUrl: a.sourceUrl,
          expiresAt: a.expiresAt,
          assetType: "AUDIO",
          storageClass: a.storageClass ?? undefined,
          origin: "GENERATED",
          etag: a.etag,
          compatMime: a.compatMime ?? a.mime,
          compatCdnUrl: a.compatCdnUrl ?? a.cdnUrl,
          compatStatus: "ALIASED",
          uploadDuration: a.uploadDuration,
          compatS3ObjectId: a.compatS3ObjectId ?? a.s3ObjectId,
          compatVersionId: a.compatVersionId ?? a.versionId,
          compatKey: a.compatKey ?? a.key,
          compatExt: a.compatExt ?? a.ext,
          contentDisposition: a.contentDisposition,
          cacheControl: a.cacheControl,
          ext: a.ext,
          mime: a.mime,
          seriesId: a.seriesId,
          region: a.region,
          status: "READY",
          uploadMethod: "GENERATED",
          generationGroupId: a.generationGroupId,
          size: a.size ? BigInt(a.size) : undefined,
          s3LastModified: a.s3LastModified
            ? new Date(a.s3LastModified)
            : new Date(Date.now()),
          filename: a.filename,
          compatReadyAt: new Date(Date.now()),
          checksumAlgo: a.checksumAlgo,
          checksumSha256: a.checksumSha256,
          audio: a.audio
            ? ({
                create: a.audio
              } satisfies AudioMetadataCreateNestedOneWithoutAttachmentInput)
            : undefined,
          audioGenOutput: a.audioGenOutput
            ? ({
                create: {
                  provider: a.audioGenOutput.provider,
                  kind: a.audioGenOutput.kind,
                  content: a.audioGenOutput.content,
                  facilitatingModel: a.audioGenOutput.facilitatingModel,
                  generatingModel: a.audioGenOutput.generatingModel,
                  mime: a.audioGenOutput.mime,
                  ext: a.audioGenOutput.ext,
                  jobId: a.audioGenOutput.jobId
                }
              } satisfies AudioGenOutputCreateNestedOneWithoutAttachmentInput)
            : undefined,
          user: { connect: { id: userId } }
        } as const)
      : undefined;
    const ordinal = await this.convoCount(data.conversationId);
    const transaction = await this.prismaClient.$transaction(async (t) => {
      const persist = await t.conversation.update({
        include: {
          messages: {
            orderBy: { ordinal: "desc" },
            take: 2,
            include: {
              ttsJob: true,
              videoGenJob: true,
              audioGenJob: true,
              messageBlocks: true,
              imageGenJob: true,
              attachments: {
                include: {
                  video: true,
                  videoGenOutput: { include: { poster: true } },
                  imageGenOutput: true,
                  originalAudio: true,
                  originalDocument: true,
                  originalImage: true,
                  originalVideo: true,
                  audioGenOutput: true,
                  inlineImageGenOutput: true,
                  image: true,
                  document: true,
                  audio: true
                }
              }
            }
          },
          conversationSettings: true
        },
        where: { id: data.conversationId },
        data: {
          messages: {
            create: {
              messageType:
                data?.imgGenEnabled === true
                  ? "IMAGE_GEN"
                  : data?.audioGenEnabled === true
                    ? "AUDIO_GEN"
                    : "TEXT",
              attachments: mapImgs
                ? { create: mapImgs }
                : mapAudio
                  ? { create: [mapAudio] }
                  : inline
                    ? { create: inline.creates }
                    : undefined,
              ordinal,
              messageBlocks:
                persistedMessageBlocks && persistedMessageBlocks.length > 0
                  ? {
                      create: persistedMessageBlocks
                    }
                  : undefined,
              senderType: "AI",
              responseOutput: data.responseOutput ?? undefined,
              provider: this.providerToPrismaFormat(provider),
              model: data.model,
              thinkingDuration: persistedThinkingDuration,
              thinkingText: data?.thinkingText,
              isImageGen: data.imgGenEnabled ?? false,
              userKeyId: keyId,
              content: data.imgGenFields?.revisedPrompt ?? data.chunk
            }
          },
          userId,
          title: data.title,
          userKeyId: keyId
        }
      });
      const { messages, ...c } = persist;
      const s = messages.map((p) => {
        const { attachments, videoGenJob, ttsJob, ...rest } = p;
        let vidGenJob: null | VideoGenJobSingleton<true>;

        if (videoGenJob) {
          const { costUsdTicks, ...rest } = videoGenJob;
          vidGenJob = {
            costUsdTicks: costUsdTicks ? Number(costUsdTicks) : null,
            ...rest
          };
        } else {
          vidGenJob = null;
        }
        const att = attachments.map((v) => {
          return {
            ...v,
            compatSize: v.compatSize ? Number(v.compatSize) : null,
            size: v.size ? Number(v.size) : null,
            inlineImageGenOutput: v.inlineImageGenOutput ?? undefined
          };
        });

        const tts = ttsJob
          ? {
              ...ttsJob,
              sizeBytes: ttsJob?.sizeBytes ? Number(ttsJob.sizeBytes) : null
            }
          : undefined;
        return {
          ...rest,
          videoGenJob: vidGenJob,
          attachments: att,
          ttsJob: tts
        };
      });

      const convo = { ...c, messages: s };
      const msg = persist.messages[0];
      if (!msg) throw new Error("AIChatResponse Message was not created");
      const aiMsgId = msg?.id;

      if (
        data.audioGenEnabled === true &&
        typeof data.audioGenFields !== "undefined"
      ) {
        const audioGenAttachmentId = msg?.attachments.find(
          (t) => t.audioGenOutput != null
        )?.id;
        if (jobId) {
          await t.audioGenJob.update({
            where: { id: jobId },
            data: {
              stage: "COMPLETED",
              durationMs: data.audioGenFields.duration
                ? Math.round(data.audioGenFields.duration)
                : undefined,
              usage: data.usage,
              progress: 100
            }
          });
        }
        const { messages, ...e } = persist;
        const msgs = messages.map((t) => {
          const attachments = t.attachments.map((v) => {
            return {
              ...v,
              size: v.size ? Number(v.size) : null,
              compatSize: v.compatSize ? Number(v.compatSize) : null,
              inlineImageGenOutput: v.inlineImageGenOutput ?? undefined
            } satisfies AttachmentSingleton<true>;
          });
          return {
            ...t,
            attachments,
            videoGenJob: {
              ...t.videoGenJob,
              costUsdTicks: t.videoGenJob?.costUsdTicks
                ? Number(t.videoGenJob.costUsdTicks)
                : null
            },
            ttsJob: {
              ...t.ttsJob,
              sizeBytes: t.ttsJob?.sizeBytes ? Number(t.ttsJob.sizeBytes) : null
            }
          };
        });

        const cleaned = { messages: msgs, ...e };
        return {
          aiMsgId,
          persist: cleaned,
          imgGenAttachmentId: undefined,
          audioGenAttachmentId,
          inlineImgAttachmentIds: undefined,
          convo: convo satisfies AIChatResponse["convo"]
        };
      }

      if (
        data.imgGenEnabled === true &&
        typeof data.imgGenFields !== "undefined"
      ) {
        const imgGenAttachmentId = msg?.attachments.find(
          (t) => t.imageGenOutput?.kind === "FINAL"
        )?.id;
        if (!jobId || !data.imgGenFields?.images)
          throw new Error("no jobid to associate image gen with");

        const s = data.imgGenFields.images;

        if (data.imgGenFields.partialImages) {
          s.push(...data.imgGenFields.partialImages);
        }

        const outputs = {
          connect: msg.attachments
            .map((t) => t.imageGenOutput?.id)
            .filter((t) => typeof t !== "undefined")
            .map((v) => ({ id: v }))
        } as const;
        await t.imageGenJob.update({
          where: { id: jobId },
          data: {
            stage: "COMPLETED",
            outputSize: data.imgGenFields.outputSize,
            provider: this.providerToPrismaFormat(provider),
            durationMs: data.imgGenFields.duration,
            outputBackground: data.imgGenFields.outputBackground,
            usage: data.usage,
            temperature: data.temperature,
            topP: data.topP,
            systemPrompt: data.systemPrompt,
            outputCompression: data.imgGenFields.outputCompression,
            outputFormat: data.imgGenFields.outputFormat,
            requestMessageId,
            progress: 100,
            nCompleted: s.filter((v) => v.kind === "FINAL")?.length ?? 1,
            model: data.model,
            outputQuality: data.imgGenFields.outputQuality,
            revisedPrompt: data.imgGenFields.revisedPrompt,
            outputs
          }
        });

        const { messages, ...e } = persist;
        const msgs = messages.map((t) => {
          return {
            ...t,
            videoGenJob: {
              ...t.videoGenJob,
              costUsdTicks: t.videoGenJob?.costUsdTicks
                ? Number(t.videoGenJob.costUsdTicks)
                : null
            },
            ttsJob: {
              ...t.ttsJob,
              sizeBytes: t.ttsJob?.sizeBytes ? Number(t.ttsJob.sizeBytes) : null
            }
          };
        });

        const cleaned = { messages: msgs, ...e };
        return {
          aiMsgId,
          persist: cleaned,
          imgGenAttachmentId,
          inlineImgAttachmentIds: undefined,
          audioGenAttachmentId: undefined,
          convo: convo satisfies AIChatResponse["convo"]
        };
      } else {
        const { messages, ...e } = persist;
        const msgs = messages.map((t) => {
          return {
            ...t,
            videoGenJob: {
              ...t.videoGenJob,
              costUsdTicks: t.videoGenJob?.costUsdTicks
                ? Number(t.videoGenJob.costUsdTicks)
                : null
            },
            ttsJob: {
              ...t.ttsJob,
              sizeBytes: t.ttsJob?.sizeBytes ? Number(t.ttsJob.sizeBytes) : null
            }
          };
        });

        const cleaned = { messages: msgs, ...e };

        return {
          aiMsgId,
          persist: cleaned,
          inlineImgAttachmentIds: undefined,
          imgGenAttachmentId: undefined,
          audioGenAttachmentId: undefined,
          convo: convo satisfies AIChatResponse["convo"]
        };
      }
    });
    if (inline && inline.links.length > 0) {
      const inlineImgAttachmentIds = Array.of<string>();
      const msg = transaction.convo.messages.find(
        (c) => c.id === transaction.aiMsgId
      );

      for (const link of inline.links) {
        if (!msg) continue;
        const msgBlock = msg.messageBlocks.find(
          (v) => v.ordinal === link.ordinal
        );
        if (!msgBlock) continue;
        await this.prismaClient.attachment.updateMany({
          where: { messageId: transaction.aiMsgId, cdnUrl: link.cdnUrl },
          data: { messageBlockId: msgBlock.id }
        });
      }
      const fresh = await this.prismaClient.conversation.findUniqueOrThrow({
        include: {
          messages: {
            orderBy: { ordinal: "desc" },
            take: 2,
            include: {
              ttsJob: true,
              messageBlocks: true,
              videoGenJob: true,
              imageGenJob: true,
              attachments: {
                include: {
                  video: true,
                  videoGenOutput: { include: { poster: true } },
                  imageGenOutput: true,
                  originalAudio: true,
                  originalVideo: true,
                  originalDocument: true,
                  originalImage: true,
                  audioGenOutput: true,
                  inlineImageGenOutput: true,
                  image: true,
                  document: true,
                  audio: true
                }
              }
            }
          },
          conversationSettings: true
        },
        where: { id: data.conversationId }
      });
      const { messages, ...c } = fresh;
      const s = messages.map((p) => {
        const { attachments, ttsJob, videoGenJob, ...rest } = p;
        let vidGenJob: null | VideoGenJobSingleton<true>;

        if (videoGenJob) {
          const { costUsdTicks, ...rest } = videoGenJob;
          vidGenJob = {
            costUsdTicks: costUsdTicks ? Number(costUsdTicks) : null,
            ...rest
          };
        } else {
          vidGenJob = null;
        }
        const att = attachments.map((v) => {
          return {
            ...v,
            compatSize: v.compatSize ? Number(v.compatSize) : null,
            size: v.size ? Number(v.size) : null,
            inlineImageGenOutput: v.inlineImageGenOutput ?? undefined
          };
        });

        const tts = ttsJob
          ? {
              ...ttsJob,
              sizeBytes: ttsJob?.sizeBytes ? Number(ttsJob.sizeBytes) : null
            }
          : undefined;
        return {
          ...rest,
          videoGenJob: vidGenJob,
          attachments: att,
          ttsJob: tts
        };
      });

      const convo = { ...c, messages: s } satisfies AIChatResponse["convo"];
      const updatedMsg = s.find((t) => t.id === transaction.aiMsgId);
      for (const m of updatedMsg?.attachments ?? []) {
        if (m.inlineImageGenOutput) inlineImgAttachmentIds.push(m.id);
      }

      // registry write-through — the AI message's generated rows, born here
      // with the real conversationId; every provider's persist funnels through
      // this method, so this is the one write site
      for (const att of updatedMsg?.attachments ?? []) {
        this.setRegistryAttachment(userId, att);
      }

      const {
        convo: _convo,
        inlineImgAttachmentIds: _i,
        ...rest
      } = transaction;
      return {
        ...rest,
        inlineImgAttachmentIds,
        convo
      };
    }
    const aiMsg = transaction.convo.messages.find(
      (c) => c.id === transaction.aiMsgId
    );
    for (const att of aiMsg?.attachments ?? []) {
      this.setRegistryAttachment(userId, att);
    }
    return transaction;
  }
}
