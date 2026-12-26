import { tmpdir } from "node:os";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type {
  PrismaChatReqNestedConvoRTProps,
  ToCompatPropsExtendedProps
} from "@/prisma/types.ts";
import type { AiChatRequestType, BigIntToCompatProps } from "@/types/index.ts";
import type { Logger as PinoLogger } from "pino";
import { ModelService } from "@/models/index.ts";
import type { PrismaClient, PrismaDbService } from "@slipstream/db/factory";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  AttachmentBlockInclude,
  AttachmentInclude,
  AttachmentSelect,
  AttachmentWhereInput,
  ConversationInclude,
  MessageInclude
} from "@slipstream/db/node/generated/models";
import type {
  AttachmentBlockSingleton,
  AttachmentSingleton,
  ConversationSingletonOneOff,
  VideoGenJobSingleton
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";

export class PrismaUtilsService extends ModelService {
  protected readonly prismaClient: PrismaClient;
  protected logger: PinoLogger;
  public extractor: ExtractService;

  constructor(
    prisma: PrismaDbService,
    extractor: ExtractService,
    logger: LoggerService,
    videoGen: VideoGenValidation,
    public isProd: boolean
  ) {
    super(videoGen);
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
          attBlocks: v.attBlocks.map(t => {
            const { document, image, audio, video, ...rest } = t;
            return {
              ...rest,
              size: rest.size ? Number(rest.size) : null,
              document: document ?? undefined,
              image: image ?? undefined,
              audio: audio
                ? { ...audio, poster: audio?.poster ?? undefined }
                : undefined,
              video: video
                ? { ...video, poster: video?.poster ?? undefined }
                : undefined
            };
          }),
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
      return `no compat status provided in attachment record ${att.id} for provider ${provider.toLowerCase()}`;
    } else {
      return `no compat status provided in attachment record ${att.id} for user ${att.userId}`;
    }
  }
  private urlExtWorkup(
    attachment: AttachmentSingleton<true>,
    provider: $Enums.Provider = "ANTHROPIC"
  ) {
    if (!attachment.compatStatus)
      throw new Error(this.urlLogWorkup(attachment, provider));
    const { ext, mime, cdnUrl } = this.attBlockConvoHistory(attachment);
    return { url: cdnUrl, ext, mime: mime ?? "" };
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
    const absTmpPath = this.extractor.absPath([(tmpdir(), tmpName)]);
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
    const absTmpPath = this.extractor.absPath([(tmpdir(), tmpName)]);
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
    const { cdnUrl, ext, mime } = this.attBlockConvoHistory(attachment);
    return {
      url: cdnUrl,
      ext,
      mime: mime ?? "",
      embeddedFilename: this.toVectorStoreFilename(attachment)
    };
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
    const { cdnUrl: url } = this.attBlockConvoHistory(att);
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

  public get attBlockInclude() {
    return {
      image: true,
      video: { include: { poster: true } },
      document: true,
      audio: { include: { poster: true } }
    } as const satisfies AttachmentBlockInclude;
  }

  public get attachmentInclude() {
    return {
      audioGenOutput: true,
      imageRefs: true,
      attBlocks: { include: { ...this.attBlockInclude } },
      audioRefs: true,
      imageGenOutput: true,
      inlineImageGenOutput: true,
      messageBlock: true,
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

  public get attachmentSelectForRemoval() {
    return {
      id: true,
      userId: true,
      messageId: true,
      conversationId: true,
      batchId: true,
      draftId: true,
      ordinal: true,
      status: true,
      compatStatus: true,
      origin: true,
      attBlocks: {
        select: {
          id: true,
          kind: true,
          bucket: true,
          key: true,
          versionId: true,
          cdnUrl: true
        }
      }
    } as const satisfies AttachmentSelect;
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

  public get convoIncludeVideoGen() {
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

  public get convoIncludeAudioGen() {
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

  public get convoIncludeImageGen() {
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

  // public get chessMatchInclude() {
  //   return {
  //     analyses: { include: { engineConfig: true, hintTurns: true } },
  //     conversation: { include: this.convoInclude },
  //     turns: { include: { hintAnalysis: { include: { hintTurns: true } } } },
  //     players: {
  //       include: {
  //         engineConfig: { include: { analyses: true, searches: true } },
  //         turns: {
  //           include: {
  //             attempts: { include: { blocks: { include: { attempt: true } } } }
  //           }
  //         }
  //       }
  //     }
  //   } as const satisfies ChessMatchInclude;
  // }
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
        const attBlocks = t.attBlocks.map(tt => {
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
        const feed = {
          ...t,
          attBlocks,
          inlineImageGenOutput: t.inlineImageGenOutput ?? undefined,
          messageBlock: t.messageBlock ?? undefined
        } satisfies AttachmentSingleton<true>;
        const {
          cdnUrl: url,
          ext,
          mime,
          assetType
        } = this.attBlockConvoHistory(feed);
        return {
          type: assetType === "UNKNOWN" ? ("DOCUMENT" as const) : assetType,
          compatStatus: feed.compatStatus ?? "ALIASED",
          url,
          ext,
          mime: mime ?? ""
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
      const attBlocks = t.attBlocks.map(tt => {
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
      const feed = {
        ...t,
        attBlocks,
        inlineImageGenOutput: t.inlineImageGenOutput ?? undefined,
        messageBlock: t.messageBlock ?? undefined
      } satisfies AttachmentSingleton<true>;
      const {
        cdnUrl: url,
        ext,
        mime,
        assetType
      } = this.attBlockConvoHistory(feed);
      return {
        type: assetType === "UNKNOWN" ? ("DOCUMENT" as const) : assetType,
        compatStatus: feed.compatStatus ?? "ALIASED",
        url,
        ext,
        mime: mime ?? ""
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

  protected isImgGenCapable(provider: string) {
    return this.filterForImgGenProviders(provider);
  }

  protected isAudioGenCapable(provider: string) {
    return this.filterForAudioGenProviders(provider);
  }

  protected isVideoGenCapable(provider: string) {
    return this.filterForVideoGenProviders(provider);
  }
}
