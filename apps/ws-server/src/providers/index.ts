import type { AlibabaService } from "@/alibaba/index.ts";
import type { AnthropicService } from "@/anthropic/index.ts";
import type { CohereService } from "@/cohere/index.ts";
import type { DeepSeekService } from "@/deepseek/index.ts";
import type { GeminiService } from "@/gemini/index.ts";
import type { KimiService } from "@/kimi/index.ts";
import type { MetaService } from "@/meta/index.ts";
import type { MiniMaxService } from "@/minimax/index.ts";
import type { MistralService } from "@/mistral/index.ts";
import type {
  ProviderEntry,
  ProviderOpts,
  ServiceFromProvider
} from "@/mixins/index.ts";
import type { OpenAIService } from "@/openai/index.ts";
import type { SakanaService } from "@/sakana/index.ts";
import type { v0Service } from "@/vercel/index.ts";
import type { xAIService } from "@/xai/index.ts";
import type { ZaiService } from "@/zai/index.ts";
import {
  AlibabaMixin,
  AnthropicMixin,
  CohereMixin,
  DeepSeekMixin,
  GeminiMixin,
  GrokMixin,
  KimiMixin,
  MetaMixin,
  MiniMaxMixin,
  MistralMixin,
  OpenAIMixin,
  ProviderBaseMixin,
  SakanaMixin,
  VercelMixin,
  ZaiMixin
} from "@/mixins/index.ts";
import type { Provider } from "@slipstream/types";

export type ProviderProps<P extends Provider> = {
  [K in P]: ServiceFromProvider<K> | undefined;
}[P];

export class ProviderStore<M extends Provider = Provider> {
  #store = {} as { [K in M]?: ProviderEntry<K> };

  set(provider: M, entry: ProviderEntry<M>) {
    if (typeof this.#store?.[provider] !== "undefined")
      this.#store[provider] = entry;
    return this;
  }
  
  get(provider: M) {
    return this.#store[provider];
  }

  getInstance(provider: M) {
    return this.#store[provider]?.instance;
  }

  initializeProvider<const P extends M>(
    provider: P,
    instance: ServiceFromProvider<typeof provider>,
    hasProviderApiKeySet = false
  ) {
    const now = performance.now();

    const existing = this.get(provider);
    if (existing) {
      Object.assign(existing, {
        instance,
        initialized: true,
        initTime: now,
        hasProviderApiKeySet
      });
      return this;
    } else {
      this.set(provider, {
        provider,
        instance,
        hasProviderApiKeySet,
        available: true,
        initialized: true,
        lastAccessed: now,
        initTime: now
      } satisfies ProviderEntry<typeof provider>);
      return this;
    }
  }
}

class ProviderServiceBase {
  public readonly providers = [
    "anthropic",
    "mistral",
    "cohere",
    "gemini",
    "grok",
    "meta",
    "openai",
    "vercel",
    "deepseek",
    "moonshotai",
    "zai",
    "alibaba",
    "minimax",
    "sakana"
  ] as const satisfies Provider[];

  constructor(protected opts?: ProviderOpts) {}
}

export class ProviderService extends KimiMixin(
  SakanaMixin(
    MiniMaxMixin(
      AlibabaMixin(
        ZaiMixin(
          DeepSeekMixin(
            MistralMixin(
              CohereMixin(
                VercelMixin(
                  MetaMixin(
                    OpenAIMixin(
                      GeminiMixin(
                        GrokMixin(
                          AnthropicMixin(ProviderBaseMixin(ProviderServiceBase))
                        )
                      )
                    )
                  )
                )
              )
            )
          )
        )
      )
    )
  )
) {
  #store = new ProviderStore();

  constructor(opts?: ProviderOpts) {
    super(opts);
    this.#initializeStore(opts);
  }
  #initializeStore(opts?: ProviderOpts) {
    for (const p of this.providers) {
      const entry = {
        provider: p,
        instance: opts?.[p],
        hasProviderApiKeySet: !!opts?.apiKeys?.[p],
        available: true,
        initialized: !!opts?.[p]
      } satisfies ProviderEntry<typeof p>;
      this.#store.set(p, entry);
    }
  }

  set<P extends Provider>(provider: P, entry: ProviderEntry<P>) {
    this.#store.set(provider, entry);
    return this;
  }

  get<P extends Provider>(provider: P) {
    return this.#store.get(provider) as ProviderEntry<P>;
  }

  getInstance(provider: "anthropic"): AnthropicService;
  getInstance(provider: "openai"): OpenAIService;
  getInstance(provider: "gemini"): GeminiService;
  getInstance(provider: "grok"): xAIService;
  getInstance(provider: "sakana"): SakanaService;
  getInstance(provider: "deepseek"): DeepSeekService;
  getInstance(provider: "meta"): MetaService;
  getInstance(provider: "moonshotai"): KimiService;
  getInstance(provider: "zai"): ZaiService;
  getInstance(provider: "minimax"): MiniMaxService;
  getInstance(provider: "alibaba"): AlibabaService;
  getInstance(provider: "mistral"): MistralService;
  getInstance(provider: "cohere"): CohereService;
  getInstance(provider: "vercel"): v0Service;
  getInstance<P extends Provider>(provider: P) {
    switch (provider) {
      case "anthropic": {
        const storeCheck = this.#store.get("anthropic") as
          ProviderEntry<"anthropic"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance satisfies AnthropicService;
        }
        const direct = this.anthropic;
        this.#store.set("anthropic", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "anthropic",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "gemini": {
        const storeCheck = this.#store.get("gemini") as
          ProviderEntry<"gemini"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.gemini;
        this.#store.set("gemini", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "gemini",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "cohere": {
        const storeCheck = this.#store.get("cohere") as
          ProviderEntry<"cohere"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.cohere;
        this.#store.set("cohere", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "cohere",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "mistral": {
        const storeCheck = this.#store.get("mistral") as
          ProviderEntry<"mistral"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.mistral;
        this.#store.set("mistral", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "mistral",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "moonshotai": {
        const storeCheck = this.#store.get("moonshotai") as
          ProviderEntry<"moonshotai"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.moonshotai;
        this.#store.set("moonshotai", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "moonshotai",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "alibaba": {
        const storeCheck = this.#store.get("alibaba") as
          ProviderEntry<"alibaba"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.alibaba;
        this.#store.set("alibaba", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "alibaba",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "minimax": {
        const storeCheck = this.#store.get("minimax") as
          ProviderEntry<"minimax"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.minimax;
        this.#store.set("minimax", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "minimax",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "deepseek": {
        const storeCheck = this.#store.get("deepseek") as
          ProviderEntry<"deepseek"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.deepseek;
        this.#store.set("deepseek", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "deepseek",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "zai": {
        const storeCheck = this.#store.get("zai") as
          ProviderEntry<"zai"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.zai;
        this.#store.set("zai", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "zai",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "sakana": {
        const storeCheck = this.#store.get("sakana") as
          ProviderEntry<"sakana"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.sakana;
        this.#store.set("sakana", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "sakana",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "grok": {
        const storeCheck = this.#store.get("grok") as
          ProviderEntry<"grok"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.grok;
        this.#store.set("grok", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "grok",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "meta": {
        const storeCheck = this.#store.get("meta") as
          ProviderEntry<"meta"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.meta;
        this.#store.set("meta", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "meta",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "openai": {
        const storeCheck = this.#store.get("openai") as
          ProviderEntry<"openai"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.openai;
        this.#store.set("openai", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "openai",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      case "vercel": {
        const storeCheck = this.#store.get("vercel") as
          ProviderEntry<"vercel"> | undefined;
        if (
          typeof storeCheck?.instance !== "undefined" &&
          storeCheck.available
        ) {
          return storeCheck.instance;
        }
        const direct = this.vercel;
        this.#store.set("vercel", {
          instance: direct,
          available: true,
          hasProviderApiKeySet: false,
          initialized: true,
          provider: "vercel",
          initTime: performance.now(),
          lastAccessed: performance.now()
        });
        return direct;
      }
      default: {
        throw new Error(
          `Provider "${provider}" is not initialized and no factory/shared instance is set.`
        );
      }
    }
  }
  getRequiredInstance(p: "vercel"): v0Service;
  getRequiredInstance(p: "alibaba"): AlibabaService;
  getRequiredInstance(p: "cohere"): CohereService;
  getRequiredInstance(p: "minimax"): MiniMaxService;
  getRequiredInstance(p: "mistral"): MistralService;
  getRequiredInstance(p: "zai"): ZaiService;
  getRequiredInstance(p: "meta"): MetaService;
  getRequiredInstance(p: "deepseek"): DeepSeekService;
  getRequiredInstance(p: "moonshotai"): KimiService;
  getRequiredInstance(p: "sakana"): SakanaService;
  getRequiredInstance(p: "grok"): xAIService;
  getRequiredInstance(p: "gemini"): GeminiService;
  getRequiredInstance(p: "openai"): OpenAIService;
  getRequiredInstance(p: "anthropic"): AnthropicService;
  getRequiredInstance<P extends Provider>(p: P) {
    const provider = p as Provider;
    switch (provider) {
      case "alibaba":
        return this.getInstance(provider);
      case "anthropic":
        return this.getInstance(provider);
      case "cohere":
        return this.getInstance(provider);
      case "deepseek":
        return this.getInstance(provider);
      case "gemini":
        return this.getInstance(provider);
      case "grok":
        return this.getInstance(provider);
      case "meta":
        return this.getInstance(provider);
      case "minimax":
        return this.getInstance(provider);
      case "mistral":
        return this.getInstance(provider);
      case "moonshotai":
        return this.getInstance(provider);
      case "sakana":
        return this.getInstance(provider);
      case "vercel":
        return this.getInstance(provider);
      case "zai":
        return this.getInstance(provider);
      case "openai":
      default:
        return this.getInstance(provider);
    }
  }

  initializeProvider<P extends Provider>(
    provider: P,
    instance: ServiceFromProvider<P>,
    hasProviderApiKeySet = false
  ) {
    this.#store.initializeProvider(provider, instance, hasProviderApiKeySet);
  }
}
