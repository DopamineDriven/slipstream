import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import { PrismaProviderStoreService } from "@/prisma/provider-store.ts";
import type { PrismaDbService } from "@slipstream/db/factory";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  AttachmentBlockUncheckedCreateInput,
  AttachmentUncheckedCreateInput,
  AudioUncheckedCreateInput
} from "@slipstream/db/node/generated/models";
import type {
  ProviderRosters,
  Rm,
  TTSJobSingleton,
  TTSTypes
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";

export type CreateTTSJobParams = {
  conversationId: string;
  sourceMessageId: string;
  userId: string;
  provider: string;
  voice: string;
  language: string;
  codec: string;
  sampleRate: number;
  bitrate: number;
  charCount: number;
};

export type UpdateTTSJobFields = {
  durationMs?: number;
  generationMs?: number;
  sizeBytes?: bigint;
  error?: string;
  cdnUrl?: string;
  attachmentId?: string;
};

export type CreateTTSAttachmentParams = {
  userId: string;
  conversationId: string;
  messageId: string;
  attBlock: Rm<
    AttachmentBlockUncheckedCreateInput,
    | "id"
    | "attachmentId"
    | "kind"
    | "width"
    | "height"
    | "deletedAt"
    | "createdAt"
    | "updatedAt"
    | "image"
    | "video"
    | "audio"
    | "document"
  >;
  audio: Rm<
    AudioUncheckedCreateInput,
    | "id"
    | "attBlockId"
    | "attachmentId"
    | "posterId"
    | "cdnUrl"
    | "album"
    | "title"
    | "createdAt"
    | "updatedAt"
  >;
};

export class PrismaTTSService extends PrismaProviderStoreService {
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

  private ttsJobBigIntToNum(job: TTSJobSingleton<true | false>) {
    return {
      ...job,
      sizeBytes: job.sizeBytes ? Number(job.sizeBytes) : 0
    } satisfies TTSJobSingleton<true>;
  }

  public async getMsgContentForTTS(msgId: string) {
    return await this.prismaClient.message.findUniqueOrThrow({
      where: { id: msgId },
      select: {
        content: true,
        conversationId: true,
        model: true,
        messageBlocks: true,
        provider: true,
        senderType: true
      }
    });
  }

  public async createTTSJob(params: TTSTypes.CreateTTSJob) {
    const job = await this.prismaClient.tTSJob.create({
      data: {
        ...params,
        status: "QUEUED"
      }
    });
    return this.ttsJobBigIntToNum(job);
  }

  public async updateTTSJobStatus(
    jobId: string,
    status: $Enums.TTSStatus,
    fields?: TTSTypes.UpdateTTSJob
  ) {
    const job = await this.prismaClient.tTSJob.update({
      where: { id: jobId },
      data: { status, ...fields }
    });
    return this.ttsJobBigIntToNum(job);
  }

  public async deleteTTSJob(jobId: string) {
    await this.prismaClient.tTSJob.delete({ where: { id: jobId } });
  }

  public async findExistingTTSJob(sourceMessageId: string, userId: string) {
    const job = await this.prismaClient.tTSJob.findUnique({
      where: { userId_sourceMessageId: { userId, sourceMessageId } }
    });
    if (!job) return null;
    return this.ttsJobBigIntToNum(job);
  }

  public async hasTTSJobsOnFile(userId: string) {
    const getCount = await this.prismaClient.tTSJob.count({
      where: { userId }
    });
    return getCount > 0;
  }

  /**
   * the rows a finished TTS upload creates, in one write: the attachment, its
   * ORIGINAL block and that block's Audio row. The audio takes the next free
   * ordinal on its message, so a read-aloud never shares one with the
   * message's own output. Its album is the conversation's title and its
   * title is the message's ordinal in that conversation
   */
  public async createTTSAttachment({
    userId,
    conversationId,
    messageId,
    attBlock,
    audio
  }: CreateTTSAttachmentParams) {
    const message = await this.prismaClient.message.findUniqueOrThrow({
      where: { id: messageId },
      select: {
        ordinal: true,
        conversation: { select: { title: true } },
        // the highest ordinal already on the message; a count would be wrong
        // wherever the ordinals have a gap
        attachments: {
          select: { ordinal: true },
          orderBy: { ordinal: "desc" },
          take: 1
        }
      }
    });
    const highest = message.attachments[0];
    const ordinal = highest ? highest.ordinal + 1 : 0;

    return await this.prismaClient.attachment.create({
      data: {
        userId,
        conversationId,
        messageId,
        ordinal,
        origin: "GENERATED",
        status: "READY",
        assetType: "AUDIO",
        uploadMethod: "GENERATED",
        compatStatus: "ALIASED",
        attBlocks: {
          create: {
            ...attBlock,
            cdnUrl: attBlock.cdnUrl,
            kind: "ORIGINAL",
            audio: {
              create: {
                ...audio,
                cdnUrl: attBlock.cdnUrl,
                // read like a record: the conversation is the album, the
                // message's ordinal in it is the track
                album: message.conversation.title ?? conversationId,
                title: message.ordinal.toString(10)
              }
            }
          }
        }
      } satisfies AttachmentUncheckedCreateInput,
      select: { id: true }
    });
  }

  public async findAllTTSJobs(userId: string) {
    const ttsJobFindMany = await this.prismaClient.tTSJob.findMany({
      take: 2000,
      where: { userId },
      select: {
        conversationId: true,
        createdAt: true,
        cdnUrl: true,
        codec: true,
        attachmentId: true,
        durationMs: true,
        error: true,
        updatedAt: true,
        sourceMessageId: true,
        status: true,
        sizeBytes: true,
        bitrate: true,
        generationMs: true,
        sampleRate: true,
        voice: true,
        language: true,
        provider: true,
        id: true,
        charCount: true
      }
    });
    return this.findManyBigIntHelper(ttsJobFindMany, userId);
  }

  private findManyBigIntHelper(
    props: Rm<TTSJobSingleton<true | false>, "userId">[],
    userId: string
  ) {
    return props.map(t => {
      return {
        ...t,
        userId,
        sizeBytes: t.sizeBytes ? Number(t.sizeBytes) : null
      } satisfies TTSJobSingleton<true>;
    });
  }
}
