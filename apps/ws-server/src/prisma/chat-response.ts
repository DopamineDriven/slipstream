import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { InlineImageGenAggWorkupRT } from "@/prisma/types.ts";
import { PrismaChatRequestService } from "@/prisma/chat-request.ts";
import { createId } from "@paralleldrive/cuid2";
import type { PrismaDbService } from "@slipstream/db/factory";
import type {
  AttachmentUncheckedCreateWithoutMessageInput,
  AudioGenOutputCreateNestedOneWithoutAttachmentInput,
  ImageGenOutputCreateNestedOneWithoutAttachmentInput
} from "@slipstream/db/node/generated/models";
import type {
  AIChatResponse,
  AIChatResponseDb,
  AttachmentBlockSingleton,
  AttachmentSingleton,
  CTR,
  Rm,
  VideoGenJobSingleton
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";

export class PrismaChatResponseService extends PrismaChatRequestService {
  constructor(
    prisma: PrismaDbService,
    extractor: ExtractService,
    logger: LoggerService,
    videoGen: VideoGenValidation,
    isProd: boolean
  ) {
    super(prisma, extractor, logger, videoGen, isProd);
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
      const { image, inlineImageGenOutput, attBlock, ...rest } = inlineGen;
      if (!attBlock) continue;
      const id = createId();
      createArr.push({
        id,
        batchId: null,
        draftId: null,
        createdAt: new Date(Date.now()),
        messageBlockId: null,
        assetType: "IMAGE",
        compatStatus: rest.compatStatus,
        conversationId: rest.conversationId,
        generationGroupId: rest.generationGroupId,
        seriesId: rest.seriesId ?? null,
        allBlocksDeletedAt: null,
        ordinal: rest.ordinal,
        origin: rest.origin,
        status: rest.status,
        userId: rest.userId,
        uploadMethod: rest.uploadMethod,
        attBlocks: {
          create: {
            ...attBlock,
            image: { create: { ...image, attachmentId: id } }
          }
        },
        inlineImageGenOutput: { create: inlineImageGenOutput }
      } satisfies AttachmentUncheckedCreateWithoutMessageInput);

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
    // durations are stored exactly as the lane measured them, to the decimal:
    // both columns are Float and nothing here rounds
    const persistedThinkingDuration = data.thinkingDuration;
    const laneBlocks = data.messageBlocks ?? [];
    const clipPosterAttBlock = data.videoGenFields?.poster?.attBlock;
    const persistedMessageBlocks = laneBlocks.map(block => ({
      content: block.content,
      conversationId: data.conversationId,
      durationMs: block.durationMs,
      ordinal: block.ordinal,
      type: block.type,
      // IMAGE_GEN only — the FINAL frame's paint facts, copied onto the row
      cdnUrl: block.inlineImageData?.cdnUrl,
      // VIDEO_GEN only — the poster cut from the clip; it has the clip's size
      posterCdnUrl:
        block.type === "VIDEO_GEN" ? clipPosterAttBlock?.cdnUrl : undefined,
      width: block.inlineImageData?.width,
      height: block.inlineImageData?.height,
      genMode: block.genMode
    }));

    // a VIDEO_GEN or AUDIO_GEN block arrives bare from its lane: its row
    // takes the url, and the clip's size, from the clip or track this same
    // call carries. The url is the clip's, never the poster's
    const clipAttBlock = data.videoGenFields?.video?.attBlock;
    const trackAttBlock = data.audioGenFields?.audio?.attBlock;
    for (const row of persistedMessageBlocks) {
      if (row.type === "VIDEO_GEN" && clipAttBlock) {
        row.cdnUrl = clipAttBlock.cdnUrl;
        row.width = clipAttBlock.width ?? undefined;
        row.height = clipAttBlock.height ?? undefined;
      } else if (row.type === "AUDIO_GEN" && trackAttBlock) {
        row.cdnUrl = trackAttBlock.cdnUrl;
      }
    }

    // every final job image has one IMAGE_GEN block, whichever lane made it.
    // A lane that brought the block keeps it; the rest are written here, one
    // ordinal past the message's last block. The url is the final's, never a
    // partial's. The attachments are tied to these blocks inside the
    // transaction, where the image job is closed
    const jobImageBlocks = Array.of<{ ordinal: number; cdnUrl: string }>();
    for (const block of laneBlocks) {
      if (
        block.type === "IMAGE_GEN" &&
        block.genMode === "JOB" &&
        block.inlineImageData
      ) {
        jobImageBlocks.push({
          ordinal: block.ordinal,
          cdnUrl: block.inlineImageData.cdnUrl
        });
      }
    }
    if (data.imgGenEnabled === true && data.imgGenFields?.images) {
      let nextBlockOrdinal = laneBlocks.reduce(
        (max, block) => (block.ordinal >= max ? block.ordinal + 1 : max),
        0
      );
      // a lane that already sends the revised prompt as text does not get it
      // a second time as the image's caption
      const revisedPrompt = data.imgGenFields.revisedPrompt ?? "";
      const promptIsText = laneBlocks.some(
        block => block.type === "TEXT" && block.content === revisedPrompt
      );
      for (const img of data.imgGenFields.images) {
        if (img.kind !== "FINAL" || !img.cdnUrl) continue;
        const cdnUrl = img.cdnUrl;
        if (jobImageBlocks.some(block => block.cdnUrl === cdnUrl)) continue;
        const width = img.image?.width ?? img.width;
        const height = img.image?.height ?? img.height;
        // history formatters send an image block only when it has both
        // dimensions, and skip the attachment once it is tied to a block: an
        // image with neither stays a plain attachment
        if (!width || !height) continue;
        persistedMessageBlocks.push({
          content: promptIsText ? "" : revisedPrompt,
          conversationId: data.conversationId,
          durationMs: 0,
          ordinal: nextBlockOrdinal,
          type: "IMAGE_GEN",
          cdnUrl,
          posterCdnUrl: undefined,
          width,
          height,
          genMode: "JOB"
        });
        jobImageBlocks.push({ ordinal: nextBlockOrdinal, cdnUrl });
        nextBlockOrdinal += 1;
      }
    }

    const imgs = data.imgGenFields?.images?.concat(
      data.imgGenFields?.partialImages ?? []
    );
    let mapImgs: AttachmentUncheckedCreateWithoutMessageInput[] | undefined;
    if (imgs) {
      mapImgs = Array.of<AttachmentUncheckedCreateWithoutMessageInput>();
      for (const t of imgs) {
        if (!t.cdnUrl) continue;
        const p = t.cdnUrl.split(/\//gm);
        const filename = p.at(-1);
        const pathFragments = filename?.split(/-/gm);
        const seriesId = t.itemId ?? t.seriesId ?? pathFragments?.[1] ?? "";
        // the generated stem is `:seriesId-:ordinal`; partials and the final
        // share a seriesId, so the ordinal is what keeps (seriesId, ordinal) unique
        const suffix = /-([0-9]{1,3})[.][^./]+$/.exec(t.cdnUrl)?.[1];
        const ordinal = suffix
          ? Number.parseInt(suffix, 10)
          : (t.seriesIndex ?? t.index);
        const id = createId();
        mapImgs.push({
          id,
          userId,
          conversationId: data.conversationId,
          assetType: "IMAGE",
          origin: "GENERATED",
          compatStatus: "ALIASED",
          seriesId: t.itemId,
          ordinal,
          status: "READY",
          uploadMethod: "GENERATED",
          generationGroupId: t.generationGroupId,
          attBlocks: {
            create: {
              kind: "ORIGINAL",
              bucket: t.bucket,
              key: t.key,
              versionId: t.versionId,
              s3ObjectId: t.s3ObjectId,
              region: "us-east-1",
              cdnUrl: t.cdnUrl,
              filename: t.filename,
              ext: t.ext,
              mime: t.mime,
              size: t.size,
              width: t.image?.width ?? t.width,
              height: t.image?.height ?? t.height,
              etag: t.etag,
              checksumAlgo: t.checksumAlgo,
              checksum: t.checksumSha256,
              cacheControl: t.cacheControl,
              contentDisposition: t.contentDisposition,
              s3LastModified: t.s3LastModified
                ? new Date(t.s3LastModified)
                : new Date(Date.now()),
              readyAt: new Date(Date.now()),
              sourceUrl: t.sourceUrl,
              uploadDuration: t.uploadDuration,
              image: t.image
                ? { create: { ...t.image, attachmentId: id } }
                : undefined
            }
          },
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
        } satisfies AttachmentUncheckedCreateWithoutMessageInput);
      }
    } else {
      mapImgs = undefined;
    }

    // lyria audio — n=1, no partials: one envelope, one nested create; the
    // audio + audioGenOutput relations ride the same transaction the message
    // is born in (imgGen parity, singular)
    const a = data.audioGenFields?.audio;
    let mapAudio: AttachmentUncheckedCreateWithoutMessageInput | undefined;
    if (a?.attBlock) {
      const id = createId();
      mapAudio = {
        id,
        userId,
        conversationId: a.conversationId ?? data.conversationId,
        assetType: "AUDIO",
        origin: "GENERATED",
        compatStatus: "ALIASED",
        seriesId: a.seriesId,
        ordinal: a.ordinal,
        status: "READY",
        uploadMethod: "GENERATED",
        generationGroupId: a.generationGroupId,
        attBlocks: {
          create: {
            ...a.attBlock,
            audio: a.audio
              ? { create: { ...a.audio, attachmentId: id } }
              : undefined
          }
        },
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
          : undefined
      } satisfies AttachmentUncheckedCreateWithoutMessageInput;
    } else {
      mapAudio = undefined;
    }

    // one clip and its poster. The poster row exists first so the clip's
    // output and its Video row can point at it; four ids are minted here so
    // each row can name the others without a second write
    const clip = data.videoGenFields?.video;
    const clipPoster = data.videoGenFields?.poster;
    let mapPoster: AttachmentUncheckedCreateWithoutMessageInput | undefined;
    let mapVideo: AttachmentUncheckedCreateWithoutMessageInput | undefined;
    // read again inside the transaction, to tie the poster to its message
    // and both rows to the clip's VIDEO_GEN block
    let posterAttachmentId: string | undefined = undefined;
    let clipAttachmentId: string | undefined = undefined;
    if (clip?.attBlock && clip.video && clip.videoGenOutput && clipPoster) {
      posterAttachmentId = createId();
      const posterRowId = createId();
      const videoAttachmentId = createId();
      clipAttachmentId = videoAttachmentId;
      const videoRowId = createId();
      mapPoster = {
        id: posterAttachmentId,
        userId,
        conversationId: clipPoster.conversationId ?? data.conversationId,
        assetType: "IMAGE",
        origin: "GENERATED",
        compatStatus: "ALIASED",
        seriesId: clipPoster.seriesId,
        ordinal: clipPoster.ordinal,
        status: "READY",
        uploadMethod: "GENERATED",
        generationGroupId: clipPoster.generationGroupId,
        attBlocks: {
          create: {
            ...clipPoster.attBlock,
            image: {
              create: { ...clipPoster.image, attachmentId: posterAttachmentId }
            }
          }
        },
        // videoId is the plain copy kept on Poster, filled from the
        // pre-minted Video row id
        poster: {
          create: { ...clipPoster.poster, id: posterRowId, videoId: videoRowId }
        }
      } satisfies AttachmentUncheckedCreateWithoutMessageInput;
      mapVideo = {
        id: videoAttachmentId,
        userId,
        conversationId: clip.conversationId ?? data.conversationId,
        assetType: "VIDEO",
        origin: "GENERATED",
        compatStatus: "ALIASED",
        seriesId: clip.seriesId,
        ordinal: clip.ordinal,
        status: "READY",
        uploadMethod: "GENERATED",
        generationGroupId: clip.generationGroupId,
        attBlocks: {
          create: {
            ...clip.attBlock,
            video: {
              create: {
                ...clip.video,
                id: videoRowId,
                attachmentId: videoAttachmentId,
                posterId: posterRowId
              }
            }
          }
        },
        videoGenOutput: {
          create: { ...clip.videoGenOutput, posterId: posterRowId }
        }
      } satisfies AttachmentUncheckedCreateWithoutMessageInput;
    } else {
      mapPoster = undefined;
      mapVideo = undefined;
    }
    const ordinal = await this.convoCount(data.conversationId);
    const transaction = await this.prismaClient.$transaction(async t => {
      // the poster first: VideoGenOutput.posterId and Video.posterId need the
      // row to exist. It has no message yet; it is tied to it below
      if (mapPoster) {
        await t.attachment.create({ data: mapPoster });
      }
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
              attachments: { include: { ...this.attachmentInclude } }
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
              ordinal,
              messageBlocks:
                persistedMessageBlocks.length > 0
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
      const s = messages.map(p => {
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
        const att = attachments.map(v => {
          const attBlocks = v.attBlocks.map(tt => {
            return {
              ...tt,
              size: tt.size ? Number(tt.size) : null,
              video: tt.video
                ? { ...tt.video, poster: tt.video.poster ?? undefined }
                : undefined,
              audio: tt.audio
                ? { ...tt.audio, poster: tt.audio.poster ?? undefined }
                : undefined,
              image: tt.image ?? undefined,
              document: tt.document ?? undefined
            };
          }) satisfies AttachmentBlockSingleton<true>[];
          return {
            ...v,
            attBlocks,
            inlineImageGenOutput: v.inlineImageGenOutput ?? undefined,
            messageBlock: v.messageBlock ?? undefined
          } satisfies AttachmentSingleton<true>;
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
          t => t.audioGenOutput != null
        )?.id;
        // the track is tied to the AUDIO_GEN block its lane pushed. The convo
        // returned below was read before the tie
        const audioBlock = msg.messageBlocks.find(v => v.type === "AUDIO_GEN");
        if (audioBlock && audioGenAttachmentId) {
          await t.attachment.update({
            where: { id: audioGenAttachmentId },
            data: { messageBlockId: audioBlock.id }
          });
        }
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
        const msgs = messages.map((t, i) => {
          return {
            ...t,
            attachments: s[i]?.attachments ?? [],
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
        data.videoGenEnabled === true &&
        typeof data.videoGenFields !== "undefined"
      ) {
        // the poster was created before the message existed: tie it now. The
        // read above ran first, so the response lists the clip alone, which
        // is what hydration shows too (attWhere hides an image with no output)
        // the same write ties the poster to the clip's VIDEO_GEN block, and
        // the clip follows: one block owns both
        const videoBlock = msg.messageBlocks.find(v => v.type === "VIDEO_GEN");
        if (posterAttachmentId) {
          await t.attachment.update({
            where: { id: posterAttachmentId },
            data: { messageId: msg.id, messageBlockId: videoBlock?.id }
          });
        }
        if (videoBlock && clipAttachmentId) {
          await t.attachment.update({
            where: { id: clipAttachmentId },
            data: { messageBlockId: videoBlock.id }
          });
        }
        if (jobId) {
          await t.videoGenJob.update({
            where: { id: jobId },
            data: {
              stage: "COMPLETED",
              progress: 100,
              actualModel: clip?.videoGenOutput?.generatingModel,
              actualAspectRatio: clip?.video?.aspectRatio,
              actualResolution: clip?.video?.resolution,
              playbackDurationMs: data.videoGenFields.playbackDuration,
              generationDurationMs: data.videoGenFields.generationDuration,
              uploadDurationMs: data.videoGenFields.uploadDuration,
              usage: data.usage,
              providerJobId: clip?.generationGroupId
            }
          });
        }
        // no return here: the generic shape at the end is the video turn's too
      }

      if (
        data.imgGenEnabled === true &&
        typeof data.imgGenFields !== "undefined"
      ) {
        const imgGenAttachmentId = msg?.attachments.find(
          t => t.imageGenOutput?.kind === "FINAL"
        )?.id;
        if (!jobId || !data.imgGenFields?.images)
          throw new Error("no jobid to associate image gen with");

        const s = data.imgGenFields.images;

        if (data.imgGenFields.partialImages) {
          s.push(...data.imgGenFields.partialImages);
        }

        const outputs = {
          connect: msg.attachments
            .map(t => t.imageGenOutput?.id)
            .filter(t => typeof t !== "undefined")
            .map(v => ({ id: v }))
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
            nCompleted: s.filter(v => v.kind === "FINAL")?.length ?? 1,
            model: data.model,
            outputQuality: data.imgGenFields.outputQuality,
            revisedPrompt: data.imgGenFields.revisedPrompt,
            outputs
          }
        });

        // each job image block takes its final by url, then that final's
        // partials by series, so one block owns every frame of its image.
        // A frame is tied once: where two finals share a series, its
        // partials go to the first. The convo returned below was read before
        // these ties
        const tiedAttachmentIds = new Set<string>();
        for (const jobBlock of jobImageBlocks) {
          const savedBlock = msg.messageBlocks.find(
            v => v.ordinal === jobBlock.ordinal
          );
          const finalAtt = msg.attachments.find(a =>
            a.attBlocks.some(b => b.cdnUrl === jobBlock.cdnUrl)
          );
          if (!savedBlock || !finalAtt) continue;
          const seriesId = finalAtt.imageGenOutput?.seriesId;
          const frameIds = Array.of<string>();
          for (const att of msg.attachments) {
            if (tiedAttachmentIds.has(att.id)) continue;
            if (
              att.id === finalAtt.id ||
              (att.imageGenOutput?.kind === "PARTIAL" &&
                att.imageGenOutput.seriesId === seriesId)
            ) {
              frameIds.push(att.id);
              tiedAttachmentIds.add(att.id);
            }
          }
          await t.attachment.updateMany({
            where: { id: { in: frameIds } },
            data: { messageBlockId: savedBlock.id }
          });
        }

        const { messages, ...e } = persist;
        const msgs = messages.map(t => {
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
        const msgs = messages.map(t => {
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
        c => c.id === transaction.aiMsgId
      );

      for (const link of inline.links) {
        if (!msg) continue;
        const msgBlock = msg.messageBlocks.find(
          v => v.ordinal === link.ordinal
        );
        if (!msgBlock) continue;
        await this.prismaClient.attachment.updateMany({
          where: {
            messageId: transaction.aiMsgId,
            attBlocks: { some: { cdnUrl: link.cdnUrl } }
          },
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
              attachments: { include: { ...this.attachmentInclude } }
            }
          },
          conversationSettings: true
        },
        where: { id: data.conversationId }
      });
      const { messages, ...c } = fresh;
      const s = messages.map(p => {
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
        const att = attachments.map(v => {
          const attBlocks = v.attBlocks.map(tt => {
            return {
              ...tt,
              size: tt.size ? Number(tt.size) : null,
              video: tt.video
                ? { ...tt.video, poster: tt.video.poster ?? undefined }
                : undefined,
              audio: tt.audio
                ? { ...tt.audio, poster: tt.audio.poster ?? undefined }
                : undefined,
              image: tt.image ?? undefined,
              document: tt.document ?? undefined
            };
          }) satisfies AttachmentBlockSingleton<true>[];
          return {
            ...v,
            attBlocks,
            inlineImageGenOutput: v.inlineImageGenOutput ?? undefined,
            messageBlock: v.messageBlock ?? undefined
          } satisfies AttachmentSingleton<true>;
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
      const updatedMsg = s.find(t => t.id === transaction.aiMsgId);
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
      c => c.id === transaction.aiMsgId
    );
    for (const att of aiMsg?.attachments ?? []) {
      this.setRegistryAttachment(userId, att);
    }
    return transaction;
  }
}
