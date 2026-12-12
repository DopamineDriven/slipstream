import type { ImageCompatService } from "@/image/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ProviderService } from "@/providers/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { TTSService } from "@/tts/index.ts";
import type { UserData } from "@/types/index.ts";
import type { WSServer } from "@/ws-server/index.ts";
import type { WebSocket } from "ws";
import { ResolverAssetAttachOrPasteService } from "@/resolver/asset-attach-or-paste.ts";
import type { S3Storage } from "@slipstream/storage-s3";
import type { EventTypeMap } from "@slipstream/types";

export class ResolverAssetCompleteService extends ResolverAssetAttachOrPasteService {
  /**
   * attachmentId → the socket that uploaded a document now being converted by
   * Adobe. Set when the submit succeeds, read and cleared when the webhook
   * settles it, cleared when the attachment is removed
   */
  protected documentCompatSocketRegistry = new Map<string, WebSocket>();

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

  /**
   * a conversion ended, one way or the other. The row's new state goes into
   * the registry and out on the uploader's socket, followed by the frame that
   * names the outcome. One call per conversion; nothing retries, and nothing
   * is thrown
   */
  public async settleCompat(
    userId: string,
    attachmentId: string,
    outcome: "ACTIVE" | "FAILED",
    error?: string,
    ws?: WebSocket
  ) {
    // the handler's socket when one is passed; for the document webhook, the
    // socket that uploaded the document, remembered at submit
    const socket = ws ?? this.documentCompatSocketRegistry.get(attachmentId);
    this.documentCompatSocketRegistry.delete(attachmentId);
    try {
      if (outcome === "FAILED") {
        const marked = await this.wsServer.prisma.markCompatFailed(attachmentId);
        // count 0: the row is gone (removed mid-conversion) or already settled
        if (marked === 0) return;
      }

      const fresh = await this.wsServer.prisma.attachmentById(
        userId,
        attachmentId
      );
      if (!fresh) return;

      const registryKey = this.wsServer.prisma.setRegistryAttachment(
        userId,
        fresh
      );
      const hydrated = {
        type: "hydrate_attachment_by_id_ack",
        conversationId: registryKey,
        attachment: fresh
      } satisfies EventTypeMap["hydrate_attachment_by_id_ack"];
      socket?.send(JSON.stringify(hydrated));

      const { batchId, draftId, ordinal } = fresh;
      if (!batchId || !draftId) return;
      // also published, as asset_ready is, so the frame is there for a client
      // that was not on this socket when it went out
      const redisChannel = this.resolveChannel(
        fresh.conversationId ?? "new-chat",
        userId
      );

      if (outcome === "FAILED") {
        const compatError = {
          type: "asset_compat_error",
          attachmentId,
          ordinal,
          batchId,
          draftId,
          compatStatus: "FAILED",
          error: error ?? "conversion failed"
        } satisfies EventTypeMap["asset_compat_error"];
        socket?.send(JSON.stringify(compatError));
        void this.wsServer.redis.publishTypedEvent(
          redisChannel,
          "asset_compat_error",
          compatError
        );
        return;
      }

      const blocks = this.wsServer.prisma.attBlockHandler(fresh);
      if (blocks.length !== 2) {
        this.logger.warn(
          { userId, attachmentId },
          "[Asset Compat] settled ACTIVE without a COMPAT block; no frame sent"
        );
        return;
      }
      const [original, compat] = blocks;
      const compatReady = {
        type: "asset_compat_ready",
        attachmentId,
        ordinal,
        batchId,
        draftId,
        originalUrl: original.cdnUrl,
        originalMime: original.mime ?? "",
        compatUrl: compat.cdnUrl,
        compatMime: compat.mime ?? "",
        compatStatus: "ACTIVE"
      } satisfies EventTypeMap["asset_compat_ready"];
      socket?.send(JSON.stringify(compatReady));
      void this.wsServer.redis.publishTypedEvent(
        redisChannel,
        "asset_compat_ready",
        compatReady
      );
    } catch (settleError) {
      // a conversion's bookkeeping must never surface as a failed upload
      this.logger.error(
        { userId, attachmentId, outcome, err: settleError },
        "[Asset Compat] could not record how the conversion ended"
      );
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
      const getAtt =
        await this.wsServer.prisma.findUniqueAttachment(attachmentId);

      if (!getAtt) {
        // the attachment was removed while its upload was finishing. The
        // event's bucket and key are the client's word, so the object is only
        // deleted when it sits in the upload bucket under this user's prefix
        // and its own signed metadata names this user (and this draft)
        const ownKey =
          bucket === this.s3Service.selectBucket("UPLOAD") &&
          (key.startsWith(`upload/${userId}/`) ||
            key.startsWith(`pasted/${userId}/`));
        const stored = ownKey
          ? await this.s3Service.objectMetadata(bucket, key)
          : undefined;
        if (
          stored?.exists &&
          stored.metadata.u === userId &&
          (typeof draftId === "undefined" || stored.metadata.draft === draftId)
        ) {
          const deleted = await this.s3Service.deleteObjectVersion(
            bucket,
            key,
            stored.versionId
          );
          this.logger.info(
            { userId, attachmentId, key, deleted: deleted.ok },
            "[Asset Upload Complete] upload finished after its removal; object deleted"
          );
        } else {
          this.logger.info(
            { userId, attachmentId, key, ownKey, exists: stored?.exists },
            "[Asset Upload Complete] no row for this completion; nothing deleted"
          );
        }
        return;
      }

      if (getAtt.userId !== userId) {
        this.logger.warn(
          { userId, attachmentId },
          "[Asset Upload Complete] completion for another user's attachment ignored"
        );
        return;
      }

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
        ordinal: attachment.ordinal,
        compatStatus:
          attachment.compatStatus === "ALIASED" ? "ALIASED" : "PENDING",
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
        // a Word document is converted here, in its own try like an image. One
        // the converter did not finish goes on to Adobe with every other kind
        let docxOutcome: "ACTIVE" | "FAILED" | "ADOBE" = "ADOBE";
        let docxError: string | undefined = undefined;
        if (original.ext === "docx") {
          try {
            const converted = await this.wsServer.pdfService.convertDocx({
              id: attachment.id,
              cdnUrl: original.cdnUrl,
              origin: attachment.origin,
              filename: original.filename ?? `${attachment.id}.docx`,
              userId,
              conversationId
            });
            if (converted.ok) {
              docxOutcome = "ACTIVE";
            } else {
              this.logger.warn(
                {
                  userId,
                  attachmentId,
                  why: converted.why,
                  detail: converted.detail
                },
                "[Asset Compat] document not converted here, handing it to Adobe"
              );
            }
          } catch (compatError) {
            // the PDF was made and could not be stored or recorded, which
            // Adobe's copy would meet too
            docxOutcome = "FAILED";
            docxError = this.wsServer.prisma.safeErrMsg(compatError);
            this.logger.warn(
              { userId, attachmentId, err: docxError },
              "[Asset Compat] converted document could not be stored"
            );
          }
        }
        if (docxOutcome === "ADOBE") {
          // one attempt at handing the document to Adobe. A submit that works
          // settles nothing here: the webhook does, when the PDF lands
          try {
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
            this.documentCompatSocketRegistry.set(attachment.id, ws);
          } catch (compatError) {
            const reason = this.wsServer.prisma.safeErrMsg(compatError);
            this.logger.warn(
              { userId, attachmentId, err: reason },
              "[Asset Compat] document conversion could not be submitted"
            );
            await this.settleCompat(
              userId,
              attachment.id,
              "FAILED",
              reason,
              ws
            );
          }
        } else {
          await this.settleCompat(
            userId,
            attachment.id,
            docxOutcome,
            docxError,
            ws
          );
        }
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
        // one attempt, in its own try: a conversion that fails must not reach
        // the catch below and be reported as a failed upload after asset_ready
        let imageOutcome: "ACTIVE" | "FAILED" = "FAILED";
        let imageError: string | undefined = undefined;
        try {
          const converted = await this.imgCompatService.convertImage({
            id: attachment.id,
            cdnUrl: original.cdnUrl,
            filename: original.filename,
            origin: attachment.origin,
            specs: s.specs,
            userId,
            conversationId
          });
          if (converted === "ACTIVE") imageOutcome = "ACTIVE";
          else imageError = "conversion produced no output";
        } catch (compatError) {
          imageError = this.wsServer.prisma.safeErrMsg(compatError);
          this.logger.warn(
            { userId, attachmentId, err: imageError },
            "[Asset Compat] image conversion failed"
          );
        }
        await this.settleCompat(
          userId,
          attachment.id,
          imageOutcome,
          imageError,
          ws
        );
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
