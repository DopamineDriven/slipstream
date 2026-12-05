import type { FromDraftIdRT } from "@/prisma/types.ts";
import type { InferTopLevelMime } from "@/types/index.ts";
import type { ExpandedDocSpecs, ExpandedImgSpecs } from "@d0paminedriven/fs";
import { ModelToolDefsService } from "@/models/tool-defs.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type { GetModelUtilRT, Provider } from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import { providerModelChatApi } from "@slipstream/types";

export class ModelService extends ModelToolDefsService {
  constructor(videoGen: VideoGenValidation) {
    super(videoGen);
  }

  private DRAFT_ID_RE =
    /^[a-z0-9]{24}~(?:[a-z0-9]{24}|new-chat)~[a-z0-9]{24}~(?:0|[1-9][0-9]*)$/;

  private draftIdFormat({
    batchId,
    convoId,
    dictationOrdinal,
    userId
  }: FromDraftIdRT) {
    return `${userId}~${convoId}~${batchId}~${dictationOrdinal}`;
  }
  private parseDraftIdSingleton(d: string) {
    if (!this.DRAFT_ID_RE.test(d)) {
      throw new Error(`[malformed draftId detected in parseDraftId]: ${d}`);
    }
    const [userId, convoId, batchId, dictationOrdinal] = d.split("~") as [
      string,
      string,
      string,
      string
    ];

    return {
      userId,
      convoId,
      batchId,
      dictationOrdinal: Number.parseInt(dictationOrdinal, 10),
      isNewConvo: d.length < 76
    } satisfies FromDraftIdRT;
  }

  public canParseDraftId(d: string) {
    return this.DRAFT_ID_RE.test(d);
  }

  public parseDraftId(d: string): FromDraftIdRT;
  public parseDraftId(d: string[]): FromDraftIdRT[];
  public parseDraftId(d: string | string[]) {
    if (typeof d === "string") {
      return this.parseDraftIdSingleton(d);
    } else {
      return d.map(tt => this.parseDraftIdSingleton(tt));
    }
  }

  public toDraftId(d: FromDraftIdRT[]): string[];
  public toDraftId(d: FromDraftIdRT): string;
  public toDraftId(d: FromDraftIdRT | FromDraftIdRT[]) {
    if (Array.isArray(d)) {
      const arr = Array.of<string>();
      for (const dd of d) {
        arr.push(this.draftIdFormat(dd));
      }
      return arr;
    } else {
      return this.draftIdFormat(d);
    }
  }

  public draftIdEpimerize(d: string[]): FromDraftIdRT[];
  public draftIdEpimerize(d: FromDraftIdRT[]): string[];
  public draftIdEpimerize(d: FromDraftIdRT): string;
  public draftIdEpimerize(d: string): FromDraftIdRT;
  public draftIdEpimerize(
    d: FromDraftIdRT | FromDraftIdRT[] | string[] | string
  ) {
    if (typeof d === "string") {
      return this.parseDraftId(d);
    } else if (Array.isArray(d)) {
      return d.map(t => {
        if (typeof t === "string") {
          return this.parseDraftId(t);
        } else {
          return this.toDraftId(t);
        }
      });
    } else {
      return this.toDraftId(d);
    }
  }

  public isOpenAIImgGenFacilitating(s: string) {
    return (
      s === "gpt-6.2-astra" ||
      s === "gpt-6.2-astra-healthcare" ||
      s === "gpt-6.2-sol" ||
      s === "gpt-6.2-sol-healthcare" ||
      s === "gpt-6.1-sol" ||
      s === "gpt-6.1-sol-healthcare" ||
      s === "gpt-6.1-terra" ||
      s === "gpt-6-astra" ||
      s === "gpt-6-astra-healthcare" ||
      s === "gpt-6-sol" ||
      s === "gpt-6-luna" ||
      s === "gpt-5.6-sol" ||
      s === "gpt-5.6-terra" ||
      s === "gpt-5.6-luna" ||
      s === "gpt-5.5" ||
      s === "gpt-5.5-pro" ||
      s === "gpt-5.4" ||
      s === "gpt-5.4-pro" ||
      s === "gpt-5.4-mini" ||
      s === "gpt-5.4-nano" ||
      s === "gpt-5.2" ||
      s === "gpt-5.2-pro" ||
      s === "gpt-5.1" ||
      s === "gpt-5" ||
      s === "gpt-5-pro" ||
      s === "gpt-5-mini" ||
      s === "gpt-5-nano" ||
      s === "gpt-4.1" ||
      s === "gpt-4.1-mini" ||
      s === "gpt-4o" ||
      s === "gpt-4o-mini"
    );
  }

  public isOpenAINonReasoningModel(m: string) {
    return (
      m === "gpt-4.1" ||
      m === "gpt-4.1-mini" ||
      m === "gpt-4.1-nano" ||
      m === "gpt-4o" ||
      m === "gpt-4o-mini"
    );
  }

  public isOpenAIReasoningModel(m: string) {
    return this.isOpenAIModel(m) && !this.isOpenAINonReasoningModel(m);
  }

  public isOpenAIImgModel(m: string) {
    return (
      m === "gpt-image-2.6-sunburst" ||
      m === "gpt-image-2.6-flare" ||
      m === "gpt-image-2.5-sunburst" ||
      m === "gpt-image-2.5-flare" ||
      m === "gpt-image-2"
    );
  }

  public isOpenAICodexModel(m: string) {
    return m === "gpt-5.3-codex";
  }

  public isOpenAIModel(m: string) {
    return (
      this.isOpenAIImgGenFacilitating(m) ||
      this.isOpenAIImgModel(m) ||
      this.isOpenAICodexModel(m) ||
      m === "o3-pro" ||
      m === "o3-mini"
    );
  }

  /**
   * 🍌 Nano Bananas Fam 🍌
   */
  public isGeminiImgModel(m: string) {
    return (
      m === "gemini-nano-banana-2.1" ||
      m === "gemini-3.1-flash-lite-image" ||
      m === "gemini-3-pro-image-preview" ||
      m === "gemini-3.1-flash-image-preview" ||
      m === "gemini-2.5-flash-image"
    );
  }

  public isGeminiVideoModel(m: string) {
    return m === "gemini-omni-1.2-flash" || m === "gemini-omni-1.1-flash" || m === "gemini-omni-flash-preview";
  }

  public isGeminiDeepResearchModel(m: string) {
    return (
      m === "deep-research-max-preview-04-2026" ||
      m === "deep-research-preview-04-2026"
    );
  }

  public isGeminiLyriaModel(m: string) {
    return (
      m === "lyria-3.5" ||
      m === "lyria-3-clip-preview" ||
      m === "lyria-3-pro-preview"
    );
  }

  public isGemini4Model(m: string) {
    return (      m==="gemini-4-neon" ||
      m==="gemini-4-hydrogen" ||
      m ==="gemini-4-carbon" ||
      m === "gemini-4-argon");
  }
  public isGeminiModel(m: string) {
    return (
      this.isGemini4Model(m) ||
      m === "gemini-3.8-flash" ||
      m === "gemini-3.7-flash" ||
      m === "gemini-3.6-flash" ||
      m === "gemini-3.5-flash" ||
      m === "gemini-3.5-flash-lite" ||
      m === "gemini-3.1-pro-preview" ||
      m === "gemini-3.1-pro-preview-customtools" ||
      m === "gemini-3.1-flash-lite-preview" ||
      m === "gemini-3-flash-preview" ||
      m === "gemini-2.5-pro" ||
      m === "gemini-2.5-flash-lite" ||
      m === "gemini-2.5-flash" ||
      this.isGeminiLyriaModel(m) ||
      this.isGeminiDeepResearchModel(m) ||
      this.isGeminiImgModel(m) ||
      this.isGeminiVideoModel(m)
    );
  }

  public isGrokImgModel(m: string) {
    return (
      m === "grok-imagine-image" ||
      m === "grok-imagine-image-2.0"
    );
  }

  public isGrokVideoModel(m: string) {
    return (
      m === "grok-imagine-video" ||
      m === "grok-imagine-video-1.5" ||
      m === "grok-imagine-video-1.5-lite"
    );
  }

  public isGrokMultiAgentModel(m: string) {
    return m === "grok-4.20-multi-agent-0309";
  }
  public isGrokBuild(m: string) {
    return m === "grok-build-0.1";
  }

  public isGrokImgFacilitatingModel(m: string) {
    return m === "grok-4.7" || m === "grok-4.6";
  }

  public isGrokImgCapableModel(m: string) {
    return this.isGrokImgFacilitatingModel(m) || this.isGrokImgModel(m);
  }

  public isGrokReasoningEffortModel(m: string) {
    return (
      m === "grok-4.7" ||
      m === "grok-4.6" ||
      m === "grok-4.5" ||
      m === "grok-4.3" ||
      m === "grok-4.20-multi-agent-0309"
    );
  }

  public isGrokModel(m: string) {
    return (
      this.isGrokVideoModel(m) ||
      this.isGrokImgModel(m) ||
      this.isGrokMultiAgentModel(m) ||
      this.isGrokBuild(m) ||
      this.isGrokReasoningEffortModel(m) ||
      m === "grok-4.20-0309-reasoning" ||
      m === "grok-4.20-0309-non-reasoning"
    );
  }
  public isAnthropicAdaptiveModel(mod: string) {
    return (
      mod ==="claude-fable-5-2" ||
      mod === "claude-haiku-5-5" ||
      mod === "claude-sonnet-5-5" ||
      mod === "claude-opus-5-5" ||
      mod === "claude-fable-5-1" ||
      mod === "claude-sonnet-5" ||
      mod === "claude-opus-5" ||
      mod === "claude-fable-5" ||
      mod === "claude-opus-4-8" ||
      mod === "claude-opus-4-7" ||
      mod === "claude-opus-4-6" ||
      mod === "claude-sonnet-4-6"
    );
  }

  public isAnthropicNonAdaptiveModel(m: string) {
    return (
      m === "claude-opus-4-5-20251101" ||
      m === "claude-haiku-4-5-20251001"
    );
  }
  public isAnthropicModel(m: string) {
    return (
      this.isAnthropicNonAdaptiveModel(m) || this.isAnthropicAdaptiveModel(m)
    );
  }

  public isMetaImgModel(m: string) {
    return m === "muse-image-1.0";
  }

  public isMetaModel(m: string) {
    return (
      m === "muse-wonder-1.0" ||
      m ==="muse-ember-1.0" ||
      this.isMetaImgModel(m) ||
      m === "muse-spark-1.1" ||
      m === "muse-spark-1.2" ||
      m === "muse-spark-1.3"
    );
  }

  public isV0Model(m: string) {
    return m === "v0-1.5-md" || m === "v0-1.0-md";
  }
  public isMistralReasoningModel(m: string) {
    return (
      m === "mistral-large-4" ||
      m === "mistral-small-latest" ||
      m === "mistral-medium-3" ||
      m === "mistral-medium-3.5"
    );
  }
  public isMistralModel(m: string) {
    return this.isMistralReasoningModel(m);
  }

  public isCohereReasoningModel(m: string) {
    return (
      m === "command-a-plus-05-2026" || m === "command-a-reasoning-08-2025"
    );
  }

  public isCohereModel(m: string) {
    return this.isCohereReasoningModel(m) || m === "command-a-03-2025";
  }

  public isKimiModel(m: string) {
    return (
      m ==="kimi-k3.1-pro" ||
      m === "kimi-k3" ||
      m === "kimi-k3-fast" ||
      m === "kimi-k2.7-code" ||
      m === "kimi-k2.7-code-highspeed" ||
      m === "kimi-k2.6" ||
      m === "kimi-k2.5" ||
      m === "kimi-k2-thinking"
    );
  }

  public isDeepSeekModel(m: string) {
    return (
      m === "deepseek-r1" ||
      m === "deepseek-v4-pro" ||
      m === "deepseek-v4-pro-0813" ||
      m === "deepseek-v4-flash" ||
      m === "deepseek-v4-flash-0731" ||
      m === "deepseek-v4.1-flash"
    );
  }

  public isZaiModel(m: string) {
    return (
      m === "glm-5.3" ||
      m === "glm-5.3-fast" ||
      m === "glm-5.3-flash" ||
      m === "glm-5.3-flashx" ||
      m === "glm-5.3-flashx-legal" ||
      m === "glm-5.2" ||
      m === "glm-5.2-fast" ||
      m === "glm-5.1" ||
      m === "glm-5" ||
      m === "glm-4.7" ||
      m === "glm-4.6" ||
      m === "glm-4.5"
    );
  }

  public isQwenModel(m: string) {
    return (
      m ==="qwen4-max" ||
      m === "qwen3.8-max-0902" ||
      m === "qwen3.8-flash-next" ||
      m === "qwen3.8-flash" ||
      m === "qwen3.8-max" ||
      m === "qwen3.7-max" ||
      m === "qwen3.7-plus" ||
      m === "qwen3.7-flash" ||
      m === "qwen3.6-plus" ||
      m === "qwen3.5-plus" ||
      m === "qwen3.5-flash"
    );
  }

  public isMinimaxModel(m: string) {
    return (
      m === "minimax-m3.1-flash"||
      m === "minimax-m3" ||
      m === "minimax-m2.7" ||
      m === "minimax-m2.5" ||
      m === "minimax-m2.1"
    );
  }

  public isSakanaModel(m: string) {
    return (
      m === "fugu" ||
      m === "fugu-max" ||
      m === "fugu-ultra" ||
      m === "fugu-cyber" ||
      m === "sakana-namazu"
    );
  }

  public concatBytes(arrays: Uint8Array[]) {
    const totalLength = arrays.reduce((sum, arr) => sum + arr.length, 0);
    const result = new Uint8Array(totalLength);
    let offset = 0;
    for (const arr of arrays) {
      result.set(arr, offset);
      offset += arr.length;
    }
    return result;
  }

  public findDoubleNewlineIndex(buffer: Uint8Array) {
    const LF = 0x0a;
    const CR = 0x0d;

    for (let i = 0; i < buffer.length - 1; i++) {
      if (buffer[i] === LF && buffer[i + 1] === LF) return i + 2;
      if (buffer[i] === CR && buffer[i + 1] === CR) return i + 2;
      if (
        buffer[i] === CR &&
        buffer[i + 1] === LF &&
        i + 3 < buffer.length &&
        buffer[i + 2] === CR &&
        buffer[i + 3] === LF
      ) {
        return i + 4;
      }
    }
    return -1;
  }

  public sanitizeTitle = (generatedTitle: string) => {
    return generatedTitle.trim().replace(/^(['"])(.*?)\1$/, "$2");
  };

  public contentTypeToExt(contentType?: string) {
    return contentType
      ? this.mimeToExt[contentType as keyof typeof this.mimeToExt][0]
      : undefined;
  }
  public getTopLevelMime(
    target: keyof typeof this.mimeToExt
  ):
    | "audio"
    | "application"
    | "image"
    | "video"
    | "multipart"
    | "text"
    | "model"
    | "haptics"
    | "font" {
    return target.split("/")?.[0] as InferTopLevelMime<typeof target>;
  }

  public getModel = <
    const V extends Provider,
    const K extends GetModelUtilRT<V>
  >(
    target: V,
    model?: K
  ): NonNullable<K> => {
    let xTarget = target as Provider;
    switch (xTarget) {
      case "gemini": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"gemini">
          )
        ) {
          return model;
        } else return "gemini-3.1-pro-preview" as const as NonNullable<K>;
      }
      case "grok": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"grok">
          )
        ) {
          return model;
        } else return "grok-4.5" as const as NonNullable<K>;
      }
      case "anthropic": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"anthropic">
          )
        ) {
          return model;
        } else return "claude-opus-4-6" as const as NonNullable<K>;
      }
      case "meta": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"meta">
          )
        ) {
          return model;
        } else return "muse-spark-1.1" as const as NonNullable<K>;
      }
      case "vercel": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"vercel">
          )
        ) {
          return model;
        } else return "v0-1.5-md" as const as NonNullable<K>;
      }
      case "mistral": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"mistral">
          )
        ) {
          return model;
        } else return "mistral-medium-3.5" as const as NonNullable<K>;
      }
      case "cohere": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"cohere">
          )
        ) {
          return model;
        } else return "command-a-plus-05-2026" as const as NonNullable<K>;
      }
      case "deepseek": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"deepseek">
          )
        ) {
          return model;
        } else return "deepseek-v4-pro" as const as NonNullable<K>;
      }
      case "moonshotai": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"moonshotai">
          )
        ) {
          return model;
        } else return "kimi-k2.6" as const as NonNullable<K>;
      }
      case "zai": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(model as GetModelUtilRT<"zai">)
        ) {
          return model;
        } else return "glm-5.2" as const as NonNullable<K>;
      }
      case "alibaba": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"alibaba">
          )
        ) {
          return model;
        } else return "qwen3.7-plus" as const as NonNullable<K>;
      }
      case "minimax": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"minimax">
          )
        ) {
          return model;
        } else return "minimax-m3" as const as NonNullable<K>;
      }
      case "sakana": {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"sakana">
          )
        ) {
          return model;
        } else return "fugu" as const as NonNullable<K>;
      }
      case "openai":
      default: {
        if (
          model &&
          providerModelChatApi[xTarget].includes(
            model as GetModelUtilRT<"openai">
          )
        ) {
          return model;
        } else return "gpt-5.6-sol" as const as NonNullable<K>;
      }
    }
  };

  public fromBigInt(size: bigint | null) {
    return size ? (size === 0n ? 0 : Number(size)) : undefined;
  }
  public toBigInt(size?: number, bytesUploaded?: number) {
    return size
      ? size === 0
        ? 0n
        : BigInt(size)
      : bytesUploaded
        ? bytesUploaded === 0
          ? 0n
          : BigInt(bytesUploaded)
        : undefined;
  }
  public isValidUrl(url: string) {
    return URL.canParse(url);
  }

  public handleAssetType(mimeType: string) {
    return mimeType.startsWith("image/")
      ? ("IMAGE" as const)
      : mimeType.startsWith("application/") || mimeType.startsWith("text/")
        ? ("DOCUMENT" as const)
        : mimeType.startsWith("audio/")
          ? ("AUDIO" as const)
          : mimeType.startsWith("video/")
            ? ("VIDEO" as const)
            : ("UNKNOWN" as const);
  }

  public handleAssetMetadata(specs: ExpandedDocSpecs | ExpandedImgSpecs): {
    type: "DOCUMENT" | "IMAGE";
    doc:
      | {
          author: string | undefined;
          encoding: string | undefined;
          format: string;
          isEncrypted: boolean | undefined;
          isSearchable: boolean | undefined;
          keywords: string[] | undefined;
          language: string | undefined;
          lineCount: number | undefined;
          isLinearized: boolean | undefined;
          pageCount: number | undefined;
          pdfVersion: string | undefined;
          subject: string | undefined;
          textPreview: string | undefined;
          title: undefined;
          wordCount: number | undefined;
        }
      | undefined;
    img:
      | {
          animated: boolean;
          aspectRatio: number;
          cameraMake: null;
          cameraModel: null;
          colorSpace:
            | "unknown"
            | "srgb"
            | "display_p3"
            | "adobe_rgb"
            | "prophoto_rgb"
            | "rec2020"
            | "rec709"
            | "cmyk"
            | "lab"
            | "xyz"
            | "gray";
          colorModel: $Enums.ColorModel | null;
          dominantColorHex: null;
          exifDateTimeOriginal: Date | null;
          format:
            | "apng"
            | "png"
            | "jpeg"
            | "gif"
            | "bmp"
            | "webp"
            | "avif"
            | "heic"
            | "svg"
            | "ico"
            | "tiff"
            | undefined;
          frames: number;
          gpsLat: null;
          gpsLon: null;
          hasAlpha: boolean;
          height: number;
          width: number;
          iccProfile: string | null;
          lensModel: null;
          orientation: number | null;
        }
      | undefined;
  } {
    return {
      type: specs.type,
      doc:
        specs.type === "DOCUMENT"
          ? {
              author: specs.author ?? undefined,
              encoding: specs.encoding ?? undefined,
              format: specs.format ?? "application/pdf",
              isEncrypted: specs.isEncrypted ?? undefined,
              isSearchable: specs.isSearchable ?? undefined,
              isLinearized: specs.isLinearized ?? undefined,
              keywords: specs.keywords ?? undefined,
              language: specs.language ?? undefined,
              lineCount: specs.lineCount ?? undefined,
              pageCount: specs.pageCount ?? undefined,
              pdfVersion: specs.pdfVersion ?? undefined,
              subject: specs.subject ?? undefined,
              textPreview: specs.textPreview ?? undefined,
              title: undefined,
              wordCount: specs.wordCount ?? undefined
            }
          : undefined,
      img:
        specs.type === "IMAGE"
          ? {
              animated: specs.animated,
              aspectRatio: specs.aspectRatio,
              cameraMake: null,
              cameraModel: null,
              colorModel:
                specs.colorModel === "grayscale-alpha"
                  ? "grayscale_alpha"
                  : specs.colorModel,
              colorSpace: specs.colorSpace ?? null,
              dominantColorHex: null,
              exifDateTimeOriginal: specs.exifDateTimeOriginal
                ? new Date(specs.exifDateTimeOriginal)
                : null,
              format: specs.format !== "unknown" ? specs.format : "jpeg",
              frames: specs.animated === true ? specs.frames : 1,
              gpsLat: null,
              gpsLon: null,
              hasAlpha: specs.hasAlpha ?? false,
              height: specs.height,
              width: specs.width,
              iccProfile: specs.iccProfile,
              lensModel: null,
              orientation: specs.orientation
            }
          : undefined
    };
  }

  public formatProvider(provider?: Provider) {
    switch (provider) {
      case "anthropic":
        return "Anthropic";
      case "gemini":
        return "Gemini";
      case "grok":
        return "Grok";
      case "meta":
        return "Meta";
      case "vercel":
        return "Vercel";
      case "mistral":
        return "Mistral";
      case "alibaba":
        return "Alibaba";
      case "cohere":
        return "Cohere";
      case "deepseek":
        return "DeepSeek";
      case "minimax":
        return "MiniMax";
      case "moonshotai":
        return "Moonshotai";
      case "sakana":
        return "Sakana";
      case "zai":
        return "Zai";
      case "openai":
      default:
        return "OpenAI";
    }
  }
  public safeErrMsg(err: unknown) {
    if (err instanceof Error) {
      return err.message;
    } else if (typeof err === "object" && err != null) {
      return JSON.stringify(err, Object.getOwnPropertyNames(err), 2);
    } else if (typeof err === "string") {
      return err;
    } else if (typeof err === "number") {
      return err.toPrecision(5);
    } else if (typeof err === "boolean") {
      return `${err}`;
    } else return String(err);
  }

  public handleLatLng(latlng?: string) {
    const [lat, lng] = latlng
      ? (latlng?.split(",")?.map(p => {
          return Number.parseFloat(p);
        }) as [number, number])
      : [47.7749, -122.4194];
    return [lat, lng] as const;
  }

  public providerToPrismaFormat<const T extends Provider>(provider: T) {
    return provider.toUpperCase() as Uppercase<T>;
  }
}
