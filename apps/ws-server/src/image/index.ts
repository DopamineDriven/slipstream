import type { PrismaService } from "@/prisma/index.ts";
import type { ImageFacts, Mime, Specs } from "@d0paminedriven/mimedown";
import type { ReadableStreamReadResult } from "node:stream/web";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type { S3Storage } from "@slipstream/storage-s3";
import type { SharpConstructor } from "sharp";

type PhotoHeuristic = {
  minPhotoMP?: number; // below this, discount as “likely UI/icon”
  alphaPenalty?: number;
  tinyIconPx?: number; // square <= this dimension suggests icon/UI
  threshold?: number; // >= threshold ⇒ photographic
};

export class ImageCompatService {
  sharp: Promise<SharpConstructor>;
  constructor(
    private s3: S3Storage,
    private prisma: PrismaService
  ) {
    this.sharp = import("sharp").then(t => t.default);
  }
  private async urlToBuff(cdnUrl: string) {
    const response = await fetch(cdnUrl, { method: "GET" });
    if (!response.ok || !response.body) {
      throw new Error(`Failed to fetch asset: ${response.statusText}`);
    }
    const reader = response.body.getReader();

    const chunks = Array.of<Uint8Array>();

    while (true) {
      const { done, value } =
        (await reader.read()) as ReadableStreamReadResult<Uint8Array>;
      if (done) break;
      if (value) {
        chunks.push(value);
      }
    }
    return Buffer.concat(chunks);
  }

  /** the longest edge a compat image may have; also the edge that triggers one */
  private get maxEdge() {
    return 3000 as const;
  }

  private isPhotographic(
    s: ImageFacts,
    spec: Specs,
    opts: PhotoHeuristic = {
      alphaPenalty: 1.5,
      minPhotoMP: 0.7,
      tinyIconPx: 96,
      threshold: 2
    }
  ) {
    const {
      alphaPenalty = 1.5,
      minPhotoMP = 0.7,
      tinyIconPx = 96,
      threshold = 2
    } = opts;
    const mp = (s.width * s.height) / 1_000_000;

    let score = 0;

    // strong priors
    switch (this.mimeToExt(spec.mime)) {
      case "heic":
      case "avif":
      case "jpeg":
        score += 3;
        break;
      case "tiff":
        score += 1;
        break; // could be scan or camera
      case "png":
        score += 0;
        break; // neutral; PNG used for both
      case "bmp":
      case "ico":
      case "gif":
      case "apng":
      case "svg":
        score -= 2;
        break;
      case "webp":
        score += 0;
        break; // neutral; used for both
      default:
        break;
    }

    // Color model / space hints
    if (s.colorModel === "ycbcr" || s.colorModel === "ycck") score += 3; // camera pipelines
    if (s.colorModel === "cmyk") score += 1; // print scans/photos
    if (s.colorModel === "indexed" || s.colorModel === "vector") score -= 3; // graphics/UI
    if (
      s.colorSpace === "display_p3" ||
      s.colorSpace === "adobe_rgb" ||
      s.colorSpace === "prophoto_rgb" ||
      s.colorSpace === "rec2020"
    )
      score += 1; // wide-gamut hints camera

    // EXIF capture time = camera-ish -- ?? photoshop, etc?
    if (s.exifDateTimeOriginal) score += 2;
    const ar = s.width / s.height;
    // Resolution / aspect cues
    if (mp >= minPhotoMP) score += 2;
    else score -= 1;
    const minSide = Math.min(s.width, s.height);
    if (minSide <= tinyIconPx) score -= 2;
    // phone camera -> tall or wide ~ 4:3–20:9, not decisive but gentle nudge
    if (ar > 1.2 && ar < 2.6) score += 0.5;

    // Alpha -> uncommon for photos
    if (s.hasAlpha) score -= alphaPenalty;

    // Animation -> not a single photo
    if (s.animated || s.frames > 1) score -= 3;

    return score >= threshold;
  }
  private mimeToExt(specs: Mime) {
    return specs === "image/avif"
      ? "avif"
      : specs === "image/apng"
        ? "apng"
        : specs === "image/bmp"
          ? "bmp"
          : specs === "image/gif"
            ? "gif"
            : specs === "image/heic"
              ? "heic"
              : specs === "image/heif"
                ? "heif"
                : specs === "image/jpeg"
                  ? "jpeg"
                  : specs === "image/png"
                    ? "png"
                    : specs === "image/svg+xml"
                      ? "svg"
                      : specs === "image/webp"
                        ? "webp"
                        : specs === "image/tiff"
                          ? "tiff"
                          : specs === "image/x-icon"
                            ? "ico"
                            : "unknown";
  }
  private pickCompatExt(specs: Specs) {
    switch (this.mimeToExt(specs.mime)) {
      case "avif":
      case "webp":
      case "heif":
      case "heic": {
        return "webp" as const;
      }
      case "ico":
      case "png":
      case "svg": {
        return "png" as const;
      }
      case "jpeg": {
        return "jpeg" as const;
      }
      case "apng":
      case "bmp":
      case "gif":
      case "tiff":
      case "unknown":
      default: {
        if (specs.facts.type === "image") {
          const photo = this.isPhotographic(specs.facts.image, specs);
          return photo ? ("webp" as const) : ("png" as const);
        }
        return "png" as const;
      }
    }
  }

  private ENCODE = {
    webpPhoto: {
      quality: 82,
      effort: 5,
      smartSubsample: true,
      nearLossless: false
    },
    webpGraphic: { lossless: true, effort: 5 }, // or near-lossless: true for smaller w/ tiny edge softening
    pngGraphic: { compressionLevel: 9, effort: 10, palette: true, colors: 256 }, // great for UI/text
    pngDefault: { compressionLevel: 9, effort: 10 },
    jpegPhoto: { quality: 82, mozjpeg: true, progressive: true } // legacy fallback if you ever need it
  } as const;

  private async sharpWorkup(buf: Buffer<ArrayBuffer>, specs: Specs) {
    if (specs.facts.type !== "image")
      throw new Error("sharpWorkup should always have type of image");
    const sharpInstance = await this.sharp;
    if (!(
      specs.ext === "png" ||
      specs.ext === "jpeg" ||
      specs.ext === "webp"
    )) {
      const target = this.pickCompatExt(specs);

      if (
        specs.facts.image.width >= this.maxEdge ||
        specs.facts.image.height >= this.maxEdge
      ) {
        const isPhotographic = this.isPhotographic(specs.facts.image, specs);

        const img = sharpInstance(buf, {
          limitInputPixels: false,
          sequentialRead: true
        })
          .rotate()
          .resize({
            fit: "inside",
            withoutEnlargement: true,
            width: this.maxEdge,
            height: this.maxEdge
          })
          .toColorspace("srgb");
        switch (target) {
          case "jpeg": {
            return await img.jpeg(this.ENCODE.jpegPhoto).toBuffer();
          }
          case "png": {
            if (isPhotographic) {
              return await img.png(this.ENCODE.pngDefault).toBuffer();
            } else {
              return await img.png(this.ENCODE.pngGraphic).toBuffer();
            }
          }
          case "webp":
          default: {
            if (isPhotographic) {
              return await img.webp(this.ENCODE.webpPhoto).toBuffer();
            } else {
              return await img.webp(this.ENCODE.webpGraphic).toBuffer();
            }
          }
        }
      } else {
        const isPhotographic = this.isPhotographic(specs.facts.image, specs);
        const img = sharpInstance(buf, {
          limitInputPixels: false,
          sequentialRead: true
        })
          .rotate()
          .toColorspace("srgb");
        switch (target) {
          case "jpeg": {
            return await img.jpeg(this.ENCODE.jpegPhoto).toBuffer();
          }
          case "png": {
            if (isPhotographic) {
              return await img.png(this.ENCODE.pngDefault).toBuffer();
            } else {
              return await img.png(this.ENCODE.pngGraphic).toBuffer();
            }
          }
          case "webp":
          default: {
            if (isPhotographic) {
              return await img.webp(this.ENCODE.webpPhoto).toBuffer();
            } else {
              return await img.webp(this.ENCODE.webpGraphic).toBuffer();
            }
          }
        }
      }
    } else {
      if (
        specs.facts.image.width >= this.maxEdge ||
        specs.facts.image.height >= this.maxEdge
      ) {
        const img = sharpInstance(buf, {
          limitInputPixels: false,
          sequentialRead: true
        })
          .rotate()
          .resize({
            fit: "inside",
            withoutEnlargement: true,
            width: this.maxEdge,
            height: this.maxEdge
          })
          .toColorspace("srgb");

        return await img.toBuffer();
      }
      return undefined;
    }
  }

  public async convertImage({
    cdnUrl,
    filename,
    id,
    specs,
    userId,
    conversationId,
    origin
  }: {
    id: string;
    cdnUrl: string;
    conversationId?: string;
    origin: $Enums.AssetOrigin;
    specs: Specs;
    userId: string;
    filename: string;
  }) {
    const buf = await this.urlToBuff(cdnUrl);
    const target = this.pickCompatExt(specs);
    const transformed = await this.sharpWorkup(buf, specs);
    if (!transformed) return;

    const toS3 = await this.s3.uploadCompatGenerated(
      transformed,
      this.prisma.isProd,
      {
        attachmentId: id,
        target,
        contentType: `image/${target}`,
        filename,
        origin,
        userId,
        conversationId,
        messageId: undefined, // this happens before a user hits send on a prompt or parallel to them hittng send on a prompt --- no message id yet
        size: transformed.byteLength
      }
    );

    const s = await this.prisma.extractor.specs(toS3.cdnUrl);

    if (s.ok && s.specs.facts.type === "image") {
      try {
        await this.prisma.updateImgAttachmentCompat({
        attachmentId: id,
        compatCdnUrl: toS3.cdnUrl,
        compatKey: toS3.key,
        compatReadyAt: toS3.lastModified
          ? new Date(toS3.lastModified)
          : new Date(Date.now()),
        compatStatus: "ACTIVE",
        compatFilename: toS3.cdnUrl.slice(toS3.cdnUrl.lastIndexOf("/") + 1),
        compatSize: toS3.size ? BigInt(toS3.size) : null,
        cacheControl: toS3.cacheControl,
        checksumAlgo: toS3.checksum?.algo,
        checksumSha256: toS3.checksum?.value,
        compatExt: target,
        compatMime: `image/${target}`,
        compatS3ObjectId: toS3.s3ObjectId,
        compatVersionId: toS3.versionId,
        contentDisposition: toS3.contentDisposition,
        s3LastModified: toS3.lastModified,
        image: {
          animated: s.specs.facts.image.animated,
          aspectRatio: s.specs.facts.image.width / s.specs.facts.image.height,
          cameraMake: s.specs.facts.image.cameraMake,
          cameraModel: s.specs.facts.image.cameraModel,
          colorModel: s.specs.facts.image.colorModel,
          colorSpace: s.specs.facts.image.colorSpace,
          dominantColorHex: null,
          exifDateTimeOriginal: s.specs.facts.image.exifDateTimeOriginal
            ? new Date(s.specs.facts.image.exifDateTimeOriginal)
            : null,
          format: s.specs.ext,
          frames: s.specs.facts.image.frames,
          gpsLat: s.specs.facts.image.gpsLat,
          gpsLon: s.specs.facts.image.gpsLon,
          hasAlpha: s.specs.facts.image.hasAlpha,
          height: s.specs.facts.image.height,
          iccProfile: s.specs.facts.image.iccProfile ?? null,
          lensModel: s.specs.facts.image.lensModel,
          orientation: s.specs.facts.image.orientation,
          width: s.specs.facts.image.width
        } as const
      });
      } catch (writeError) {
        // nothing recorded the converted object (the row may have been removed
        // mid-conversion), so it does not stay in the bucket
        if (toS3.versionId && toS3.versionId !== "nov") {
          await this.s3.deleteObjectVersion(
            toS3.bucket,
            toS3.key,
            toS3.versionId
          );
        }
        throw writeError;
      }
      return "ACTIVE" as const;
    }
    // the converted object could not be read back: nothing is recorded, so it
    // does not stay in the bucket either
    if (toS3.versionId && toS3.versionId !== "nov") {
      await this.s3.deleteObjectVersion(toS3.bucket, toS3.key, toS3.versionId);
    }
    return;
  }
}
