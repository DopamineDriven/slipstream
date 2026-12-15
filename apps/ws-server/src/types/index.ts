import type { ImageFacts } from "@d0paminedriven/mimedown";
import type { VideoAnalysis } from "@d0paminedriven/videodown";
import type { WebSocket } from "ws";
import type { $Enums, Attachment } from "@slipstream/db/node/generated/client";
import type {
  ImageGenJobUncheckedCreateWithoutRequestMessageInput,
  VideoGenJobUncheckedCreateWithoutRequestMessageInput
} from "@slipstream/db/node/generated/models";
import type {
  AIChatRequestImgGenFields,
  AIChatRequestVideoGenFields,
  AllModelsUnion,
  AudioSingleton,
  ClientContextWorkupProps,
  ConversationSingletonOneOff as ConversationSingleton,
  CTR,
  DocumentSingleton,
  EventTypeMap,
  ImageSingleton,
  LocalToolCapabilities,
  MessageSingleton,
  Provider,
  Rm,
  RTC,
  S3StorageClass,
  VideoSingleton
} from "@slipstream/types";

export type Include<T, U extends T> = Exclude<T, Exclude<T, U>>;
export type InlinePostImageUploadProps = {
  specs: ImageFacts;
  s3RTHelper: S3FinalizePayload;
  userId: string;
  filename: string;
  format: string;
  mime: string;
  cdnUrl: string;
  generatingModel: string;
  facilitatingModel: string;
  provider: $Enums.Provider;
  conversationId: string;
  seriesOrdinal: number;
  seriesId: string;
  revisedPrompt: string;
  kind: $Enums.ImageGenOutputKind;
  uploadDuration: number;
  s3LastModified: Date;
  size: number;
};

export type VideoPostUploadProps = {
  analysis: VideoAnalysis;
  s3RTHelper: S3FinalizePayload;
  userId: string;
  conversationId: string;
  jobId: string;
  seriesId: string;
  requestMessageId: string;
  generationGroupId: string;
  filename: string;
  ext: string;
  mime: string;
  size: number;
  content: string | null;
  generatingModel: string;
  facilitatingModel: string;
  provider: $Enums.Provider;
  poster: { cdnUrl: string; width: number; height: number };
  uploadDuration: number;
};

export type PosterPostUploadProps = {
  specs: ImageFacts;
  s3RTHelper: S3FinalizePayload;
  conversationId: string;
  userId: string;
  jobId: string;
  seriesId: string;
  requestMessageId: string;
  generationGroupId: string;
  filename: string;
  mime: string;
  size: number;
  source: $Enums.PosterSource;
  timestampMs: number | null;
  generatingModel: string | null;
  generatingProvider: $Enums.Provider | null;
  facilitatingModel: string | null;
  uploadDuration: number;
};

export type S3FinalizePayload = {
  bucket: string;
  key: string;
  versionId: string;
  contentDisposition: string | undefined;
  cacheControl: string | undefined;
  extension?: string;
  expires: Date;
  cdnUrl:
    | `https://assets.aicoalesce.com/${string}`
    | `https://assets-dev.aicoalesce.com/${string}`;
  publicUrl: string;
  presignedUrl: string;
  presignedUrlExpiresAt: number;
  storageClass: S3StorageClass | undefined;
  s3ObjectId: `s3://${string}/${string}#${string}`;
  etag: string | undefined;
  size: number | undefined;
  contentType: string | undefined;
  lastModified: string | undefined;
  checksum:
    | {
        readonly algo: "SHA256";
        readonly value: string;
      }
    | {
        readonly algo: "CRC32C";
        readonly value: string;
      }
    | {
        readonly algo: "CRC32";
        readonly value: string;
      }
    | {
        readonly algo: "SHA1";
        readonly value: string;
      }
    | {
        readonly algo: "CRC64NVME";
        readonly value: string;
      }
    | undefined;
};

export type HandleAiChatRequestRT = ConversationSingleton<true> & {
  apiKey?: string | null;
  requestMessageId?: string;
  jobId?: string;
  assetCounts: number;
  assets?: {
    type: $Enums.AssetType;
    compatStatus: $Enums.CompatStatus;
    url: string;
    mime: string;
    ext: string;
  }[];
};

export type MessageDataWithAudioGenProps = {
  content: string;
  provider: $Enums.Provider;
  senderType: "USER";
  model?: AllModelsUnion;
  userId: string;
  userKeyId: string | null;
  audioGenJob: {
    create: {
      provider: $Enums.Provider;
      model: string;
      userId: string;
      keyFingerprint?: string | null;
      prompt: string;
      systemPrompt?: string | null;
      stage?: $Enums.AudioGenStage;
      progress?: number;
      etaSeconds?: number | null;
      durationMs?: number | null;
      usage?: number | null;
      error?: string | null;
      createdAt?: Date | string;
      updatedAt?: Date | string;
    };
  };
};
export type MessageDataWithVideoGenProps = {
  content: string;
  provider: $Enums.Provider;
  senderType: "USER";
  messageType: "VIDEO_GEN";
  model?: AllModelsUnion;
  userId: string;
  userKeyId: string | null;
  videoGenJob: {
    create: VideoGenJobUncheckedCreateWithoutRequestMessageInput;
  };
};

export type MessageDataWithImgGenProps = {
  content: string;
  provider: $Enums.Provider;
  senderType: "USER";
  model?: AllModelsUnion;
  userId: string;
  userKeyId: string | null;
  imageGenJob: {
    create: ImageGenJobUncheckedCreateWithoutRequestMessageInput;
  };
};

export type ConversationSettingsCreatePropsWithAssetGen = {
  maxTokens: number | undefined;
  topP: number | undefined;
  enableAssetGen: boolean;
  systemPrompt: string | undefined;
  temperature: number | undefined;
};

export type CreateWithAttachmentsProps = {
  /** set when the client minted the conversation id; absent leaves it to the schema default */
  id?: string;
  batchId: string;
  prompt: string;
  provider: Provider;
  model?: AllModelsUnion;
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  create: ConversationSettingsCreatePropsSansAssetGen;
};

export type UpdateWithAttachmentsProps = {
  batchId: string;
  prompt: string;
  conversationId: string;
  provider: Provider;
  model?: AllModelsUnion;
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  update: ConversationSettingsCreatePropsSansAssetGen;
};

export type CreateSansAttachmentsProps = {
  /** set when the client minted the conversation id; absent leaves it to the schema default */
  id?: string;
  prompt: string;
  provider: Provider;
  model?: AllModelsUnion;
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  create: ConversationSettingsCreatePropsSansAssetGen;
};

export type UpdateSansAttachmentsProps = {
  prompt: string;
  provider: Provider;
  model?: AllModelsUnion;
  conversationId: string;
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  update: ConversationSettingsCreatePropsSansAssetGen;
};
export type ConversationSettingsCreatePropsSansAssetGen = {
  maxTokens: number | undefined;
  topP: number | undefined;
  systemPrompt: string | undefined;
  temperature: number | undefined;
};

export type CreateWithAttachmentsWithImgGenProps = {
  /** set when the client minted the conversation id; absent leaves it to the schema default */
  id?: string;
  batchId: string;
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  create: ConversationSettingsCreatePropsWithAssetGen;
  messageData: MessageDataWithImgGenProps;
};

export type CreateWithAttachmentsWithAudioGenProps = {
  /** set when the client minted the conversation id; absent leaves it to the schema default */
  id?: string;
  batchId: string;
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  create: ConversationSettingsCreatePropsWithAssetGen;
  messageData: MessageDataWithAudioGenProps;
};

export type UpdateWithAttachmentsWithImgGenProps = {
  batchId: string;
  userId: string;
  conversationId: string;
  apiKey: string | null;
  keyId: string | null;
  update: ConversationSettingsCreatePropsWithAssetGen;
  messageData: MessageDataWithImgGenProps;
};

export type UpdateWithAttachmentsWithAudioGenProps = {
  batchId: string;
  userId: string;
  conversationId: string;
  apiKey: string | null;
  keyId: string | null;
  update: ConversationSettingsCreatePropsWithAssetGen;
  messageData: MessageDataWithAudioGenProps;
};

export type CreateWithAttachmentsWithVideoGenProps = {
  /** set when the client minted the conversation id; absent leaves it to the schema default */
  id?: string;
  batchId: string;
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  create: ConversationSettingsCreatePropsWithAssetGen;
  messageData: MessageDataWithVideoGenProps;
};

export type CreateSansAttachmentsWithVideoGenProps = {
  /** set when the client minted the conversation id; absent leaves it to the schema default */
  id?: string;
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  create: ConversationSettingsCreatePropsWithAssetGen;
  messageData: MessageDataWithVideoGenProps;
};

export type CreateSansAttachmentsWithAudioGenProps = {
  /** set when the client minted the conversation id; absent leaves it to the schema default */
  id?: string;
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  create: ConversationSettingsCreatePropsWithAssetGen;
  messageData: MessageDataWithAudioGenProps;
};

export type UpdateSansAttachmentsWithVideoGenProps = {
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  conversationId: string;
  update: ConversationSettingsCreatePropsWithAssetGen;
  messageData: MessageDataWithVideoGenProps;
};

export type UpdateWithAttachmentsWithVideoGenProps = {
  batchId: string;
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  conversationId: string;
  update: ConversationSettingsCreatePropsWithAssetGen;
  messageData: MessageDataWithVideoGenProps;
};

export type CreateSansAttachmentsWithImgGenProps = {
  /** set when the client minted the conversation id; absent leaves it to the schema default */
  id?: string;
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  create: ConversationSettingsCreatePropsWithAssetGen;
  messageData: MessageDataWithImgGenProps;
};

export type UpdateSansAttachmentsWithImgGenProps = {
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  conversationId: string;
  update: ConversationSettingsCreatePropsWithAssetGen;
  messageData: MessageDataWithImgGenProps;
};

export type UpdateSansAttachmentsWithAudioGenProps = {
  userId: string;
  apiKey: string | null;
  keyId: string | null;
  conversationId: string;
  update: ConversationSettingsCreatePropsWithAssetGen;
  messageData: MessageDataWithAudioGenProps;
};

// new (suggested) way per prisma example repo -- should this be instantiated in the constructor of the PrismaService?
export type InferPromiseRT<T> = T extends Promise<infer U> ? U : T;
export type InferTopLevelMime<T extends string> =
  T extends `${infer X}/${string}` ? InferTopLevelMime<X> : T;

export type UpdateAttachment = CTR<
  RTC<Attachment>,
  "id" | "userId" | "conversationId"
>;
export type AiChatRequestType =
  | "image_gen_request"
  | "ai_chat_request"
  | "audio_gen_request"
  | "video_gen_request";
export type BigIntToCompatProps<T extends AiChatRequestType> =
  T extends "image_gen_request"
    ? {
        props: ImageGenReqDbRes<false>;
        rt: ImageGenReqDbRes<true>;
        rtExtended: ImageGenReqDbRes<true> & {
          /**
           * count of assets bound to the current user messsage
           */
          assetCounts: number;
          assets?: {
            type: $Enums.AssetType;
            compatStatus: $Enums.CompatStatus;
            url: string;
            mime: string;
            ext: string;
          }[];
        };
      }
    : {
        props: ConversationSingleton<false>;
        rt: ConversationSingleton<true>;
        rtExtended: ConversationSingleton<true> & {
          /**
           * count of assets bound to the current user messsage
           */
          assetCounts: number;
          assets?: {
            type: $Enums.AssetType;
            compatStatus: $Enums.CompatStatus;
            url: string;
            mime: string;
            ext: string;
          }[];
        };
      };

export type UpdateAttachmentMetadata = {
  img?:
    | Rm<
        ImageSingleton<true>,
        | "createdAt"
        | "updatedAt"
        | "id"
        | "attBlock"
        | "attBlockId"
        | "attachmentId"
      >
    | undefined;
  doc?:
    | Rm<
        DocumentSingleton<true>,
        | "createdAt"
        | "updatedAt"
        | "id"
        | "attBlock"
        | "attBlockId"
        | "attachmentId"
      >
    | undefined;
  audio?:
    | Rm<
        AudioSingleton<true>,
        | "createdAt"
        | "poster"
        | "posterId"
        | "updatedAt"
        | "id"
        | "attBlock"
        | "attBlockId"
        | "attachmentId"
      >
    | undefined;
  video?:
    | Rm<
        VideoSingleton<true>,
        | "createdAt"
        | "updatedAt"
        | "poster"
        | "posterId"
        | "id"
        | "attBlock"
        | "attBlockId"
        | "attachmentId"
      >
    | undefined;
  type?: "IMAGE" | "DOCUMENT" | "AUDIO" | "VIDEO";
};

export type UpdateAttachmentCompatProps = {
  attachmentId: string;
  compatKey: string;
  compatStatus: $Enums.CompatStatus;
  compatCdnUrl: string;
  compatReadyAt: Date;
  compatSize: bigint | null;
  compatFilename: string;
  compatVersionId?: string;
  compatS3ObjectId?: string;
  compatMime?: string;
  compatExt?: string;
  cacheControl?: string | null;
  contentDisposition?: string | null;
  s3LastModified?: string | Date | null;
  checksumAlgo?: $Enums.ChecksumAlgo;
  checksumSha256?: string | null;
  image: {
    animated: boolean;
    aspectRatio: number;
    cameraMake: string | null;
    cameraModel: string | null;
    colorModel: $Enums.ColorModel;
    colorSpace: $Enums.ColorSpace;
    dominantColorHex: null;
    exifDateTimeOriginal: Date | null;
    format: string;
    frames: number;
    gpsLat: number | null;
    gpsLon: number | null;
    hasAlpha: boolean | null;
    height: number;
    iccProfile: string | null;
    lensModel: string | null;
    orientation: number | null;
    width: number;
  } | null;
};
export interface WSServerOptions {
  port: number;
  channel?: string;
}

export interface UserData {
  providerContext?: ClientContextWorkupProps;
  ip?: string;
  ua?: string;
  email?: string;
  city?: string;
  country?: string;
  region?: string;
  latlng?: string;
  postalCode?: string;
  tz?: string;
  locale?: string;
  browserName?: string;
  browserVersion?: string;
  viewport?: string;
  via?: "web" | "cli";
  "client-tz"?: string;
}

export type MessageHandler<T extends keyof EventTypeMap> = (
  event: EventTypeMap[T],
  ws: WebSocket,
  userId: string,
  userData?: UserData
) => Promise<void> | void;

export type HandlerMap = {
  [K in keyof EventTypeMap]?: MessageHandler<K>;
};

export type BufferLike =
  | string
  | Buffer
  | DataView
  | number
  | ArrayBufferView
  | Uint8Array
  | ArrayBuffer
  | SharedArrayBuffer
  | Blob
  | readonly any[]
  | readonly number[]
  | { valueOf(): ArrayBuffer }
  | { valueOf(): SharedArrayBuffer }
  | { valueOf(): Uint8Array }
  | { valueOf(): readonly number[] }
  | { valueOf(): string }
  | { [Symbol.toPrimitive](hint: string): string };

export interface ProviderChatRequestEntity {
  isNewChat: boolean;
  conversationId: string;
  userMsgId: string;
  title?: string;
  apiKey?: string;
  msgs: MessageSingleton<true>[];
  systemPrompt?: string;
  userId: string;
  keyId: string | null;
  topP?: number;
  streamChannel: `stream:${string}`;
  temperature?: number;
  ws: WebSocket;
  max_tokens?: number;
  model?: string;
  chunks: string[];
  thinkingChunks: string[];
  imgGenEnabled?: boolean;
  audioGenEnabled?: boolean;
  jobId?: string;
  requestMessageId?: string;
  partialImgArr?: { b64image_url: string }[];
  imgGenFields?: AIChatRequestImgGenFields;
  videoGenFields?: AIChatRequestVideoGenFields;
  videoGenEnabled?: boolean;
  docCounts: number;
  imgCounts: number;
  videoCounts: number;
  audioCounts: number;
  hasUserStoreDocs: boolean;
  /**
   * Local read-only tool capability advertisement (Sovereign CLI) — rides
   * through from ai_chat_request. Absent means the provider request
   * carries zero local tool definitions; never inferred from user agent.
   */
  localTools?: LocalToolCapabilities;
  /**
   * client provenance from UserData (handshake cookie, server-narrowed) —
   * "cli" admits the local bridge entries into the tool catalog registry
   */
  via?: "web" | "cli";
}

export interface ImageGenReqDbRes<
  T extends boolean = false
> extends ConversationSingleton<T> {
  apiKey?: string | null;
}

export type MessageBoundAssets = {
  /**
   * count of assets bound to the current user messsage
   */
  jobId?: string;
  requestMessageId?: string;
  assetCounts: number;
  assets?: {
    type: $Enums.AssetType;
    compatStatus: $Enums.CompatStatus;
    url: string;
    mime: string;
    ext: string;
  }[];
};

export interface ProviderOpenaiRequestEntity extends ProviderChatRequestEntity {
  user_location?: {
    type: "approximate";
    city?: string;
    region?: string;
    country?: string;
    tz?: string;
  };
  currentMsgBoundAssets?: MessageBoundAssets;
}
