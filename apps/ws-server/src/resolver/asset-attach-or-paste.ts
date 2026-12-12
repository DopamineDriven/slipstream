import type { ImageCompatService } from "@/image/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ProviderService } from "@/providers/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { TTSService } from "@/tts/index.ts";
import type { UserData } from "@/types/index.ts";
import type { WSServer } from "@/ws-server/index.ts";
import type { WebSocket } from "ws";
import { ResolverAttachmentHydrationService } from "@/resolver/attachment-hydration.ts";
import type { S3Storage } from "@slipstream/storage-s3";
import type { EventTypeMap } from "@slipstream/types";

export interface AssetDraft {
  attachmentId: string;
  filename: string;
  mime: string;
  bucket: string;
  key: string;
  expiresAt: number;
  batchId: string;
}
export class ResolverAssetAttachOrPasteService extends ResolverAttachmentHydrationService {
  protected assetDraftCacheByDraftId = new Map<string, AssetDraft>();
  constructor(
    wsServer: WSServer,
    providers: ProviderService,
    s3Service: S3Storage,
    region: string,
    imgCompatService: ImageCompatService,
    userVectorStore: UserStoreVectorService,
    xaiManagementApikey: string,
    logger: LoggerService,
    ttsService: TTSService
  ) {
    super(
      wsServer,
      providers,
      s3Service,
      region,
      imgCompatService,
      userVectorStore,
      xaiManagementApikey,
      logger,
      ttsService
    );
  }

  protected async handleAssetAttached(
    event: EventTypeMap["asset_attached"],
    ws: WebSocket,
    userId: string,
    userData?: UserData
  ) {
    this.logger.info(
      `user ${userId} from ${userData?.city}, ${userData?.region} ${userData?.postalCode} ${userData?.country} attached an asset in chat driving this event.`
    );
    const {
      conversationId,
      ordinal: sentOrdinal,
      filename,
      mime,
      size,
      batchId,
      type,
      draftId
    } = event;
    // a web bundle from before `ordinal` was on the frame still has it at the
    // end of the draft id
    const ordinal =
      sentOrdinal ??
      Number.parseInt(draftId.slice(draftId.lastIndexOf("~") + 1), 10);

    const streamChannel = this.resolveChannel(conversationId, userId);
    let createdId: string | undefined = undefined;
    try {
      const mimeType =
        mime === "text/markdown"
          ? "text/plain"
          : mime === "application/text"
            ? "text/plain"
            : mime;
      const extension = this.wsServer.prisma.contentTypeToExt(mime) ?? "bin";

      const properFilename = filename.includes(".")
        ? filename
        : `${filename}.${extension === "md" ? "txt" : extension}`;

      const sizeInfo = this.wsServer.prisma.extractor.autoFileSizeRaw(size);

      this.logger.info(
        `[${type}] User ${userId} pasting ${properFilename} (${sizeInfo.value} ${sizeInfo.unit})`
      );

      const presignedData = await this.s3Service.generatePresignedUpload(
        {
          userId,
          batchId,
          draftId,
          conversationId,
          filename: properFilename,
          contentType: mimeType,
          origin: "UPLOAD"
        },
        604800 // 1 hour expiry
      );

      const attachment = await this.wsServer.prisma.createAttachment({
        conversationId,
        userId,
        seriesId: null,
        ordinal,
        batchId,
        allBlocksDeletedAt: null,
        compatStatus: "PENDING",
        generationGroupId: null,
        draftId,
        assetType: this.wsServer.prisma.handleAssetType(mimeType),
        origin: "UPLOAD",
        status: "REQUESTED",
        uploadMethod: "PRESIGNED"
      });
      createdId = attachment.id;
      this.logger.info(
        `[Asset Attached] Created attachment ${attachment.id} with key: ${presignedData.key}`
      );

      const uploadInstructions = {
        type: "asset_upload_instructions",
        conversationId,
        attachmentId: attachment.id,
        bucket: presignedData.bucket,
        batchId: presignedData.batchId,
        draftId: presignedData.draftId,
        key: presignedData.key,
        userId,
        mimeType,
        uploadUrl: presignedData.uploadUrl,
        expiresIn: presignedData.expiresAt,
        method: "PUT",
        requiredHeaders: presignedData.requiredHeaders
      } satisfies EventTypeMap["asset_upload_instructions"];
      // Send presigned URL to client for direct upload
      this.assetDraftCacheByDraftId.set(draftId, {
        attachmentId: attachment.id,
        bucket: presignedData.bucket,
        expiresAt: presignedData.expiresAt,
        filename: properFilename,
        key: presignedData.key,
        mime: mimeType,
        batchId
      });
      ws.send(JSON.stringify(uploadInstructions));

      // Notify other participants via Redis
      void this.wsServer.redis.publishTypedEvent(
        streamChannel,
        "asset_upload_progress",
        {
          type: "asset_upload_progress",
          userId,
          conversationId,
          batchId,
          draftId,
          attachmentId: attachment.id,
          progress: 0,
          bytesUploaded: 0,
          totalBytes: size ?? 0
        } satisfies EventTypeMap["asset_upload_progress"]
      );
      // TODO implement polling REQUESTED -> UPLOADING -> READY via a listener--alternatively have the client send an event
    } catch (error) {
      this.logger.error(error, "[Asset Paste Error]");

      // INIT threw after the row was written: the client never learns its id,
      // so the row and its draft entry go before the error is reported
      if (createdId) {
        this.assetDraftCacheByDraftId.delete(draftId);
        try {
          await this.wsServer.prisma.deleteUnsentAttachment(userId, createdId);
        } catch (cleanupError) {
          this.logger.error(
            { userId, attachmentId: createdId, err: cleanupError },
            "[Asset INIT] could not delete the row left by a failed INIT"
          );
        }
      }

      const uploadError = {
        type: "asset_upload_instructions_error",
        ordinal,
        batchId,
        draftId,
        error: this.wsServer.prisma.safeErrMsg(error)
      } satisfies EventTypeMap["asset_upload_instructions_error"];

      ws.send(JSON.stringify(uploadError));

      void this.wsServer.redis.publishTypedEvent(
        streamChannel,
        "asset_upload_instructions_error",
        uploadError
      );
    }
  }

  protected async handleAssetPaste(
    event: EventTypeMap["asset_paste"],
    ws: WebSocket,
    userId: string,
    userData?: UserData
  ) {
    if (
      userData &&
      "city" in userData &&
      "country" in userData &&
      "postalCode" in userData &&
      "region" in userData
    ) {
      this.logger.info(
        `user ${userId} from ${userData.city}, ${userData.region} ${userData?.postalCode} ${userData.country} pasted an asset in chat driving this event.`
      );
    }
    const {
      conversationId,
      ordinal: sentOrdinal,
      filename,
      mime,
      size,
      batchId,
      draftId
    } = event;
    // a web bundle from before `ordinal` was on the frame still has it at the
    // end of the draft id
    const ordinal =
      sentOrdinal ??
      Number.parseInt(draftId.slice(draftId.lastIndexOf("~") + 1), 10);
    const streamChannel = this.resolveChannel(conversationId, userId);
    let createdId: string | undefined = undefined;
    try {
      const mimeType = mime;

      const extension =
        this.wsServer.prisma.contentTypeToExt(mimeType) ?? "bin";

      const properFilename = filename.includes(".")
        ? filename
        : `${filename}.${extension}`;

      const sizeInfo = this.wsServer.prisma.extractor.autoFileSizeRaw(size);

      this.logger.info(
        `[Asset Paste] User ${userId} pasting ${properFilename} (${sizeInfo.value} ${sizeInfo.unit})`
      );

      const presignedData = await this.s3Service.generatePresignedUpload(
        {
          userId,
          batchId,
          draftId,
          conversationId,
          filename: properFilename,
          contentType: mimeType,
          origin: "PASTED"
        },
        3600 // 1 hour expiry
      );

      // Create attachment record in database
      const attachment = await this.wsServer.prisma.createAttachment({
        conversationId,
        userId,
        seriesId: null,
        ordinal,
        batchId,
        allBlocksDeletedAt: null,
        compatStatus: "PENDING",
        generationGroupId: null,
        draftId,
        assetType: this.wsServer.prisma.handleAssetType(mimeType),
        origin: "PASTED",
        status: "REQUESTED",
        uploadMethod: "PRESIGNED"
      });
      createdId = attachment.id;
      this.logger.info(
        `[Asset Paste] Created attachment ${attachment.id} with key: ${presignedData.key}`
      );

      const uploadInstructions = {
        type: "asset_upload_instructions",
        conversationId,
        attachmentId: attachment.id,
        bucket: presignedData.bucket,
        batchId,
        draftId,
        mimeType,
        key: presignedData.key,
        userId,
        uploadUrl: presignedData.uploadUrl,
        expiresIn: presignedData.expiresAt,
        method: "PUT",
        requiredHeaders: presignedData.requiredHeaders
      } satisfies EventTypeMap["asset_upload_instructions"];

      this.assetDraftCacheByDraftId.set(draftId, {
        attachmentId: attachment.id,
        bucket: presignedData.bucket,
        expiresAt: presignedData.expiresAt,
        filename: properFilename,
        key: presignedData.key,
        mime: mimeType,
        batchId
      });

      ws.send(JSON.stringify(uploadInstructions));

      void this.wsServer.redis.publishTypedEvent(
        streamChannel,
        "asset_upload_progress",
        {
          type: "asset_upload_progress",
          userId,
          batchId,
          draftId,
          conversationId,
          attachmentId: attachment.id,
          progress: 0,
          bytesUploaded: 0,
          totalBytes: size ?? 0
        } satisfies EventTypeMap["asset_upload_progress"]
      );
    } catch (error) {
      this.logger.error(error, "[Asset Paste Error]");

      // INIT threw after the row was written: the client never learns its id,
      // so the row and its draft entry go before the error is reported
      if (createdId) {
        this.assetDraftCacheByDraftId.delete(draftId);
        try {
          await this.wsServer.prisma.deleteUnsentAttachment(userId, createdId);
        } catch (cleanupError) {
          this.logger.error(
            { userId, attachmentId: createdId, err: cleanupError },
            "[Asset INIT] could not delete the row left by a failed INIT"
          );
        }
      }

      const uploadError = {
        type: "asset_upload_instructions_error",
        ordinal,
        batchId,
        draftId,
        error: this.wsServer.prisma.safeErrMsg(error)
      } satisfies EventTypeMap["asset_upload_instructions_error"];

      ws.send(JSON.stringify(uploadError));

      void this.wsServer.redis.publishTypedEvent(
        streamChannel,
        "asset_upload_instructions_error",
        uploadError
      );
    }
  }
}
