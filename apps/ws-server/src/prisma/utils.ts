import { tmpdir } from "node:os";
import { resolve } from "node:path";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type {
  PrismaChatReqNestedConvoRTProps,
  ToCompatPropsExtendedProps
} from "@/prisma/types.ts";
import type { AiChatRequestType, BigIntToCompatProps } from "@/types/index.ts";
import type { Logger as PinoLogger } from "pino";
import { ModelService } from "@/models/index.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  AttachmentInclude,
  AttachmentWhereInput,
  ConversationInclude,
  MessageInclude
} from "@slipstream/db/node/generated/models";
import type {
  AttachmentSingleton,
  ConversationSingletonOneOff,
  ProviderRosters,
  VideoGenJobSingleton
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import { PrismaClient, PrismaDbService } from "@slipstream/db/factory";

export class PrismaUtilsService extends ModelService {
  protected readonly prismaClient: PrismaClient;
  protected logger: PinoLogger;
  public extractor: ExtractService;

  constructor(
    prisma: PrismaDbService,
    extractor: ExtractService,
    logger: LoggerService,
    videoGen: VideoGenValidation,
    roster: ProviderRosters,
    public isProd: boolean
  ) {
    super(videoGen, roster);
    this.logger = logger
      .getPinoInstance()
      .child({ node_version: process.version }, { msgPrefix: "[prisma] " });
    this.prismaClient = prisma.p(false);
    this.extractor = extractor;
  }

  private parseFilenameRegex = /^(?:[a-z0-9]+-){3}[a-f0-9]+\.[a-z0-9]+$/;
  private parseFileWithChunkRegex =
    /[a-z0-9]+-[a-z0-9]+-[a-z0-9]+-[a-f0-9]+\.[a-z0-9]+(#\d+)?/;

  public getEnv() {
    return this.isProd === true ? ("prod" as const) : ("dev" as const);
  }

  public vectorStoreDisplayName(userId: string) {
    const env = this.getEnv();
    return `${env}-${userId}`;
  }

  public defaultUserStoreName(userId: string) {
    const env = this.getEnv();
    return `${env}-${userId}`;
  }
  public async convoCount(convoId: string) {
    const counts = await this.prismaClient.conversation.findUnique({
      where: { id: convoId },
      select: { _count: { select: { messages: true } } }
    });
    return counts?._count.messages ?? 0;
  }

  protected toCompatPropsExtened<
    const T extends AiChatRequestType = AiChatRequestType
  >(
    _target: T,
    rt: BigIntToCompatProps<T>["rt"],
    assetInfo: ToCompatPropsExtendedProps
  ): BigIntToCompatProps<T>["rtExtended"] {
    return {
      ...rt,
      ...assetInfo
    } satisfies BigIntToCompatProps<T>["rtExtended"];
  }

  public handleChatReqNestedConvoRT({
    convo,
    requestType,
    apiKey,
    withAssetInfo = { assetCounts: 0, assets: undefined }
  }: PrismaChatReqNestedConvoRTProps) {
    const { messages, ...c } = convo;
    const s = messages.map(p => {
      const { attachments, videoGenJob, ...rest } = p;
      let vidGenJob: null | VideoGenJobSingleton<true>;

      if (videoGenJob) {
        const {
          costUsdTicks,
          sourceImage,
          sourceVideo,
          imageRefs,
          documentRefs,
          firstFrame,
          lastFrame,
          videoRefs,
          audioRefs,
          keyframes,
          ...rest
        } = videoGenJob;
        vidGenJob = {
          costUsdTicks: costUsdTicks ? Number(costUsdTicks) : null,
          ...rest,
          imageRefs: imageRefs ?? undefined,
          documentRefs: documentRefs ?? null,
          firstFrame: firstFrame ?? undefined,
          audioRefs: audioRefs ?? null,
          videoRefs: videoRefs ?? null,
          lastFrame: lastFrame ?? undefined,
          keyframes: keyframes ?? null,
          sourceImage: sourceImage ?? undefined,
          sourceVideo: sourceVideo ?? undefined
        };
      } else {
        vidGenJob = null;
      }
      const att = attachments.map(v => {
        return {
          ...v,
          compatSize: v.compatSize ? Number(v.compatSize) : null,
          size: v.size ? Number(v.size) : null,
          messageBlock: v.messageBlock ?? undefined,
          inlineImageGenOutput: v.inlineImageGenOutput ?? undefined
        };
      });

      return {
        ...rest,
        videoGenJob: vidGenJob,
        attachments: att
      };
    });

    const conversation = {
      ...c,
      messages: s,
      apiKey
    } satisfies ConversationSingletonOneOff<true>;

    const lastMsg = conversation.messages.at(-1);
    if (!lastMsg) throw new Error("no last message found");

    let jobId: string | undefined;
    if (requestType === "video_gen_request") {
      jobId = lastMsg.videoGenJob?.id;
    } else if (requestType === "audio_gen_request") {
      jobId = lastMsg.audioGenJob?.id;
    } else if (requestType === "image_gen_request") {
      jobId = lastMsg.imageGenJob?.id;
    } else {
      jobId = lastMsg.imageGenJob?.id;
    }

    const requestMessageId = lastMsg.id;

    return this.toCompatPropsExtened(requestType, conversation, {
      jobId,
      requestMessageId,
      ...withAssetInfo
    });
  }

  protected convoId(conversationId?: string | null) {
    return conversationId && conversationId !== "new-chat"
      ? conversationId
      : null;
  }

  private urlLogWorkup(
    att: AttachmentSingleton<true>,
    provider?: $Enums.Provider
  ) {
    if (provider) {
      return `no compat status provided in attachment record ${att.id} for provider ${provider.toLowerCase()} having cdnUrl ${att.cdnUrl}`;
    } else {
      return `no compat status provided in attachment record ${att.id} for user ${att.userId} having cdnUrl ${att.cdnUrl}`;
    }
  }
  private urlExtWorkup(
    attachment: AttachmentSingleton<true>,
    provider: $Enums.Provider = "ANTHROPIC"
  ) {
    const urlExtRecord = { url: "", ext: "", mime: "" };

    try {
      if (!attachment.compatStatus)
        throw new Error(this.urlLogWorkup(attachment, provider));
      if (
        attachment.compatStatus === "ACTIVE" &&
        attachment.compatExt &&
        attachment.compatCdnUrl &&
        attachment.compatMime
      ) {
        urlExtRecord.ext = attachment.compatExt;
        urlExtRecord.mime = attachment.compatMime;
        urlExtRecord.url = attachment.compatCdnUrl;
      }
      if (
        attachment.compatStatus === "ALIASED" &&
        attachment.ext &&
        attachment.mime &&
        attachment.cdnUrl
      ) {
        urlExtRecord.ext = attachment.ext;
        urlExtRecord.mime = attachment.mime;
        urlExtRecord.url = attachment.cdnUrl;
      }
    } catch (err) {
      throw new Error("error in urlExtWorkup".concat(this.safeErrMsg(err)));
    } finally {
      return urlExtRecord;
    }
  }

  private async userStoreToTmpWorkup({
    assetType,
    compatStatus,
    conversationId,
    messageId,
    id,
    userId,
    ...rest
  }: AttachmentSingleton<true>) {
    const displayName = this.toVectorStoreFilename({
      assetType,
      compatStatus,
      conversationId,
      messageId,
      id,
      userId,
      ...rest
    });
    const { ext, mime, url } = this.urlExtWorkup({
      ...rest,
      assetType,
      compatStatus,
      conversationId,
      messageId,
      id,
      userId
    });
    if (!url || !ext) {
      throw new Error(
        `unable to create userStore tmp workup for attachment ${id}: missing url/ext`
      );
    }

    const tmpBase =
      compatStatus === "ALIASED"
        ? this.urlParseNonCompat(url).timestamp
        : compatStatus === "ACTIVE"
          ? this.urlParseCompat(url).attachmentId
          : id;

    // Keep timestamp/attachment-derived prefixing for cache correlation, while
    // always including attachmentId for deterministic proactive indexing.
    const tmpPrefix = `${tmpBase}-tmp-${id}-${(compatStatus ?? "ALIASED").toLowerCase()}`;
    const tmpName = this.extractor.uniqueTmpName(tmpPrefix, ext);
    const urlObj = new URL(url);

    let usefulName: string;
    if (conversationId && messageId) {
      // will always be defined as message and convoId for incoming assets are database derived
      // and incoming user messages are persisted fully so AI SDKs always receive db-synced data
      usefulName = displayName;
    } else {
      usefulName = urlObj.pathname.replace(/\//gim, "-");
    }
    const safeFilename = usefulName;
    const absTmpPath = resolve(tmpdir(), tmpName);
    return {
      tmpFilenamePrefix: tmpPrefix,
      tmpUniquename: tmpName,
      absTmpPath,
      ext,
      remoteUrl: url,
      safeFilename,
      mime
    };
  }
  private async filesApiToTmpWorkup<const T extends $Enums.Provider>(
    provider: T,
    {
      assetType,
      compatStatus,
      conversationId,
      messageId,
      id,
      userId,
      ...rest
    }: AttachmentSingleton<true>
  ) {
    const displayName = this.toVectorStoreFilename({
      assetType,
      compatStatus,
      conversationId,
      messageId,
      id,
      userId,
      ...rest
    });
    const { ext, mime, url } = this.urlExtWorkup(
      {
        ...rest,
        assetType,
        compatStatus,
        conversationId,
        messageId,
        id,
        userId
      },
      provider
    );
    const tmpPrefix = `${provider.toLowerCase()}-tmp-${userId}-${id}-${(compatStatus ?? "ALIASED").toLowerCase()}`;
    const tmpName = this.extractor.uniqueTmpName(tmpPrefix, ext);
    const urlObj = new URL(url);

    let usefulName: string;
    if (conversationId && messageId) {
      // will always be defined as message and convoId for incoming assets are database derived
      // and incoming user messages are persisted fully so AI SDKs always receive db-synced data
      usefulName = provider === "GEMINI" ? `${id}.${ext}` : displayName;
    } else {
      usefulName = urlObj.pathname.replace(/\//gim, "-");
    }
    const safeFilename = usefulName;
    const absTmpPath = resolve(tmpdir(), tmpName);
    return {
      tmpFilenamePrefix: tmpPrefix,
      tmpUniquename: tmpName,
      absTmpPath,
      ext,
      remoteUrl: url,
      safeFilename,
      mime
    };
  }

  public async userStoreAssetToTmp(att: AttachmentSingleton<true>) {
    const workup = await this.userStoreToTmpWorkup(att);
    if (!workup)
      throw new Error(`user ${att.userId} workup for ${att.id} not defined`);
    const {
      absTmpPath,
      ext,
      tmpUniquename,
      tmpFilenamePrefix,
      safeFilename,
      remoteUrl,
      mime
    } = workup;
    await this.extractor.fetchRemoteWriteLocalLargeFiles(
      remoteUrl,
      absTmpPath,
      false
    );
    if (this.extractor.existsTmp(tmpUniquename)) {
      return {
        tmpUniquename,
        absTmpPath,
        ext,
        tmpFilenamePrefix,
        safeFilename,
        mime
      };
    } else {
      throw new Error(
        `no tmp file exists having filename ${tmpUniquename} at absolute path ${absTmpPath} exist for user ${att.userId}`
      );
    }
  }

  public async fetchRemoteToTmp<const T extends $Enums.Provider>(
    provider: T,
    att: AttachmentSingleton<true>
  ) {
    const workup = await this.filesApiToTmpWorkup(provider, att);
    if (!workup)
      throw new Error(
        `${provider.toLowerCase()} workup for ${att.id} not defined`
      );
    const {
      absTmpPath,
      ext,
      tmpUniquename,
      tmpFilenamePrefix,
      safeFilename,
      remoteUrl,
      mime
    } = workup;
    await this.extractor.fetchRemoteWriteLocalLargeFiles(
      remoteUrl,
      absTmpPath,
      false
    );
    if (this.extractor.existsTmp(tmpUniquename)) {
      return {
        tmpUniquename,
        absTmpPath,
        ext,
        tmpFilenamePrefix,
        safeFilename,
        mime
      };
    } else {
      throw new Error(
        `no tmp file exists having filename ${tmpUniquename} at absolute path ${absTmpPath} exist for provider ${provider.toLowerCase()}`
      );
    }
  }

  public cleanupTmpPostupload<const T extends $Enums.Provider>(
    provider: T,
    absTmpPath: string,
    tmpUniquename: string
  ) {
    try {
      if (this.extractor.exists(absTmpPath)) {
        this.extractor.rmFile(absTmpPath);
        this.logger.info(
          `cleaned up tmp file ${tmpUniquename} following ${provider.toLowerCase()} file upload.`
        );
      }
    } catch (err) {
      this.logger.warn(
        { err },
        `cleanup of tmp file ${tmpUniquename} having path ${absTmpPath} failed following ${provider.toLowerCase()} file upload.`
      );
    }
  }

  public urlExtWorkupEmbeddings(attachment: AttachmentSingleton<true>) {
    const urlExtRecord = { url: "", ext: "", mime: "", embeddedFilename: "" };
    try {
      if (!attachment.compatStatus)
        throw new Error(
          `no compat status provided in attachment record ${attachment.id}`
        );
      if (
        attachment.compatStatus === "ACTIVE" &&
        attachment.compatExt &&
        attachment.compatCdnUrl &&
        attachment.compatMime
      ) {
        urlExtRecord.ext = attachment.compatExt;
        urlExtRecord.mime = attachment.compatMime;
        urlExtRecord.url = attachment.compatCdnUrl;
        urlExtRecord.embeddedFilename = this.toVectorStoreFilename(attachment);
      }
      if (
        attachment.compatStatus === "ALIASED" &&
        attachment.ext &&
        attachment.mime &&
        attachment.cdnUrl
      ) {
        urlExtRecord.ext = attachment.ext;
        urlExtRecord.mime = attachment.mime;
        urlExtRecord.url = attachment.cdnUrl;
        urlExtRecord.embeddedFilename = this.toVectorStoreFilename(attachment);
      }
    } catch (err) {
      throw new Error("error in urlExtWorkup ".concat(this.safeErrMsg(err)));
    } finally {
      return urlExtRecord;
    }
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

  public urlParseCompat(url: string) {
    const urlObj = new URL(url);
    const path = urlObj.pathname;
    const [toppath, basepaths] = [
      path.slice(path.lastIndexOf("/") + 1),
      path.slice(1, path.lastIndexOf("/"))
    ];
    const [attachmentId, ext] = [
      toppath.slice(4, toppath.lastIndexOf(".")),
      toppath.slice(toppath.lastIndexOf(".") + 1)
    ];
    const [origin, converted] = [
      basepaths.slice(0, basepaths.lastIndexOf("/")).toUpperCase(),
      basepaths.slice(basepaths.lastIndexOf("/") + 1)
    ];
    return {
      compatStatus: "ACTIVE",
      attachmentId,
      ext,
      // always "converted"
      converted,
      origin
    } as const;
  }
  public urlParseNonCompat(url: string) {
    const urlObj = new URL(url);
    const path = urlObj.pathname;
    const [toppath, basepaths] = [
      path.slice(path.lastIndexOf("/") + 1),
      path.slice(1, path.lastIndexOf("/"))
    ];
    const [origin, userId] = [
      basepaths
        .slice(0, basepaths.lastIndexOf("/"))
        .toUpperCase() as $Enums.AssetOrigin,
      basepaths.slice(basepaths.lastIndexOf("/") + 1)
    ];
    const [timestamp, filename, ext] = [
      toppath.slice(0, 13),
      toppath.slice(14, toppath.lastIndexOf(".")),
      toppath.slice(toppath.lastIndexOf(".") + 1)
    ];
    return {
      compatStatus: "ALIASED",
      origin,
      userId,
      timestamp,
      filename,
      ext
    } as const;
  }

  public toVectorStoreFilename(att: AttachmentSingleton<true>) {
    if (!att.cdnUrl)
      throw new Error("attachment should not exist if cdnUrl is null.");
    let url: string;
    if (att.compatStatus === "ACTIVE" && att.compatCdnUrl) {
      url = att.compatCdnUrl;
    } else {
      url = att.cdnUrl;
    }
    const [filename, ext] = this.filenameToHexExtTuple(url, att.compatStatus);
    if (att.conversationId && att.messageId) {
      return `${att.conversationId}-${att.messageId}-${att.id}-${filename}.${ext}`;
    } else {
      throw new Error(`no conversationId or messageId set for ${att.id}`);
    }
  }

  public toVectorStoreDocChunkProvenanceId(a: string, chunk: number): string;
  public toVectorStoreDocChunkProvenanceId(
    a: AttachmentSingleton<true>,
    chunk: number
  ): string;
  public toVectorStoreDocChunkProvenanceId(
    a: AttachmentSingleton<true> | string,
    chunk: number
  ) {
    if (typeof a === "string") {
      if (!this.canParseDocname(a)) {
        throw new Error(
          this.safeErrMsg(
            `error in toVectorStoreDocChunkProvenanceId -- invalid provenance id ${a} provided`
          )
        );
      } else {
        return `${a}#${chunk}`;
      }
    }
    const provenanceId = this.toVectorStoreFilename(a);
    return `${provenanceId}#${chunk}`;
  }
  public canParseDocname(filename: string) {
    return this.parseFilenameRegex.test(filename);
  }
  public parseDocname(filename: string) {
    if (!this.canParseDocname(filename)) {
      throw new Error(
        "always guard parseDocname with its canParseDocname helper!"
      );
    }
    const [conversationId, messageId, attachmentId, fileNameExt] =
      filename.split("-") as [string, string, string, string];

    const [fileNameHex, extension] = [
      fileNameExt.slice(0, fileNameExt.lastIndexOf(".")),
      fileNameExt.slice(fileNameExt.lastIndexOf(".") + 1)
    ];

    const fileName = Buffer.from(fileNameHex, "hex").toString("utf-8");

    return {
      conversationId,
      messageId,
      attachmentId,
      fileName,
      extension
    };
  }

  public canParseVectorStoreChunkProvenanceId(doc: string) {
    return this.parseFileWithChunkRegex.test(doc);
  }
  public parseVectorStoreChunkProvenanceId(doc: string) {
    if (!this.canParseVectorStoreChunkProvenanceId(doc)) {
      throw new Error(
        "always guard parseVectorStoreChunkProvenanceId with its canParseVectorStoreChunkProvenanceId helper!"
      );
    }
    const [conversationId, messageId, attachmentId, fileNameExt] = doc.split(
      "-"
    ) as [string, string, string, string];

    const [fileNameHex, extension, chunkNum] = [
      fileNameExt.slice(0, fileNameExt.lastIndexOf(".")),
      fileNameExt.slice(
        fileNameExt.lastIndexOf(".") + 1,
        fileNameExt.lastIndexOf("#")
      ),
      Number.parseInt(fileNameExt.slice(fileNameExt.lastIndexOf("#") + 1))
    ];
    const filename = Buffer.from(fileNameHex, "hex").toString("utf-8");
    return {
      conversationId,
      messageId,
      attachmentId,
      filename,
      extension,
      chunkNum
    };
  }

  public get attachmentInclude() {
    return {
      image: true,
      audioGenOutput: true,
      document: true,
      imageRefs: true,
      audioRefs: true,
      originalAudio: true,
      originalDocument: true,
      originalImage: true,
      originalVideo: true,
      audio: true,
      imageGenOutput: true,
      inlineImageGenOutput: true,
      messageBlock: true,
      video: true,
      videoGenOutput: { include: { poster: true } }
    } as const satisfies AttachmentInclude;
  }
  public get messageInclude() {
    return {
      imageGenJob: true,
      videoGenJob: {
        include: {
          audioRefs: true,
          videoRefs: true,
          imageRefs: true,
          documentRefs: true,
          keyframes: true,
          lastFrame: true,
          firstFrame: true,
          sourceImage: true,
          sourceVideo: true
        }
      },
      audioGenJob: true,
      messageBlocks: { orderBy: { ordinal: "asc" } },
      attachments: {
        where: this.attWhere,
        orderBy: { createdAt: "asc" },
        include: { ...this.attachmentInclude }
      }
    } as const satisfies MessageInclude;
  }

  public get messageIncludeVideoGen() {
    return {
      videoGenJob: {
        include: {
          audioRefs: true,
          videoRefs: true,
          imageRefs: true,
          documentRefs: true,
          keyframes: true,
          lastFrame: true,
          firstFrame: true,
          sourceImage: true,
          sourceVideo: true
        }
      },
      messageBlocks: { orderBy: { ordinal: "asc" } },
      attachments: {
        where: this.attWhere,
        orderBy: { createdAt: "asc" },
        include: { ...this.attachmentInclude }
      }
    } as const satisfies MessageInclude;
  }

  public get messageIncludeImgGen() {
    return {
      imageGenJob: {
        include: { imageRefs: true, videoRefs: true, documentRefs: true }
      },
      messageBlocks: { orderBy: { ordinal: "asc" } },
      attachments: {
        where: this.attWhere,
        orderBy: { createdAt: "asc" },
        include: { ...this.attachmentInclude }
      }
    } as const satisfies MessageInclude;
  }

  public get messageIncludeAudioGen() {
    return {
      audioGenJob: {
        include: { imageRefs: true, documentRefs: true }
      },
      messageBlocks: { orderBy: { ordinal: "asc" } },
      attachments: {
        where: this.attWhere,
        orderBy: { createdAt: "asc" },
        include: { ...this.attachmentInclude }
      }
    } as const satisfies MessageInclude;
  }

  public get convoIncludeVideoGen(){
     return {
      conversationSettings: true,
      messages: {
        orderBy: { ordinal: "asc" },
        include: {
          ...this.messageIncludeVideoGen
        }
      }
    } as const satisfies ConversationInclude;
  }

  public get convoIncludeAudioGen(){
     return {
      conversationSettings: true,
      messages: {
        orderBy: { ordinal: "asc" },
        include: {
          ...this.messageIncludeAudioGen
        }
      }
    } as const satisfies ConversationInclude;
  }

  public get convoIncludeImageGen(){
     return {
      conversationSettings: true,
      messages: {
        orderBy: { ordinal: "asc" },
        include: {
          ...this.messageIncludeImgGen
        }
      }
    } as const satisfies ConversationInclude;
  }

  public get convoInclude() {
    return {
      conversationSettings: true,
      messages: {
        orderBy: { ordinal: "asc" },
        include: {
          ...this.messageInclude
        }
      }
    } as const satisfies ConversationInclude;
  }
  public get attWhere() {
    return {
      OR: [
        { origin: { not: "GENERATED" } },
        {
          AND: [{ origin: "GENERATED" }, { audioGenOutput: { kind: "FINAL" } }]
        },
        {
          AND: [{ origin: "GENERATED" }, { imageGenOutput: { kind: "FINAL" } }]
        },
        {
          AND: [
            { origin: "GENERATED" },
            { inlineImageGenOutput: { kind: "FINAL" } }
          ]
        },
        {
          AND: [{ origin: "GENERATED" }, { videoGenOutput: { kind: "FINAL" } }]
        }
      ]
    } as const satisfies AttachmentWhereInput;
  }
  public get attachmentFilter() {
    return {
      status: { not: "FAILED" },
      OR: [
        { origin: { not: "GENERATED" } },
        {
          AND: [{ origin: "GENERATED" }, { imageGenOutput: { kind: "FINAL" } }]
        },
        {
          AND: [
            { origin: "GENERATED" },
            { inlineImageGenOutput: { kind: "FINAL" } }
          ]
        },
        {
          AND: [{ origin: "GENERATED" }, { audioGenOutput: { kind: "FINAL" } }]
        },
        {
          AND: [{ origin: "GENERATED" }, { videoGenOutput: { kind: "FINAL" } }]
        }
      ]
    } as const satisfies AttachmentWhereInput;
  }

  protected async handleAiChatReqCreateConAttachments({
    userId,
    batchId
  }: {
    userId: string;
    batchId: string;
  }) {
    return await this.prismaClient.$transaction(async pr => {
      const attachments = await pr.attachment.findMany({
        where: { batchId, userId },
        orderBy: [{ createdAt: "desc" }],
        include: { ...this.attachmentInclude }
      });
      const connectById = attachments.map(({ id }) => ({ id }));
      const extended = attachments.map(t => {
        const {
          compatStatus,
          cdnUrl,
          ext,
          mime,
          assetType,
          compatCdnUrl,
          compatMime,
          compatExt
        } = t;
        return {
          type: assetType === "UNKNOWN" ? ("DOCUMENT" as const) : assetType,
          compatStatus: compatStatus ?? "ALIASED",
          url:
            compatStatus === "ACTIVE" ? (compatCdnUrl ?? "") : (cdnUrl ?? ""),
          mime: compatStatus === "ACTIVE" ? (compatMime ?? "") : (mime ?? ""),
          ext: compatStatus === "ACTIVE" ? (compatExt ?? "") : (ext ?? "")
        };
      });

      const withAssetInfo = {
        assetCounts: extended.length,
        assets: extended
      };
      return { withAssetInfo, connectById };
    });
  }

  private async handleAiChatReqUpdateConAttachments({
    batchId,
    conversationId,
    userId
  }: {
    userId: string;
    batchId: string;
    conversationId: string;
  }) {
    const attachments = await this.prismaClient.attachment.findMany({
      where: { batchId, userId, conversationId, messageId: null },
      orderBy: [{ createdAt: "desc" }],
      include: { ...this.attachmentInclude }
    });
    const extended = attachments.map(t => {
      const {
        compatStatus,
        cdnUrl,
        ext,
        mime,
        assetType,
        compatCdnUrl,
        compatMime,
        compatExt
      } = t;
      return {
        type: assetType === "UNKNOWN" ? ("DOCUMENT" as const) : assetType,
        compatStatus: compatStatus ?? "ALIASED",
        url: compatStatus === "ACTIVE" ? (compatCdnUrl ?? "") : (cdnUrl ?? ""),
        mime: compatStatus === "ACTIVE" ? (compatMime ?? "") : (mime ?? ""),
        ext: compatStatus === "ACTIVE" ? (compatExt ?? "") : (ext ?? "")
      };
    });

    const withAssetInfo = {
      assetCounts: extended.length,
      assets: extended
    };
    const connectById = attachments.map(({ id }) => ({ id }));
    return { withAssetInfo, connectById };
  }

  protected async handleUpdateConnectWithAttachments(
    batchId: string,
    conversationId: string,
    userId: string
  ) {
    const [{ connectById, withAssetInfo }, ordinal] = await Promise.all([
      this.handleAiChatReqUpdateConAttachments({
        batchId,
        conversationId,
        userId
      }),
      this.convoCount(conversationId)
    ]);
    return {
      connectById,
      withAssetInfo,
      ordinal
    };
  }

  protected isNewChat(id: string) {
    return id === "new-chat";
  }

  protected isImgGenCapable(provider: Lowercase<$Enums.Provider>) {
    return (
      provider === "gemini" ||
      provider === "grok" ||
      provider === "openai" ||
      provider === "meta"
    );
  }

  protected isAudioGenCapable(provider: Lowercase<$Enums.Provider>) {
    return provider === "gemini";
  }

  protected isVideoGenCapable(provider: Lowercase<$Enums.Provider>) {
    return provider === "gemini" || provider === "grok";
  }
}
