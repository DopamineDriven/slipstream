import type { SerializeBigInt } from "@/utils.ts";
import type {
  Account,
  Attachment,
  AttachmentBlock,
  AttachmentProvider,
  Audio,
  AudioGenJob,
  AudioGenOutput,
  AudioRef,
  ChessEngineConfig,
  ChessEngineSearch,
  ChessMatch,
  ChessMatchContext,
  ChessMatchPlayer,
  ChessPlayerCapabilities,
  ChessPositionAnalysis,
  ChessTool,
  ChessToolUse,
  ChessTurn,
  ChessTurnAttempt,
  ChessTurnBlock,
  ChessTurnRound,
  CliConfig,
  CliConversationActivity,
  Conversation,
  ConversationMemoryChunk,
  ConversationMemoryContext,
  ConversationMemoryStore,
  ConversationSettings,
  Dictation,
  Document,
  DocumentRef,
  HmemGetChunkTool,
  HmemSearchTool,
  HmemSearchToolResult,
  Image,
  ImageGenJob,
  ImageGenOutput,
  ImageRef,
  InlineImageGenOutput,
  Keyframe,
  LocalTooling,
  LocalToolingResult,
  Message,
  MessageBlock,
  MessageCitation,
  Poster,
  Profile,
  ProviderStore,
  ProviderStoreDocument,
  Session,
  Settings,
  TermOriginTool,
  TermOriginToolResult,
  ToolUse,
  TTSJob,
  User,
  UserKey,
  UserStore,
  UserStoreDoc,
  UserStoreDocAnnot,
  UserStoreDocChunk,
  UserStoreTool,
  UserStoreToolResult,
  Video,
  VideoGenJob,
  VideoGenOutput,
  VideoRef,
  VideoTrim,
  WebFetchTool,
  WebFetchToolResult,
  WebSearchTool,
  WebSearchToolResult
} from "@slipstream/db/node/generated/client";

export interface UserSingleton<T extends boolean = false> extends User {
  conversations?: ConversationSingleton<T>[];
  attachments?: AttachmentSingleton<T>[];
  keys?: UserKeySingleton<T>[];
  accounts?: AccountSingleton<T>[];
  sessions?: SessionSingleton<T>[];
  profile?: ProfileSingleton<T>;
  providerStores?: ProviderStoreSingleton<T>[];
  settings?: SettingsSingleton<T>;
  conversationMemoryStore?: ConversationMemoryStoreSingleton<T>;
  userStores?: UserStoreSingleton<T>[];
  cliConfig?: CliConfigSingleton<T>;
  cliConversationActivity?: CliConversationActivitySingleton<T>[];
  dictationJobs?: DictationSingleton<T>[];
  chessMatchContext?: ChessMatchContextSingleton<T>;
  chessMatches?: ChessMatchSingleton<T>[];
  chessMatchPlayers?: ChessMatchPlayerSingleton<T>[];
}

export interface AttachmentBlockSingleton<
  T extends boolean = false
> extends SerializeBigInt<AttachmentBlock, T> {
  attachment?: AttachmentSingleton<T>;
  audio?: AudioSingleton<T>;
  document?: DocumentSingleton<T>;
  image?: ImageSingleton<T>;
  video?: VideoSingleton<T>;
}

export interface AudioSingleton<T extends boolean = false> extends Audio {
  attBlock?: AttachmentBlockSingleton<T>;
  poster?: PosterSingleton<T>;
}

export interface DocumentSingleton<T extends boolean = false> extends Document {
  attBlock?: AttachmentBlockSingleton<T>;
}

export interface ImageSingleton<T extends boolean = false> extends Image {
  attBlock?: AttachmentBlockSingleton<T>;
}

export interface VideoSingleton<T extends boolean = false> extends Video {
  attBlock?: AttachmentBlockSingleton<T>;
  poster?: PosterSingleton<T>;
}

export interface AudioRefSingleton<T extends boolean = false> extends AudioRef {
  attachment?: AttachmentSingleton<T>;
  videoGenJob?: VideoGenJobSingleton<T>;
}

export interface ImageRefSingleton<T extends boolean = false> extends ImageRef {
  attachment?: AttachmentSingleton<T>;
  audioGenJob?: AudioGenJobSinglton<T>;
  firstFrameForVideoGenJob?: VideoGenJobSingleton<T>;
  imageGenJob?: ImageGenJobSingleton<T>;
  lastFrameForVideoGenJob?: VideoGenJobSingleton<T>;
  sourceForVideoGenJob?: VideoGenJobSingleton<T>;
  videoGenJob?: VideoGenJobSingleton<T>;
}

export interface KeyframeSingleton<T extends boolean = false> extends Keyframe {
  attachment?: AttachmentSingleton<T>;
  videoGenJob?: VideoGenJobSingleton<T>;
}

export interface VideoTrimSingleton<
  T extends boolean = false
> extends VideoTrim {
  attachment?: AttachmentSingleton<T>;
}

export interface DocumentRefSingleton<
  T extends boolean = false
> extends DocumentRef {
  attachment?: AttachmentSingleton<T>;
  audioGenJob?: AudioGenJobSinglton<T>;
  imageGenJob?: ImageGenJobSingleton<T>;
  videoGenJob?: VideoGenJobSingleton<T>;
}

export interface VideoRefSingleton<T extends boolean = false> extends VideoRef {
  sourceForVideoGenJob?: VideoGenJobSingleton<T>;
  attachment?: AttachmentSingleton<T>;
  imageGenJob?: ImageGenJobSingleton<T>;
  videoGenJob?: VideoGenJobSingleton<T>;
}

export interface CliConfigSingleton<
  T extends boolean = false
> extends CliConfig {
  user?: UserSingleton<T>;
}

export interface CliConversationActivitySingleton<
  T extends boolean = false
> extends CliConversationActivity {
  user?: UserSingleton<T>;
  conversation?: ConversationSingleton<T>;
}

export interface PosterSingleton<T extends boolean = false> extends Poster {
  attachment?: AttachmentSingleton<T>;
  videoGenOutput?: VideoGenOutputSingleton<T>;
  video?: VideoSingleton<T>;
  audio?: AudioSingleton<T>;
}

export interface SessionSingleton<T extends boolean = false> extends Session {
  user?: UserSingleton<T>;
}

export interface AccountSingleton<T extends boolean = false> extends Account {
  user?: UserSingleton<T>;
}

export interface ProfileSingleton<T extends boolean = false> extends Profile {
  user?: UserSingleton<T>;
}

export interface SettingsSingleton<T extends boolean = false> extends Settings {
  user?: UserSingleton<T>;
}

export interface InlineImageGenOutputSingleton<
  T extends boolean = false
> extends InlineImageGenOutput {
  attachment?: AttachmentSingleton<T>;
}

export interface DictationSingleton<
  T extends boolean = false
> extends Dictation {
  user?: UserSingleton<T>;
  conversation?: ConversationSingleton<T>;
  message?: MessageSingleton<T>;
}

export interface VideoGenOutputSingleton<
  T extends boolean = false
> extends VideoGenOutput {
  job?: VideoGenJobSingleton<T>;
  attachment?: AttachmentSingleton<T>;
  poster?: PosterSingleton<T>;
}

export interface VideoGenJobSingleton<
  T extends boolean = false
> extends SerializeBigInt<VideoGenJob, T> {
  audioRefs?: AudioRefSingleton<T>[];
  documentRefs?: DocumentRefSingleton<T>[];
  keyframes?: KeyframeSingleton<T>[];
  requestMessage?: MessageSingleton<T>;
  userKey?: UserKeySingleton<T>;
  output?: VideoGenOutputSingleton<T>;
  imageRefs?: ImageRefSingleton<T>[];
  sourceImage?: ImageRefSingleton<T>;
  lastFrame?: ImageRefSingleton<T>;
  firstFrame?: ImageRefSingleton<T>;
  sourceVideo?: VideoRefSingleton<T>;
  videoRefs?: VideoRefSingleton<T>[];
}

export interface UserStoreSingleton<
  T extends boolean = false
> extends SerializeBigInt<UserStore, T> {
  user?: UserSingleton<T>;
  docs?: UserStoreDocSingleton<T>[];
}

export interface UserStoreDocSingleton<
  T extends boolean = false
> extends SerializeBigInt<UserStoreDoc, T> {
  store?: UserStoreSingleton<T>;
  attachment?: AttachmentSingleton<T>;
  annots?: UserStoreDocAnnotSingleton<T>[];
  linkedFromAnnots?: UserStoreDocAnnotSingleton<T>[];
  chunks?: UserStoreDocChunkSingleton<T>[];
}

export interface TTSJobSingleton<
  T extends boolean = false
> extends SerializeBigInt<TTSJob, T> {
  message?: MessageSingleton<T>;
  attachment?: AttachmentSingleton<T>;
}

export interface UserStoreDocAnnotSingleton<
  T extends boolean = false
> extends UserStoreDocAnnot {
  doc?: UserStoreDocSingleton<T>;
  linkedDoc?: UserStoreDocSingleton<T>;
}

export interface UserStoreDocChunkSingleton<
  T extends boolean = false
> extends UserStoreDocChunk {
  doc?: UserStoreDocSingleton<T>;
  toolResults?: UserStoreToolResultSingleton<T>[];
}

export interface AttachmentProviderSingleton<
  T extends boolean = false
> extends SerializeBigInt<AttachmentProvider, T> {
  attachment?: AttachmentSingleton<T>;
  userKey?: UserKeySingleton<T>;
}
export interface MessageBlockSingleton<
  T extends boolean = false
> extends MessageBlock {
  message?: MessageSingleton<T>;
  attachments?: AttachmentSingleton<T>[];
  toolUses?: ToolUseSingleton<T>[];
  citations?: MessageCitationSingleton<T>[];
  termOriginResults?: TermOriginToolResultSingleton<T>[];
}

export interface ProviderStoreSingleton<
  T extends boolean = false
> extends SerializeBigInt<ProviderStore, T> {
  docs?: ProviderStoreDocumentSingleton<T>[];
}

export interface ProviderStoreDocumentSingleton<
  T extends boolean = false
> extends SerializeBigInt<ProviderStoreDocument, T> {
  store?: ProviderStoreSingleton<T>;
  attachment?: AttachmentSingleton<T>;
}

export interface ConversationMemoryStoreSingleton<
  T extends boolean = false
> extends SerializeBigInt<ConversationMemoryStore, T> {
  contexts?: ConversationMemoryContextSingleton<T>[];
}

export interface ConversationMemoryContextSingleton<
  T extends boolean = false
> extends ConversationMemoryContext {
  memoryStore?: ConversationMemoryStoreSingleton<T>;
  conversation?: ConversationSingleton<T>;
  memoryChunks?: ConversationMemoryChunkSingleton<T>[];
}
export interface ConversationMemoryChunkSingleton<
  T extends boolean = false
> extends SerializeBigInt<ConversationMemoryChunk, T> {
  context?: ConversationMemoryContextSingleton<T>;
  messages?: MessageSingleton<T>[];
  hmemSearchResults?: HmemSearchToolResultSingleton<T>[];
  hmemGetChunks?: HmemGetChunkToolSingleton<T>[];
}

export interface ConvoSettingsSingleton<
  T extends boolean = false
> extends ConversationSettings {
  conversation?: ConversationSingleton<T>;
}

export interface ImageGenJobSingleton<
  T extends boolean = boolean
> extends ImageGenJob {
  outputs?: ImageGenOutputSingleton<T>[];
  userKey?: UserKeySingleton<T>;
  requestMessage?: MessageSingleton<T>;
  documentRefs?: DocumentRefSingleton<T>[];
  imageRefs?: ImageRefSingleton<T>[];
  videoRefs?: VideoRefSingleton<T>[];
}

export interface AudioGenOutputSingleton<
  T extends boolean = false
> extends AudioGenOutput {
  job?: AudioGenJobSinglton<T>;
}

export interface AudioGenJobSinglton<
  T extends boolean = false
> extends AudioGenJob {
  output?: AudioGenOutputSingleton<T>;
  userKey?: UserKeySingleton<T>;
  requestMessage?: MessageSingleton<T>;
  imageRefs?: ImageRefSingleton<T>[];
  documentRefs?: DocumentRefSingleton<T>[];
}

export interface ImageGenOutputSingleton<
  T extends boolean = false
> extends ImageGenOutput {
  job?: ImageGenJobSingleton<T>;
}

export interface AttachmentSingleton<
  T extends boolean = false
> extends SerializeBigInt<Attachment, T> {
  providerLinks?: AttachmentProviderSingleton<T>[];
  providerStoreDocs?: ProviderStoreDocumentSingleton<T>[];
  imageGenOutput: ImageGenOutputSingleton<T> | null;
  audioGenOutput: AudioGenOutputSingleton<T> | null;
  videoGenOutput: VideoGenOutputSingleton<T> | null;
  userStoreDoc?: UserStoreDocSingleton<T>;
  ttsJob?: TTSJobSingleton<T>;
  dictationJobs?: DictationSingleton<T>[];
  inlineImageGenOutput?: InlineImageGenOutputSingleton<T>;
  messageBlock?: MessageBlockSingleton<T>;
  poster?: PosterSingleton<T>;
  imageRefs?: ImageRefSingleton<T>[];
  videoRefs?: VideoRefSingleton<T>[];
  audioRefs?: AudioRefSingleton<T>[];
  documentRefs?: DocumentRefSingleton<T>[];
  keyframes?: KeyframeSingleton<T>[];
  videoTrim?: VideoTrimSingleton<T>;
  parentAttachment?: AttachmentSingleton<T>;
  childAttachments?: AttachmentSingleton<T>[];
  derivedAttachments?: AttachmentSingleton<T>[];
  rootAttachment?: AttachmentSingleton<T>;
  attBlocks?: AttachmentBlockSingleton<T>[];
  citations?: MessageCitationSingleton<T>[];
}

export interface UserKeySingleton<T extends boolean = false> extends UserKey {
  user?: UserSingleton<T>;
  messages?: MessageSingleton<T>[];
  imageGenJobs?: ImageGenJobSingleton<T>[];
  audioGenJobs?: AudioGenJobSinglton<T>[];
  videoGenJobs?: VideoGenJobSingleton<T>[];
  attachmentProviders?: AttachmentProviderSingleton<T>[];
}

export interface MessageSingleton<T extends boolean = false> extends Message {
  imageGenJob?: ImageGenJobSingleton<T> | null;
  audioGenJob?: AudioGenJobSinglton<T> | null;
  videoGenJob?: VideoGenJobSingleton<T> | null;
  userKey?: UserKeySingleton<T> | null;
  attachments: AttachmentSingleton<T>[];
  conversationMemoryChunk?: ConversationMemoryChunkSingleton<T>;
  ttsJob?: TTSJobSingleton<T>;
  messageBlocks?: MessageBlockSingleton<T>[];
  citations?: MessageCitationSingleton<T>[];
}

export interface ConversationSingleton<
  T extends boolean = false
> extends Conversation {
  conversationSettings: ConvoSettingsSingleton<T> | null;
  messages: MessageSingleton<T>[];
  attachments?: AttachmentSingleton<T>[];
  user?: UserSingleton<T>;
  conversationContextState?: ConversationMemoryContextSingleton<T>;
  cliConversationActivity?: CliConversationActivitySingleton<T>[];
  dictationJobs?: DictationSingleton<T>[];
  chessMatches?: ChessMatchSingleton<T>[];
}

export interface ConversationSingletonOneOff<
  T extends boolean = false
> extends ConversationSingleton<T> {
  apiKey?: string | null;
}

export interface ChessMatchContextSingleton<
  T extends boolean = false
> extends ChessMatchContext {
  user?: UserSingleton<T>;
  matches?: ChessMatchSingleton<T>[];
}

export interface ChessMatchSingleton<
  T extends boolean = false
> extends ChessMatch {
  context?: ChessMatchContextSingleton<T>;
  conversation?: ConversationSingleton<T>;
  players?: ChessMatchPlayerSingleton<T>[];
  analyses?: ChessPositionAnalysisSingleton<T>[];
  turns?: ChessTurnSingleton<T>[];
}

export interface ChessEngineConfigSingleton<
  T extends boolean = false
> extends SerializeBigInt<ChessEngineConfig, T> {
  players?: ChessMatchPlayerSingleton<T>[];
  searches?: ChessEngineSearchSingleton<T>[];
  analyses?: ChessPositionAnalysisSingleton<T>[];
}

export interface ChessPositionAnalysisSingleton<
  T extends boolean = false
> extends SerializeBigInt<ChessPositionAnalysis, T> {
  engineConfig?: ChessEngineConfigSingleton<T>;
  match?: ChessMatchSingleton<T>;
  hintTurns?: ChessTurnSingleton<T>[];
  hintTools?: ChessToolSingleton<T>[];
}

export interface ChessEngineSearchSingleton<
  T extends boolean = false
> extends SerializeBigInt<ChessEngineSearch, T> {
  engineConfig?: ChessEngineConfigSingleton<T>;
  attempt?: ChessTurnAttemptSingleton<T>;
}

export interface ChessMatchPlayerSingleton<
  T extends boolean = false
> extends ChessMatchPlayer {
  engineConfig?: ChessEngineConfigSingleton<T>;
  match?: ChessMatchSingleton<T>;
  turns?: ChessTurnSingleton<T>[];
  capabilities?: ChessPlayerCapabilitiesSingleton<T>;
}

export interface ChessTurnSingleton<
  T extends boolean = false
> extends ChessTurn {
  match?: ChessMatchSingleton<T>;
  player?: ChessMatchPlayerSingleton<T>;
  attempts?: ChessTurnAttemptSingleton<T>[];
  hintAnalysis?: ChessPositionAnalysisSingleton<T>;
  tools?: ChessToolSingleton<T>[];
}

export interface ChessTurnAttemptSingleton<
  T extends boolean = false
> extends ChessTurnAttempt {
  turn?: ChessTurnSingleton<T>;
  engineSearch?: ChessEngineSearchSingleton<T>;
  blocks?: ChessTurnBlockSingleton<T>[];
  rounds?: ChessTurnRoundSingleton<T>[];
  toolUses?: ChessToolUseSingleton<T>[];
}

export interface ChessTurnRoundSingleton<
  T extends boolean = false
> extends ChessTurnRound {
  attempt?: ChessTurnAttemptSingleton<T>;
  blocks?: ChessTurnBlockSingleton<T>[];
}

export interface ChessTurnBlockSingleton<
  T extends boolean = false
> extends ChessTurnBlock {
  attempt?: ChessTurnAttemptSingleton<T>;
  turnRound?: ChessTurnRoundSingleton<T>;
  toolUses?: ChessToolUseSingleton<T>[];
}

export interface ChessPlayerCapabilitiesSingleton<
  T extends boolean = false
> extends ChessPlayerCapabilities {
  player?: ChessMatchPlayerSingleton<T>;
}

export interface ChessToolSingleton<
  T extends boolean = false
> extends ChessTool {
  toolUse?: ChessToolUseSingleton<T>;
  turn?: ChessTurnSingleton<T>;
  analysis?: ChessPositionAnalysisSingleton<T>;
}

export interface ChessToolUseSingleton<
  T extends boolean = false
> extends ChessToolUse {
  tool?: ChessToolSingleton<T>;
  attempt?: ChessTurnAttemptSingleton<T>;
  turnBlock?: ChessTurnBlockSingleton<T>;
}

export interface ToolUseSingleton<T extends boolean = false> extends ToolUse {
  citations?: MessageCitationSingleton<T>[];
  messageBlock?: MessageBlockSingleton<T>;
  hmemSearch?: HmemSearchToolSingleton<T>;
  hmemGetChunk?: HmemGetChunkToolSingleton<T>;
  termOrigin?: TermOriginToolSingleton<T>;
  local?: LocalToolingSingleton<T>;
  userStore?: UserStoreToolSingleton<T>;
  webFetch?: WebFetchToolSingleton<T>;
  webSearch?: WebSearchToolSingleton<T>;
}

export interface HmemGetChunkToolSingleton<
  T extends boolean = false
> extends HmemGetChunkTool {
  chunk?: ConversationMemoryChunkSingleton<T>;
  toolUse?: ToolUseSingleton<T>;
}

export interface HmemSearchToolSingleton<
  T extends boolean = false
> extends HmemSearchTool {
  results?: HmemSearchToolResultSingleton<T>[];
  toolUse?: ToolUseSingleton<T>;
}

export interface HmemSearchToolResultSingleton<
  T extends boolean = false
> extends HmemSearchToolResult {
  hmemSearchTool?: HmemSearchToolSingleton<T>;
  chunk?: ConversationMemoryChunkSingleton<T>;
}

export interface LocalToolingSingleton<
  T extends boolean = false
> extends LocalTooling {
  toolUse?: ToolUseSingleton<T>;
  results?: LocalToolingResultSingleton<T>[];
}

export interface LocalToolingResultSingleton<
  T extends boolean = false
> extends LocalToolingResult {
  localTooling?: LocalToolingSingleton<T>;
}

export interface MessageCitationSingleton<
  T extends boolean = false
> extends MessageCitation {
  message?: MessageSingleton<T>;
  messageBlock?: MessageBlockSingleton<T>;
  attachment?: AttachmentSingleton<T>;
  toolUse?: ToolUseSingleton<T>;
}

export interface UserStoreToolSingleton<
  T extends boolean = false
> extends UserStoreTool {
  toolUse?: ToolUseSingleton<T>;
  results?: UserStoreToolResultSingleton<T>[];
}

export interface UserStoreToolResultSingleton<
  T extends boolean = false
> extends UserStoreToolResult {
  chunk?: UserStoreDocChunkSingleton<T>;
  userStoreTool?: UserStoreToolSingleton<T>;
}

export interface TermOriginToolSingleton<
  T extends boolean = false
> extends TermOriginTool {
  toolUse?: ToolUseSingleton<T>;
  results?: TermOriginToolResultSingleton<T>[];
}

export interface TermOriginToolResultSingleton<
  T extends boolean = false
> extends TermOriginToolResult {
  termOriginTool?: TermOriginToolSingleton<T>;
  messageBlock?: MessageBlockSingleton<T>;
}

export interface WebFetchToolSingleton<
  T extends boolean = false
> extends WebFetchTool {
  toolUse?: ToolUseSingleton<T>;
  results?: WebFetchToolResultSingleton<T>[];
}

export interface WebFetchToolResultSingleton<
  T extends boolean = false
> extends WebFetchToolResult {
  webFetchTool?: WebFetchToolSingleton<T>;
}

export interface WebSearchToolSingleton<
  T extends boolean = false
> extends WebSearchTool {
  toolUse?: ToolUseSingleton<T>;
  results?: WebSearchToolResultSingleton<T>[];
}

export interface WebSearchToolResultSingleton<
  T extends boolean = false
> extends WebSearchToolResult {
  webSearchTool?: WebSearchToolSingleton<T>;
}
