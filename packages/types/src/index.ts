import type { Socket } from "net";

export type {
  ValidAsciiMap,
  ValidAsciiUnion,
  ValidSymbolMap,
  ValidSymbolUnion
} from "@/ascii.ts";

export {
  asciiEpimer,
  asciiToSymbol,
  isValidCode,
  isValidSymbol,
  symbolToAscii
} from "@/ascii.ts";

export type {
  AnthropicError,
  AnthropicModel,
  AnthropicResponse,
  AnthropicSuccess,
  GeminiError,
  GeminiModel,
  GeminiResponse,
  GeminiSuccess,
  GrokModelsResponse,
  ListModelsSingleton,
  ModeUnion,
  MultimodalRT,
  OmniMapperRT,
  OpenAiError,
  OpenAiResponse,
  SuccessResponse
} from "@/codegen-types.ts";

export type {
  AIChatResponseAudioGenFields,
  AIChatResponseAudioGenSubFields,
  GeminiCodecTTS,
  GrokAudioCodecTTS,
  GrokBitRateTTS,
  GrokLanguageTTS,
  GrokOutputFormatTTS,
  GrokSampleRateTTS,
  GrokVoiceDisplayNameTTS,
  GrokVoiceTTS,
  GrokTTSReqShape,
  OpenAICodecTTS,
  TTSCodec
} from "@/contract/audio.ts";

export {
  grokVoiceDisplayNameToIdTTS,
  grokVoiceDisplayNamesTTS,
  grokVoiceIdToDisplayNameTTS,
  grokVoiceIdsTTS,
  grokVoices,
  WAVEFORM_PEAK_COUNT,
  WAVEFORM_PEAK_SCALE
} from "@/contract/audio.ts";

export type {
  AIChatEventTypeUnion,
  AssetDraftId,
  AssetOrigin,
  AssetReadyPayload,
  AssetStatus,
  AssetUploadAbortReason,
  AssetUploadInstructionsMethod,
  AudioSpecs,
  ClientContextWorkupProps,
  DocSpecs,
  ImageSpecs,
  ImgColorModel,
  ImgColorSpace,
  MetadataMap,
  MetadataMapper,
  MetadataTypeMap,
  MetadataTypeUnion,
  MetadataUnion,
  MetadataUnionCToS,
  MetadataUnioned,
  MetadataUnionSToC,
  RecordCountsProps,
  RmFieldsCToS,
  RTCFieldsSToC,
  S3ObjectId,
  UnknownSpecs,
  UploadMethod,
  UserMetadata,
  UserRxnAction,
  VideoSpecs,
  WithExpiry
} from "@/contract/workup.ts";

/**
 * shared websocket (client-server) events
 */
export type {
  AnyEvent,
  AnyEventTypeUnion,
  ChatWsEvent,
  ChatWsEventTypeUnion,
  EventMap,
  EventTypeMap
} from "@/contract/index.ts";

export type {
  AIChatChunk,
  AIChatError,
  AIChatEventRecord,
  AIChatEventUnion,
  AIChatInlineData,
  AIChatRequest,
  AIChatRequestExtended,
  AIChatRequestFlexi,
  AIChatResEntity,
  AIChatResponse,
  AIChatResponseDb
} from "@/contract/ai-chat-events.ts";

export type {
  AssetAttachedToMessage,
  AssetCompatError,
  AssetCompatReady,
  AssetDeleteDatabaseFailureReason,
  AssetDeleteS3FailureReason,
  AssetDeleteStatusUnion,
  AssetEventTypeUnion,
  AssetEventRecord,
  AssetEventUnion,
  AssetPasteEvent,
  AssetReady,
  AssetRemovedInFlight,
  AssetRemovedInFlightAck,
  AssetRemovedPostCompletion,
  AssetRemovedPostCompletionAck,
  AssetUploadComplete,
  AssetUploadCompleteError,
  AssetUploadInstructions,
  AssetUploadInstructionsError,
  AssetUploadPrepare,
  AssetUploadProgress
} from "@/contract/asset-events.ts";

export type {
  ChessChunkBlock,
  ChessClocks,
  ChessEffortOrReasoning,
  ChessEvaluation,
  ChessEventMap,
  ChessEventRecord,
  ChessEventUnion,
  ChessMatchCancel,
  ChessMatchCanceled,
  ChessMatchError,
  ChessMatchFinished,
  ChessMatchInterrupted,
  ChessMatchPause,
  ChessMatchPaused,
  ChessMatchPausePending,
  ChessMatchRehydrate,
  ChessMatchRehydrated,
  ChessMatchRehydratedData,
  ChessMatchResume,
  ChessMatchResumed,
  ChessMatchStart,
  ChessMatchStarted,
  ChessSeat,
  ChessSeatCapabilities,
  ChessServerToClientMap,
  ChessServerToClientRecord,
  ChessServerToClientUnion,
  ChessTurnChunk,
  ChessTurnReady,
  ChessTurnRequest,
  ChessTurnResponse
} from "@/contract/chess.ts";

export type {
  CliConfigDTO,
  CliEventRecord,
  CliEventUnion,
  CliConfigHydrate,
  CliConfigHydrateAck,
  CliConfigUpdate,
  CliConfigUpdateAck,
  CliRecentConvos,
  CliRecentConvosAck
} from "@/contract/cli-events.ts";

export type {
  ConversationList,
  ConversationListAck,
  ConversationListEntry
} from "@/contract/conversation-list-events.ts";

export type {
  HydrateAttachmentById,
  HydrateAttachmentByIdAck,
  HydrateAttachmentEventRecord,
  HydrateAttachmentEventUnion,
  HydrateAttachments,
  HydrateAttachmentsAck,
  HydrateAttachmentsByConversationId,
  HydrateAttachmentsByConversationIdAck
} from "@/contract/hydrate-attachments.ts";

export type {
  HydrateConversation,
  HydrateConversationAck,
  HydrateConversationPage
} from "@/contract/hydrate-conversation.ts";

export type {
  ImageGenError,
  ImageGenEventRecord,
  ImageGenEventUnion,
  ImageGenProgress,
  ImageGenRequest,
  ImageGenResponse
} from "@/contract/image-gen-events.ts";

export type {
  ChatChunkAndResInlineImageData,
  InlineImageGenAggProps
} from "@/contract/inline-image-gen.ts";

export type {
  CanonicalSchemaProperty,
  CanonicalToolDefinition,
  ListDirectoryEntry,
  ListDirectoryOutput,
  LocalToolCapabilities,
  LocalToolErrorCode,
  LocalToolFailure,
  LocalToolName,
  LocalToolOutput,
  LocalToolRequest,
  LocalToolResult,
  LocalToolSuccess,
  ReadFileOutput,
  RepoSearchOutput
} from "@/contract/local-tool-events.ts";

export type {
  ChatChunkAndResBlock,
  ChatChunkAndResMsgBlock
} from "@/contract/message-blocks.ts";

export {
  LOCAL_TOOL_DEFINITIONS,
  LOCAL_TOOL_NAMES,
  isLocalToolName
} from "@/contract/local-tool-events.ts";

export type { PingMessage } from "@/contract/ping.ts";

export type { AIChatResponsePosterSubFields } from "@/contract/poster.ts";

export type {
  ConnectionEstablished,
  ProviderContextEventRecord,
  ProviderContextEventUnion,
  ProviderContextPing,
  ProviderContextPong,
  ProviderContextUpdate,
  ProviderContextUpdateAck
} from "@/contract/provider-context-events.ts";

export type {
  STTUserBinaryFrame,
  STTUserCancel,
  STTUserCanceled,
  STTUserConnect,
  STTUserConnected,
  STTUserError,
  STTEventRecord,
  STTEventUnion,
  STTUserFinish,
  STTUserFinished,
  STTUserPresent,
  STTUserRecover,
  STTUserRecovered,
  STTUserRecoveredResultSingleton,
  STTUserRehydrate,
  STTUserRehydrated,
  STTUserRehydratedData,
  STTUserRehydratedDictation,
  STTUserRestore,
  STTUserRestored,
  STTUserTimeout,
  STTUserInterrupted
} from "@/contract/stt-events.ts";

export type {
  UserTTSChunk,
  UserTTSError,
  UserTTSEventRecord,
  UserTTSEventUnion,
  UserTTSRequest,
  UserTTSResponse,
  UserTTSResponsePreexisting
} from "@/contract/tts-events.ts";

export type {
  AIChatRequestVideoGenFields,
  AIChatResponseVideoGenFields,
  AIChatResponseVideoGenSubFields,
  AudioRefWireExtended,
  AudioRefWireProps,
  DocumentRefWireExtended,
  DocumentRefWireProps,
  ImageRefWireExtended,
  ImageRefWireProps,
  KeyframeWireProps,
  RefWireExtendedUnion,
  RefWireMap,
  RefWireObject,
  VideoRefWireExtended,
  VideoRefWireProps
} from "@/contract/video.ts";

export type { TypingIndicator } from "@/contract/typing-indicator.ts";

export type {
  BaseNanoBananaOutputAR,
  GeminiImageQuality,
  GeminiImageSize,
  GeminiModelAspectRatio,
  GeminiModelAspectRatioWorkup,
  GoogleGenAIImageGenOpts,
  GoogleHarmCategory,
  GoogleImagenGenerateImagesConfig,
  GoogleImagePromptLanguage,
  GoogleImgSizeQualityOpts,
  GooglePersonGeneration,
  GoogleSafetyFilterLevel,
  NanoBanana2OutputAR,
  NanoBananaImageGenOpts,
  NanoBananaOutputSize
} from "@/image-gen/google.ts";

export type {
  GrokAspectRatioAndResolutionOps,
  GrokImagine2ARUnion,
  GrokImagine2QualityUnion,
  GrokImagineARUnion,
  GrokImagineImageGenOpts,
  GrokImagineImageGenOptsExtended,
  GrokImagineImgModelUnion,
  GrokImagineQualityUnion,
  GrokImgCapableModels,
  GrokImgGenUnionOpts,
  GrokModelAspectRatio,
  GrokModelAspectRatioWorkup,
  GrokModelOptsRecord,
  GrokModelOptsUnion,
  GrokQualityAnd2Resolution,
  GrokResolutionBase,
  GrokResolutionWorkup
} from "@/image-gen/grok.ts";

export type {
  AIChatRequestImgGenFields,
  AIChatResponseImgGenFields,
  AIChatResponseImgGenFieldsFinal,
  AIChatResponseImgGenSubFields,
  ImageGenPartialArr,
  ImgGenStage,
  ImgMetadataEntity,
  OutputSizeProps,
  S3Checksum,
  S3StorageClass
} from "@/image-gen/index.ts";

export type {
  MuseImage2AspectRatio,
  MuseImage2Size,
  MuseImage2SizesUnion,
  MetaImgGenOpts,
  MetaImgSize,
  MetaImgSizeMap,
  MetaModelImgARWorkup,
  RatioLabels,
  SizesByRatio,
  ToolEnablementProps
} from "@/image-gen/meta.ts";

export type {
  BaseOpenAISize,
  GPT10x16,
  GPT16x10,
  GPT16x9,
  GPT1x2,
  GPT1x3,
  GPT21x9,
  GPT2x1,
  GPT2x3,
  GPT3x1,
  GPT3x2,
  GPT3x4,
  GPT4x3,
  GPT4x5,
  GPT5x4,
  GPT9x16,
  GPT9x21,
  GPTImage2Size,
  GPTImgOpts,
  GPTSizesMap,
  GPTSizesRecord,
  GPTSizesUnion,
  GptImageAndFacilitatorsImgGenWorkupRT,
  ImgGenWorkupRT,
  ImgGenWorkupRTObj,
  ImgGenWorkupResRT,
  OpenAIAspectRatioRecord,
  OpenAIBaseQuality,
  OpenAIGifFrameDurationMs,
  OpenAIGifFrames,
  OpenAIGptImage2Point5Quality,
  OpenAIImageGenOpts,
  OpenAIImgCapableModels,
  OpenAIImgGenQualityRecord,
  OpenAIImgNativeGPTImgAR,
  OpenAIImgOpts,
  OpenAIModelAspectRatio,
  OpenAIModelAspectRatioWorkup,
  OpenAINativeImgModelAspectRatioWorkup,
  OpenAINativeImgModelQualityWorkup,
  OpenAISizeQualityOpts,
  SharedOpenAIImageOpts
} from "@/image-gen/openai.ts";

export { GPT_IMAGE_2_EXTENDED_OPTIONS } from "@/image-gen/openai.ts";

export {
  audioMimeSupportByProvider,
  docMimeSupportByProvider,
  imgMimeSupportByProvider,
  videoMimeSupportByProvider
} from "@/formats.ts";

export type {
  AllAudioGenModels,
  AlibabaChatModels,
  AlibabaDisplayNameUnion,
  AlibabaModelIdUnion,
  AllDisplayNamesUnion,
  AllImgGenFacilitatingModelsUnion,
  AllImgGenModelsUnion,
  AllImgGenProviderModelMap,
  AllImgGenProviderModels,
  AllModelsUnion,
  AllVideoGenModels,
  AnthropicChatModels,
  AnthropicDisplayNameUnion,
  AnthropicModelIdUnion,
  AudioGenModelMap,
  AudioGenProviders,
  CohereChatModels,
  CohereDisplayNameUnion,
  CohereModelIdUnion,
  DeepSeekChatModels,
  DeepSeekDisplayNameUnion,
  DeepSeekModelIdUnion,
  DisplayNameModelMap,
  GeminiAudioGenModels,
  GeminiChatModels,
  GeminiDisplayNameUnion,
  GeminiDisplayNameUnionAudioGen,
  GeminiDisplayNameUnionImgGen,
  GeminiDisplayNameUnionVideoGen,
  GeminiImgGenFacilitatingModels,
  GetImgGenFacilitatingModelUtilRT,
  GeminiImgGenModels,
  GeminiModelIdUnion,
  GeminiModelIdUnionAudioGen,
  GeminiModelIdUnionImgGen,
  GeminiModelIdUnionVideoGen,
  GeminiPureImageGenModels,
  GeminiVideoGenModels,
  GetDisplayNamesForProviderRT,
  GetDisplayNamesForProviderRTAudioGen,
  GetDisplayNamesForProviderRTImgGen,
  GetDisplayNamesForProviderRTVideoGen,
  GetImgModelUtilRT,
  GetAllImgGenModelUtilRt,
  GetModelsForProviderRT,
  GetModelsForProviderRTAudioGen,
  GetModelsForProviderRTImgGen,
  GetModelsForProviderRTVideoGen,
  GetModelUtilRT,
  GetAudioModelUtilRT,
  GetVideoModelUtilRT,
  GrokChatModels,
  GrokDisplayNameUnion,
  GrokDisplayNameUnionImgGen,
  GrokDisplayNameUnionVideoGen,
  GrokImgGenFacilitatingModels,
  GrokImgGenModels,
  GrokModelIdUnion,
  GrokModelIdUnionImgGen,
  GrokModelIdUnionVideoGen,
  GrokPureImageGenModels,
  GrokVideoGenModels,
  ImageGenFacilitatingModelsByProvider,
  ImageGenFacilitatingProviders,
  ImgGenFacilitatingModelMap,
  ImageGenModels,
  ImageGenModelsByProvider,
  ImageGenProviders,
  ImgGenModelMap,
  KimiChatModels,
  KimiDisplayNameUnion,
  KimiModelIdUnion,
  MetaChatModels,
  MetaDisplayNameUnion,
  MetaDisplayNameUnionImgGen,
  MetaDisplayNameUnionVideoGen,
  MetaImgGenModels,
  MetaModelIdUnion,
  MetaModelIdUnionImgGen,
  MetaModelIdUnionVideoGen,
  MetaPureImageGenModels,
  MetaVideoGenModels,
  MiniMaxChatModels,
  MiniMaxDisplayNameUnion,
  MiniMaxModelIdUnion,
  MistralChatModels,
  MistralDisplayNameUnion,
  MistralModelIdUnion,
  ModelDisplayNameToModelId,
  ModelDisplayNameToModelIdAudioGen,
  ModelDisplayNameToModelIdImgGen,
  ModelIdToModelDisplayName,
  ModelIdToModelDisplayNameAudioGen,
  ModelIdToModelDisplayNameImgGen,
  ModelDisplayNameToModelIdVideoGen,
  ModelIdToModelDisplayNameVideoGen,
  ModelMap,
  Models,
  OpenAIChatModels,
  OpenAiDisplayNameUnion,
  OpenAiDisplayNameUnionImgGen,
  OpenAIImgGenFacilitatingModels,
  OpenAIImgGenModels,
  OpenAiModelIdUnionImgGen,
  OpenAiModelIdUnion,
  OpenAIModelIdUnion,
  OpenAIPureImageGenModels,
  Provider,
  ProviderModelRecord,
  Providers,
  PureImageGenModelsByProvider,
  SakanaChatModels,
  SakanaDisplayNameUnion,
  SakanaModelIdUnion,
  VercelChatModels,
  VercelDisplayNameUnion,
  VercelModelIdUnion,
  VideoGenModels,
  VideoGenModelMap,
  VideoGenProviders,
  ZaiChatModels,
  ZaiDisplayNameUnion,
  ZaiModelIdUnion
} from "@/models.ts";

export {
  allAudioGenProviders,
  allProviders,
  allImgGenProviders,
  allImgSupportingProviderModels,
  allVideoGenProviders,
  defaultModelDisplayNameByProvider,
  defaultModelIdByProvider,
  displayNameModelsByProvider,
  displayNameToModelId,
  displayNameModelsByProviderAudioGen,
  displayNameToModelIdAudioGen,
  displayNameModelsByProviderImgGen,
  displayNameModelsByProviderVideoGen,
  displayNameToModelIdImgGen,
  displayNameToModelIdVideoGen,
  getAllProviders,
  getAllAudioGenProviders,
  getAllImgGenProviders,
  getAllVideoGenProviders,
  getDisplayNameByModelId,
  getDisplayNamesForProviderAudioGen,
  getDisplayNamesForProvider,
  getDisplayNamesForProviderImgGen,
  getDisplayNamesForProviderVideoGen,
  getModelIdByDisplayName,
  getModelsForProvider,
  getModelsForProviderAudioGen,
  getModelsForProviderImgGen,
  getModelsForProviderVideoGen,
  imageGenFacilitatingProviders,
  imageGenProviders,
  imageModelFacilitatorSets,
  imageModelSets,
  isProvider,
  modelIdsByProvider,
  modelIdToDisplayName,
  modelIdsByProviderAudioGen,
  modelIdToDisplayNameAudioGen,
  modelIdToDisplayNameImgGen,
  modelIdToDisplayNameVideoGen,
  modelIdsByProviderImgGen,
  modelIdsByProviderVideoGen,
  providerModelChatApi,
  providerModelImageGenApi,
  providerModelImageGenFacilitatingApi,
  providerModelVideoGenApi,
  toPrismaFormat,
  videoModelSets
} from "@/models.ts";

/**
 * convenient utility types
 */
export type {
  ArrFieldReplacer,
  AtLeastOne,
  BigIntKeys,
  BigIntOrNumber,
  BuildArray,
  CommonDiscriminants,
  CTR,
  DeepPartial,
  DeepPartialFields,
  DeepReplace,
  DiscriminatedUnionToRecord,
  DivideInteger,
  DX,
  EitherOrientation,
  Equal,
  Expect,
  Extends,
  FlexiCase,
  FlexiProvider,
  GCD,
  Include,
  InclusiveRange,
  InferGSPRT,
  InferGSPRTWorkup,
  IsExact,
  IsOptional,
  LiteralUnion,
  NormalizeAndInject,
  NumRange,
  NumUnion,
  OnlyOptional,
  OnlyRequired,
  Pixels,
  RangeUnion,
  RangeUnionBy,
  ReducedRatio,
  RTC,
  Repeat,
  Repeater,
  RepeatRO,
  RequireNested,
  Rm,
  SerializeBigInt,
  Signals,
  SteppedRange,
  TCN,
  Unenumerate,
  UnionToRecord,
  UTR,
  WalkRange,
  Without,
  XOR
} from "@/utils.ts";

export { createDraftId, instanceFunc, parseDraftId } from "@/utils.ts";

export type { STTTypes } from "@/stt.ts";

export type { TTSTypes } from "@/tts.ts";

/**
 * domain level types
 */
export type {
  AccountSingleton,
  AttachmentBlockSingleton,
  AttachmentProviderSingleton,
  AttachmentSingleton,
  AudioGenJobSinglton,
  AudioGenOutputSingleton,
  AudioRefSingleton,
  AudioSingleton,
  ChessEngineConfigSingleton,
  ChessMatchContextSingleton,
  ChessMatchPlayerSingleton,
  ChessMatchSingleton,
  ChessPlayerCapabilitiesSingleton,
  ChessPositionAnalysisSingleton,
  ChessToolSingleton,
  ChessToolUseSingleton,
  ChessTurnBlockSingleton,
  ChessTurnRoundSingleton,
  ChessTurnSingleton,
  CliConfigSingleton,
  CliConversationActivitySingleton,
  ConversationMemoryChunkSingleton,
  ConversationMemoryContextSingleton,
  ConversationMemoryStoreSingleton,
  ConversationSingleton,
  ConversationSingletonOneOff,
  ConvoSettingsSingleton,
  DictationSingleton,
  DocumentRefSingleton,
  DocumentSingleton,
  HmemGetChunkToolSingleton,
  HmemSearchToolResultSingleton,
  HmemSearchToolSingleton,
  ImageGenJobSingleton,
  ImageGenOutputSingleton,
  ImageRefSingleton,
  ImageSingleton,
  InlineImageGenOutputSingleton,
  KeyframeSingleton,
  LocalToolingResultSingleton,
  LocalToolingSingleton,
  MessageBlockSingleton,
  MessageSingleton,
  MessageCitationSingleton,
  PosterSingleton,
  ProfileSingleton,
  ProviderStoreDocumentSingleton,
  ProviderStoreSingleton,
  SessionSingleton,
  SettingsSingleton,
  TermOriginToolResultSingleton,
  TermOriginToolSingleton,
  ToolUseSingleton,
  TTSJobSingleton,
  UserKeySingleton,
  UserSingleton,
  UserStoreDocAnnotSingleton,
  UserStoreDocChunkSingleton,
  UserStoreDocSingleton,
  UserStoreSingleton,
  UserStoreToolResultSingleton,
  UserStoreToolSingleton,
  VideoGenJobSingleton,
  VideoGenOutputSingleton,
  VideoRefSingleton,
  VideoSingleton,
  VideoTrimSingleton,
  WebFetchToolResultSingleton,
  WebFetchToolSingleton,
  WebSearchToolResultSingleton,
  WebSearchToolSingleton
} from "@/types.ts";

export { AlibabaRoster } from "@/providers/alibaba.ts";
export { AnthropicRoster } from "@/providers/anthropic.ts";
export { CohereRoster } from "@/providers/cohere.ts";
export { DeepSeekRoster } from "@/providers/deepseek.ts";
export { GeminiRoster } from "@/providers/gemini.ts";
export { MetaRoster } from "@/providers/meta.ts";
export { MiniMaxRoster } from "@/providers/minimax.ts";
export { MistralRoster } from "@/providers/mistral.ts";
export { MoonshotaiRoster } from "@/providers/moonshotai.ts";
export { OpenAIRoster } from "@/providers/openai.ts";
export { SakanaRoster } from "@/providers/sakana.ts";
export { VercelRoster } from "@/providers/vercel.ts";
export { GrokRoster } from "@/providers/xai.ts";
export { ZaiRoster } from "@/providers/zai.ts";

export { ProviderRosters } from "@/providers/index.ts";
export type {
  AudioProvider,
  ImageProvider,
  ModelIdOf,
  RosterProvider,
  VideoProvider
} from "@/providers/index.ts";

export type { VideoGen } from "@/video/index.ts";

declare global {
  interface JSON {
    parse<T = unknown>(
      text: string,
      reviver?: (this: any, key: string, value: any) => any
    ): T;
  }
  interface Body {
    json<T = unknown>(): Promise<T>;
  }
  interface ObjectConstructor {
    // PropertyKey -> string and number allowed, symbol disallowed (symbol can't be enumerable)
    keys<T = object>(
      o: T
    ): (keyof T extends infer K
      ? K extends string
        ? K
        : K extends number
          ? `${K}`
          : never
      : never)[];
  }
}

declare module "ws" {
  interface WebSocket {
    _socket: Socket;
  }
}
