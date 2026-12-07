import { readFile } from "node:fs/promises";
import type { ResponseTextConfig } from "openai/resources/responses/responses.mjs";
import type { Reasoning, ReasoningEffort } from "openai/resources/shared.mjs";
import type { Logger as PinoLogger } from "pino";
import type { S3Storage } from "@slipstream/storage-s3";
import type {
  AIChatRequestImgGenFields,
  AIChatResponseImgGenSubFields,
  AttachmentSingleton,
  ImgGenWorkupResRT
} from "@slipstream/types";
import { OpenAI } from "openai";
import type { LoggerService } from "@/logger/index.ts";
import type { ImageGenPartialArr } from "@/openai/types.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { MessageBoundAssets } from "@/types/index.ts";

export class OpenAIBaseService {
  protected readonly vsCache = new Map<string, string>();
  protected readonly inflightVS = new Map<string, Promise<string>>();
  protected nanoId: Promise<<Type extends string>(size?: number) => Type>;
  protected generatingModel = "gpt-image-2.5-suburst" as const;
  protected assetCache = new Map<
    string,
    { fileId: string; dbRecordId: string; lastCheckedAt: Date | null }
  >();

  protected defaultClient: OpenAI;
  protected logger: PinoLogger;
  constructor(
    logger: LoggerService,
    protected prisma: PrismaService,
    protected userStoreVector: UserStoreVectorService,
    protected apiKey: string,
    protected s3: S3Storage
  ) {
    this.logger = logger
      .getPinoInstance()
      .child(
        { pid: process.pid, node_version: process.version },
        { msgPrefix: "[openai] " }
      );
    this.defaultClient = new OpenAI({
      logLevel: "debug",
      apiKey: this.apiKey,
      logger: this.logger
    });
    this.nanoId = import("nanoid").then((t) => t.nanoid);
  }
  public getClient(overrideKey?: string) {
    const client = this.defaultClient;
    if (overrideKey) {
      return client.withOptions({ apiKey: overrideKey });
    }

    return client;
  }

  protected async generateId(target: "itemId" | "generationGroupId") {
    const nanoid = await this.nanoId;
    if (target === "generationGroupId") {
      const generationGroupId = "resp_" + nanoid();
      return generationGroupId;
    } else return nanoid();
  }
  protected async encodeImageAsDataUrl(attachment: AttachmentSingleton<true>) {
    const { absTmpPath, tmpUniquename, mime } =
      await this.prisma.fetchRemoteToTmp("OPENAI", attachment);
    try {
      const fileBuffer = await readFile(absTmpPath);
      const base64 = fileBuffer.toString("base64");
      const contentType =
        mime ??
        this.prisma.attBlockConvoHistory(attachment).mime ??
        "application/octet-stream";
      return `data:${contentType};base64,${base64}`;
    } finally {
      this.prisma.cleanupTmpPostupload("OPENAI", absTmpPath, tmpUniquename);
    }
  }

  protected getGenMime(target: string) {
    return target === "jpeg"
      ? "image/jpeg"
      : target === "jpg"
        ? "image/jpeg"
        : target === "png"
          ? "image/png"
          : target === "webp"
            ? "image/webp"
            : "application/octet-stream";
  }
  protected responsesImgGen(
    imgGenEnabled?: boolean,
    mo?: string,
    imgFields?: AIChatRequestImgGenFields,
    currentMsgBoundAssets?: MessageBoundAssets
  ) {
    const model = mo ?? "gpt-6-sol";
    if (imgGenEnabled === false) return undefined;
    if (!imgFields) return undefined;
    if (!this.prisma.openAIImgGenCapable(model)) {
      return;
    }

    const msgBoundImgAssets =
      typeof currentMsgBoundAssets?.assets !== "undefined" &&
      currentMsgBoundAssets.assetCounts > 0 &&
      currentMsgBoundAssets?.assets?.filter((t) => t.type === "IMAGE")?.length >
        0;

    // facilitating models automatically recruit gpt-image-1 via the image_generation tool -> streaming = true

    const {
      moderation,
      n,
      input_image_mask,
      pureImgGenModel,
      output_background,
      output_compression,
      output_format,
      output_partial_images,
      output_quality,
      output_size
    } = imgFields;

    const moderate = (moderation as "low" | "auto" | undefined) ?? "low";
    const outputFormat =
      output_format && this.prisma.isValidOpenAIOutputFormat(output_format)
        ? output_format
        : ("png" as const);
    const bg = this.prisma.handleImgGenBg(model, {
      background: output_background,
      format: outputFormat
    });
    const sharedOpts = {
      input_image_mask,
      isPureImgGenModel: pureImgGenModel ?? this.prisma.isOpenAIImgModel(model),
      msgBoundImgAssets,
      n: this.prisma.handleImgGenCount(model, { n }),
      moderation: moderate,
      output_format: outputFormat,
      output_compression: this.prisma.handleImgGenCompression(model, {
        output_compression,
        output_format
      }),
      model: model,
      output_quality: this.prisma.handleImgGenOutputQuality(model, {
        output_quality:
          output_quality && this.prisma.isValidOpenAIQuality(output_quality)
            ? output_quality
            : "high"
      }),
      output_size: this.prisma.handleOutputSize(model, {
        output_size:
          output_size && this.prisma.isValidOpenAISize(output_size)
            ? output_size
            : "auto"
      }),
      output_background: bg,
      targetApi: this.prisma.isOpenAIImgGenFacilitating(model)
        ? ("responses" as const)
        : ("images" as const),
      partialImagesRequested: this.prisma.handlePartialImgGen(model, {
        partialImagesRequested: output_partial_images
      })
    };
    return sharedOpts as ImgGenWorkupResRT<typeof model>;
  }
  protected mapPersistenceImgGenArr(
    userId: string,
    props: ImageGenPartialArr[],
    facilitatingModel: string,
    generatingModel: string = this.generatingModel
  ) {
    return props.map((t, o) => {
      const rt = t[25];
      const expImg = t[26];
      const p = rt.cdnUrl?.split(/\//gm);
      const filename = p?.at(-1);
      const pathFragments = filename?.split(/-/gm);
      const _timestamp = pathFragments?.[0];
      const seriesIndex = pathFragments?.[2]?.split(".")?.[0];
      return {
        index: t[0] ?? o,
        cdnUrl: t[1],
        itemId: t[2],
        width: t[3],
        height: t[4],
        mime: t[5],
        bucket: t[6],
        key: t[7],
        versionId: t[8],
        s3ObjectId: t[9],
        filename: t[10] ?? null,
        batchId: null,
        draftId: null,
        cacheControl: rt.cacheControl ?? null,
        checksumAlgo: rt?.checksum?.algo ?? "CRC32",
        checksumSha256: rt.checksum?.value ?? null,
        compatCdnUrl: rt.cdnUrl,
        compatExt: rt.extension ?? t?.[11] ?? expImg.format,
        compatKey: rt.key,
        compatS3ObjectId: rt.s3ObjectId,
        compatMime:
          rt.contentType ??
          this.prisma.getGenMime(rt.extension ?? t[11] ?? expImg.format),
        compatReadyAt: null,
        compatStatus: "ALIASED",
        compatVersionId: rt.versionId,
        contentDisposition: rt.contentDisposition ?? null,
        contentEncoding: null,
        createdAt: new Date(Date.now()),
        ext: t[11] ?? rt.extension ?? expImg.format,
        deletedAt: null,
        document: null,
        expiresAt: rt.expires,
        origin: "GENERATED",
        publicUrl: rt.publicUrl,
        region: "us-east-1",
        sourceUrl: "buffer",
        sseAlgorithm: null,
        sseKmsKeyId: null,
        status: "READY",
        storageClass: rt.storageClass ?? null,
        thumbnailKey: null,
        updatedAt: new Date(Date.now()),
        userId,
        etag: rt.etag ?? null,
        size: t?.[13] ?? null,
        s3LastModified: rt.lastModified ? new Date(rt.lastModified) : null,
        generationGroupId: t[19],
        image: {
          animated: expImg.animated,
          width: expImg.width,
          height: expImg.height,
          aspectRatio: expImg.width / expImg.height,
          cameraMake: null,
          cameraModel: null,
          colorSpace: expImg.colorSpace,
          colorModel:
            expImg.colorModel === "grayscale-alpha"
              ? "grayscale_alpha"
              : expImg.colorModel,
          dominantColorHex: null,
          exifDateTimeOriginal: expImg.exifDateTimeOriginal
            ? new Date(expImg.exifDateTimeOriginal)
            : null,
          format: expImg.format,
          frames: expImg.frames,
          gpsLat: null,
          gpsLon: null,
          hasAlpha: expImg.hasAlpha,
          iccProfile: expImg.iccProfile,
          lensModel: null,
          orientation: expImg.orientation
        },
        imageGenOutput: {
          generatingModel,
          provider: "OPENAI",
          facilitatingModel,
          ext: expImg.format,
          height: expImg.height,
          width: expImg.width,
          jobId: t[23] ?? "",
          isPartial: true,
          jobIndex: 0,
          kind: "PARTIAL",
          mime: expImg.contentType ?? this.prisma.getGenMime(expImg.format),
          revisedPrompt: null,
          seriesId: t[2],
          seriesIndex: seriesIndex ? Number.parseInt(seriesIndex, 10) : o++
        },
        uploadDuration: t[21] ?? null,
        requestMessageId: t[22],
        jobId: t[23] ?? "",
        jobIndex: 0,
        seriesIndex: t[0],
        seriesId: t[2],
        revisedPrompt: t[24],
        kind: "PARTIAL"
      } as const satisfies AIChatResponseImgGenSubFields;
    });
  }

  protected canCallImageApi(model: string) {
    return this.prisma.isOpenAIImgModel(model);
  }

  private isEffortHighMedLow(effort: string) {
    return effort === "high" || effort === "low" || effort === "medium";
  }

  private isEffortMinimal(effort: string) {
    return effort === "minimal";
  }

  private isEffortNone(effort: string) {
    return effort === "none";
  }

  private isEffortXHigh(effort: string) {
    return effort === "xhigh";
  }

  protected openaiReasoning(
    m: string,
    effort: ReasoningEffort = "high",
    summary: Reasoning["summary"] = "auto",
    imgGenEnabled = false
  ) {
    if (!this.prisma.isOpenAIReasoningModel(m)) return;
    switch (m) {
      // gpt-5-pro only supports high reasoning
      case "gpt-5-pro": {
        return { effort: "high", summary } as const satisfies Reasoning;
      }
      case "o3":
      case "o3-pro": {
        if (imgGenEnabled === true) {
          return { effort: "low", summary } as const satisfies Reasoning;
        } else {
          if (effort && this.isEffortHighMedLow(effort)) {
            return { effort, summary } as const satisfies Reasoning;
          } else {
            return { effort: "high", summary } as const satisfies Reasoning;
          }
        }
      }
      /**
       * minimal only supported by gpt-5, gpt-5-mini, and gpt-5-nano
       */
      case "gpt-5":
      case "gpt-5-mini":
      case "gpt-5-nano": {
        if (imgGenEnabled === true) {
          return { effort: "minimal", summary } as const satisfies Reasoning;
        } else {
          if (
            effort &&
            (this.isEffortHighMedLow(effort) || this.isEffortMinimal(effort))
          ) {
            return { effort, summary } as const satisfies Reasoning;
          } else {
            return { effort: "high", summary } as const satisfies Reasoning;
          }
        }
      }
      /**
       * gpt-5.1 only supports "none" | "low" | "medium" | "high"
       */
      case "gpt-5.1": {
        if (imgGenEnabled === true) {
          return { effort: "low", summary } as const satisfies Reasoning;
        } else {
          if (
            effort &&
            (this.isEffortHighMedLow(effort) || this.isEffortNone(effort))
          ) {
            return { effort, summary } as const satisfies Reasoning;
          } else {
            return { effort: "high", summary } as const satisfies Reasoning;
          }
        }
      }
      case "gpt-5.3-codex": {
        if (
          effort &&
          (this.isEffortHighMedLow(effort) || this.isEffortXHigh(effort))
        ) {
          return { effort, summary } as const satisfies Reasoning;
        } else {
          return { effort: "xhigh", summary } as const satisfies Reasoning;
        }
      }
      case "gpt-5.2":
      case "gpt-5.4":
      case "gpt-5.5":
      case "gpt-5.4-mini":
      case "gpt-5.4-nano": {
        if (imgGenEnabled === true) {
          return { effort: "medium", summary } as const satisfies Reasoning;
        } else {
          if (
            effort &&
            (this.isEffortHighMedLow(effort) ||
              this.isEffortXHigh(effort) ||
              this.isEffortNone(effort))
          ) {
            return { effort, summary } as const satisfies Reasoning;
          }
          if (m === "gpt-5.4-mini") {
            return { effort: "high", summary } as const satisfies Reasoning;
          }
          if (m === "gpt-5.4-nano") {
            return { effort: "medium", summary } as const satisfies Reasoning;
          } else {
            return { effort: "xhigh", summary } as const satisfies Reasoning;
          }
        }
      }
      case "gpt-6.1-sol":
      case "gpt-6-sol":
      case "gpt-6-luna":
      case "gpt-6-astra":
      case "gpt-5.6-luna":
      case "gpt-6-astra-healthcare":
      case "gpt-6.1-sol-healthcare":
      case "gpt-6.1-terra":
      case "gpt-6.2-astra":
      case "gpt-6.2-astra-healthcare":
      case "gpt-6.2-sol":
      case "gpt-6.2-sol-healthcare":
      case "gpt-5.6-sol":
      case "gpt-5.6-terra":
      case "gpt-5.5-pro":
      case "gpt-5.4-pro":
      case "gpt-5.2-pro": {
        if (effort && this.isEffortXHigh(effort)) {
          return { effort, summary } as const satisfies Reasoning;
        } else {
          return { effort: "xhigh", summary } as const satisfies Reasoning;
        }
      }
      case "gpt-image-2":
      case "gpt-image-2.5-flare":
      case "gpt-image-2.5-sunburst":
      case "gpt-image-2.6-flare":
      case "gpt-image-2.6-sunburst":
      default: {
        if (effort && this.isEffortHighMedLow(effort)) {
          return { effort, summary } as const satisfies Reasoning;
        } else {
          return { effort: "medium", summary } as const satisfies Reasoning;
        }
      }
    }
  }

  protected openAiVerbosity(
    model: string,
    verbosity: ResponseTextConfig["verbosity"] = "medium",
    imgGenEnabled = false
  ) {
    if (!this.prisma.isOpenAIModel(model)) throw new Error(`model ${model} is not an openai model`)
    switch (model) {
      case "gpt-6-astra-healthcare":
      case "gpt-6.1-sol-healthcare":
      case "gpt-6.1-terra":
      case "gpt-6.2-astra":
      case "gpt-6.2-astra-healthcare":
      case "gpt-6.2-sol":
      case "gpt-6.2-sol-healthcare":
      case "gpt-6.1-sol":
      case "gpt-6-sol":
      case "gpt-6-luna":
      case "gpt-6-astra":
      case "gpt-5.6-luna":
      case "gpt-5.6-sol":
      case "gpt-5.6-terra":
      case "gpt-5.5":
      case "gpt-5.5-pro":
      case "gpt-5.4-mini":
      case "gpt-5.4-nano":
      case "gpt-5.3-codex":
      case "gpt-5.4":
      case "gpt-5.4-pro":
      case "gpt-5.2":
      case "gpt-5.1":
      case "gpt-5.2-pro":
      case "gpt-5":
      case "gpt-5-pro": {
        return { verbosity: "high" } as const satisfies ResponseTextConfig;
      }
      case "gpt-5-mini":
      case "gpt-5-nano": {
        if (imgGenEnabled) {
          return { verbosity: "low" } as const satisfies ResponseTextConfig;
        }
        return { verbosity } as const satisfies ResponseTextConfig;
      }
      case "gpt-image-2.6-flare":
      case "gpt-image-2.6-sunburst":
      case "gpt-image-2.5-flare":
      case "gpt-image-2.5-sunburst":
      case "gpt-image-2": {
        return { verbosity } as const satisfies ResponseTextConfig;
      }
      case "o3":
      case "o3-pro":
      case "gpt-4.1":
      case "gpt-4.1-mini":
      case "gpt-4o":
      case "gpt-4o-mini":
      default: {
        return { verbosity } as const satisfies ResponseTextConfig;
      }
    }
  }
}
