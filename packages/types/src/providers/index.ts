import type { modelIdToDisplayName, Provider } from "@/models.ts";
import { alibabaMixin } from "@/providers/alibaba.ts";
import { anthropicMixin } from "@/providers/anthropic.ts";
import { cohereMixin } from "@/providers/cohere.ts";
import { deepSeekMixin } from "@/providers/deepseek.ts";
import { geminiMixin } from "@/providers/gemini.ts";
import { metaMixin } from "@/providers/meta.ts";
import { miniMaxMixin } from "@/providers/minimax.ts";
import { mistralMixin } from "@/providers/mistral.ts";
import { moonshotaiMixin } from "@/providers/moonshotai.ts";
import { openaiMixin } from "@/providers/openai.ts";
import { sakanaMixin } from "@/providers/sakana.ts";
import { vercelMixin } from "@/providers/vercel.ts";
import { grokMixin } from "@/providers/xai.ts";
import { zaiMixin } from "@/providers/zai.ts";

class ProviderRostersBase {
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

  public narrowProviders(p: string) {
    return (
      p === "anthropic" ||
      p === "mistral" ||
      p === "cohere" ||
      p === "gemini" ||
      p === "grok" ||
      p === "meta" ||
      p === "openai" ||
      p === "vercel" ||
      p === "deepseek" ||
      p === "moonshotai" ||
      p === "zai" ||
      p === "alibaba" ||
      p === "minimax" ||
      p === "sakana"
    );
  }

  public narrowImageProviders(p: string) {
    return p === "gemini" || p === "grok" || p === "meta" || p === "openai";
  }

  public narrowVideoProviders(p: string) {
    return p === "gemini" || p === "grok" || p === "meta";
  }

  public narrowAudioProviders(p: string) {
    return p === "gemini";
  }
}

type Narrowed<F> = F extends ((p: string) => p is infer T extends string)
  ? T
  : never;

export type RosterProvider = ProviderRostersBase["providers"][number];

export type ImageProvider = Narrowed<
  ProviderRostersBase["narrowImageProviders"]
>;

export type VideoProvider = Narrowed<
  ProviderRostersBase["narrowVideoProviders"]
>;

export type AudioProvider = Narrowed<
  ProviderRostersBase["narrowAudioProviders"]
>;

export type ModelIdOf<P extends RosterProvider> =
  keyof ProviderRosters["namesByProvider"][P] & string;

type Some = readonly [string, ...string[]];

export class ProviderRosters extends openaiMixin(
  metaMixin(
    alibabaMixin(
      deepSeekMixin(
        grokMixin(
          geminiMixin(
            anthropicMixin(
              moonshotaiMixin(
                zaiMixin(
                  sakanaMixin(
                    miniMaxMixin(
                      mistralMixin(
                        vercelMixin(cohereMixin(ProviderRostersBase))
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
  public readonly listsByProvider = {
    openai: {
      chat: this.chatOpenAI,
      image: this.imageOpenAI,
      video: [],
      audio: []
    },
    gemini: {
      chat: this.chatGemini,
      image: this.imageGemini,
      video: this.videoGemini,
      audio: this.audioGemini
    },
    grok: {
      chat: this.chatGrok,
      image: this.imageGrok,
      video: this.videoGrok,
      audio: []
    },
    anthropic: {
      chat: this.chatAnthropic,
      image: [],
      video: [],
      audio: []
    },
    meta: {
      chat: this.chatMeta,
      image: this.imageMeta,
      video: this.videoPureMeta,
      audio: []
    },
    vercel: {
      chat: this.chatVercel,
      image: [],
      video: [],
      audio: []
    },
    mistral: {
      chat: this.chatMistral,
      image: [],
      video: [],
      audio: []
    },
    cohere: {
      chat: this.chatCohere,
      image: [],
      video: [],
      audio: []
    },
    moonshotai: {
      chat: this.chatMoonshotAI,
      image: [],
      video: [],
      audio: []
    },
    deepseek: {
      chat: this.chatDeepSeek,
      image: [],
      video: [],
      audio: []
    },
    zai: {
      chat: this.chatZai,
      image: [],
      video: [],
      audio: []
    },
    alibaba: {
      chat: this.chatAlibaba,
      image: [],
      video: [],
      audio: []
    },
    minimax: {
      chat: this.chatMiniMax,
      image: [],
      video: [],
      audio: []
    },
    sakana: {
      chat: this.chatSakana,
      image: [],
      video: [],
      audio: []
    }
  } as const satisfies {
    [P in RosterProvider]: {
      chat: Some;
      image: P extends ImageProvider ? Some : readonly [];
      video: P extends VideoProvider ? Some : readonly [];
      audio: P extends AudioProvider ? Some : readonly [];
    };
  };

  public readonly namesByProvider = {
    openai: this.OPENAI_NAME_OVERRIDES,
    gemini: this.GEMINI_NAME_OVERRIDES,
    grok: this.GROK_NAME_OVERRIDES,
    anthropic: this.ANTHROPIC_NAME_OVERRIDES,
    meta: this.META_NAME_OVERRIDES,
    vercel: this.VERCEL_NAME_OVERRIDES,
    mistral: this.MISTRAL_NAME_OVERRIDES,
    cohere: this.COHERE_NAME_OVERRIDES,
    moonshotai: this.MOONSHOTAI_NAME_OVERRIDES,
    deepseek: this.DEEPSEEK_NAME_OVERRIDES,
    zai: this.ZAI_NAME_OVERRIDES,
    alibaba: this.ALIBABA_NAME_OVERRIDES,
    minimax: this.MINIMAX_NAME_OVERRIDES,
    sakana: this.SAKANA_NAME_OVERRIDES
  } as const satisfies {
    [P in RosterProvider]: Readonly<
      Record<ProviderRosters["listsByProvider"][P]["chat"][number], string>
    >;
  };
  public filterForImgGenProviders(s: string) {
    return s === "gemini" || s === "openai" || s === "meta" || s === "grok";
  }

  public filterForVideoGenProviders(s: string) {
    return s === "gemini" || s === "grok" || s === "meta";
  }

  public filterForAudioGenProviders(s: string) {
    return s === "gemini";
  }

  public get<const P extends RosterProvider>(provider: P) {
    return {
      ...this.listsByProvider[provider],
      names: this.namesByProvider[provider]
    } as const;
  }

  public has<const P extends RosterProvider>(
    provider: P,
    id: string
  ): id is ModelIdOf<P> {
    return Object.hasOwn(this.namesByProvider[provider], id);
  }

  public displayName<
    const P extends RosterProvider,
    const Id extends ModelIdOf<P>
  >(provider: P, id: Id): (typeof modelIdToDisplayName)[P][typeof id] {
    return this.namesByProvider[provider][id];
  }

  public providerOf(id: string) {
    return this.providers.find(provider => this.has(provider, id));
  }
}
