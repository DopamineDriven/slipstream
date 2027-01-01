import type { ChessTurnParams } from "@/chess-engine/types.ts";
import type { ProviderChatRequestEntity, UserData } from "@/types/index.ts";
import type { File as GeminiFile, Interactions } from "@google/genai";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  AIChatRequestImgGenFields,
  AIChatRequestVideoGenFields,
  DX,
  Equal,
  LocalToolName,
  MessageSingleton,
  Rm,
  UTR
} from "@slipstream/types";

export interface ProviderGeminiChatRequestEntity extends ProviderChatRequestEntity {
  userData?: UserData;
}

export type StoreDocDbRegistryProps = {
  id: string | null;
  storeId: string | null;
  storeRef: string | null;
  attachmentId: string | null;
  provider: $Enums.Provider | null;
  docRef: string | null;
  docUri: string | null;
  filename: string | null;
  state: $Enums.ProviderDocState | null;
  indexedAt: Date | null;
  mimeType: string | null;
  errorMessage: string | null;
  lastAccessed: Date | null;
  createdAt: Date | null;
  updatedAt: Date | null;
  size: number | null;
};

export type AssetCacheProps = {
  fileUri: string;
  storeRef: string;
  expiresAt: Date;
  databaseId: string;
  storeDbId: string;
};

export type DocCountProps = {
  activeDocumentsCount?: string | undefined;
  pendingDocumentsCount?: string | undefined;
  failedDocumentsCount?: string | undefined;
};

export type FssRecordProps = {
  hasStore: boolean;
  storeRef: string;
  storeDisplayName: string;
  createdAt: string;
  updatedAt: string;
  totalDocuments: number;
};

export type DbDocsCacheProps = {
  attachmentId: string;
  dbId: string;
  docUri: string;
  docRef: string;
  mime: string;
  size: number;
  state: $Enums.ProviderDocState;
  lastAccessed: Date;
  /**
   * Unique Resource Identifier for FSS
   */
  storeName: string;
  storeDisplayName: string;
  dbStoreId: string;
};

export type StringList = {
  /** The string values of the metadata to store. */
  values?: string[];
};

export type FssCustomMetadata = {
  key: string;
  stringValue: string;
}[];
export type FssWhiteSpaceConfig = {
  maxTokensPerChunk: number;
  maxOverlapTokens: number;
};
export type FssChunkingConfig = {
  whiteSpaceConfig: FssWhiteSpaceConfig;
};

export type FssImportFileConfig = {
  chunkingConfig: FssChunkingConfig;
  customMetadata: FssCustomMetadata;
};
export type FssImportFileParams = {
  fileName: string;
  fileSearchStoreName: string;
  config: FssImportFileConfig;
};

export interface FssDoc {
  /** The resource name of the Document */
  name?: string;
  /** The human-readable display name for the Document */
  displayName?: string;
  /** The current state of the Document */
  state?:
    "STATE_UNSPECIFIED" | "STATE_PENDING" | "STATE_ACTIVE" | "STATE_FAILED";
  /** The size of the Document in bytes */
  sizeBytes?: string;
  /** The MIME type of the Document */
  mimeType?: string;
  /** Output only. The Timestamp of when the `Document` was created */
  createTime?: string;
  /** Optional. User provided custom metadata stored as key-value pairs used for querying. A `Document` can have a maximum of 20 `CustomMetadata`. */
  customMetadata?: CustomMetadataSingleton[];
  /** Output only. The Timestamp of when the `Document` was last updated. */
  updateTime?: string;
}

export interface FssDocSurfacedMeta {
  attachmentId: string;
  conversationId: string;
  messageId: string;
  originalFilename: string;
  name?: string;
  displayName?: string;
  state?:
    "STATE_UNSPECIFIED" | "STATE_PENDING" | "STATE_ACTIVE" | "STATE_FAILED";
  sizeBytes?: string;
  mimeType?: string;
  createTime?: string;
  updateTime?: string;
}
export type SurfaceMeta<T extends boolean = true> = T extends false
  ? FssDoc
  : FssDocSurfacedMeta;

export type EqCheck = Equal<FssDoc[], SurfaceMeta<false>[]>;

export type OOO = SurfaceMeta<true>;

export interface EphemeralFile extends GeminiFile {}
export type CustomMetadataSingleton = {
  /** Required. The key of the metadata to store. */
  key?: string;
  /** The numeric value of the metadata to store. */
  numericValue?: number;
  /** The StringList value of the metadata to store. */
  stringListValue?: StringList;
  /** The string value of the metadata to store. */
  stringValue?: string;
};
export interface AttProvider {
  fileUri: string;
  storeRef: string;
  expiresAt: Date;
  databaseId: string;
  storeDbId: string;
}

export type FSSAssetCacheProps = {
  fileUri?: string;
  fileExpiresAt?: Date;

  storeRef: string;
  fssDocumentId?: string;

  databaseId: string;
  storeDbId: string;
};

export type GenerateContentResponseProps = {
  userId: string;
  isNewChat: boolean;
  msgs: MessageSingleton<true>[];
  model: string | null;
  keyId: string | null;
  apiKey?: string;
  latlng?: string;
  topP?: number;
  temperature?: number;
  max_tokens?: number;
  systemPrompt?: string;
  imgGenFields?: AIChatRequestImgGenFields;
  requestMessageId?: string;
  localToolNames?: readonly LocalToolName[];
};

export type MimeToExt<T> = T extends `image/${infer U}` ? U : T;

export type GoogleImgGenMimeType =
  | "image/png"
  | "image/jpeg"
  | "image/webp"
  | "image/heic"
  | "image/heif"
  | "image/gif"
  | "image/bmp"
  | "image/tiff";
export type GoogleImgGenExt = MimeToExt<GoogleImgGenMimeType>;

export interface InteractionConfigProps {
  max_tokens?: number;
  apiKey?: string;
  model?: string;
  latlng?: string;
  keyId: string | null;
  imgGenFields?: AIChatRequestImgGenFields;
  videoGenFields?: AIChatRequestVideoGenFields;
  requestMessageId?: string;
  videoCounts: number;
  imageCounts: number;
  audioCounts: number;
  docCounts: number;
  msgs: MessageSingleton<true>[];
  via?: "web" | "cli";
  systemPrompt?: string;
}

export interface InteractionConfigVideoGenProps extends InteractionConfigProps {
  previous_interaction_id?: string;
}

export type InteractionsStepDeltaMap = UTR<
  Rm<Interactions.StepDelta, "metadata">["delta"],
  "type"
>;

export type InteractionsInputProps = Exclude<
  Interactions.CreateModelInteractionParamsStreaming["input"],
  string
>;

export type InteractionStepMap = UTR<Interactions.Step, "type">;
export type ResponseFormat = Exclude<
  Interactions.CreateModelInteractionParamsStreaming["response_format"],
  undefined
>;

export type InputConfig = Exclude<
  Interactions.CreateModelInteractionParamsStreaming["input"],
  undefined
>;

export type GenerationConfig = Exclude<
  Interactions.CreateModelInteractionParamsStreaming["generation_config"],
  undefined
>;
export type InteractionsStep<T extends boolean = false> = UTR<
  Interactions.Step,
  "type",
  T
>;
export type InteractionsContent<T extends boolean = false> = UTR<
  Interactions.Content,
  "type",
  T
>;

export type MappedSteps<
  T extends boolean = false,
  V extends keyof InteractionsStep<T> = keyof InteractionsStep<T>
> = {
  [P in V]: InteractionsStep<T>[P];
}[V];

export type InteractionsContentOutput<T extends boolean = false> = Exclude<
  MappedSteps<T, "model_output">["content"],
  undefined
>[number];

export type InteractionsModelOutput = UTR<
  InteractionsContentOutput<false>,
  "type",
  false
>;

export type ContentOutputMapped<
  V extends keyof InteractionsModelOutput = keyof InteractionsModelOutput
> = {
  [P in V]: InteractionsModelOutput[P];
}[V];

export type ModelOutputVideo = ContentOutputMapped<"video">;

export type ModelOutputImage = DX<ContentOutputMapped<"image">>;

export type ModelOutputAudio = ContentOutputMapped<"audio">;

/** one step of a reply as it streams: the provider's step, filled by its deltas */
export interface GeminiChessStreamStep {
  step: Interactions.Step;
  /** a thought's summary or the model's output so far */
  text: string;
  /** a function call's arguments as the model wrote them, piece by piece */
  argumentsText: string;
  startedAt: number;
  startedOn: Date;
  closed: boolean;
}

/** a function call of the request in flight, with the place its block holds */
export interface GeminiChessFunctionCall {
  call: InteractionStepMap["function_call"];
  /** the arguments as the model wrote them; the step holds them parsed */
  payload: string;
  ordinal: number;
  startedOn: Date;
}

/** a program a seat ran in the provider's sandbox, until its result step comes */
export interface GeminiChessCodeRun {
  call: InteractionStepMap["code_execution_call"];
  ordinal: number;
  round: number;
  startedOn: Date;
  startedAt: number;
}

export type GeminiRouted<T extends "CHESS" | "CHAT" = "CHESS"> =
  T extends "CHESS"
    ? ChessTurnParams<"gemini">
    : T extends "CHAT"
      ? ProviderGeminiChatRequestEntity
      : never;
