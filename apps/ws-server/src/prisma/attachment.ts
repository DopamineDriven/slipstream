import type { PrismaDbService } from "@slipstream/db/factory";
import type {
  $Enums,
  Attachment,
  AudioMetadata,
  DocumentMetadata,
  ImageMetadata,
  VideoMetadata
} from "@slipstream/db/node/generated/client";
import type {
  AttachmentSingleton,
  CTR,
  ProviderRosters,
  Rm,
  RTC,
  XOR
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type {
  UpdateAttachment,
  UpdateAttachmentCompatProps,
  UpdateAttachmentMetadata
} from "@/types/index.ts";
import type { ExpandedDocSpecs } from "@d0paminedriven/fs";
import { PrismaUserStoreService } from "@/prisma/user-store.ts";

export class PrismaAttachmentService extends PrismaUserStoreService {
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

  async createAttachment({
    conversationId,
    ...data
  }: Rm<
    RTC<Attachment>,
    "cdnUrl" | "checksumAlgo" | "userId" | "bucket" | "key"
  > & {
    key: string;
    bucket: string;
    userId: string;
    cdnUrl?: string;
    checksumAlgo?: $Enums.ChecksumAlgo;
  } & XOR<
      XOR<{ image?: ImageMetadata }, { document?: DocumentMetadata }>,
      XOR<{ audio?: AudioMetadata }, { video?: VideoMetadata }>
    >) {
    const assetType = data.assetType ?? "UNKNOWN";
    const extension = data.ext;
    if (
      assetType === "IMAGE" &&
      data.ext &&
      this.isImageExtDb(data.ext) &&
      data.cdnUrl &&
      data.image
    ) {
      const { image } = data;
      const createImg = {
        create: {
          ...image,
          format: data.ext,
          aspectRatio: image.width / image?.height,
          width: image.width,
          height: image.height
        }
      } as const;
      return await this.prismaClient.attachment.create({
        include: { originalImage: true },
        data: {
          ...data,
          assetType,
          ext: extension,
          conversationId: this.convoId(conversationId),
          originalImage: createImg,
          image: data.compatStatus === "ALIASED" ? createImg : undefined
        }
      });
    } else if (assetType === "DOCUMENT" && data.document) {
      const { document, image: _image } = data;
      const docCreate = {
        create: {
          ...document
        }
      } as const;
      return await this.prismaClient.attachment.create({
        data: {
          ...data,
          assetType,
          conversationId: this.convoId(conversationId),
          originalDocument: docCreate,
          document: data.compatStatus === "ALIASED" ? docCreate : undefined
        }
      });
    } else if (assetType === "AUDIO" && data.audio) {
      const { audio, video: _video, document: _document, image: _image } = data;
      const audioCreate = {
        create: {
          ...audio
        }
      } as const;
      return await this.prismaClient.attachment.create({
        data: {
          ...data,
          assetType,
          conversationId: this.convoId(conversationId),
          originalAudio: audioCreate,
          audio: data.compatStatus === "ALIASED" ? audioCreate : undefined
        }
      });
    } else if (assetType === "VIDEO" && data.video) {
      const { video, audio: _audio, document: _document, image: _image } = data;
      const videoCreate = {
        create: {
          ...video
        }
      } as const;
      return await this.prismaClient.attachment.create({
        data: {
          ...data,
          assetType,
          conversationId: this.convoId(conversationId),
          video: data.compatStatus === "ALIASED" ? videoCreate : undefined,
          originalVideo: videoCreate
        }
      });
    } else {
      return await this.prismaClient.attachment.create({
        data: {
          ...data,
          originalAudio: undefined,
          originalDocument: undefined,
          originalImage: undefined,
          originalVideo: undefined,
          document: undefined,
          image: undefined,
          video: undefined,
          audio: undefined,
          conversationId: this.convoId(conversationId)
        }
      });
    }
  }

  /**
   * Update an attachment record
   */
  async updateAttachment({
    metadata,
    ...att
  }: {
    data: UpdateAttachment;
    metadata?: UpdateAttachmentMetadata;
  }) {
    const { data } = att;

    const { conversationId, ...rest } = data;

    // nested metadata inputs are `...WithoutAttachment` shapes — the relation
    // scoping supplies the FK, so `attachmentId` must be stripped before the
    // upsert spreads (Prisma rejects it there as an unknown argument, even
    // though the singleton types carry it)
    const imgMeta =
      metadata?.type === "IMAGE" && metadata.img
        ? (({ attachmentId: _fk, ...m }) => m)(metadata.img)
        : undefined;
    const docMeta =
      metadata?.type === "DOCUMENT" && metadata.doc
        ? (({ attachmentId: _fk, ...m }) => m)(metadata.doc)
        : undefined;
    const audioMeta =
      metadata?.type === "AUDIO" && metadata.audio
        ? (({ attachmentId: _fk, ...m }) => m)(metadata.audio)
        : undefined;
    const videoMeta =
      metadata?.type === "VIDEO" && metadata.video
        ? (({ attachmentId: _fk, ...m }) => m)(metadata.video)
        : undefined;

    return await this.prismaClient.attachment.update({
      where: {
        id: rest.id
      },
      include: {
        image: true,
        document: true,
        audio: true,
        video: true,
        videoGenOutput: true
      },
      data: {
        ...rest,
        image: imgMeta
          ? {
              upsert: {
                where: { attachmentId: rest.id },
                create: { ...imgMeta },
                update: { ...imgMeta }
              }
            }
          : undefined,
        document: docMeta
          ? {
              upsert: {
                where: { attachmentId: rest.id },
                create: { ...docMeta },
                update: { ...docMeta }
              }
            }
          : undefined,
        audio: audioMeta
          ? {
              upsert: {
                where: { attachmentId: rest.id },
                create: { ...audioMeta },
                update: { ...audioMeta }
              }
            }
          : undefined,
        video: videoMeta
          ? {
              upsert: {
                where: { attachmentId: rest.id },
                create: { ...videoMeta },
                update: { ...videoMeta }
              }
            }
          : undefined,
        conversationId: this.convoId(conversationId)
      }
    });
  }

  /**
   * Get attachment by ID
   * [string,string,string] -> [bucket, key, versionId]
   */
  async getAttachment(
    props: XOR<[string, string, string], string>
  ): Promise<Attachment | null> {
    if (!Array.isArray(props)) {
      return await this.prismaClient.attachment.findUnique({
        where: { id: props }
      });
    }
    return await this.prismaClient.attachment.findUnique({
      where: {
        s3ObjectId: `s3://${props[0]}/${props[1]}#${props[2] ?? "nov"}`
      }
    });
  }

  /**
   * Get attachments by convoId
   */
  async getConversationAttachments(conversationId: string) {
    return await this.prismaClient.conversation.findUnique({
      where: { id: conversationId },
      include: { attachments: { orderBy: { createdAt: "desc" } } }
    });
  }

  /**
   * Get attachments by messageId
   */
  async getMessageAttachments(messageId: string) {
    return await this.prismaClient.message.findUnique({
      where: { id: messageId },
      include: { attachments: { orderBy: { createdAt: "desc" } } }
    });
  }

  /**
   * Hard delete old soft-deleted attachments (cleanup job)
   */
  async purgeDeletedAttachments(daysOld = 30): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);
    const result = await this.prismaClient.attachment.deleteMany({
      where: {
        deletedAt: {
          gte: cutoffDate
        }
      }
    });

    return result.count;
  }

  /**
   * every attachment a video request names, in one read, user-scoped — with
   * the clip metadata the source-length gates read
   */
  public async attachmentsByIds(userId: string, ids: readonly string[]) {
    const rows = await this.prismaClient.attachment.findMany({
      where: { id: { in: [...ids] }, userId, ...this.attWhere },
      include: this.attachmentInclude
    });
    return rows.map((t) => {
      const { inlineImageGenOutput, compatSize, messageBlock, size, ...rest } =
        t;
      return {
        ...rest,
        compatSize: compatSize ? Number(compatSize) : null,
        size: size ? Number(size) : null,
        inlineImageGenOutput: inlineImageGenOutput ?? undefined,
        messageBlock: messageBlock ?? undefined
      } satisfies AttachmentSingleton<true>;
    });
  }

  /**
   * Get user's total storage usage
   */
  async getUserStorageUsage(userId: string): Promise<{
    totalSize: bigint;
    fileCount: number;
    byOrigin: Record<string, { size: bigint; count: number }>;
  }> {
    const attachments = await this.prismaClient.attachment.findMany({
      where: {
        userId,
        deletedAt: null,
        status: { not: "DELETED" }
      },
      select: {
        size: true,
        origin: true
      }
    });

    const byOrigin: Record<
      $Enums.AssetOrigin,
      { size: bigint; count: number }
    > = {
      GENERATED: { size: 0n, count: 0 },
      IMPORTED: { size: 0n, count: 0 },
      PASTED: { size: 0n, count: 0 },
      USER_EDITED: { size: 0n, count: 0 },
      REMOTE: { size: 0n, count: 0 },
      SCRAPED: { size: 0n, count: 0 },
      SCREENSHOT: { size: 0n, count: 0 },
      UPLOAD: { size: 0n, count: 0 }
    };
    let totalSize = 0n;

    for (const attachment of attachments) {
      const size = attachment.size ?? 0n;
      totalSize += size;

      if (!byOrigin[attachment.origin]) {
        byOrigin[attachment.origin] = { size: 0n, count: 0 };
      }
      byOrigin[attachment.origin].size += size;
      byOrigin[attachment.origin].count++;
    }

    return {
      totalSize,
      fileCount: attachments.length,
      byOrigin
    };
  }

  async createBatchedAttachments({
    conversationId,
    ...data
  }: CTR<
    Rm<RTC<Attachment>, "id">,
    "bucket" | "key" | "userId" | "versionId" | "s3ObjectId"
  >) {
    return await this.prismaClient.attachment.createManyAndReturn({
      data: { ...data, conversationId: conversationId ?? "new-chat" },
      skipDuplicates: true,
      select: {
        id: true,
        bucket: true,
        key: true,
        createdAt: true,
        conversationId: true,
        sourceUrl: true,
        mime: true,
        s3ObjectId: true,
        versionId: true,
        cdnUrl: true,
        etag: true,
        ext: true,
        status: true,
        size: true,
        messageId: true,
        userId: true
      }
    });
  }

  /**
   * Copy attachment to another conversation
   * attachmentId can be id | [bucket,key,conversationId] -> [string,string,string]
   */
  async copyAttachment(
    attachmentId: XOR<string, [string, string, string]>,
    targetConversationId: string,
    userId: string
  ) {
    return await this.prismaClient.$transaction(async (tx) => {
      const source = await this.getAttachment(attachmentId);
      if (!source) {
        throw new Error("Source attachment not found");
      }

      if (source.userId !== userId) {
        throw new Error("Unauthorized to copy this attachment");
      }
      const {
        s3ObjectId,
        conversationId: _oldConvId,
        messageId: _oldMsgId,
        id: _oldId,
        ...rest
      } = source;

      return await tx.attachment.create({
        data: { s3ObjectId, conversationId: targetConversationId, ...rest }
      });
    });
  }

  /**
   * Get storage statistics for a conversation
   */
  public async getConversationStorageStats(conversationId: string): Promise<{
    totalSize: bigint;
    fileCount: number;
    byType: Record<$Enums.AssetOrigin, { size: bigint; count: number }>;
    oldestAttachment?: Date;
    newestAttachment?: Date;
  }> {
    const { attachments } =
      await this.prismaClient.conversation.findUniqueOrThrow({
        where: { id: conversationId },
        select: {
          attachments: {
            orderBy: { createdAt: "asc" },
            where: { status: { not: "DELETED" } },
            select: {
              size: true,
              mime: true,
              sourceUrl: true,
              cdnUrl: true,
              ext: true,
              createdAt: true,
              uploadMethod: true
            }
          }
        }
      });

    const byType: Record<string, { size: bigint; count: number }> = {};
    let totalSize = 0n;

    for (const attachment of attachments) {
      if (attachment.size !== null) {
        totalSize += attachment.size;
      }
      const type = this.getTopLevelMime(
        attachment.mime as keyof typeof this.mimeToExt
      );

      if (!(type in byType)) {
        byType[type] = { size: 0n, count: 0 };
      }
      if (
        byType &&
        type in byType &&
        byType[type]?.size &&
        byType[type]?.count
      ) {
        byType[type].size += totalSize;
        byType[type].count++;
      }
    }

    return {
      totalSize,
      fileCount: attachments.length,
      byType,
      oldestAttachment: attachments[0]?.createdAt,
      newestAttachment: attachments[attachments.length - 1]?.createdAt
    };
  }

  public async findUniqueAttachment(attachmentId: string) {
    return await this.prismaClient.attachment.findUnique({
      where: { id: attachmentId }
    });
  }

  public async updateAttachmentCompat({
    attachmentId,
    compatCdnUrl,
    compatKey,
    compatReadyAt,
    compatStatus,
    compatExt,
    compatMime,
    compatS3ObjectId,
    compatVersionId
  }: UpdateAttachmentCompatProps) {
    const getMeta = (await this.extractor.extractRemote(
      compatCdnUrl,
      4096 * 96
    )) as ExpandedDocSpecs;
    return await this.prismaClient.attachment.update({
      where: { id: attachmentId },
      data: {
        compatCdnUrl,
        compatStatus,
        compatReadyAt,
        compatKey,
        compatExt,
        compatMime,
        compatVersionId,
        compatS3ObjectId,
        document: {
          upsert: {
            where: { attachmentId },
            create: {
              format: getMeta.format ?? "pdf",
              pageCount: getMeta.pageCount,
              isLinearized: getMeta.isLinearized,
              pdfVersion: getMeta.pdfVersion,
              isEncrypted: getMeta.isEncrypted ?? undefined,
              isSearchable: getMeta.isSearchable ?? undefined,
              encoding: getMeta.encoding,
              author: getMeta.author,
              keywords: getMeta.keywords ?? undefined,
              textPreview: getMeta.textPreview,
              language: getMeta.language,
              lineCount: getMeta.lineCount,
              subject: getMeta.subject,
              wordCount: getMeta.wordCount,
              createdAt: getMeta.createdDate ?? undefined
            },
            update: {
              format: getMeta.format ?? "pdf",
              pageCount: getMeta.pageCount,
              isLinearized: getMeta.isLinearized,
              pdfVersion: getMeta.pdfVersion,
              isEncrypted: getMeta.isEncrypted ?? undefined,
              isSearchable: getMeta.isSearchable ?? undefined,
              encoding: getMeta.encoding,
              author: getMeta.author,
              keywords: getMeta.keywords ?? undefined,
              textPreview: getMeta.textPreview,
              language: getMeta.language,
              lineCount: getMeta.lineCount,
              subject: getMeta.subject,
              wordCount: getMeta.wordCount,
              createdAt: getMeta.createdDate ?? undefined
            }
          }
        }
      }
    });
  }

  public async updateImgAttachmentCompat(d: UpdateAttachmentCompatProps) {
    const { image, attachmentId, ...rest } = d;
    return await this.prismaClient.attachment.update({
      where: { id: attachmentId },
      data: {
        ...rest,
        image: image
          ? {
              upsert: {
                create: { ...image },
                where: { attachmentId },
                update: { ...image }
              }
            }
          : undefined
      }
    });
  }
}
