import type { PrismaUtilsService } from "@/prisma/utils.ts";
import type { AiChatRequestType } from "@/types/index.ts";
import type { Voyage } from "@slipstream/voyage";
import type { PrismaClient } from "@slipstream/db/factory";
import type { $Enums, Prisma } from "@slipstream/db/node/generated/client";
import type { AttachmentUncheckedCreateWithoutMessageInput } from "@slipstream/db/node/generated/models";
import type { XOR } from "@slipstream/types";

export interface CreateUserStoreChunkParams {
  provenanceId: string;
  storeId: string;
  docId: string;
  chunkIndex: number;
  content: string;
  contentHash: string;
  startOffset: number;
  endOffset: number;
  hasImages: boolean;
  hasAnnots: boolean;
  pageStartOffset?: number | null;
  pageEndOffset?: number | null;
  embeddingModel?: Voyage.ModelUnion;
  schemaVersion?: $Enums.UserStoreSchemaVersion;
}

export interface CreateUserStoreParams {
  userId: string;
  storeName: string;
  defaultEmbeddingModel?: Voyage.ModelUnion;
  defaultEmbeddingDim?: Voyage.EmbeddingDims;
  schemaVersion?: $Enums.UserStoreSchemaVersion;
}

export interface CreateUserStoreRT<T extends boolean = false> {
  id: string;
  userId: string;
  storeName: string;
  defaultEmbeddingModel: string;
  defaultEmbeddingDim: number;
  fileCount: number;
  totalBytes: T extends true ? number | null : bigint | null;
  totalChunks: number;
  schemaVersion: $Enums.UserStoreSchemaVersion;
  lastSyncedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserStoreChunkArrShape {
  id: string;
  errorMessage: string | null;
  state: $Enums.UserStoreChunkState;
  chunkProvenanceId: string;
  chunkIndex: number;
  content: string;
  contentHash: string;
  startOffset: number;
  endOffset: number;
  hasImages: boolean;
  hasAnnots: boolean;
  pageStartOffset: number | null;
  pageEndOffset: number | null;
  retryCount: number;
}

export interface FindManyUserStoreDocsShape {
  id: string;
  size: number;
  filename: string;
  createdAt: Date;
  updatedAt: Date;
  attachmentId: string;
  originatingProvider: $Enums.Provider | null;
  originatingModel: string | null;
  originatingUrl: string;
  state: $Enums.UserStoreDocState;
  schemaVersion: $Enums.UserStoreSchemaVersion;
  errorMessage: string | null;
  storeId: string;
  imageCount: number | null;
  provenanceId: string;
  conversationId: string;
  messageId: string;
  modelSelectionReason: string | null;
  indexedAt: Date | null;
  mimeType: string;
  ext: string;
  chunkCount: number;
  tokenCount: number;
  lastAccessed: Date | null;
  embeddingModel: Voyage.ModelUnion;
  embeddingDim: Voyage.EmbeddingDims;
  hasVisualMedia: boolean;
  visualMediaSource: $Enums.VisualMediaSource | null;
  visualMediaContent: $Enums.VisualMediaContent | null;
  pageCount: number | null;
  extractedTextLength: number | null;
  imagePages: number[] | null;
  annotPages: number[] | null;
  chunks: UserStoreChunkArrShape[];
}

export interface CreateGeminiDocParams {
  userId: string;
  attachmentId: string;
  storeId: string;
  docRef: string;
  docUri: string;
  storeRef: string;
  filename: string;
  indexedAt: Date;
  mimeType: string;
  state: $Enums.ProviderDocState;
  size?: bigint;
}

export interface CreateManyGeminiDocsAgg {
  readonly storeId: string;
  readonly attachmentId: string;
  readonly docRef: string;
  readonly filename: string;
  readonly mimeType: string;
  readonly provider: "GEMINI";
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly lastAccessed: string;
  readonly size: number;
  readonly docUri: `https://generativelanguage.googleapis.com/v1beta/${string}`;
  readonly state: "ACTIVE" | "FAILED" | "PENDING" | "PROCESSING";
  readonly indexedAt: string;
}

export type VectorStoreInfoByProviderProps = XOR<
  {
    readonly totalBytes: 0;
    readonly storeRef: undefined;
    readonly dbId: undefined;
    readonly hasStore: false;
    readonly storeName: undefined;
    readonly fileCount: 0;
    readonly provider: $Enums.Provider;
  },
  {
    readonly totalBytes: number;
    readonly storeRef: string;
    readonly dbId: string;
    readonly hasStore: true;
    readonly storeName: string;
    readonly provider: $Enums.Provider;
    readonly fileCount: number;
  }
>;

export interface FindManyProviderStoreDocsAgg {
  id: string;
  size: number | null;
  filename: string;
  createdAt: Date;
  updatedAt: Date;
  attachmentId: string;
  provider: $Enums.Provider;
  state: $Enums.ProviderDocState;
  errorMessage: string | null;
  storeId: string;
  storeRef: string;
  storeName: string;
  docRef: string;
  docUri: string | null;
  indexedAt: Date | null;
  mimeType: string;
  lastAccessed: Date | null;
}

export interface CreateMemoryStoreParams {
  userId: string;
  embeddingModel?: Voyage.ModelUnion;
  embeddingDim?: Voyage.EmbeddingDims;
  schemaVersion?: $Enums.MemorySchemaVersion;
}

export interface CreateMemoryContextParams {
  storeId: string;
  conversationId: string;
  conversationTitle?: string | null;
  schemaVersion?: $Enums.MemorySchemaVersion;
}

export interface InsertMemoryChunkParams {
  provenanceId: string;
  contextId: string;
  storeId: string;
  conversationId: string;
  chunkIndex: number;
  ordinalStart: number;
  ordinalEndExclusive: number;
  messageIdStart: string;
  messageIdEnd: string;
  messageTimestampStart: Date;
  messageTimestampEnd: Date;
  transcriptMarkdown: string;
  contentHash: string;
  chunkedMessagesCount: number;
  tokenCount: number;
  providerModelsRaw: string;
  hasAttachments: boolean;
  chunkedAttachmentsCount?: number | null;
  attachmentProvenanceIdsRaw?: string | null;
  embeddingModel?: Voyage.ModelUnion;
  boundaryReason?: $Enums.MemoryChunkBoundaryReason | null;
  schemaVersion?: $Enums.MemorySchemaVersion;
  rendererVersion?: $Enums.MemoryTranscriptRendererVersion;
  transcriptIncludesThinking?: boolean;
}

export interface FoldRollingSummaryParams {
  contextId: string;
  /** CAS guard — the rollingSummaryUpdatedAt value read BEFORE summarizing (null on first fold) */
  expectedRollingSummaryUpdatedAt: Date | null;
  rollingSummary: string;
  rollingSummaryModel: string;
  rollingSummaryProvider: $Enums.Provider;
  rollingSummaryTokens: number;
  /** wall-clock ms inside adaptive-thinking blocks across the fold call */
  rollingSummaryReasoningDuration: number;
  rollingSummaryReasoningText: string | null;
  rollingSummaryReasoningToolUseRaw: string | null;
  rollingSummaryReasoningVersion: $Enums.MemoryRollingSummaryReasoningVersion;
  /** becomes the new rollingSummaryUpdatedAt — a fold WATERMARK (max folded summaryGeneratedAt), not wall-clock now; sections landing mid-fold stay newer than it and surface next check */
  foldedThroughGeneratedAt: Date;
}

export interface UpdateMemoryContextAggregatesParams {
  chunkedTurnsDelta?: number;
  totalTokensDelta?: number;
  totalTurns?: number;
  contributingProviderModelsRaw?: string;
  hasMultipleProviders?: boolean;
  hasMultipleModels?: boolean;
  firstMessageAt?: Date;
  lastMessageAt?: Date;
}

export interface UpdateMemoryStoreCountersParams {
  chunksDelta?: number;
  tokensDelta?: number;
  conversationsDelta?: number;
}

export interface GetConversationHydrationPagesParams {
  readonly userId: string;
  readonly conversationId: string;
  readonly lowestLoadedOrdinal: number;
  readonly take?: number;
  readonly maxPages?: number;
}

export type FromDraftIdRT = {
  userId: string;
  convoId: string;
  batchId: string;
  dictationOrdinal: number;
  isNewConvo: boolean;
};
export type ToDraftIdProps =
  | {
      userId: string;
      convoId: string;
      batchId: string;
      dictationOrdinal: number;
      isNewConvo: boolean;
    }
  | {
      userId: string;
      convoId: string;
      batchId: string;
      dictationOrdinal: number;
    };

export type InlineImageGenAggWorkupRT = {
  creates: AttachmentUncheckedCreateWithoutMessageInput[];
  links: {
    cdnUrl: string;
    ordinal: number;
  }[];
};
export type Operation =
  | "findFirst"
  | "findFirstOrThrow"
  | "findUnique"
  | "findUniqueOrThrow"
  | "findMany"
  | "create"
  | "createMany"
  | "createManyAndReturn"
  | "update"
  | "updateMany"
  | "updateManyAndReturn"
  | "upsert"
  | "delete"
  | "deleteMany"
  | "aggregate"
  | "count"
  | "groupBy"
  | "$queryRaw"
  | "$executeRaw"
  | "$queryRawUnsafe"
  | "$executeRawUnsafe"
  | "findRaw"
  | "aggregateRaw"
  | "$runCommandRaw";

export type PrismaFlexi<
  E extends keyof PrismaClient = keyof PrismaClient,
  F extends Operation = Operation,
  T extends object = { include: PrismaUtilsService["convoInclude"] }
> = Prisma.Result<PrismaClient[E], T, F>;

export type PrismaFindManyAtts = PrismaFlexi<
  "attachment",
  "findMany",
  {
    include: {
      attBlocks: {
        include: { document: true; image: true; video: true; audio: true };
      };
      imageGenOutput: true;
      videoGenOutput: true;
      audioGenOutput: true;
    };
  }
>;

export type PrismaFindRemovableAtt = PrismaFlexi<
  "attachment",
  "findUnique",
  { select: PrismaUtilsService["attachmentSelectForRemoval"] }
>;

export type WithAssetInfo = {
  assetCounts: number;
  assets:
    | {
        type: Exclude<$Enums.AssetType, "UNKNOWN">;
        compatStatus: $Enums.CompatStatus;
        url: string;
        mime: string;
        ext: string;
      }[]
    | undefined;
};

export type ToCompatPropsExtendedProps = {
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

export type PrismaChatReqNestedConvoRTProps = {
  convo: PrismaFlexi<
    "conversation",
    "update",
    { include: PrismaUtilsService["convoInclude"] }
  >;
  requestType: AiChatRequestType;
  apiKey?: string | null;
  withAssetInfo?: WithAssetInfo;
};

export type PrismaPromise<T> = Prisma.PrismaPromise<T>;
export type ImageCompatPipelineUpdateProps = {
  createdAt?: Date;
  updatedAt?: string;
  animated: boolean;
  aspectRatio: number;
  cameraMake: string | null;
  cameraModel: string | null;
  colorModel: $Enums.ColorModel;
  colorSpace: $Enums.ColorSpace;
  dominantColorHex: string | null;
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
};
