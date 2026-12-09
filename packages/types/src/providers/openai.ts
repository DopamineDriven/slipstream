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
        "gpt-5-pro",
        "gpt-5",
        "gpt-5-mini",
        "gpt-5-nano",
        "gpt-4.1",
        "gpt-4.1-mini",
        "gpt-4o",
        "gpt-4o-mini"
      ] as const;
    }
    public filterForOpenAIImgFacilitatingModel(m: string) {
      return (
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
        m === "gpt-5-pro" ||
        m === "gpt-5" ||
        m === "gpt-5-mini" ||
        m === "gpt-5-nano" ||
        m === "gpt-4.1" ||
        m === "gpt-4.1-mini" ||
        m === "gpt-4o" ||
        m === "gpt-4o-mini"
      );
    }

    public filterForOpenAIImgGenCapableModels(s: string) {
      return (
        this.filterForOpenAIImgFacilitatingModel(s) ||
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

    public get chatOSeriesOpenAI() {
      return ["o3-pro", "o3"] as const;
    }

    public get chatOpenAI() {
      return [
        ...this.imageFacilitatingOpenAI,
        ...this.chatCodexOpenAI,
        ...this.imagePureOpenAI,
        ...this.chatOSeriesOpenAI
      ] as const;
    }
    public OPENAI_NAME_OVERRIDES = {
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
      "gpt-5": "GPT-5",
      "gpt-5-pro": "GPT-5 Pro",
      "gpt-5-mini": "GPT-5 Mini",
      "gpt-5-nano": "GPT-5 nano",
      "gpt-4.1": "GPT-4.1",
      "gpt-4.1-mini": "GPT-4.1 Mini",
      "gpt-4o": "GPT-4o",
      "gpt-4o-mini": "GPT-4o Mini",
      o3: "o3",
      "o3-pro": "o3-pro",
      "gpt-image-2.6-sunburst": "GPT-Image-2.6 Sunburst",
      "gpt-image-2.6-flare": "GPT-Image-2.6 Flare",
      "gpt-image-2.5-sunburst": "GPT-Image-2.5 Sunburst",
      "gpt-image-2.5-flare": "GPT-Image-2.5 Flare",
      "gpt-image-2": "GPT-Image-2"
    } as const;

    public filterForOpenAI(s: string) {
      return (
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
        s === "gpt-5" ||
        s === "gpt-5-pro" ||
        s === "gpt-5-mini" ||
        s === "gpt-5-nano" ||
        s === "gpt-4.1" ||
        s === "gpt-4.1-mini" ||
        s === "gpt-4o" ||
        s === "gpt-4o-mini" ||
        s === "o3" ||
        s === "o3-pro" ||
        s === "gpt-image-2.6-sunburst" ||
        s === "gpt-image-2.6-flare" ||
        s === "gpt-image-2.5-sunburst" ||
        s === "gpt-image-2.5-flare" ||
        s === "gpt-image-2"
      );
    }
    public toOpenAIDisplayName(id: string) {
      if (this.filterForOpenAI(id)) {
        return this.OPENAI_NAME_OVERRIDES[id];
      } else throw new Error("error in toOpenAIDisplayName");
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
      "gpt-5-pro",
      "gpt-5",
      "gpt-5-mini",
      "gpt-5-nano",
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

  public get chatOSeriesOpenAI() {
    return ["o3-pro", "o3"] as const;
  }

  public get chatOpenAI() {
    return [
      ...this.imageFacilitatingOpenAI,
      ...this.chatCodexOpenAI,
      ...this.imagePureOpenAI,
      ...this.chatOSeriesOpenAI
    ] as const;
  }
  public OPENAI_NAME_OVERRIDES = {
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
    "gpt-5": "GPT-5",
    "gpt-5-pro": "GPT-5 Pro",
    "gpt-5-mini": "GPT-5 Mini",
    "gpt-5-nano": "GPT-5 nano",
    "gpt-4.1": "GPT-4.1",
    "gpt-4.1-mini": "GPT-4.1 Mini",
    "gpt-4o": "GPT-4o",
    "gpt-4o-mini": "GPT-4o Mini",
    o3: "o3",
    "o3-pro": "o3-pro",
    "gpt-image-2.6-sunburst": "GPT-Image-2.6 Sunburst",
    "gpt-image-2.6-flare": "GPT-Image-2.6 Flare",
    "gpt-image-2.5-sunburst": "GPT-Image-2.5 Sunburst",
    "gpt-image-2.5-flare": "GPT-Image-2.5 Flare",
    "gpt-image-2": "GPT-Image-2"
  } as const;

  public filterForOpenAI(s: string) {
    return (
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
      s === "gpt-5" ||
      s === "gpt-5-pro" ||
      s === "gpt-5-mini" ||
      s === "gpt-5-nano" ||
      s === "gpt-4.1" ||
      s === "gpt-4.1-mini" ||
      s === "gpt-4o" ||
      s === "gpt-4o-mini" ||
      s === "o3" ||
      s === "o3-pro" ||
      s === "gpt-image-2.6-sunburst" ||
      s === "gpt-image-2.6-flare" ||
      s === "gpt-image-2.5-sunburst" ||
      s === "gpt-image-2.5-flare" ||
      s === "gpt-image-2"
    );
  }
  public toOpenAIDisplayName(id: string) {
    if (this.filterForOpenAI(id)) {
      return this.OPENAI_NAME_OVERRIDES[id];
    } else throw new Error("error in toOpenAIDisplayName");
  }
  public filterForOpenAIImgFacilitatingModel(m: string) {
    return (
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
      m === "gpt-5-pro" ||
      m === "gpt-5" ||
      m === "gpt-5-mini" ||
      m === "gpt-5-nano" ||
      m === "gpt-4.1" ||
      m === "gpt-4.1-mini" ||
      m === "gpt-4o" ||
      m === "gpt-4o-mini"
    );
  }
  public filterForOpenAIImgGenCapableModels(s: string) {
    return (
      this.filterForOpenAIImgFacilitatingModel(s) ||
      this.filterForOpenAIImgFacilitatingModel(s)
    );
  }
}
