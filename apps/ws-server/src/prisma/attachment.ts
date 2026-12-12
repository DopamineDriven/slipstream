import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { PrismaFindRemovableAtt } from "@/prisma/types.ts";
import type { UpdateAttachmentCompatProps } from "@/types/index.ts";
import { PrismaUserStoreService } from "@/prisma/user-store.ts";
import type { PrismaDbService } from "@slipstream/db/factory";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  AttachmentUncheckedUpdateInput,
  AudioCreateWithoutAttBlockInput,
  DocumentCreateWithoutAttBlockInput,
  ImageCreateWithoutAttBlockInput,
  VideoCreateWithoutAttBlockInput
} from "@slipstream/db/node/generated/models";
import type {
  AttachmentBlockSingleton,
  AttachmentSingleton,
  AudioSingleton,
  DocumentSingleton,
  ImageSingleton,
  Rm,
  VideoSingleton
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";

export type RangedSpecsRead = Awaited<ReturnType<ExtractService["specs"]>>;

export interface CreateAssetDraftProps {
  assetType: $Enums.AssetType;
  batchId: string | null;
  draftId: string | null;
  generationGroupId: string | null;
  conversationId: string | null;
  userId: string;
  seriesId: string | null;
  status: $Enums.AssetStatus;
  uploadMethod: $Enums.UploadMethod;
  origin: $Enums.AssetOrigin;
  ordinal: number;
  compatStatus: $Enums.CompatStatus | null;
  allBlocksDeletedAt: Date | null;
}

export class PrismaAttachmentService extends PrismaUserStoreService {
  constructor(
    prisma: PrismaDbService,
    extractor: ExtractService,
    logger: LoggerService,
    videoGen: VideoGenValidation,
    isProd: boolean
  ) {
    super(prisma, extractor, logger, videoGen, isProd);
  }

  public async handleSpecs(cdnUrl: string) {
    return this.specsWorkup(await this.extractor.specs(cdnUrl), cdnUrl);
  }

  public specsWorkup(rt: RangedSpecsRead, cdnUrl: string) {
    if (!rt) return null;
    if (!rt?.ok) return null;
    if (rt.specs.facts.type === "image") {
      const i = rt.specs.facts.image;
      return {
        image: {
          isAnimated: i.animated,
          aspectRatio: i.aspectRatio,
          cameraMake: i.cameraMake,
          cameraModel: i.cameraModel,
          colorModel: i.colorModel,
          colorSpace: i.colorSpace,
          dominantColorHex: null,
          exifDateTimeOriginal: i.exifDateTimeOriginal
            ? new Date(i.exifDateTimeOriginal)
            : null,
          format:
            rt.specs.ext === "jpg"
              ? "jpeg"
              : rt.specs.ext === "heif"
                ? "heic"
                : rt.specs.ext,
          frames: i.frames,
          gpsLat: i.gpsLat,
          gpsLon: i.gpsLon,
          hasAlpha: i.hasAlpha,
          height: i.height,
          width: i.width,
          iccProfile: i.iccProfile,
          cdnUrl: cdnUrl,
          lensModel: i.lensModel,
          orientation: i.orientation,
          type: "IMAGE"
        } satisfies Rm<
          ImageSingleton<true>,
          | "attachmentId"
          | "createdAt"
          | "updatedAt"
          | "id"
          | "attBlockId"
          | "attBlock"
        > & { type: "IMAGE" }
      } as const;
    } else if (rt.specs.facts.type === "document") {
      const d = rt.specs.facts.document;

      return {
        document: {
          annotCount: d.annotCount ?? 0,
          author: d.author,
          encoding: null,
          format: rt.specs.ext,
          imageCount: d.imageCount ?? 0,
          isEncrypted:
            d.detail.type === "pdf"
              ? (d.detail.pdf.isEncrypted ?? false)
              : false,
          isLinearized:
            d.detail.type === "pdf"
              ? (d.detail.pdf.isLinearized ?? false)
              : false,
          isSearchable:
            d.detail.type === "pdf"
              ? (d.detail.pdf.isSearchable ?? false)
              : false,
          keywords: d.keywords,
          language: d.language,
          lineCount: null,
          pageCount: d.pageCount,
          pageHeight: d.pageHeight,
          pageWidth: d.pageWidth,
          pageSizeUniform: d.pageSizeUniform,
          paperSize:
            d.paperSize && this.filterForDocumentPaperSize(d.paperSize)
              ? d.paperSize
              : "UNKNOWN",
          pdfVersion: d.detail.type === "pdf" ? d.detail.pdf.version : null,
          subject: d.subject,
          textPreview: d.textPreview,
          title: d.title,
          wordCount: d.wordCount,
          cdnUrl,
          type: "DOCUMENT"
        } satisfies Rm<
          DocumentSingleton<true>,
          | "attachmentId"
          | "createdAt"
          | "updatedAt"
          | "attBlock"
          | "attBlockId"
          | "id"
        > & { type: "DOCUMENT" }
      } as const;
    } else if (rt.specs.facts.type === "audio") {
      const a = rt.specs.facts.audio;
      return {
        audio: {
          type: "AUDIO",
          album: a.album,
          artist: a.artist,
          bitrate: a.bitrateKbps,
          channels: a.channels,
          codec: a.codec,
          duration: a.durationMs ?? 0,
          format: rt.specs.ext,
          genre: a.genre,
          sampleRate: a.sampleRate,
          cdnUrl,
          title: a.title,
          year: a.year,
          waveformPeaks: a.sound.ok
            ? a.sound.envelope.map(
                p => Math.round(Math.min(1, Math.max(0, p)) * 100_000) / 1000
              )
            : [0]
        } satisfies Rm<
          AudioSingleton<true>,
          | "attachmentId"
          | "createdAt"
          | "updatedAt"
          | "id"
          | "poster"
          | "posterId"
          | "attBlockId"
        > & { type: "AUDIO" }
      } as const;
    } else if (rt.specs.facts.type === "video") {
      const v = rt.specs.facts.video;

      return {
        video: {
          type: "VIDEO",
          aspectRatio: v.aspectRatio,
          bitrate: v.bitrateKbps,
          codec: v.codec,
          duration: v.durationMs ?? 0,
          format: rt.specs.ext,
          frameRate: v.frameRate,
          hasAudio: v.hasAudio,
          height: v.height,
          keyframeTimes: v.keyframeTimesMs,
          orientation: null,
          resolution: v.resolution,
          rotation: v.rotation,
          thumbnailCount: null,
          cdnUrl,
          waveformPeaks: v.sound.ok
            ? v.sound.envelope.map(
                p => Math.round(Math.min(1, Math.max(0, p)) * 100_000) / 1000
              )
            : [0],
          width: v.width
        } satisfies Rm<
          VideoSingleton<true>,
          | "attachmentId"
          | "createdAt"
          | "updatedAt"
          | "id"
          | "posterId"
          | "poster"
          | "attBlock"
          | "attBlockId"
        > & { type: "VIDEO" }
      } as const;
    } else {
      return { unknown: { type: "UNKNOWN" } } as const;
    }
  }
  async createAttachment(data: CreateAssetDraftProps) {
    return await this.prismaClient.attachment.create({
      data: {
        ...data,
        conversationId: this.convoId(data.conversationId)
      }
    });
  }

  /**
   * Update an attachment record
   */
  async updateAttachment(
    {
      attBlocks,
      ...att
    }: Rm<AttachmentSingleton<true>, "attBlocks"> & {
      attBlocks: Rm<
        AttachmentBlockSingleton<true>,
        "id" | "createdAt" | "updatedAt"
      >[];
    },
    rt: RangedSpecsRead
  ) {
    const [a] = attBlocks;
    if (!a) throw new Error("updateAttachment needs the block it creates.");

    const {
      assetType,
      userId,
      batchId,
      draftId,
      generationGroupId,
      conversationId,
      seriesId,
      status,
      uploadMethod,
      origin,
      ordinal,
      compatStatus,
      allBlocksDeletedAt
    } = att;
    const spec = this.specsWorkup(rt, a.cdnUrl);
    let image: ImageCreateWithoutAttBlockInput | null;
    let document: DocumentCreateWithoutAttBlockInput | null;
    let video: VideoCreateWithoutAttBlockInput | null;
    let audio: AudioCreateWithoutAttBlockInput | null;
    let type: $Enums.AssetType;
    let width: number | null;
    let height: number | null;
    if (spec?.image) {
      const { type: _t, ...rest } = spec.image;
      const turned =
        rest.orientation !== null &&
        rest.orientation >= 5 &&
        rest.orientation <= 8;
      image = rest;
      document = null;
      audio = null;
      video = null;
      type = "IMAGE";
      width = turned ? rest.height : rest.width;
      height = turned ? rest.width : rest.height;
    } else if (spec?.audio) {
      const { type: _t, ...rest } = spec.audio;
      audio = rest;
      video = null;
      document = null;
      image = null;
      type = "AUDIO";
      width = a.width;
      height = a.height;
    } else if (spec?.document) {
      const { type: _t, ...rest } = spec.document;
      document = rest;
      audio = null;
      video = null;
      image = null;
      type = "DOCUMENT";
      width = a.width;
      height = a.height;
    } else if (spec?.video) {
      const { type: _t, ...rest } = spec.video;
      video = rest;
      document = null;
      image = null;
      audio = null;
      type = "VIDEO";
      width = a.width;
      height = a.height;
    } else {
      video = null;
      document = null;
      image = null;
      audio = null;
      type = assetType;
      width = a.width;
      height = a.height;
    }

    const row = await this.prismaClient.attachment.update({
      where: {
        id: att.id
      },
      include: {
        ...this.attachmentInclude
      },
      data: {
        assetType: type,
        batchId,
        draftId,
        generationGroupId,
        userId,
        seriesId,
        status,
        uploadMethod,
        origin,
        ordinal,
        compatStatus,
        allBlocksDeletedAt,
        conversationId: this.convoId(conversationId),
        attBlocks: {
          create: {
            bucket: a.bucket,
            cdnUrl: a.cdnUrl,
            key: a.key,
            kind: a.kind,
            cacheControl: a.cacheControl,
            checksum: a.checksum,
            checksumAlgo: a.checksumAlgo,
            contentDisposition: a.contentDisposition,
            etag: a.etag,
            region: a.region,
            mime: a.mime,
            filename: a.filename,
            ext: a.ext,
            readyAt: a.readyAt,
            s3ObjectId: a.s3ObjectId,
            s3LastModified: a.s3LastModified,
            versionId: a.versionId,
            sourceUrl: a.sourceUrl,
            size: a.size,
            uploadDuration: a.uploadDuration,
            width,
            height,
            image: image
              ? { create: { ...image, attachmentId: att.id } }
              : undefined,
            document: document
              ? { create: { ...document, attachmentId: att.id } }
              : undefined,
            audio: audio
              ? { create: { ...audio, attachmentId: att.id } }
              : undefined,
            video: video
              ? { create: { ...video, attachmentId: att.id } }
              : undefined
          }
        }
      } satisfies AttachmentUncheckedUpdateInput
    });
    const blocks = row.attBlocks.map(tt => {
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
      ...row,
      attBlocks: blocks,
      inlineImageGenOutput: row.inlineImageGenOutput ?? undefined,
      messageBlock: row.messageBlock ?? undefined
    } satisfies AttachmentSingleton<true>;
  }

  /**
   * Get attachment by ID
   * [string,string,string] -> [bucket, key, versionId]
   */
  async getAttachment(props: string) {
    return await this.prismaClient.attachment.findUniqueOrThrow({
      where: { id: props }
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
  // async purgeDeletedAttachments(daysOld = 30): Promise<number> {
  //   const cutoffDate = new Date();
  //   cutoffDate.setDate(cutoffDate.getDate() - daysOld);
  //   const result = await this.prismaClient.attachment.deleteMany({
  //     where: {
  //       deletedAt: {
  //         gte: cutoffDate
  //       }
  //     }
  //   });

  //   return result.count;
  // }

  // /**
  //  * every attachment a video request names, in one read, user-scoped — with
  //  * the clip metadata the source-length gates read
  //  */
  // public async attachmentsByIds(userId: string, ids: readonly string[]) {
  //   const rows = await this.prismaClient.attachment.findMany({
  //     where: { id: { in: [...ids] }, userId, ...this.attWhere },
  //     include: this.attachmentInclude
  //   });
  //   return rows.map(t => {
  //     const { inlineImageGenOutput, compatSize, messageBlock, size, ...rest } =
  //       t;
  //     return {
  //       ...rest,
  //       compatSize: compatSize ? Number(compatSize) : null,
  //       size: size ? Number(size) : null,
  //       inlineImageGenOutput: inlineImageGenOutput ?? undefined,
  //       messageBlock: messageBlock ?? undefined
  //     } satisfies AttachmentSingleton<true>;
  //   });
  // }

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

  public async findRemovableAttachmentById(
    userId: string,
    attachmentId: string
  ) {
    return (await this.prismaClient.attachment.findUnique({
      where: { id: attachmentId, userId },
      select: this.attachmentSelectForRemoval
    })) satisfies PrismaFindRemovableAtt;
  }

  /** by the unique `(batchId, ordinal)` pair a `draftId` ends in, scoped to the session's user */
  public async findRemovableAttachmentByDraftId(
    userId: string,
    draftId: string
  ) {
    const [remainderAlpha, ordinal] = [
      draftId.slice(0, draftId.lastIndexOf("~")),
      Number.parseInt(draftId.slice(draftId.lastIndexOf("~") + 1), 10)
    ];
    const batchId = remainderAlpha.slice(remainderAlpha.lastIndexOf("~") + 1);
    return (await this.prismaClient.attachment.findUnique({
      where: { batchId_ordinal: { batchId, ordinal }, userId },
      select: this.attachmentSelectForRemoval
    })) satisfies PrismaFindRemovableAtt;
  }

  /**
   * the "not sent" check and the delete are one statement; count 0 means the
   * row is gone or already belongs to a message. Blocks, their metadata rows
   * and the provider / store links go with it (all `onDelete: Cascade`).
   * A row that was deleted is dropped from the attachment registry here, so
   * no caller has to remember to
   */
  public async deleteUnsentAttachment(userId: string, attachmentId: string) {
    const deleted = await this.prismaClient.attachment.deleteMany({
      where: { id: attachmentId, userId, messageId: null }
    });
    if (deleted.count === 1) {
      this.deleteRegistryAttachment(userId, attachmentId);
    }
    return deleted.count;
  }

  /** `PENDING` → `FAILED`; count 0 means the row is gone or already settled */
  public async markCompatFailed(attachmentId: string) {
    const failed = await this.prismaClient.attachment.updateMany({
      where: { id: attachmentId, compatStatus: "PENDING" },
      data: { compatStatus: "FAILED" }
    });
    return failed.count;
  }

  public async updateAttachmentCompat({
    attachmentId,
    compatCdnUrl,
    compatKey,
    compatReadyAt,
    compatStatus,
    compatS3ObjectId,
    compatVersionId
  }: UpdateAttachmentCompatProps) {
    const bucket = this.isProd
      ? "ws-server-assets-prod"
      : "ws-server-assets-dev";
    const m = await this.extractor.specs(compatCdnUrl);
    if (!m.ok || m.specs.facts.type !== "document")
      throw new Error("pdf was just created, this should never error.");
    const { ...rest } = m.specs.facts.document;
    return await this.prismaClient.attachment.update({
      where: { id: attachmentId },
      data: {
        compatStatus,
        attBlocks: {
          create: {
            bucket,
            s3ObjectId: compatS3ObjectId,
            ext: m.specs.ext,
            cdnUrl: compatCdnUrl,
            key: compatKey,
            size: m.size,
            mime: m.specs.mime,
            readyAt: compatReadyAt,
            versionId: compatVersionId,
            kind: "COMPAT",
            cacheControl: null,
            document: {
              create: {
                annotCount: rest.annotCount ?? undefined,
                imageCount: rest.imageCount ?? undefined,
                format: m.specs.ext,
                cdnUrl: compatCdnUrl,
                attachmentId,
                isEncrypted:
                  rest.detail.type === "pdf" && rest.detail.pdf.isEncrypted
                    ? rest.detail.pdf.isEncrypted
                    : false,
                isLinearized:
                  rest.detail.type === "pdf" && rest.detail.pdf.isLinearized
                    ? rest.detail.pdf.isLinearized
                    : false,
                isSearchable:
                  rest.detail.type === "pdf" && rest.detail.pdf.isSearchable
                    ? rest.detail.pdf.isSearchable
                    : false,
                author: rest.author,
                keywords: rest.keywords,
                language: rest.language,
                lineCount: null,
                pdfVersion:
                  rest.detail.type === "pdf" && rest.detail.pdf.version
                    ? rest.detail.pdf.version
                    : undefined,
                pageCount: rest.pageCount ?? undefined,
                pageHeight: rest.pageHeight ?? undefined,
                pageWidth: rest.pageWidth ?? undefined,
                pageSizeUniform: rest.pageSizeUniform ?? false,
                subject: rest.subject ?? undefined,
                paperSize:
                  rest.paperSize &&
                  this.filterForDocumentPaperSize(rest.paperSize)
                    ? rest.paperSize
                    : "UNKNOWN",
                textPreview: rest.textPreview,
                title: rest.title,
                wordCount: rest.wordCount
              }
            }
          }
        }
      }
    });
  }

  public async updateImgAttachmentCompat({
    attachmentId,
    compatCdnUrl,
    compatKey,
    compatReadyAt,
    compatStatus,
    compatSize,
    compatFilename,
    compatVersionId,
    compatS3ObjectId,
    compatMime,
    compatExt,
    cacheControl,
    contentDisposition,
    s3LastModified,
    checksumAlgo,
    checksumSha256
  }: UpdateAttachmentCompatProps) {
    const bucket = this.isProd
      ? "ws-server-assets-prod"
      : "ws-server-assets-dev";
    const spec = await this.handleSpecs(compatCdnUrl);
    if (!spec?.image)
      throw new Error(
        "compat image was just written, its specs should always read as an image."
      );
    const { type: _t, ...image } = spec.image;
    const turned =
      image.orientation !== null &&
      image.orientation >= 5 &&
      image.orientation <= 8;
    return await this.prismaClient.attachment.update({
      where: { id: attachmentId },
      data: {
        compatStatus,
        attBlocks: {
          create: {
            kind: "COMPAT",
            bucket,
            key: compatKey,
            cdnUrl: compatCdnUrl,
            versionId: compatVersionId,
            s3ObjectId: compatS3ObjectId,
            filename: compatFilename,
            ext: compatExt,
            mime: compatMime,
            size: compatSize,
            checksum: checksumSha256,
            checksumAlgo,
            cacheControl,
            contentDisposition,
            s3LastModified: s3LastModified ? new Date(s3LastModified) : null,
            readyAt: compatReadyAt,
            width: turned ? image.height : image.width,
            height: turned ? image.width : image.height,
            image: { create: { ...image, attachmentId } }
          }
        }
      } satisfies AttachmentUncheckedUpdateInput
    });
  }
}
