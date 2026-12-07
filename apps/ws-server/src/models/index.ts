import type { FromDraftIdRT } from "@/prisma/types.ts";
import type { InferTopLevelMime } from "@/types/index.ts";
import type { ExpandedDocSpecs, ExpandedImgSpecs } from "@d0paminedriven/fs";
import { ModelToolDefsService } from "@/models/tool-defs.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  AttachmentBlockSingleton,
  AttachmentSingleton,
  GetModelUtilRT,
  Provider,
  ProviderRosters,
  Repeater,
  Rm
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import { providerModelChatApi } from "@slipstream/types";

export class ModelService extends ModelToolDefsService {
  constructor(
    videoGen: VideoGenValidation,
    public roster: ProviderRosters
  ) {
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

  /**
   * all cdnUrls have a final path prefixed with a timestamp (ms), eg:
   *
   * `https://assets.aicoalesce.com/upload/nrr6h4r4480f6kviycyo1zhf/1758334065329-IMG_6695.png`
   *
   *  -> `pathname.slice(14)` simply excises the predictably prefixed `1758334065329-` from the filename
   *
   * that said, converted (comapt) attachments lack the timestamp and have the following shape instead:
   *
   * `https://assets.aicoalesce.com/upload/converted/att_wtywhioyfurelljpivpbgdk3.pdf`
   *
   * so we don't slice when `compatStatus === "ACTIVE"`, we just take the top-level pathname as is
   */
  public filenameToHexExtTuple(
    url: string,
    compatStatus: $Enums.CompatStatus | null,
    encoded = true
  ) {
    const urlObj = new URL(url);

    const path = urlObj.pathname;

    const pathname = path.slice(path.lastIndexOf("/") + 1);

    const filename = compatStatus === "ACTIVE" ? pathname : pathname.slice(14);

    const dbFile = filename ?? `file.pdf`;

    const [withoutExt, ext] = [
      dbFile.slice(0, dbFile.lastIndexOf(".")),
      dbFile.slice(dbFile.lastIndexOf(".") + 1)
    ];

    const name = encoded
      ? Buffer.from(withoutExt, "utf-8").toString("hex")
      : withoutExt;
    return [name, ext] as const;
  }

  public attBlockBigIntHandler(att: AttachmentSingleton<true | false>) {
        let t: Repeater<AttachmentBlockSingleton<true>, 1, 2, true> | undefined =
      undefined;
    if (!att.attBlocks)
      throw new Error("attachment should always have at least one block");
    let original: AttachmentBlockSingleton<true> | null = null;
    let compat: AttachmentBlockSingleton<true> | null = null;
    for (const block of att.attBlocks) {
      if (att.compatStatus==="ACTIVE") {
        if (block.kind ==="COMPAT") {
          const {size, ...rest} = block;
          const cleanBlock = {...rest, size: size ? Number(size) : null } satisfies AttachmentBlockSingleton<true>;
          compat = cleanBlock;
        }if (block.kind==="ORIGINAL") {
          const {size, ...rest} = block;
          const cleanBlock = {...rest, size: size ? Number(size) : null } satisfies AttachmentBlockSingleton<true>;
          original = cleanBlock;
        }
      } else {
                 const {size, ...rest} = block;
          const cleanBlock = {...rest, size: size ? Number(size) : null } satisfies AttachmentBlockSingleton<true>;
          original = cleanBlock;
      }
    }
    if (att.compatStatus==="ACTIVE" && original && compat) {
      t=[original, compat] as const;
    } else if (original) {
      t=[original] as const;
    }
    if (!t) throw new Error("attachment blocks should always be defined.");
    return t;
  }

  public attBlockHandler(att: AttachmentSingleton<true> | Rm<AttachmentSingleton<true>, "id" | "createdAt" | "updatedAt">) {
    let t: Repeater<AttachmentBlockSingleton<true>, 1, 2, true> | undefined =
      undefined;
    if (!att.attBlocks)
      throw new Error("attachment should always have at least one block");
    let original: AttachmentBlockSingleton<true> | null = null;
    let compat: AttachmentBlockSingleton<true> | null = null;
    for (const block of att.attBlocks) {
      if (att.compatStatus === "ACTIVE") {
        if (block.kind === "COMPAT") {
          compat = block;
        }
        if (block.kind === "ORIGINAL") {
          original = block;
        }
      } else {
        original = block;
      }
    }
    if (att.compatStatus === "ACTIVE" && original && compat) {
      t = [original, compat] as const;
    } else if (original) {
      t = [original] as const;
    }
    if (!t) throw new Error("attachment blocks should always be defined.");
    return t;
  }

  public attBlockSurfaced(att:Repeater<AttachmentBlockSingleton<true>, 1, 2, true> ) {
    if (att.length ===2) {
      return att[1];
    } else {
      return att[0]
    }
  }

  public attBlockConvoHistory(att: AttachmentSingleton<true>) {
    const blocks = this.attBlockHandler(att);
    let cdnUrl: string;
    let mime: string | null;
    let ext: string;
    let name: string;
    let size: number;
    if (blocks.length === 2) {
      cdnUrl = blocks[1].cdnUrl;
      mime = blocks[1].mime;
      ext = blocks[1].ext ?? cdnUrl.slice(cdnUrl.lastIndexOf(".") + 1);
      size = blocks[1].size ??0;
      const og = blocks[0].filename ?? "attachment";
      const stem =
        og.lastIndexOf(".") === -1 ? og : og.slice(0, og.lastIndexOf("."));
      name = `${stem}.${ext}`;
    } else {
      cdnUrl = blocks[0].cdnUrl;
      mime = blocks[0].mime;
      ext = blocks[0].ext ?? cdnUrl.slice(cdnUrl.lastIndexOf(".") + 1);
      size = blocks[0].size ?? 0;
      name =
        blocks[0].filename ??
        this.filenameToHexExtTuple(cdnUrl, att.compatStatus, false)[0].concat(
          ext
        );
    }

    const { assetType } = att;

    return { cdnUrl, assetType, name, mime, ext, size };
  }

  /**
   * gemini binds more than a url: its audio content takes the track's channel
   * count and sample rate, which live on the served block's Audio row
   */
  public attBlockGeminiHistory(att: AttachmentSingleton<true>) {
    const blocks = this.attBlockHandler(att);
    const { audio } = blocks.length === 2 ? blocks[1] : blocks[0];

    return {
      ...this.attBlockConvoHistory(att),
      channels: audio?.channels ?? undefined,
      sampleRate: audio?.sampleRate ?? undefined
    };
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
    return this.roster.filterForOpenAIImgFacilitatingModel(s);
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
    return this.roster.filterForOpenAIImgModel(m);
  }

  public isOpenAICodexModel(m: string) {
    return m === "gpt-5.3-codex";
  }

  public isOpenAIModel(m: string) {
    return this.roster.filterForOpenAI(m);
  }

  /**
   * 🍌 Nano Bananas Fam 🍌
   */
  public isGeminiImgModel(m: string) {
    return this.roster.filterForGeminiImgModels(m)
  }

  public isGeminiVideoModel(m: string) {
  return this.roster.filterForGeminiVideoGenModels(m)
  }

  public isGeminiDeepResearchModel(m: string) {
    return (
      m === "deep-research-max-preview-04-2026" ||
      m === "deep-research-preview-04-2026"
    );
  }

  public isGeminiLyriaModel(m: string) {
    return this.roster.filterForGeminiAudioGenModels(m);
  }

  public isGemini4Model(m: string) {
    return this.roster.filterForGeminiGen4Models(m);
  }
  public isGeminiModel(m: string) {
    return this.roster.filterForGemini(m);
  }

  public isGrokImgModel(m: string) {
    return this.roster.filterForGrokImgModel(m)
  }

  public isGrokVideoModel(m: string) {
    return this.roster.filterForGrokVideoGenModel(m);
  }

  public isGrokMultiAgentModel(m: string) {
    return m === "grok-4.20-multi-agent-0309";
  }
  public isGrokBuild(m: string) {
    return m === "grok-build-0.1";
  }

  public isGrokImgFacilitatingModel(m: string) {
    return this.roster.filterForGrokImgGenFacilitatingModel(m);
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
    return this.roster.filterForGrok(m);
  }
  public isAnthropicAdaptiveModel(mod: string) {
    return (
      mod === "claude-fable-5-2" ||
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
      m === "claude-opus-4-5-20251101" || m === "claude-haiku-4-5-20251001"
    );
  }
  public isAnthropicModel(m: string) {
    return this.roster.filterForAnthropic(m);
  }

  public isMetaImgModel(m: string) {
    return this.roster.filterForMetaImgGenModel(m);
  }

  public isMetaModel(m: string) {
    return this.roster.filterForMeta(m);
  }

  public isV0Model(m: string) {
    return this.roster.filterForVercel(m);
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
    return this.roster.filterForMistral(m);
  }

  public isCohereReasoningModel(m: string) {
    return (
      m === "command-a-plus-05-2026" || m === "command-a-reasoning-08-2025"
    );
  }

  public isCohereModel(m: string) {
    return this.roster.filterForCohere(m);
  }

  public isKimiModel(m: string) {
    return this.roster.filterForMoonshotAI(m);
  }

  public isDeepSeekModel(m: string) {
    return this.roster.filterForDeepseek(m);
  }

  public isZaiModel(m: string) {
    return this.roster.filterForZai(m);
  }

  public isQwenModel(m: string) {
    return this.roster.filterForAlibaba(m);
  }

  public isMinimaxModel(m: string) {
    return this.roster.filterForMinimax(m);
  }

  public isSakanaModel(m: string) {
    return this.roster.filterForSakana(m);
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
    const xTarget = target as Provider;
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
    if (!latlng) return [47.7749, -122.4194] as const;
    return [
      Number.parseFloat(latlng.slice(0, latlng.lastIndexOf(","))),
      Number.parseFloat(latlng.slice(latlng.lastIndexOf(",") + 1))
    ] as const;
  }

  public providerToPrismaFormat<const T extends Provider>(provider: T) {
    return provider.toUpperCase() as Uppercase<T>;
  }

    public filterForDocumentPaperSize(s: string) {
    return (
      s === "A0" ||
      s === "A1" ||
      s === "A10" ||
      s === "A2" ||
      s === "A3" ||
      s === "A4" ||
      s === "A5" ||
      s === "A6" ||
      s === "A7" ||
      s === "A8" ||
      s === "A9" ||
      s === "B0" ||
      s === "B1" ||
      s === "B10" ||
      s === "B2" ||
      s === "B3" ||
      s === "B4" ||
      s === "B5" ||
      s === "B6" ||
      s === "B7" ||
      s === "B8" ||
      s === "B9" ||
      s === "EXECUTIVE" ||
      s === "LEGAL" ||
      s === "LETTER" ||
      s === "STATEMENT" ||
      s === "TABLOID" ||
      s === "UNKNOWN"
    );
  }
}
