import type { Constructor } from "@/providers/types.ts";
import { AnthropicRoster } from "@/providers/anthropic.ts";

export function geminiMixin<TBase extends Constructor>(Base: TBase) {
  return class GeminiRosterMixinClass extends Base {
    public get imageFacilitatingGemini() {
      return [
        "deep-research-max-preview-04-2026",
        "deep-research-preview-04-2026"
      ] as const;
    }

    public get imagePureGemini() {
      return [
        "gemini-nano-banana-3",
        "gemini-nano-banana-2.1",
        "gemini-3.1-flash-lite-image",
        "gemini-3.1-flash-image-preview",
        "gemini-3-pro-image-preview",
        "gemini-2.5-flash-image"
      ] as const;
    }

    public filterForGeminiImgModels(s: string) {
      return (
        s === "gemini-nano-banana-3" ||
        s === "gemini-nano-banana-2.1" ||
        s === "gemini-3.1-flash-lite-image" ||
        s === "gemini-3.1-flash-image-preview" ||
        s === "gemini-3-pro-image-preview" ||
        s === "gemini-2.5-flash-image"
      );
    }

    public filterForGeminiImgFacilitatingModels(s: string) {
      return (
        s === "deep-research-max-preview-04-2026" ||
        s === "deep-research-preview-04-2026"
      );
    }

    public filterForGeminiImgGenCapableModels(s: string) {
      return (
        this.filterForGeminiImgModels(s) ||
        this.filterForGeminiImgFacilitatingModels(s)
      );
    }
    public get imageGemini() {
      return [
        ...this.imagePureGemini,
        ...this.imageFacilitatingGemini
      ] as const;
    }

    public get videoOmniGemini() {
      return [
        "gemini-omni-1.2-flash",
        "gemini-omni-1.1-flash",
        "gemini-omni-flash-preview"
      ] as const;
    }

    public get videoGemini() {
      return [...this.videoOmniGemini] as const;
    }

    public get audioLyriaGemini() {
      return [
        "lyria-3.5",
        "lyria-3-pro-preview",
        "lyria-3-clip-preview"
      ] as const;
    }

    public filterForGeminiAudioGenModels(s: string) {
      return (
        s === "lyria-3-clip-preview" ||
        s === "lyria-3-pro-preview" ||
        s === "lyria-3.5"
      );
    }

    public get audioGemini() {
      return [...this.audioLyriaGemini] as const;
    }
    public get chatGen4Gemini() {
      return [
        "gemini-4-neon",
        "gemini-4-carbon",
        "gemini-4-hydrogen",
        "gemini-4-argon"
      ] as const;
    }

    public filterForGeminiGen4Models(s: string) {
      return (
        s === "gemini-4-neon" ||
        s === "gemini-4-carbon" ||
        s === "gemini-4-hydrogen" ||
        s === "gemini-4-argon"
      );
    }

    public filterForGeminiVideoGenModels(id: string) {
      return (
        id === "gemini-omni-1.2-flash" ||
        id === "gemini-omni-1.1-flash" ||
        id === "gemini-omni-flash-preview"
      );
    }

    public filterForGeminiGen3Models(id: string) {
      return (
        id === "gemini-3.8-flash" ||
        id === "gemini-3.7-flash" ||
        id === "gemini-3.6-flash" ||
        id === "gemini-3.5-flash-lite" ||
        id === "gemini-3.5-flash" ||
        id === "gemini-3.1-pro-preview" ||
        id === "gemini-3.1-pro-preview-customtools" ||
        id === "gemini-3.1-flash-lite-preview" ||
        id === "gemini-3-flash-preview"
      );
    }

    public filterForGeminiGen2Models(id: string) {
      return (
        id === "gemini-2.5-pro" ||
        id === "gemini-2.5-flash" ||
        id === "gemini-2.5-flash-lite"
      );
    }

    public get chatGen3Gemini() {
      return [
        "gemini-3.8-flash",
        "gemini-3.7-flash",
        "gemini-3.6-flash",
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash",
        "gemini-3.1-pro-preview",
        "gemini-3.1-pro-preview-customtools",
        "gemini-3.1-flash-lite-preview",
        "gemini-3-flash-preview"
      ] as const;
    }

    public get chatGen2Gemini() {
      return [
        "gemini-2.5-pro",
        "gemini-2.5-flash",
        "gemini-2.5-flash-lite"
      ] as const;
    }

    public get chatGemini() {
      return [
        ...this.chatGen4Gemini,
        ...this.chatGen3Gemini,
        ...this.imagePureGemini,
        ...this.audioGemini,
        ...this.videoGemini,
        ...this.chatGen2Gemini,
        ...this.imageFacilitatingGemini
      ] as const;
    }

    public GEMINI_NAME_OVERRIDES = {
      "gemini-4-neon": "Gemini 4 Neon",
      "gemini-4-carbon": "Gemini 4 Carbon",
      "gemini-4-hydrogen": "Gemini 4 Hydrogen",
      "gemini-4-argon": "Gemini 4 Argon",
      "gemini-3.8-flash": "Gemini 3.8 Flash",
      "gemini-3.7-flash": "Gemini 3.7 Flash",
      "gemini-3.6-flash": "Gemini 3.6 Flash",
      "gemini-3.5-flash-lite": "Gemini 3.5 Flash Lite",
      "gemini-3.5-flash": "Gemini 3.5 Flash",
      "gemini-3.1-pro-preview": "Gemini 3.1 Pro Preview",
      "gemini-3.1-pro-preview-customtools":
        "Gemini 3.1 Pro Preview Custom Tools",
      "gemini-3.1-flash-lite-preview": "Gemini 3.1 Flash Lite Preview",
      "gemini-3-flash-preview": "Gemini 3 Flash Preview",
      "gemini-nano-banana-3": "Nano Banana 3",
      "gemini-nano-banana-2.1": "Nano Banana 2.1",
      "gemini-3.1-flash-lite-image": "Nano Banana 2 Lite",
      "gemini-3.1-flash-image-preview": "Nano Banana 2",
      "gemini-3-pro-image-preview": "Nano Banana Pro",
      "gemini-2.5-flash-image": "Nano Banana",
      "lyria-3.5": "Lyria 3.5",
      "lyria-3-pro-preview": "Lyria 3 Pro Preview",
      "lyria-3-clip-preview": "Lyria 3 Clip Preview",
      "gemini-omni-1.2-flash": "Gemini Omni 1.2 Flash",
      "gemini-omni-1.1-flash": "Gemini Omni 1.1 Flash",
      "gemini-omni-flash-preview": "Gemini Omni Flash Preview",
      "gemini-2.5-pro": "Gemini 2.5 Pro",
      "gemini-2.5-flash": "Gemini 2.5 Flash",
      "gemini-2.5-flash-lite": "Gemini 2.5 Flash-Lite",
      "deep-research-max-preview-04-2026":
        "Deep Research Max Preview (Apr-21-2026)",
      "deep-research-preview-04-2026": "Deep Research Preview (Apr-21-2026)"
    } as const;

    public filterForGemini(id: string) {
      return (
        id === "gemini-4-neon" ||
        id === "gemini-4-carbon" ||
        id === "gemini-4-hydrogen" ||
        id === "gemini-4-argon" ||
        id === "gemini-3.8-flash" ||
        id === "gemini-3.7-flash" ||
        id === "gemini-3.6-flash" ||
        id === "gemini-3.5-flash-lite" ||
        id === "gemini-3.5-flash" ||
        id === "gemini-3.1-pro-preview" ||
        id === "gemini-3.1-pro-preview-customtools" ||
        id === "gemini-3.1-flash-lite-preview" ||
        id === "gemini-3-flash-preview" ||
        id === "gemini-nano-banana-3" ||
        id === "gemini-nano-banana-2.1" ||
        id === "gemini-3.1-flash-lite-image" ||
        id === "gemini-3.1-flash-image-preview" ||
        id === "gemini-3-pro-image-preview" ||
        id === "gemini-2.5-flash-image" ||
        id === "lyria-3.5" ||
        id === "lyria-3-pro-preview" ||
        id === "lyria-3-clip-preview" ||
        id === "gemini-omni-1.2-flash" ||
        id === "gemini-omni-1.1-flash" ||
        id === "gemini-omni-flash-preview" ||
        id === "gemini-2.5-pro" ||
        id === "gemini-2.5-flash" ||
        id === "gemini-2.5-flash-lite" ||
        id === "deep-research-max-preview-04-2026" ||
        id === "deep-research-preview-04-2026"
      );
    }

    public toGeminiDisplayName(id: string) {
      if (this.filterForGemini(id)) {
        return this.GEMINI_NAME_OVERRIDES[id];
      } else throw new Error("error in toGeminiDisplayName");
    }
  };
}
export class GeminiRoster extends AnthropicRoster {
  public get imageFacilitatingGemini() {
    return [
      "deep-research-max-preview-04-2026",
      "deep-research-preview-04-2026"
    ] as const;
  }

  public get imagePureGemini() {
    return [
      "gemini-nano-banana-3",
      "gemini-nano-banana-2.1",
      "gemini-3.1-flash-lite-image",
      "gemini-3.1-flash-image-preview",
      "gemini-3-pro-image-preview",
      "gemini-2.5-flash-image"
    ] as const;
  }

  public get imageGemini() {
    return [...this.imagePureGemini, ...this.imageFacilitatingGemini] as const;
  }

  public get videoOmniGemini() {
    return [
      "gemini-omni-1.2-flash",
      "gemini-omni-1.1-flash",
      "gemini-omni-flash-preview"
    ] as const;
  }

  public get videoGemini() {
    return [...this.videoOmniGemini] as const;
  }

  public get audioLyriaGemini() {
    return [
      "lyria-3.5",
      "lyria-3-pro-preview",
      "lyria-3-clip-preview"
    ] as const;
  }

  public get audioGemini() {
    return [...this.audioLyriaGemini] as const;
  }
  public get chatGen4Gemini() {
    return [
      "gemini-4-neon",
      "gemini-4-carbon",
      "gemini-4-hydrogen",
      "gemini-4-argon"
    ] as const;
  }

  public get chatGen3Gemini() {
    return [
      "gemini-3.8-flash",
      "gemini-3.7-flash",
      "gemini-3.6-flash",
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash",
      "gemini-3.1-pro-preview",
      "gemini-3.1-pro-preview-customtools",
      "gemini-3.1-flash-lite-preview",
      "gemini-3-flash-preview"
    ] as const;
  }

  public get chatGen2Gemini() {
    return [
      "gemini-2.5-pro",
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite"
    ] as const;
  }

  public get chatGemini() {
    return [
      ...this.chatGen4Gemini,
      ...this.chatGen3Gemini,
      ...this.imagePureGemini,
      ...this.audioGemini,
      ...this.videoGemini,
      ...this.chatGen2Gemini,
      ...this.imageFacilitatingGemini
    ] as const;
  }

  public GEMINI_NAME_OVERRIDES = {
    "gemini-4-neon": "Gemini 4 Neon",
    "gemini-4-carbon": "Gemini 4 Carbon",
    "gemini-4-hydrogen": "Gemini 4 Hydrogen",
    "gemini-4-argon": "Gemini 4 Argon",
    "gemini-3.8-flash": "Gemini 3.8 Flash",
    "gemini-3.7-flash": "Gemini 3.7 Flash",
    "gemini-3.6-flash": "Gemini 3.6 Flash",
    "gemini-3.5-flash-lite": "Gemini 3.5 Flash Lite",
    "gemini-3.5-flash": "Gemini 3.5 Flash",
    "gemini-3.1-pro-preview": "Gemini 3.1 Pro Preview",
    "gemini-3.1-pro-preview-customtools": "Gemini 3.1 Pro Preview Custom Tools",
    "gemini-3.1-flash-lite-preview": "Gemini 3.1 Flash Lite Preview",
    "gemini-3-flash-preview": "Gemini 3 Flash Preview",
    "gemini-nano-banana-3": "Nano Banana 3",
    "gemini-nano-banana-2.1": "Nano Banana 2.1",
    "gemini-3.1-flash-lite-image": "Nano Banana 2 Lite",
    "gemini-3.1-flash-image-preview": "Nano Banana 2",
    "gemini-3-pro-image-preview": "Nano Banana Pro",
    "gemini-2.5-flash-image": "Nano Banana",
    "lyria-3.5": "Lyria 3.5",
    "lyria-3-pro-preview": "Lyria 3 Pro Preview",
    "lyria-3-clip-preview": "Lyria 3 Clip Preview",
    "gemini-omni-1.2-flash": "Gemini Omni 1.2 Flash",
    "gemini-omni-1.1-flash": "Gemini Omni 1.1 Flash",
    "gemini-omni-flash-preview": "Gemini Omni Flash Preview",
    "gemini-2.5-pro": "Gemini 2.5 Pro",
    "gemini-2.5-flash": "Gemini 2.5 Flash",
    "gemini-2.5-flash-lite": "Gemini 2.5 Flash-Lite",
    "deep-research-max-preview-04-2026":
      "Deep Research Max Preview (Apr-21-2026)",
    "deep-research-preview-04-2026": "Deep Research Preview (Apr-21-2026)"
  } as const;

  public filterForGemini(id: string) {
    return (
      id === "gemini-4-neon" ||
      id === "gemini-4-carbon" ||
      id === "gemini-4-hydrogen" ||
      id === "gemini-4-argon" ||
      id === "gemini-3.8-flash" ||
      id === "gemini-3.7-flash" ||
      id === "gemini-3.6-flash" ||
      id === "gemini-3.5-flash-lite" ||
      id === "gemini-3.5-flash" ||
      id === "gemini-3.1-pro-preview" ||
      id === "gemini-3.1-pro-preview-customtools" ||
      id === "gemini-3.1-flash-lite-preview" ||
      id === "gemini-3-flash-preview" ||
      id === "gemini-nano-banana-3" ||
      id === "gemini-nano-banana-2.1" ||
      id === "gemini-3.1-flash-lite-image" ||
      id === "gemini-3.1-flash-image-preview" ||
      id === "gemini-3-pro-image-preview" ||
      id === "gemini-2.5-flash-image" ||
      id === "lyria-3.5" ||
      id === "lyria-3-pro-preview" ||
      id === "lyria-3-clip-preview" ||
      id === "gemini-omni-1.2-flash" ||
      id === "gemini-omni-1.1-flash" ||
      id === "gemini-omni-flash-preview" ||
      id === "gemini-2.5-pro" ||
      id === "gemini-2.5-flash" ||
      id === "gemini-2.5-flash-lite" ||
      id === "deep-research-max-preview-04-2026" ||
      id === "deep-research-preview-04-2026"
    );
  }

  public toGeminiDisplayName(id: string) {
    if (this.filterForGemini(id)) {
      return this.GEMINI_NAME_OVERRIDES[id];
    } else throw new Error("error in toGeminiDisplayName");
  }
  public filterForGeminiImgModels(s: string) {
    return (
      s === "gemini-nano-banana-3" ||
      s === "gemini-nano-banana-2.1" ||
      s === "gemini-3.1-flash-lite-image" ||
      s === "gemini-3.1-flash-image-preview" ||
      s === "gemini-3-pro-image-preview" ||
      s === "gemini-2.5-flash-image"
    );
  }

  public filterForGeminiImgFacilitatingModels(s: string) {
    return (
      s === "deep-research-max-preview-04-2026" ||
      s === "deep-research-preview-04-2026"
    );
  }

  public filterForGeminiImgGenCapableModels(s: string) {
    return (
      this.filterForGeminiImgModels(s) ||
      this.filterForGeminiImgFacilitatingModels(s)
    );
  }

  public filterForGeminiAudioGenModels(s: string) {
    return (
      s === "lyria-3-clip-preview" ||
      s === "lyria-3-pro-preview" ||
      s === "lyria-3.5"
    );
  }

  public filterForGeminiGen4Models(s: string) {
    return (
      s === "gemini-4-neon" ||
      s === "gemini-4-carbon" ||
      s === "gemini-4-hydrogen" ||
      s === "gemini-4-argon"
    );
  }

  public filterForGeminiVideoGenModels(id: string) {
    return (
      id === "gemini-omni-1.2-flash" ||
      id === "gemini-omni-1.1-flash" ||
      id === "gemini-omni-flash-preview"
    );
  }
}
