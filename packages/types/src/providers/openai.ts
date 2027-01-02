import type { Constructor } from "@/providers/types.ts";
import { MetaRoster } from "@/providers/meta.ts";

export function openaiMixin<TBase extends Constructor>(Base: TBase) {
  return class OpenaiRosterMixinClass extends Base {
    public get imagePureOpenAI() {
      return [
        "gpt-image-2.6-sunburst",
        "gpt-image-2.6-flare",
        "gpt-image-2.5-sunburst",
        "gpt-image-2.5-flare",
        "gpt-image-2"
      ] as const;
    }
    public filterForOpenAIImgModel(m: string) {
      return (
        m === "gpt-image-2.6-sunburst" ||
        m === "gpt-image-2.6-flare" ||
        m === "gpt-image-2.5-sunburst" ||
        m === "gpt-image-2.5-flare" ||
        m === "gpt-image-2"
      );
    }
    public get imageFacilitatingOpenAI() {
      return [
        "gpt-6.3-astra-healthcare",
        "gpt-6.3-astra",
        "gpt-6.2-sol-healthcare",
        "gpt-6.2-sol",
        "gpt-6.2-astra-healthcare",
        "gpt-6.2-astra",
        "gpt-6.1-terra",
        "gpt-6.1-sol-healthcare",
        "gpt-6.1-sol",
        "gpt-6-sol",
        "gpt-6-luna",
        "gpt-6-astra-healthcare",
        "gpt-6-astra",
        "gpt-5.6-sol",
        "gpt-5.6-terra",
        "gpt-5.6-luna",
        "gpt-5.5",
        "gpt-5.5-pro",
        "gpt-5.4",
        "gpt-5.4-mini",
        "gpt-5.4-nano",
        "gpt-5.4-pro",
        "gpt-5.2",
        "gpt-5.2-pro",
        "gpt-5.1",
        "gpt-4.1",
        "gpt-4.1-mini",
        "gpt-4o",
        "gpt-4o-mini"
      ] as const;
    }
    public filterForOpenAIImgFacilitatingModel(m: string) {
      return (
        m === "gpt-6.3-astra-healthcare" ||
        m === "gpt-6.3-astra" ||
        m === "gpt-6.2-sol-healthcare" ||
        m === "gpt-6.2-sol" ||
        m === "gpt-6.2-astra-healthcare" ||
        m === "gpt-6.2-astra" ||
        m === "gpt-6.1-terra" ||
        m === "gpt-6.1-sol-healthcare" ||
        m === "gpt-6.1-sol" ||
        m === "gpt-6-sol" ||
        m === "gpt-6-luna" ||
        m === "gpt-6-astra-healthcare" ||
        m === "gpt-6-astra" ||
        m === "gpt-5.6-sol" ||
        m === "gpt-5.6-terra" ||
        m === "gpt-5.6-luna" ||
        m === "gpt-5.5" ||
        m === "gpt-5.5-pro" ||
        m === "gpt-5.4" ||
        m === "gpt-5.4-mini" ||
        m === "gpt-5.4-nano" ||
        m === "gpt-5.4-pro" ||
        m === "gpt-5.2" ||
        m === "gpt-5.2-pro" ||
        m === "gpt-5.1" ||
        m === "gpt-4.1" ||
        m === "gpt-4.1-mini" ||
        m === "gpt-4o" ||
        m === "gpt-4o-mini"
      );
    }

    public filterForOpenAIImgGenCapableModels(s: string) {
      return (
        this.filterForOpenAIImgModel(s) ||
        this.filterForOpenAIImgFacilitatingModel(s)
      );
    }

    public get imageOpenAI() {
      return [
        ...this.imageFacilitatingOpenAI,
        ...this.imagePureOpenAI
      ] as const;
    }
    public get chatCodexOpenAI() {
      return ["gpt-5.3-codex"] as const;
    }

    public get chatOpenAI() {
      return [
        ...this.imageFacilitatingOpenAI,
        ...this.chatCodexOpenAI,
        ...this.imagePureOpenAI
      ] as const;
    }

    public OPENAI_NAME_OVERRIDES = {
      "gpt-6.3-astra": "GPT-6.3 Astra",
      "gpt-6.3-astra-healthcare": "GPT-6.3 Astra Healthcare",
      "gpt-6.2-astra": "GPT-6.2 Astra",
      "gpt-6.2-astra-healthcare": "GPT-6.2 Astra Healthcare",
      "gpt-6.2-sol": "GPT-6.2 Sol",
      "gpt-6.2-sol-healthcare": "GPT-6.2 Sol Healthcare",
      "gpt-6.1-sol": "GPT-6.1 Sol",
      "gpt-6.1-sol-healthcare": "GPT-6.1 Sol Healthcare",
      "gpt-6.1-terra": "GPT-6.1 Terra",
      "gpt-6-astra": "GPT-6 Astra",
      "gpt-6-astra-healthcare": "GPT-6 Astra Healthcare",
      "gpt-6-sol": "GPT-6 Sol",
      "gpt-6-luna": "GPT-6 Luna",
      "gpt-5.6-sol": "GPT-5.6 Sol",
      "gpt-5.6-terra": "GPT-5.6 Terra",
      "gpt-5.6-luna": "GPT-5.6 Luna",
      "gpt-5.5": "GPT-5.5",
      "gpt-5.5-pro": "GPT-5.5 Pro",
      "gpt-5.4": "GPT-5.4",
      "gpt-5.4-pro": "GPT-5.4 Pro",
      "gpt-5.4-mini": "GPT-5.4 Mini",
      "gpt-5.4-nano": "GPT-5.4 nano",
      "gpt-5.3-codex": "GPT-5.3-Codex",
      "gpt-5.2": "GPT-5.2",
      "gpt-5.2-pro": "GPT-5.2 Pro",
      "gpt-5.1": "GPT-5.1",
      "gpt-4.1": "GPT-4.1",
      "gpt-4.1-mini": "GPT-4.1 Mini",
      "gpt-4o": "GPT-4o",
      "gpt-4o-mini": "GPT-4o Mini",
      "gpt-image-2.6-sunburst": "GPT-Image-2.6 Sunburst",
      "gpt-image-2.6-flare": "GPT-Image-2.6 Flare",
      "gpt-image-2.5-sunburst": "GPT-Image-2.5 Sunburst",
      "gpt-image-2.5-flare": "GPT-Image-2.5 Flare",
      "gpt-image-2": "GPT-Image-2"
    } as const;

    public filterForOpenAI(s: string) {
      return (
        s === "gpt-6.3-astra-healthcare" ||
        s === "gpt-6.3-astra" ||
        s === "gpt-6.2-astra" ||
        s === "gpt-6.2-astra-healthcare" ||
        s === "gpt-6.2-sol" ||
        s === "gpt-6.2-sol-healthcare" ||
        s === "gpt-6.1-sol" ||
        s === "gpt-6.1-sol-healthcare" ||
        s === "gpt-6.1-terra" ||
        s === "gpt-6-astra" ||
        s === "gpt-6-astra-healthcare" ||
        s === "gpt-6-sol" ||
        s === "gpt-6-luna" ||
        s === "gpt-5.6-sol" ||
        s === "gpt-5.6-terra" ||
        s === "gpt-5.6-luna" ||
        s === "gpt-5.5" ||
        s === "gpt-5.5-pro" ||
        s === "gpt-5.4" ||
        s === "gpt-5.4-pro" ||
        s === "gpt-5.4-mini" ||
        s === "gpt-5.4-nano" ||
        s === "gpt-5.3-codex" ||
        s === "gpt-5.2" ||
        s === "gpt-5.2-pro" ||
        s === "gpt-5.1" ||
        s === "gpt-4.1" ||
        s === "gpt-4.1-mini" ||
        s === "gpt-4o" ||
        s === "gpt-4o-mini" ||
        s === "gpt-image-2.6-sunburst" ||
        s === "gpt-image-2.6-flare" ||
        s === "gpt-image-2.5-sunburst" ||
        s === "gpt-image-2.5-flare" ||
        s === "gpt-image-2"
      );
    }

    public OPENAI_NAME_OVERRIDES_HISTORIC = {
      ...this.OPENAI_NAME_OVERRIDES,
      "gpt-5": "GPT-5",
      "gpt-5-pro": "GPT-5 Pro",
      "gpt-5-mini": "GPT-5 Mini",
      "gpt-5-nano": "GPT-5 nano",
      "gpt-5.3-chat-latest": "GPT-5.3 Chat",
      "gpt-5.2-chat-latest": "GPT-5.2 Chat",
      "gpt-5.1-chat-latest": "GPT-5.1 Chat",
      "gpt-5-chat-latest": "GPT-5 Chat",
      "gpt-5.2-codex": "GPT-5.2-Codex",
      "gpt-5.1-codex": "GPT-5.1-Codex",
      "gpt-5.1-codex-max": "GPT-5.1-Codex-Max",
      "gpt-5.1-codex-mini": "GPT-5.1-Codex-Mini",
      "gpt-5-codex": "GPT-5-Codex",
      "codex-mini-latest": "Codex Mini",
      "o4-mini": "o4-mini",
      "o4-mini-deep-research": "o4-mini Deep Research",
      o3: "o3",
      "o3-pro": "o3-pro",
      "o3-mini": "o3-mini",
      "o3-deep-research": "o3 Deep Research",
      o1: "o1",
      "o1-pro": "o1-pro",
      "o1-mini": "o1-mini",
      "o1-preview": "o1-preview",
      "gpt-4.5-preview": "GPT-4.5 Preview",
      "gpt-4.1-nano": "GPT-4.1 nano",
      "chatgpt-4o-latest": "ChatGPT-4o",
      "gpt-4o-search-preview": "GPT-4o Search Preview",
      "gpt-4o-mini-search-preview": "GPT-4o Mini Search Preview",
      "gpt-4": "GPT-4",
      "gpt-4-completions": "GPT-4",
      "gpt-4-32k": "GPT-4 32K",
      "gpt-4-turbo": "GPT-4 Turbo",
      "gpt-4-turbo-completions": "GPT-4 Turbo",
      "gpt-4-turbo-preview": "GPT-4 Turbo Preview",
      "gpt-4-turbo-preview-completions": "GPT-4 Turbo Preview",
      "gpt-4-vision-preview": "GPT-4 Vision Preview",
      "gpt-3.5-turbo": "GPT-3.5 Turbo",
      "gpt-3.5-turbo-completions": "GPT-3.5 Turbo",
      "gpt-3.5-turbo-16k": "GPT-3.5 Turbo 16K",
      "gpt-3.5-turbo-instruct": "GPT-3.5 Turbo Instruct",
      "chatgpt-image-latest": "ChatGPT Image",
      "gpt-image-1": "GPT-Image-1",
      "gpt-image-1-mini": "GPT-Image-1 mini",
      "gpt-image-1.5": "GPT-Image-1.5",
      "dall-e-3": "DALL·E 3",
      "dall-e-2": "DALL·E 2"
    } as const;

    public filterForOpenAIHistoric(s: string) {
      return (
        this.filterForOpenAI(s) ||
        s === "gpt-5" ||
        s === "gpt-5-pro" ||
        s === "gpt-5-mini" ||
        s === "gpt-5-nano" ||
        s === "gpt-5.3-chat-latest" ||
        s === "gpt-5.2-chat-latest" ||
        s === "gpt-5.1-chat-latest" ||
        s === "gpt-5-chat-latest" ||
        s === "gpt-5.2-codex" ||
        s === "gpt-5.1-codex" ||
        s === "gpt-5.1-codex-max" ||
        s === "gpt-5.1-codex-mini" ||
        s === "gpt-5-codex" ||
        s === "codex-mini-latest" ||
        s === "o4-mini" ||
        s === "o4-mini-deep-research" ||
        s === "o3" ||
        s === "o3-pro" ||
        s === "o3-mini" ||
        s === "o3-deep-research" ||
        s === "o1" ||
        s === "o1-pro" ||
        s === "o1-mini" ||
        s === "o1-preview" ||
        s === "gpt-4.5-preview" ||
        s === "gpt-4.1-nano" ||
        s === "chatgpt-4o-latest" ||
        s === "gpt-4o-search-preview" ||
        s === "gpt-4o-mini-search-preview" ||
        s === "gpt-4" ||
        s === "gpt-4-completions" ||
        s === "gpt-4-32k" ||
        s === "gpt-4-turbo" ||
        s === "gpt-4-turbo-completions" ||
        s === "gpt-4-turbo-preview" ||
        s === "gpt-4-turbo-preview-completions" ||
        s === "gpt-4-vision-preview" ||
        s === "gpt-3.5-turbo" ||
        s === "gpt-3.5-turbo-completions" ||
        s === "gpt-3.5-turbo-16k" ||
        s === "gpt-3.5-turbo-instruct" ||
        s === "chatgpt-image-latest" ||
        s === "gpt-image-1" ||
        s === "gpt-image-1-mini" ||
        s === "gpt-image-1.5" ||
        s === "dall-e-3" ||
        s === "dall-e-2"
      );
    }

    public toOpenAIDisplayNameHistoric(s: string) {
      if (this.filterForOpenAIHistoric(s)) {
        return this.OPENAI_NAME_OVERRIDES_HISTORIC[s];
      } else throw new Error("error in toOpenAIDisplayNameHistoric");
    }

    public toOpenAIDisplayName(id: string) {
      if (this.filterForOpenAI(id)) {
        return this.OPENAI_NAME_OVERRIDES[id];
      } else throw new Error("error in toOpenAIDisplayName");
    }
    public reasoningKind = {
      CONFIGURABLE: "CONFIGURABLE",
      TOGGLE: "TOGGLE",
      NOT_SUPPORTED: "NOT_SUPPORTED"
    } as const;
    public filterForOpenAIEffort(s: string | undefined) {
      return (
        s === "none" ||
        s === "minimal" ||
        s === "low" ||
        s === "medium" ||
        s === "high" ||
        s === "xhigh" ||
        s === "max"
      );
    }
    public get openAIReasoning() {
      const { CONFIGURABLE, NOT_SUPPORTED } = this.reasoningKind;
      const lowToMax = {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "medium"
      } as const;

      const noneToMax = {
        kind: CONFIGURABLE,
        supports: ["none", ...lowToMax.supports],
        default: "medium"
      } as const;

      const noneToXhigh = {
        kind: CONFIGURABLE,
        supports: ["none", "low", "medium", "high", "xhigh"],
        default: "none"
      } as const;

      const pro = {
        kind: CONFIGURABLE,
        supports: ["medium", "high", "xhigh"],
        default: "medium"
      } as const;

      const unsupported = {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      } as const;

      return {
        "gpt-6.3-astra-healthcare": lowToMax,
        "gpt-6.3-astra": lowToMax,
        "gpt-6.2-astra": lowToMax,
        "gpt-6.2-astra-healthcare": lowToMax,
        "gpt-6.2-sol": lowToMax,
        "gpt-6.2-sol-healthcare": lowToMax,
        "gpt-6.1-sol": lowToMax,
        "gpt-6.1-sol-healthcare": lowToMax,
        "gpt-6.1-terra": noneToMax,
        "gpt-6-astra": lowToMax,
        "gpt-6-astra-healthcare": lowToMax,
        "gpt-6-sol": noneToMax,
        "gpt-6-luna": noneToMax,
        "gpt-5.6-sol": noneToMax,
        "gpt-5.6-terra": noneToMax,
        "gpt-5.6-luna": noneToMax,
        "gpt-5.5": { ...noneToXhigh, default: "medium" },
        "gpt-5.5-pro": { ...pro, default: "high" },
        "gpt-5.4": noneToXhigh,
        "gpt-5.4-pro": pro,
        "gpt-5.4-mini": noneToXhigh,
        "gpt-5.4-nano": noneToXhigh,
        "gpt-5.3-codex": {
          kind: "CONFIGURABLE",
          supports: ["low", "medium", "high", "xhigh"],
          default: "medium"
        },
        "gpt-5.2": noneToXhigh,
        "gpt-5.2-pro": pro,
        "gpt-5.1": {
          kind: "CONFIGURABLE",
          supports: ["none", "low", "medium", "high"],
          default: "none"
        },
        "gpt-4.1": unsupported,
        "gpt-4.1-mini": unsupported,
        "gpt-4o": unsupported,
        "gpt-4o-mini": unsupported,
        "gpt-image-2.6-sunburst": unsupported,
        "gpt-image-2.6-flare": unsupported,
        "gpt-image-2.5-sunburst": unsupported,
        "gpt-image-2.5-flare": unsupported,
        "gpt-image-2": unsupported
      } as const;
    }
  };
}

export class OpenAIRoster extends MetaRoster {
  public get imagePureOpenAI() {
    return [
      "gpt-image-2.6-sunburst",
      "gpt-image-2.6-flare",
      "gpt-image-2.5-sunburst",
      "gpt-image-2.5-flare",
      "gpt-image-2"
    ] as const;
  }
  public filterForOpenAIImgModel(m: string) {
    return (
      m === "gpt-image-2.6-sunburst" ||
      m === "gpt-image-2.6-flare" ||
      m === "gpt-image-2.5-sunburst" ||
      m === "gpt-image-2.5-flare" ||
      m === "gpt-image-2"
    );
  }
  public get imageFacilitatingOpenAI() {
    return [
      "gpt-6.3-astra-healthcare",
      "gpt-6.3-astra",
      "gpt-6.2-sol-healthcare",
      "gpt-6.2-sol",
      "gpt-6.2-astra-healthcare",
      "gpt-6.2-astra",
      "gpt-6.1-terra",
      "gpt-6.1-sol-healthcare",
      "gpt-6.1-sol",
      "gpt-6-sol",
      "gpt-6-luna",
      "gpt-6-astra-healthcare",
      "gpt-6-astra",
      "gpt-5.6-sol",
      "gpt-5.6-terra",
      "gpt-5.6-luna",
      "gpt-5.5",
      "gpt-5.5-pro",
      "gpt-5.4",
      "gpt-5.4-mini",
      "gpt-5.4-nano",
      "gpt-5.4-pro",
      "gpt-5.2",
      "gpt-5.2-pro",
      "gpt-5.1",
      "gpt-4.1",
      "gpt-4.1-mini",
      "gpt-4o",
      "gpt-4o-mini"
    ] as const;
  }

  public get imageOpenAI() {
    return [...this.imageFacilitatingOpenAI, ...this.imagePureOpenAI] as const;
  }
  public get chatCodexOpenAI() {
    return ["gpt-5.3-codex"] as const;
  }

  public get chatOpenAI() {
    return [
      ...this.imageFacilitatingOpenAI,
      ...this.chatCodexOpenAI,
      ...this.imagePureOpenAI
    ] as const;
  }
  public OPENAI_NAME_OVERRIDES = {
    "gpt-6.3-astra": "GPT-6.3 Astra",
    "gpt-6.3-astra-healthcare": "GPT-6.3 Astra Healthcare",
    "gpt-6.2-astra": "GPT-6.2 Astra",
    "gpt-6.2-astra-healthcare": "GPT-6.2 Astra Healthcare",
    "gpt-6.2-sol": "GPT-6.2 Sol",
    "gpt-6.2-sol-healthcare": "GPT-6.2 Sol Healthcare",
    "gpt-6.1-sol": "GPT-6.1 Sol",
    "gpt-6.1-sol-healthcare": "GPT-6.1 Sol Healthcare",
    "gpt-6.1-terra": "GPT-6.1 Terra",
    "gpt-6-astra": "GPT-6 Astra",
    "gpt-6-astra-healthcare": "GPT-6 Astra Healthcare",
    "gpt-6-sol": "GPT-6 Sol",
    "gpt-6-luna": "GPT-6 Luna",
    "gpt-5.6-sol": "GPT-5.6 Sol",
    "gpt-5.6-terra": "GPT-5.6 Terra",
    "gpt-5.6-luna": "GPT-5.6 Luna",
    "gpt-5.5": "GPT-5.5",
    "gpt-5.5-pro": "GPT-5.5 Pro",
    "gpt-5.4": "GPT-5.4",
    "gpt-5.4-pro": "GPT-5.4 Pro",
    "gpt-5.4-mini": "GPT-5.4 Mini",
    "gpt-5.4-nano": "GPT-5.4 nano",
    "gpt-5.3-codex": "GPT-5.3-Codex",
    "gpt-5.2": "GPT-5.2",
    "gpt-5.2-pro": "GPT-5.2 Pro",
    "gpt-5.1": "GPT-5.1",
    "gpt-4.1": "GPT-4.1",
    "gpt-4.1-mini": "GPT-4.1 Mini",
    "gpt-4o": "GPT-4o",
    "gpt-4o-mini": "GPT-4o Mini",
    "gpt-image-2.6-sunburst": "GPT-Image-2.6 Sunburst",
    "gpt-image-2.6-flare": "GPT-Image-2.6 Flare",
    "gpt-image-2.5-sunburst": "GPT-Image-2.5 Sunburst",
    "gpt-image-2.5-flare": "GPT-Image-2.5 Flare",
    "gpt-image-2": "GPT-Image-2"
  } as const;

  public OPENAI_NAME_OVERRIDES_HISTORIC = {
    ...this.OPENAI_NAME_OVERRIDES,
    "gpt-5": "GPT-5",
    "gpt-5-pro": "GPT-5 Pro",
    "gpt-5-mini": "GPT-5 Mini",
    "gpt-5-nano": "GPT-5 nano",
    "gpt-5.3-chat-latest": "GPT-5.3 Chat",
    "gpt-5.2-chat-latest": "GPT-5.2 Chat",
    "gpt-5.1-chat-latest": "GPT-5.1 Chat",
    "gpt-5-chat-latest": "GPT-5 Chat",
    "gpt-5.2-codex": "GPT-5.2-Codex",
    "gpt-5.1-codex": "GPT-5.1-Codex",
    "gpt-5.1-codex-max": "GPT-5.1-Codex-Max",
    "gpt-5.1-codex-mini": "GPT-5.1-Codex-Mini",
    "gpt-5-codex": "GPT-5-Codex",
    "codex-mini-latest": "Codex Mini",
    "o4-mini": "o4-mini",
    "o4-mini-deep-research": "o4-mini Deep Research",
    o3: "o3",
    "o3-pro": "o3-pro",
    "o3-mini": "o3-mini",
    "o3-deep-research": "o3 Deep Research",
    o1: "o1",
    "o1-pro": "o1-pro",
    "o1-mini": "o1-mini",
    "o1-preview": "o1-preview",
    "gpt-4.5-preview": "GPT-4.5 Preview",
    "gpt-4.1-nano": "GPT-4.1 nano",
    "chatgpt-4o-latest": "ChatGPT-4o",
    "gpt-4o-search-preview": "GPT-4o Search Preview",
    "gpt-4o-mini-search-preview": "GPT-4o Mini Search Preview",
    "gpt-4": "GPT-4",
    "gpt-4-completions": "GPT-4",
    "gpt-4-32k": "GPT-4 32K",
    "gpt-4-turbo": "GPT-4 Turbo",
    "gpt-4-turbo-completions": "GPT-4 Turbo",
    "gpt-4-turbo-preview": "GPT-4 Turbo Preview",
    "gpt-4-turbo-preview-completions": "GPT-4 Turbo Preview",
    "gpt-4-vision-preview": "GPT-4 Vision Preview",
    "gpt-3.5-turbo": "GPT-3.5 Turbo",
    "gpt-3.5-turbo-completions": "GPT-3.5 Turbo",
    "gpt-3.5-turbo-16k": "GPT-3.5 Turbo 16K",
    "gpt-3.5-turbo-instruct": "GPT-3.5 Turbo Instruct",
    "chatgpt-image-latest": "ChatGPT Image",
    "gpt-image-1": "GPT-Image-1",
    "gpt-image-1-mini": "GPT-Image-1 mini",
    "gpt-image-1.5": "GPT-Image-1.5",
    "dall-e-3": "DALL·E 3",
    "dall-e-2": "DALL·E 2"
  } as const;

  public filterForOpenAI(s: string) {
    return (
      s === "gpt-6.3-astra-healthcare" ||
      s === "gpt-6.3-astra" ||
      s === "gpt-6.2-astra" ||
      s === "gpt-6.2-astra-healthcare" ||
      s === "gpt-6.2-sol" ||
      s === "gpt-6.2-sol-healthcare" ||
      s === "gpt-6.1-sol" ||
      s === "gpt-6.1-sol-healthcare" ||
      s === "gpt-6.1-terra" ||
      s === "gpt-6-astra" ||
      s === "gpt-6-astra-healthcare" ||
      s === "gpt-6-sol" ||
      s === "gpt-6-luna" ||
      s === "gpt-5.6-sol" ||
      s === "gpt-5.6-terra" ||
      s === "gpt-5.6-luna" ||
      s === "gpt-5.5" ||
      s === "gpt-5.5-pro" ||
      s === "gpt-5.4" ||
      s === "gpt-5.4-pro" ||
      s === "gpt-5.4-mini" ||
      s === "gpt-5.4-nano" ||
      s === "gpt-5.3-codex" ||
      s === "gpt-5.2" ||
      s === "gpt-5.2-pro" ||
      s === "gpt-5.1" ||
      s === "gpt-4.1" ||
      s === "gpt-4.1-mini" ||
      s === "gpt-4o" ||
      s === "gpt-4o-mini" ||
      s === "gpt-image-2.6-sunburst" ||
      s === "gpt-image-2.6-flare" ||
      s === "gpt-image-2.5-sunburst" ||
      s === "gpt-image-2.5-flare" ||
      s === "gpt-image-2"
    );
  }

  public filterForOpenAIHistoric(s: string) {
    return (
      this.filterForOpenAI(s) ||
      s === "gpt-5" ||
      s === "gpt-5-pro" ||
      s === "gpt-5-mini" ||
      s === "gpt-5-nano" ||
      s === "gpt-5.3-chat-latest" ||
      s === "gpt-5.2-chat-latest" ||
      s === "gpt-5.1-chat-latest" ||
      s === "gpt-5-chat-latest" ||
      s === "gpt-5.2-codex" ||
      s === "gpt-5.1-codex" ||
      s === "gpt-5.1-codex-max" ||
      s === "gpt-5.1-codex-mini" ||
      s === "gpt-5-codex" ||
      s === "codex-mini-latest" ||
      s === "o4-mini" ||
      s === "o4-mini-deep-research" ||
      s === "o3" ||
      s === "o3-pro" ||
      s === "o3-mini" ||
      s === "o3-deep-research" ||
      s === "o1" ||
      s === "o1-pro" ||
      s === "o1-mini" ||
      s === "o1-preview" ||
      s === "gpt-4.5-preview" ||
      s === "gpt-4.1-nano" ||
      s === "chatgpt-4o-latest" ||
      s === "gpt-4o-search-preview" ||
      s === "gpt-4o-mini-search-preview" ||
      s === "gpt-4" ||
      s === "gpt-4-completions" ||
      s === "gpt-4-32k" ||
      s === "gpt-4-turbo" ||
      s === "gpt-4-turbo-completions" ||
      s === "gpt-4-turbo-preview" ||
      s === "gpt-4-turbo-preview-completions" ||
      s === "gpt-4-vision-preview" ||
      s === "gpt-3.5-turbo" ||
      s === "gpt-3.5-turbo-completions" ||
      s === "gpt-3.5-turbo-16k" ||
      s === "gpt-3.5-turbo-instruct" ||
      s === "chatgpt-image-latest" ||
      s === "gpt-image-1" ||
      s === "gpt-image-1-mini" ||
      s === "gpt-image-1.5" ||
      s === "dall-e-3" ||
      s === "dall-e-2"
    );
  }

  public toOpenAIDisplayNameHistoric(s: string) {
    if (this.filterForOpenAIHistoric(s)) {
      return this.OPENAI_NAME_OVERRIDES_HISTORIC[s];
    } else throw new Error("error in toOpenAIDisplayNameHistoric");
  }
  public toOpenAIDisplayName(id: string) {
    if (this.filterForOpenAI(id)) {
      return this.OPENAI_NAME_OVERRIDES[id];
    } else throw new Error("error in toOpenAIDisplayName");
  }
  public filterForOpenAIImgFacilitatingModel(m: string) {
    return (
      m === "gpt-6.3-astra-healthcare" ||
      m === "gpt-6.3-astra" ||
      m === "gpt-6.2-sol-healthcare" ||
      m === "gpt-6.2-sol" ||
      m === "gpt-6.2-astra-healthcare" ||
      m === "gpt-6.2-astra" ||
      m === "gpt-6.1-terra" ||
      m === "gpt-6.1-sol-healthcare" ||
      m === "gpt-6.1-sol" ||
      m === "gpt-6-sol" ||
      m === "gpt-6-luna" ||
      m === "gpt-6-astra-healthcare" ||
      m === "gpt-6-astra" ||
      m === "gpt-5.6-sol" ||
      m === "gpt-5.6-terra" ||
      m === "gpt-5.6-luna" ||
      m === "gpt-5.5" ||
      m === "gpt-5.5-pro" ||
      m === "gpt-5.4" ||
      m === "gpt-5.4-mini" ||
      m === "gpt-5.4-nano" ||
      m === "gpt-5.4-pro" ||
      m === "gpt-5.2" ||
      m === "gpt-5.2-pro" ||
      m === "gpt-5.1" ||
      m === "gpt-4.1" ||
      m === "gpt-4.1-mini" ||
      m === "gpt-4o" ||
      m === "gpt-4o-mini"
    );
  }
  public filterForOpenAIImgGenCapableModels(s: string) {
    return (
      this.filterForOpenAIImgModel(s) ||
      this.filterForOpenAIImgFacilitatingModel(s)
    );
  }
  public reasoningKind = {
    CONFIGURABLE: "CONFIGURABLE",
    TOGGLE: "TOGGLE",
    NOT_SUPPORTED: "NOT_SUPPORTED"
  } as const;

  public filterForOpenAIEffort(s: string | undefined) {
    return (
      s === "none" ||
      s === "minimal" ||
      s === "low" ||
      s === "medium" ||
      s === "high" ||
      s === "xhigh" ||
      s === "max"
    );
  }
  public get openAIReasoning() {
    const { CONFIGURABLE, NOT_SUPPORTED } = this.reasoningKind;
    const lowToMax = {
      kind: CONFIGURABLE,
      supports: ["low", "medium", "high", "xhigh", "max"],
      default: "medium"
    } as const;

    const noneToMax = {
      kind: CONFIGURABLE,
      supports: ["none", ...lowToMax.supports],
      default: "medium"
    } as const;

    const noneToXhigh = {
      kind: CONFIGURABLE,
      supports: ["none", "low", "medium", "high", "xhigh"],
      default: "none"
    } as const;

    const pro = {
      kind: CONFIGURABLE,
      supports: ["medium", "high", "xhigh"],
      default: "medium"
    } as const;

    const unsupported = {
      kind: NOT_SUPPORTED,
      supports: [],
      default: undefined
    } as const;

    return {
      "gpt-6.3-astra-healthcare": lowToMax,
      "gpt-6.3-astra": lowToMax,
      "gpt-6.2-astra": lowToMax,
      "gpt-6.2-astra-healthcare": lowToMax,
      "gpt-6.2-sol": lowToMax,
      "gpt-6.2-sol-healthcare": lowToMax,
      "gpt-6.1-sol": lowToMax,
      "gpt-6.1-sol-healthcare": lowToMax,
      "gpt-6.1-terra": noneToMax,
      "gpt-6-astra": lowToMax,
      "gpt-6-astra-healthcare": lowToMax,
      "gpt-6-sol": noneToMax,
      "gpt-6-luna": noneToMax,
      "gpt-5.6-sol": noneToMax,
      "gpt-5.6-terra": noneToMax,
      "gpt-5.6-luna": noneToMax,
      "gpt-5.5": { ...noneToXhigh, default: "medium" },
      "gpt-5.5-pro": { ...pro, default: "high" },
      "gpt-5.4": noneToXhigh,
      "gpt-5.4-pro": pro,
      "gpt-5.4-mini": noneToXhigh,
      "gpt-5.4-nano": noneToXhigh,
      "gpt-5.3-codex": {
        kind: "CONFIGURABLE",
        supports: ["low", "medium", "high", "xhigh"],
        default: "medium"
      },
      "gpt-5.2": noneToXhigh,
      "gpt-5.2-pro": pro,
      "gpt-5.1": {
        kind: "CONFIGURABLE",
        supports: ["none", "low", "medium", "high"],
        default: "none"
      },
      "gpt-4.1": unsupported,
      "gpt-4.1-mini": unsupported,
      "gpt-4o": unsupported,
      "gpt-4o-mini": unsupported,
      "gpt-image-2.6-sunburst": unsupported,
      "gpt-image-2.6-flare": unsupported,
      "gpt-image-2.5-sunburst": unsupported,
      "gpt-image-2.5-flare": unsupported,
      "gpt-image-2": unsupported
    } as const;
  }
}
