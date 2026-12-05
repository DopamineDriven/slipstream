import type { ImageCompatService } from "@/image/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ProviderService } from "@/providers/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { TTSService } from "@/tts/index.ts";
import type { UserData } from "@/types/index.ts";
import type { WSServer } from "@/ws-server/index.ts";
import type { ExpandedImgSpecs } from "@d0paminedriven/fs";
import type { WebSocket } from "ws";
import { ResolverAssetFetchService } from "@/resolver/asset-fetch.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type { S3Storage } from "@slipstream/storage-s3";
import type {
  AttachmentSingleton,
  AudioMetadataSingleton,
  DocumentMetadataSingleton,
  EventTypeMap,
  ImageMetadataSingleton,
  Rm,
  VideoMetadataSingleton
} from "@slipstream/types";

export type UnwrapPromise<T> = T extends Promise<infer U> | PromiseLike<infer U>
  ? U
  : T;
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
        conversationId = "new-chat",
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

  /** mimedown's extension for an image, to the ImageFormat it is stored as; any other image is "unknown" */
  private get imageFormatByExt() {
    return {
      jpg: "jpeg",
      png: "png",
      gif: "gif",
      webp: "webp",
      avif: "avif",
      heic: "heic",
      heif: "heic",
      apng: "apng",
      bmp: "bmp",
      tiff: "tiff",
      ico: "ico",
      jxl: "jxl",
      jp2: "jp2",
      jpx: "jpx",
      jxr: "jxr",
      jls: "jls",
      svg: "svg",
      raw: "raw"
    } as const satisfies Record<string, $Enums.ImageFormat>;
  }

  private async getSpecs(
    cdnUrl:
      | `https://assets-dev.aicoalesce.com/${string}`
      | `https://assets.aicoalesce.com/${string}`
  ) {
    const fileName = this.wsServer.prisma.getFileNameWithExt(cdnUrl);
    const fsRemote = await this.wsServer.prisma.extractor.specs(cdnUrl, {
      fileName
    });
    let x: UnwrapPromise<
      ReturnType<typeof this.wsServer.prisma.extractor.specs>
    > | null;
    if (!fsRemote.ok) {
      x = null;
    } else {
      x = fsRemote;
    }
    return x;
  }

  private async handleSpecs(
    cdnUrl:
      | `https://assets-dev.aicoalesce.com/${string}`
      | `https://assets.aicoalesce.com/${string}`
  ) {
    const rt = await this.getSpecs(cdnUrl);
    if (!rt) return null;
    if (!rt?.ok) return null;
    if (rt.specs.facts.type === "image") {
      const i = rt.specs.facts.image;
      return {
        animated: i.animated,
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
          Object.entries(this.imageFormatByExt).find(
            ([ext]) => ext === rt.specs.ext
          )?.[1] ?? "unknown",
        frames: i.frames,
        gpsLat: i.gpsLat,
        gpsLon: i.gpsLon,
        hasAlpha: i.hasAlpha,
        height: i.height,
        width: i.width,
        iccProfile: i.iccProfile,
        lensModel: i.lensModel,
        orientation: i.orientation,
        type: "IMAGE"
      } satisfies Rm<
        ImageMetadataSingleton,
        "attachmentId" | "createdAt" | "updatedAt"
      > & { type: "IMAGE" };
    } else if (rt.specs.facts.type === "document") {
      const d = rt.specs.facts.document;
      return {
        annotCount: d.annotCount ?? 0,
        author: d.author,
        encoding: null,
        format: rt.specs.ext,
        imageCount: d.imageCount ?? 0,
        isEncrypted:
          d.detail.type === "pdf" ? (d.detail.pdf.isEncrypted ?? false) : false,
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
        paperSize: (d.paperSize as $Enums.PaperSize) ?? "UNKNOWN",
        pdfVersion: d.detail.type === "pdf" ? d.detail.pdf.version : null,
        subject: d.subject,
        textPreview: d.textPreview,
        title: d.title,
        wordCount: d.wordCount,
        type: "DOCUMENT"
      } satisfies Rm<
        DocumentMetadataSingleton,
        "attachmentId" | "createdAt" | "updatedAt"
      > & { type: "DOCUMENT" };
    } else if (rt.specs.facts.type === "audio") {
      const a = rt.specs.facts.audio;
      return {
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
        title: a.title,
        year: a.year,
        waveformPeaks: a.sound.ok
          ? a.sound.envelope.map(
              p => Math.round(Math.min(1, Math.max(0, p)) * 10_000) / 100
            )
          : [0]
      } satisfies Rm<
        AudioMetadataSingleton,
        "attachmentId" | "createdAt" | "updatedAt"
      > & { type: "AUDIO" };
    } else if (rt.specs.facts.type === "video") {
      const v = rt.specs.facts.video;
      return {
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
        waveformPeaks: v.sound.ok
          ? v.sound.envelope.map(
              p => Math.round(Math.min(1, Math.max(0, p)) * 10_000) / 100
            )
          : [0],
        width: v.width
      } satisfies Rm<
        VideoMetadataSingleton,
        "attachmentId" | "createdAt" | "updatedAt"
      > & { type: "VIDEO" };
    } else {
      return { type: "UNKNOWN" } as const;
    }
  }

  protected async handleAssetUploadComplete(
    event: EventTypeMap["asset_upload_complete"],
    ws: WebSocket,
    userId: string,
    _userData?: UserData
  ) {
    const {
      conversationId = "new-chat",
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
        expires,
        s3ObjectId: finalS3ObjectId,
        extension,
        key: finalKey,
        presignedUrl,
        cdnUrl,
        presignedUrlExpiresAt,
        lastModified,
        versionId: finalVersion,
        size,
        storageClass
      } = await this.s3Service.finalize(
        bucket,
        key,
        this.wsServer.prisma.isProd,
        versionId
      );

      const specs = await this.wsServer.prisma.extractor.extractRemote(
        cdnUrl,
        64 * 4096
      );

      const spec = await this.handleSpecs(cdnUrl);

      const metadata = spec
        ? spec?.type === "IMAGE"
          ? {
              img: (({ type: _type, ...row }) => ({ attachmentId, ...row }))(
                spec
              ),
              doc: undefined,
              video: undefined,
              type: spec.type,
              audio: undefined
            }
          : spec?.type === "DOCUMENT"
            ? {
                img: undefined,
                doc: (({ type: _type, ...row }) => ({ attachmentId, ...row }))(
                  spec
                ),
                video: undefined,
                type: spec.type,
                audio: undefined
              }
            : spec?.type === "AUDIO"
              ? {
                  img: undefined,
                  doc: undefined,
                  video: undefined,
                  type: spec.type,
                  audio: (({ type: _type, ...row }) => ({
                    attachmentId,
                    ...row
                  }))(spec)
                }
              : spec?.type === "VIDEO"
                ? {
                    img: undefined,
                    doc: undefined,
                    video: (({ type: _type, ...row }) => ({
                      attachmentId,
                      ...row
                    }))(spec),
                    type: spec.type,
                    audio: undefined
                  }
                : {}
        : {};

      const compatStatus = this.handleCompatStatus(specs, extension);

      const {
        timestamp,
        ext,
        origin,
        filename: fileName
      } = this.wsServer.prisma.urlParseNonCompat(cdnUrl);

      const filename = `${fileName}.${ext}`;
      const s3ModDate = new Date(
        lastModified ?? Number.parseInt(timestamp, 10)
      );
      const compatCdnUrl = compatStatus === "ALIASED" ? cdnUrl : undefined,
        compatExt = compatStatus === "ALIASED" ? ext : undefined,
        compatKey = compatStatus === "ALIASED" ? key : undefined,
        compatMime = compatStatus === "ALIASED" ? contentType : undefined,
        compatReadyAt = compatStatus === "ALIASED" ? s3ModDate : undefined,
        compatS3ObjectId =
          compatStatus === "ALIASED" ? finalS3ObjectId : undefined,
        compatVersionId = compatStatus === "ALIASED" ? versionId : undefined;

      const attachment = await this.wsServer.prisma.updateAttachment({
        data: {
          bucket: finalBucket,
          cacheControl,
          filename,
          checksumAlgo: checksum?.algo,
          checksumSha256: checksum?.value,
          contentDisposition,
          draftId,
          compatStatus,
          expiresAt: expires,
          s3LastModified: s3ModDate,
          storageClass,
          conversationId,
          id: attachmentId,
          key: finalKey,
          sourceUrl: presignedUrl,
          region: this.region,
          uploadDuration: duration,
          userId,
          publicUrl,
          compatCdnUrl,
          compatExt,
          compatKey,
          compatMime,
          compatReadyAt,
          compatS3ObjectId,
          compatVersionId,
          cdnUrl,
          versionId: finalVersion,
          s3ObjectId: finalS3ObjectId,
          etag: finalEtag ?? etag,
          status: "READY",
          ext,
          origin,
          mime: contentType,
          size: this.wsServer.prisma.toBigInt(size, bytesUploaded)
        },
        metadata
      });

      // registry write-through at finalize: a user upload has no generated
      // lineage, so the two gen relations are null by construction; the key
      // is the row's conversationId, or "new-chat" for an unbound upload

      const registryRow = {
        ...attachment,
        size: attachment.size ? Number(attachment.size) : null,
        imageGenOutput: null,
        compatSize: attachment.compatSize
          ? Number(attachment.compatSize)
          : null,
        audioGenOutput: null,
        originalAudio: null,
        originalDocument: null,
        originalImage: null,
        originalVideo: null
      } satisfies AttachmentSingleton<true>;
      const registryKey = this.wsServer.prisma.setRegistryAttachment(
        userId,
        registryRow
      );
      ws.send(
        JSON.stringify({
          type: "hydrate_attachment_by_id_ack",
          conversationId: registryKey,
          attachment: registryRow
        } satisfies EventTypeMap["hydrate_attachment_by_id_ack"])
      );

      const _meta = (
        metadata.type === "IMAGE"
          ? {
              ...metadata.img,
              aspectRatio:
                metadata.img.aspectRatio ??
                metadata.img.width / metadata.img.height,
              colorModel:
                metadata.img.colorModel === "grayscale_alpha"
                  ? "grayscale-alpha"
                  : metadata.img.colorModel,
              exifDateTimeOriginal: metadata.img.exifDateTimeOriginal
                ? new Date(metadata.img.exifDateTimeOriginal).toISOString()
                : null,
              format: metadata.img.format as
                | "apng"
                | "avif"
                | "bmp"
                | "gif"
                | "heic"
                | "ico"
                | "jpeg"
                | "png"
                | "svg"
                | "tiff"
                | "unknown"
                | "webp",
              type: "IMAGE"
            }
          : metadata.type === "AUDIO"
            ? { ...metadata.audio, type: "AUDIO" }
            : metadata.type === "DOCUMENT"
              ? {
                  type: "DOCUMENT",
                  ...metadata.doc,
                  mimeType: contentType ?? null,
                  modifiedDate: null,
                  createdDate: null
                }
              : metadata.type === "VIDEO"
                ? { ...metadata.video, type: "VIDEO" }
                : undefined
      ) satisfies EventTypeMap["asset_ready"]["metadata"];

      const assetReady = {
        type: "asset_ready",
        conversationId,
        cdnUrl: attachment.cdnUrl ?? undefined,
        publicUrl: attachment.publicUrl ?? undefined,
        attachmentId,
        s3ObjectId: finalS3ObjectId,
        batchId,
        draftId,
        metadata:
          metadata.type === "IMAGE"
            ? {
                ...metadata.img,
                aspectRatio:
                  metadata.img.aspectRatio ??
                  metadata.img.width / metadata.img.height,
                colorModel:
                  metadata.img.colorModel === "grayscale_alpha"
                    ? "grayscale-alpha"
                    : metadata.img.colorModel,
                exifDateTimeOriginal: metadata.img.exifDateTimeOriginal
                  ? new Date(metadata.img.exifDateTimeOriginal).toISOString()
                  : null,
                format: metadata.img.format as
                  | "apng"
                  | "avif"
                  | "bmp"
                  | "gif"
                  | "heic"
                  | "ico"
                  | "jpeg"
                  | "png"
                  | "svg"
                  | "tiff"
                  | "unknown"
                  | "webp",
                type: "IMAGE"
              }
            : metadata.type === "AUDIO"
              ? { ...metadata.audio, type: "AUDIO" }
              : metadata.type === "DOCUMENT"
                ? {
                    type: "DOCUMENT",
                    ...metadata.doc,
                    mimeType: contentType ?? null,
                    modifiedDate: null,
                    createdDate: null
                  }
                : metadata.type === "VIDEO"
                  ? { ...metadata.video, type: "VIDEO" }
                  : undefined,
        mime: attachment.mime ?? contentType ?? "",
        origin: attachment.origin,
        size:
          this.wsServer.prisma.fromBigInt(attachment.size) ??
          bytesUploaded ??
          0,
        status: "READY",
        etag: attachment.etag ?? finalEtag ?? etag,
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
        attachment.ext !== "pdf" &&
        attachment.ext !== "md"
      ) {
        await this.wsServer.pdfService.convertToPdf({
          assetType: attachment.assetType,
          bucket: attachment.bucket,
          cdnUrl: attachment.cdnUrl ?? "",
          filename: attachment.filename,
          id: attachment.id,
          key: attachment.key,
          mime: attachment.mime,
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
        attachment.cdnUrl &&
        attachment.filename &&
        specs.type === "IMAGE"
      ) {
        await this.imgCompatService.convertImage({
          id: attachment.id,
          cdnUrl: attachment.cdnUrl,
          filename: attachment.filename,
          origin: attachment.origin,
          specs: specs as ExpandedImgSpecs,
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
