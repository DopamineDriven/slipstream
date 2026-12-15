import type { AIChatResponseAudioGenFields } from "@/contract/audio.ts";
import type { InlineImageGenAggProps } from "@/contract/inline-image-gen.ts";
import type { LocalToolCapabilities } from "@/contract/local-tool-events.ts";
import type { ChatChunkAndResMsgBlock } from "@/contract/message-blocks.ts";
import type { AIChatResponsePosterSubFields } from "@/contract/poster.ts";
import type {
  AIChatRequestVideoGenFields,
  AIChatResponseVideoGenFields
} from "@/contract/video.ts";
import type { AIChatEventTypeUnion, UserMetadata } from "@/contract/workup.ts";
import type {
  AIChatRequestImgGenFields,
  AIChatResponseImgGenFieldsFinal
} from "@/image-gen/index.ts";
import type { AllModelsUnion } from "@/models.ts";
import type { ConversationSingleton } from "@/types.ts";
import type { CTR, DX, Rm, UTR } from "@/utils.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";

export interface AIChatResEntity<T extends `ai_chat_${AIChatEventTypeUnion}`> {
  type: T;
  conversationId: string;
  userMsgId: string;
  userId: string;
  chunk?: string;
  done: T extends "ai_chat_error" ? true : boolean;
  data?: string;
  provider?: Lowercase<$Enums.Provider>;
  title?: string;
  model?: string;
  systemPrompt?: string;
  temperature?: number;
  topP?: number;
  aiMsgId?: string;
  messageBlocks?: T extends "ai_chat_response"
    ? ChatChunkAndResMsgBlock[]
    : ChatChunkAndResMsgBlock;
  imgGenAttachmentId?: string;
  imgGenEnabled?: boolean;
  imgGenFields?: AIChatResponseImgGenFieldsFinal;
  videoGenEnabled?: boolean;
  videoGenFields?: AIChatResponseVideoGenFields;
  audioGenEnabled?: boolean;
  audioGenFields?: AIChatResponseAudioGenFields;
  inlineImgGenData?: T extends "ai_chat_chunk"
    ? InlineImageGenAggProps
    : InlineImageGenAggProps[];
}

export type AIChatRequest = {
  type: "ai_chat_request";
  /**
   * default: false
   */
  isNewChat: boolean;
  conversationId: string;
  prompt: string;
  provider: Lowercase<$Enums.Provider>;
  model?: AllModelsUnion;
  systemPrompt?: string;
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  hasProviderConfigured?: boolean;
  isDefaultProvider?: boolean;
  metadata?: UserMetadata;
  batchId?: string;
  sttBatchId?: string;
  videoGenEnabled?: boolean;
  imgGenEnabled?: boolean;
  audioGenEnabled?: boolean;
  imgGenFields?: AIChatRequestImgGenFields;
  localTools?: LocalToolCapabilities;
  videoGenFields?: AIChatRequestVideoGenFields;
};

export type AIChatInlineData = DX<
  CTR<AIChatResEntity<"ai_chat_inline_data">, "data">
>;

export type AIChatChunk = DX<
  AIChatResEntity<"ai_chat_chunk"> & {
    isThinking?: boolean;
    thinkingDuration?: number;
    thinkingText?: string;
  }
>;

export type AIChatResponse = DX<
  CTR<AIChatResEntity<"ai_chat_response">, "chunk"> & {
    /**
     * only contains a single message within, the most recent one (the ai model's response)
     */
    convo: ConversationSingleton<true>;
    usage?: number;
    thinkingDuration?: number;
    thinkingText?: string;
  }
>;

export type AIChatResponseDb = DX<
  Rm<CTR<AIChatResEntity<"ai_chat_response">, "chunk">, "imgGenFields"> & {
    usage?: number;
    thinkingDuration?: number;
    thinkingText?: string;
    responseOutput?: string;
    imgGenFields?: AIChatResponseImgGenFieldsFinal;
    audioGenFields?: AIChatResponseAudioGenFields;
    videoGenFields?: AIChatResponseVideoGenFields;
    posterFields?: AIChatResponsePosterSubFields;
    inlineImageGenAgg?: InlineImageGenAggProps[];
  }
>;

export type AIChatError = DX<
  Rm<AIChatResEntity<"ai_chat_error">, "chunk" | "data"> & {
    usage?: number;
    stopReason?: unknown;
    message: string;
  }
>;

export type AIChatEventUnion =
  AIChatChunk | AIChatError | AIChatInlineData | AIChatRequest | AIChatResponse;

export type AIChatEventRecord<T extends boolean = false> = UTR<
  AIChatEventUnion,
  "type",
  T
>;

export type AIChatRequestExtended = DX<
  Rm<AIChatRequest, "type"> & {
    userId: string;
    apiKey: string | null;
    keyId: string | null;
  }
>;

export type AIChatRequestFlexi<T> = Rm<AIChatRequest, "type"> & T;
