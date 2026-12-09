import type { ImageCompatService } from "@/image/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ProviderService } from "@/providers/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { TTSService } from "@/tts/index.ts";
import type { UserData } from "@/types/index.ts";
import type { WSServer } from "@/ws-server/index.ts";
import type { WebSocket } from "ws";
import { ResolverAssetFetchService } from "@/resolver/asset-fetch.ts";
import type { S3Storage } from "@slipstream/storage-s3";
import type { EventTypeMap } from "@slipstream/types";

export class ResolverAssetCompleteService extends ResolverAssetFetchService {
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

  protected async handleAssetProgress(
    event: EventTypeMap["asset_upload_progress"],
    _ws: WebSocket,
    userId: string,
    _userData?: UserData
  ) {
    try {
      const {
        conversationId,
        attachmentId,
        batchId,
        draftId,
        progress,
        bytesUploaded,
        totalBytes
      } = event;

      const redisChannel = this.resolveChannel(conversationId, userId);

      // Track active duration using high-resolution timer
      const now = process.hrtime.bigint();
      const timerKey = this.makeProgressKey(
        conversationId,
        attachmentId,
        draftId,
        batchId,
        userId
      );
      let start = this.uploadTimers.get(timerKey);
      if (!start) {
        start = now;
        this.uploadTimers.set(timerKey, start);
      }
      const elapsedMs = Number(now - start) / 1e6;

      // Passive: accept client-provided payload; lightly sanitize numbers
      const safeProgress = Number.isFinite(progress)
        ? Math.max(0, Math.min(100, Math.round(progress)))
        : 0;

      const payload = {
        type: "asset_upload_progress",
        userId,
        conversationId,
        attachmentId,
        batchId,
        draftId,
        progress: safeProgress,
        bytesUploaded: Math.max(0, bytesUploaded ?? 0),
        totalBytes: Math.max(0, totalBytes ?? 0)
      } satisfies EventTypeMap["asset_upload_progress"];

      // Debug visibility: log the event with sanitized payload and active duration
      console.log(event.type, {
        ...payload,
        elapsedMs: Number.isFinite(elapsedMs) ? +elapsedMs.toFixed(3) : 0
      });

      // Broadcast to all WS clients (passive relay; no direct echo)
      this.wsServer.broadcast("asset_upload_progress", payload);

      // Also publish to Redis so other services/consumers receive updates
      void this.wsServer.redis.publishTypedEvent(
        redisChannel,
        "asset_upload_progress",
        payload
      );

      // Cleanup timer when progress completes
      if (safeProgress >= 100) {
        this.uploadTimers.delete(timerKey);
      }
    } catch (err) {
      console.error("[Asset Progress] Error:", err);
    }
  }

  protected async handleAssetUploadComplete(
    event: EventTypeMap["asset_upload_complete"],
    ws: WebSocket,
    userId: string,
    _userData?: UserData
  ) {
    const {
      conversationId,
      attachmentId,
      publicUrl,
      bucket,
      batchId,
      draftId,
      key,
      height,
      metadata,
      width,
      duration,
      bytesUploaded,
      versionId,
      etag
    } = event;
    const redisChannel = this.resolveChannel(conversationId, userId);
    try {
      const {
        publicUrl,
        bucket: finalBucket,
        cacheControl,
        checksum,
        contentDisposition,
        contentType,
        etag: finalEtag,
        s3ObjectId: finalS3ObjectId,
        extension,
        key: finalKey,
        cdnUrl,
        presignedUrlExpiresAt,
        lastModified,
        versionId: finalVersion,
        size
      } = await this.s3Service.finalize(
        bucket,
        key,
        this.wsServer.prisma.isProd,
        versionId
      );
      const s = await this.wsServer.prisma.extractor.specs(cdnUrl);

      const compatStatus = this.handleCompatStat(s.ok ? s.specs : null);

      const {
        timestamp,
        ext,
        origin,
        filename: fileName
      } = this.wsServer.prisma.urlParseNonCompat(cdnUrl);

      const s3ModDate = new Date(
        lastModified ?? Number.parseInt(timestamp, 10)
      );

      const getAtt = await this.wsServer.prisma.getAttachment(attachmentId);

      const draftKey = draftId ?? getAtt.draftId;
      const draft = draftKey
        ? this.assetDraftCacheByDraftId.get(draftKey)
        : undefined;
      const filename = draft?.filename ?? `${fileName}.${ext}`;

      const attachment = await this.wsServer.prisma.updateAttachment(
        {
          id: attachmentId,
          allBlocksDeletedAt: null,
          assetType: getAtt.assetType,
          audioGenOutput: null,
          batchId: batchId ?? getAtt.batchId,
          ordinal: getAtt.ordinal,
          createdAt: getAtt.createdAt,
          generationGroupId: getAtt.generationGroupId,
          imageGenOutput: null,
          messageBlockId: getAtt.messageBlockId,
          messageId: getAtt.messageId,
          rootAttachmentId: null,
          parentAttachmentId: null,
          seriesId: getAtt.seriesId,
          uploadMethod: getAtt.uploadMethod,
          videoGenOutput: null,
          inlineImageGenOutput: undefined,
          attBlocks: [
            {
              kind: "ORIGINAL",
              s3LastModified: s3ModDate,
              readyAt: new Date(Date.now()),
              uploadDuration: duration,
              etag: finalEtag ?? null,
              deletedAt: null,
              filename: filename,
              sourceUrl: "buffer",
              bucket: finalBucket,
              attachmentId,
              cacheControl: cacheControl ?? null,
              cdnUrl: cdnUrl,
              checksum: checksum?.value ?? null,
              checksumAlgo: checksum?.algo ?? "CRC32",
              contentDisposition: contentDisposition ?? null,
              key: finalKey,
              s3ObjectId: finalS3ObjectId,
              width: width ?? null,
              height: height ?? null,
              size: size ?? null,
              region: this.region,
              ext: extension ?? ext,
              mime: contentType ?? null,
              versionId: finalVersion
            }
          ],
          userId,
          compatStatus,
          conversationId,
          draftId: draftId ?? getAtt.draftId,
          updatedAt: new Date(),
          status: "READY",
          origin
        },
        s
      );

      if (draftKey) this.assetDraftCacheByDraftId.delete(draftKey);

      const [original] = this.wsServer.prisma.attBlockHandler(attachment);

      // registry write-through at finalize: the key is the row's
      // conversationId, or "new-chat" for an unbound upload
      const registryKey = this.wsServer.prisma.setRegistryAttachment(
        userId,
        attachment
      );
      ws.send(
        JSON.stringify({
          type: "hydrate_attachment_by_id_ack",
          conversationId: registryKey,
          attachment
        } satisfies EventTypeMap["hydrate_attachment_by_id_ack"])
      );

      const assetReady = {
        type: "asset_ready",
        conversationId,
        cdnUrl: original.cdnUrl,
        publicUrl,
        attachmentId,
        s3ObjectId: finalS3ObjectId,
        batchId,
        draftId,
        metadata: original.image
          ? { ...original.image, type: "IMAGE" }
          : original.audio
            ? { ...original.audio, type: "AUDIO" }
            : original.document
              ? { ...original.document, type: "DOCUMENT" }
              : original.video
                ? { ...original.video, type: "VIDEO" }
                : undefined,
        mime: original.mime ?? contentType ?? "",
        origin: attachment.origin,
        size: original.size ?? bytesUploaded ?? 0,
        status: "READY",
        etag: original.etag ?? finalEtag ?? etag,
        bucket,
        userId,
        key,
        versionId: versionId,
        downloadUrl: cdnUrl,
        downloadUrlExpiresAt: presignedUrlExpiresAt
      } satisfies EventTypeMap["asset_ready"];

      ws.send(JSON.stringify(assetReady));
      if (
        attachment.compatStatus === "PENDING" &&
        attachment.assetType === "DOCUMENT" &&
        original.ext !== "pdf" &&
        original.ext !== "md"
      ) {
        await this.wsServer.pdfService.convertToPdf({
          assetType: attachment.assetType,
          bucket: original.bucket,
          cdnUrl: original.cdnUrl,
          filename: original.filename,
          id: attachment.id,
          key: original.key,
          mime: original.mime,
          origin: attachment.origin
        });
        void this.wsServer.redis.publishTypedEvent(
          redisChannel,
          "asset_ready",
          {
            ...assetReady
          }
        );
      } else if (
        attachment.compatStatus === "PENDING" &&
        attachment.assetType === "IMAGE" &&
        original.filename &&
        s.ok &&
        s.specs.facts.type === "image"
      ) {
        await this.imgCompatService.convertImage({
          id: attachment.id,
          cdnUrl: original.cdnUrl,
          filename: original.filename,
          origin: attachment.origin,
          specs: s.specs,
          userId,
          conversationId
        });
        void this.wsServer.redis.publishTypedEvent(
          redisChannel,
          "asset_ready",
          {
            ...assetReady
          }
        );
      } else {
        void this.wsServer.redis.publishTypedEvent(
          redisChannel,
          "asset_ready",
          {
            ...assetReady
          }
        );
      }
    } catch (error) {
      console.error("[Asset Upload Complete] Error:", error);

      const uploadError = {
        type: "asset_upload_complete_error",
        userId,
        bucket,
        batchId,
        draftId,
        attachmentId,
        height,
        metadata,
        width,
        key,
        publicUrl: publicUrl.length > 1 ? publicUrl : undefined,
        bytesUploaded,
        duration: duration ?? 0,
        etag,
        versionId,
        conversationId: event.conversationId,
        success: false,
        error: this.wsServer.prisma.safeErrMsg(error)
      } satisfies EventTypeMap["asset_upload_complete_error"];

      ws.send(JSON.stringify(uploadError));

      void this.wsServer.redis.publishTypedEvent(
        redisChannel,
        "asset_upload_complete_error",
        uploadError
      );
    }
  }
}
