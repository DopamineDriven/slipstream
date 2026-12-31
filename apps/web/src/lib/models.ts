import type {
  AlibabaDisplayNameUnion,
  AlibabaModelIdUnion,
  AllModelsUnion,
  AnthropicDisplayNameUnion,
  AnthropicModelIdUnion,
  CohereDisplayNameUnion,
  CohereModelIdUnion,
  DeepSeekDisplayNameUnion,
  DeepSeekModelIdUnion,
  GeminiDisplayNameUnion,
  GeminiModelIdUnion,
  GetModelUtilRT,
  GrokDisplayNameUnion,
  GrokModelIdUnion,
  KimiDisplayNameUnion,
  KimiModelIdUnion,
  MetaDisplayNameUnion,
  MetaModelIdUnion,
  MiniMaxDisplayNameUnion,
  MiniMaxModelIdUnion,
  MistralDisplayNameUnion,
  MistralModelIdUnion,
  OpenAiDisplayNameUnion,
  OpenAIModelIdUnion,
  Provider,
  SakanaDisplayNameUnion,
  SakanaModelIdUnion,
  VercelDisplayNameUnion,
  VercelModelIdUnion,
  ZaiDisplayNameUnion,
  ZaiModelIdUnion
} from "@slipstream/types";
import {
  defaultModelDisplayNameByProvider,
  defaultModelIdByProvider,
  getDisplayNameByModelId,
  getModelIdByDisplayName,
  providerModelChatApi
} from "@slipstream/types";
import { imgCtx } from "@/lib/img-ctx";
import {
  ClaudeIcon,
  CohereIconCurrentColor as CohereIcon,
  DeepSeek,
  GeminiIcon,
  Kimi,
  MetaIcon,
  MinimaxIcon,
  MistralIcon,
  OpenAiIcon,
  QwenIcon,
  SakanaIcon,
  VercelIcon as v0Icon,
  XAiIcon,
  Zai
} from "@d0paminedriven/icons";

export const providerMetadata = {
  openai: {
    name: "OpenAI",
    icon: OpenAiIcon,
    color: "#10a37f",
    description: "Advanced language models from OpenAI"
  },
  gemini: {
    name: "Google Gemini",
    icon: GeminiIcon,
    color: "#4285f4",
    description: "Google's multimodal AI models"
  },
  grok: {
    name: "xAI Grok",
    icon: XAiIcon,
    color: "#000000",
    description: "xAI's conversational AI models"
  },
  anthropic: {
    name: "Anthropic Claude",
    icon: ClaudeIcon,
    color: "#d97706",
    description: "Anthropic's helpful, harmless, and honest AI"
  },
  meta: {
    name: "Meta",
    icon: MetaIcon,
    description: "Industry Leading, Open-Source AI",
    color: "#0081FB"
  },
  mistral: {
    name: "Mistral AI",
    icon: MistralIcon,
    description: "Open and Portable Generative AI",
    color: "#FF7000"
  },
  cohere: {
    name: "Cohere",
    icon: CohereIcon,
    color: "#FF7759",
    description: "Enterprise AI Built for Retrieval and Reasoning"
  },
  vercel: {
    name: "Vercel v0",
    icon: v0Icon,
    color: "#000000",
    description: "The AI Powered App Builder."
  },
  deepseek: {
    name: "DeepSeek",
    icon: DeepSeek,
    color: "#4D6BFE",
    description: "Open-Weight Reasoning and Coding Models"
  },
  moonshotai: {
    name: "Moonshot AI",
    icon: Kimi,
    color: "#4645F5",
    description: "Agentic AI for Deep Tool Use"
  },
  zai: {
    name: "Z.ai",
    icon: Zai,
    color: "#3B5CFF",
    description: "Open-Source GLM Models for Coding and Agents"
  },
  sakana: {
    name: "Sakana",
    icon: SakanaIcon,
    color: "#E10600",
    description: "Building Frontier AI in Japan"
  },
  alibaba: {
    name: "Alibaba",
    icon: QwenIcon,
    color: "#615CED",
    description: "Alibaba's Qwen foundation models"
  },
  minimax: {
    name: "MiniMax",
    icon: MinimaxIcon,
    color: "#B4393C",
    description: "MiniMax's multimodal and agentic AI models"
  }
} as const;

export type DisplayNameWorkup<T extends Provider> = T extends "openai"
  ? ReturnType<typeof getDisplayNameByModelId<T, OpenAIModelIdUnion>>
  : T extends "anthropic"
    ? ReturnType<typeof getDisplayNameByModelId<T, AnthropicModelIdUnion>>
    : T extends "grok"
      ? ReturnType<typeof getDisplayNameByModelId<T, GrokModelIdUnion>>
      : T extends "gemini"
        ? ReturnType<typeof getDisplayNameByModelId<T, GeminiModelIdUnion>>
        : T extends "meta"
          ? ReturnType<typeof getDisplayNameByModelId<T, MetaModelIdUnion>>
          : T extends "vercel"
            ? ReturnType<typeof getDisplayNameByModelId<T, VercelModelIdUnion>>
            : T extends "mistral"
              ? ReturnType<
                  typeof getDisplayNameByModelId<T, MistralModelIdUnion>
                >
              : T extends "cohere"
                ? ReturnType<
                    typeof getDisplayNameByModelId<T, CohereModelIdUnion>
                  >
                : T extends "deepseek"
                  ? ReturnType<
                      typeof getDisplayNameByModelId<T, DeepSeekModelIdUnion>
                    >
                  : T extends "moonshotai"
                    ? ReturnType<
                        typeof getDisplayNameByModelId<T, KimiModelIdUnion>
                      >
                    : T extends "zai"
                      ? ReturnType<
                          typeof getDisplayNameByModelId<T, ZaiModelIdUnion>
                        >
                      : T extends "minimax"
                        ? ReturnType<
                            typeof getDisplayNameByModelId<
                              T,
                              MiniMaxModelIdUnion
                            >
                          >
                        : T extends "alibaba"
                          ? ReturnType<
                              typeof getDisplayNameByModelId<
                                T,
                                AlibabaModelIdUnion
                              >
                            >
                          : T extends "sakana"
                            ? ReturnType<
                                typeof getDisplayNameByModelId<
                                  T,
                                  SakanaModelIdUnion
                                >
                              >
                            : never;

export type ModelIdWorkup<T extends Provider> = T extends "openai"
  ? ReturnType<typeof getModelIdByDisplayName<T, OpenAiDisplayNameUnion>>
  : T extends "anthropic"
    ? ReturnType<typeof getModelIdByDisplayName<T, AnthropicDisplayNameUnion>>
    : T extends "grok"
      ? ReturnType<typeof getModelIdByDisplayName<T, GrokDisplayNameUnion>>
      : T extends "gemini"
        ? ReturnType<typeof getModelIdByDisplayName<T, GeminiDisplayNameUnion>>
        : T extends "meta"
          ? ReturnType<typeof getModelIdByDisplayName<T, MetaDisplayNameUnion>>
          : T extends "vercel"
            ? ReturnType<
                typeof getModelIdByDisplayName<T, VercelDisplayNameUnion>
              >
            : T extends "mistral"
              ? ReturnType<
                  typeof getModelIdByDisplayName<T, MistralDisplayNameUnion>
                >
              : T extends "cohere"
                ? ReturnType<
                    typeof getModelIdByDisplayName<T, CohereDisplayNameUnion>
                  >
                : T extends "deepseek"
                  ? ReturnType<
                      typeof getModelIdByDisplayName<
                        T,
                        DeepSeekDisplayNameUnion
                      >
                    >
                  : T extends "moonshotai"
                    ? ReturnType<
                        typeof getModelIdByDisplayName<T, KimiDisplayNameUnion>
                      >
                    : T extends "zai"
                      ? ReturnType<
                          typeof getModelIdByDisplayName<T, ZaiDisplayNameUnion>
                        >
                      : T extends "minimax"
                        ? ReturnType<
                            typeof getModelIdByDisplayName<
                              T,
                              MiniMaxDisplayNameUnion
                            >
                          >
                        : T extends "alibaba"
                          ? ReturnType<
                              typeof getModelIdByDisplayName<
                                T,
                                AlibabaDisplayNameUnion
                              >
                            >
                          : T extends "sakana"
                            ? ReturnType<
                                typeof getModelIdByDisplayName<
                                  T,
                                  SakanaDisplayNameUnion
                                >
                              >
                            : never;
/**
 * use this in client components where the select options are
 * the display names (the keys of the object) which, on select, outputs the
 * respective model id (the value for the model expected by the ws-server for ai_chat_request arguments)
 */
export type ModelSelection = {
  provider: Provider;
  displayName: string;
  modelId: string;
};

export type ModelSelectionAlt<T extends Provider> = {
  provider: T;
  displayName: DisplayNameWorkup<T>;
  modelId: ModelIdWorkup<T>;
};

export const defaultModelByProvider = defaultModelDisplayNameByProvider;

export { defaultModelIdByProvider };

export let defaultProvider: Provider;
export const defaultModelSelection: ModelSelection = {
  provider: (defaultProvider = "anthropic"),
  displayName: defaultModelByProvider[defaultProvider],
  modelId:
    defaultProvider === "anthropic"
      ? getModelIdByDisplayName(
          (defaultProvider = "anthropic"),
          defaultModelByProvider[defaultProvider]
        )
      : defaultProvider === "gemini"
        ? getModelIdByDisplayName(
            (defaultProvider = "gemini"),
            defaultModelByProvider[defaultProvider]
          )
        : defaultProvider === "grok"
          ? getModelIdByDisplayName(
              (defaultProvider = "grok"),
              defaultModelByProvider[defaultProvider]
            )
          : defaultProvider === "meta"
            ? getModelIdByDisplayName(
                (defaultProvider = "meta"),
                defaultModelByProvider[defaultProvider]
              )
            : defaultProvider === "vercel"
              ? getModelIdByDisplayName(
                  (defaultProvider = "vercel"),
                  defaultModelByProvider[defaultProvider]
                )
              : defaultProvider === "mistral"
                ? getModelIdByDisplayName(
                    (defaultProvider = "mistral"),
                    defaultModelByProvider[defaultProvider]
                  )
                : defaultProvider === "cohere"
                  ? getModelIdByDisplayName(
                      (defaultProvider = "cohere"),
                      defaultModelByProvider[defaultProvider]
                    )
                  : defaultProvider === "deepseek"
                    ? getModelIdByDisplayName(
                        (defaultProvider = "deepseek"),
                        defaultModelByProvider[defaultProvider]
                      )
                    : defaultProvider === "moonshotai"
                      ? getModelIdByDisplayName(
                          (defaultProvider = "moonshotai"),
                          defaultModelByProvider[defaultProvider]
                        )
                      : defaultProvider === "zai"
                        ? getModelIdByDisplayName(
                            (defaultProvider = "zai"),
                            defaultModelByProvider[defaultProvider]
                          )
                        : defaultProvider === "minimax"
                          ? getModelIdByDisplayName(
                              (defaultProvider = "minimax"),
                              defaultModelByProvider[defaultProvider]
                            )
                          : defaultProvider === "alibaba"
                            ? getModelIdByDisplayName(
                                (defaultProvider = "alibaba"),
                                defaultModelByProvider[defaultProvider]
                              )
                            : defaultProvider === "sakana"
                              ? getModelIdByDisplayName(
                                  (defaultProvider = "sakana"),
                                  defaultModelByProvider[defaultProvider]
                                )
                              : getModelIdByDisplayName(
                                  (defaultProvider = "openai"),
                                  defaultModelByProvider[defaultProvider]
                                )
};
export function getModelDisplayName(
  toProvider: Provider,
  modelId: string | null
) {
  // a retired model keeps its own name. The historic maps hold every current
  // name too, so they are read first; an id in none of them falls through to
  // the roster below, which answers with the provider's default
  if (modelId) {
    if (toProvider === "openai" && imgCtx.filterForOpenAIHistoric(modelId)) {
      return imgCtx.OPENAI_NAME_OVERRIDES_HISTORIC[modelId];
    } else if (
      toProvider === "anthropic" &&
      imgCtx.filterForAnthropicHistoric(modelId)
    ) {
      return imgCtx.ANTHROPIC_NAME_OVERRIDES_HISTORIC[modelId];
    } else if (
      toProvider === "gemini" &&
      imgCtx.filterForGeminiHistoric(modelId)
    ) {
      return imgCtx.GEMINI_NAME_OVERRIDES_HISTORIC[modelId];
    } else if (toProvider === "grok" && imgCtx.filterForGrokHistoric(modelId)) {
      return imgCtx.GROK_NAME_OVERRIDES_HISTORIC[modelId];
    } else if (toProvider === "meta" && imgCtx.filterForMetaHistoric(modelId)) {
      return imgCtx.META_NAME_OVERRIDES_HISTORIC[modelId];
    }
  }
  const model = (modelId ??
    defaultModelIdByProvider[toProvider]) as AllModelsUnion;

  return toProvider === "anthropic"
    ? getDisplayNameByModelId(toProvider, model as AnthropicModelIdUnion)
    : toProvider === "gemini"
      ? getDisplayNameByModelId(toProvider, model as GeminiModelIdUnion)
      : toProvider === "grok"
        ? getDisplayNameByModelId(toProvider, model as GrokModelIdUnion)
        : toProvider === "meta"
          ? getDisplayNameByModelId(toProvider, model as MetaModelIdUnion)
          : toProvider === "vercel"
            ? getDisplayNameByModelId(toProvider, model as VercelModelIdUnion)
            : toProvider === "mistral"
              ? getDisplayNameByModelId(
                  toProvider,
                  model as MistralModelIdUnion
                )
              : toProvider === "cohere"
                ? getDisplayNameByModelId(
                    toProvider,
                    model as CohereModelIdUnion
                  )
                : toProvider === "deepseek"
                  ? getDisplayNameByModelId(
                      toProvider,
                      model as DeepSeekModelIdUnion
                    )
                  : toProvider === "zai"
                    ? getDisplayNameByModelId(
                        toProvider,
                        model as ZaiModelIdUnion
                      )
                    : toProvider === "moonshotai"
                      ? getDisplayNameByModelId(
                          toProvider,
                          model as KimiModelIdUnion
                        )
                      : toProvider === "alibaba"
                        ? getDisplayNameByModelId(
                            toProvider,
                            model as AlibabaModelIdUnion
                          )
                        : toProvider === "minimax"
                          ? getDisplayNameByModelId(
                              toProvider,
                              model as MiniMaxModelIdUnion
                            )
                          : toProvider === "sakana"
                            ? getDisplayNameByModelId(
                                toProvider,
                                model as SakanaModelIdUnion
                              )
                            : toProvider === "openai"
                              ? getDisplayNameByModelId(
                                  toProvider,
                                  model as OpenAIModelIdUnion
                                )
                              : getDisplayNameByModelId(
                                  "openai",
                                  model as OpenAIModelIdUnion
                                );
}

export const getModel = <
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
        providerModelChatApi[xTarget].includes(model as GetModelUtilRT<"grok">)
      ) {
        return model;
      } else return "grok-4.6" as const as NonNullable<K>;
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
        providerModelChatApi[xTarget].includes(model as GetModelUtilRT<"meta">)
      ) {
        return model;
      } else return "muse-spark-1.3" as const as NonNullable<K>;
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
      } else return "kimi-3" as const as NonNullable<K>;
    }
    case "zai": {
      if (
        model &&
        providerModelChatApi[xTarget].includes(model as GetModelUtilRT<"zai">)
      ) {
        return model;
      } else return "glm-5.3" as const as NonNullable<K>;
    }
    case "alibaba": {
      if (
        model &&
        providerModelChatApi[xTarget].includes(
          model as GetModelUtilRT<"alibaba">
        )
      ) {
        return model;
      } else return "qwen3.7-max" as const as NonNullable<K>;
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
      } else return "gpt-6-sol" as const as NonNullable<K>;
    }
  }
};
