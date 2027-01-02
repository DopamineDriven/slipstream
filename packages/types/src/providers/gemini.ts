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
        "lyria-4",
        "lyria-3.5",
        "lyria-3-pro-preview",
        "lyria-3-clip-preview"
      ] as const;
    }

    public filterForGeminiAudioGenModels(s: string) {
      return (
        s === "lyria-4" ||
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
        "gemini-helium",
        "gemini-4-neon",
        "gemini-4-carbon",
        "gemini-4-hydrogen",
        "gemini-4-argon"
      ] as const;
    }

    public filterForGeminiGen4Models(s: string) {
      return (
        s === "gemini-helium" ||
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
      return id === "gemini-2.5-flash-lite";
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
      return ["gemini-2.5-flash-lite"] as const;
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
      "gemini-helium": "Gemini Helium",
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
      "lyria-4": "Lyria 4",
      "lyria-3.5": "Lyria 3.5",
      "lyria-3-pro-preview": "Lyria 3 Pro Preview",
      "lyria-3-clip-preview": "Lyria 3 Clip Preview",
      "gemini-omni-1.2-flash": "Gemini Omni 1.2 Flash",
      "gemini-omni-1.1-flash": "Gemini Omni 1.1 Flash",
      "gemini-omni-flash-preview": "Gemini Omni Flash Preview",
      "gemini-2.5-flash-lite": "Gemini 2.5 Flash-Lite",
      "deep-research-max-preview-04-2026":
        "Deep Research Max Preview (Apr-21-2026)",
      "deep-research-preview-04-2026": "Deep Research Preview (Apr-21-2026)"
    } as const;

    public filterForGemini(id: string) {
      return (
        id === "gemini-helium" ||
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
        id === "lyria-4" ||
        id === "lyria-3.5" ||
        id === "lyria-3-pro-preview" ||
        id === "lyria-3-clip-preview" ||
        id === "gemini-omni-1.2-flash" ||
        id === "gemini-omni-1.1-flash" ||
        id === "gemini-omni-flash-preview" ||
        id === "gemini-2.5-flash-lite" ||
        id === "deep-research-max-preview-04-2026" ||
        id === "deep-research-preview-04-2026"
      );
    }
    public GEMINI_NAME_OVERRIDES_HISTORIC = {
      ...this.GEMINI_NAME_OVERRIDES,
      "gemini-3-pro-preview": "Gemini 3 Pro Preview",
      "gemini-2.5-pro": "Gemini 2.5 Pro",
      "gemini-2.5-flash": "Gemini 2.5 Flash",
      "gemini-2.5-flash-image-preview": "Nano Banana Preview",
      "gemini-2.0-flash-preview-image-generation":
        "Gemini 2.0 Flash Preview Image Generation",
      "gemini-2.0-flash-exp-image-generation":
        "Gemini 2.0 Flash Experimental Image Generation",
      "gemini-2.5-pro-preview-06-05": "Gemini 2.5 Pro Preview",
      "gemini-2.5-pro-preview-05-06": "Gemini 2.5 Pro Preview",
      "gemini-2.5-pro-preview-03-25": "Gemini 2.5 Pro Preview",
      "gemini-2.5-pro-exp-03-25": "Gemini 2.5 Pro Experimental",
      "gemini-2.5-flash-preview-09-2025": "Gemini 2.5 Flash Preview",
      "gemini-2.5-flash-preview-05-20": "Gemini 2.5 Flash Preview",
      "gemini-2.5-flash-preview-04-17": "Gemini 2.5 Flash Preview",
      "gemini-2.5-flash-preview-04-17-thinking":
        "Gemini 2.5 Flash Preview Thinking",
      "gemini-2.5-flash-lite-preview-09-2025": "Gemini 2.5 Flash-Lite Preview",
      "gemini-2.5-flash-lite-preview-06-17": "Gemini 2.5 Flash-Lite Preview",
      "gemini-2.0-pro-exp": "Gemini 2.0 Pro Experimental",
      "gemini-2.0-pro-exp-02-05": "Gemini 2.0 Pro Experimental",
      "gemini-2.0-flash": "Gemini 2.0 Flash",
      "gemini-2.0-flash-exp": "Gemini 2.0 Flash Experimental",
      "gemini-2.0-flash-thinking-exp": "Gemini 2.0 Flash Thinking Experimental",
      "gemini-2.0-flash-thinking-exp-01-21":
        "Gemini 2.0 Flash Thinking Experimental",
      "gemini-2.0-flash-thinking-exp-1219":
        "Gemini 2.0 Flash Thinking Experimental",
      "gemini-2.0-flash-lite": "Gemini 2.0 Flash-Lite",
      "gemini-2.0-flash-lite-preview": "Gemini 2.0 Flash-Lite Preview",
      "gemini-2.0-flash-lite-preview-02-05": "Gemini 2.0 Flash-Lite Preview",
      "gemini-1.5-pro": "Gemini 1.5 Pro",
      "gemini-1.5-pro-latest": "Gemini 1.5 Pro",
      "gemini-1.5-pro-exp-0827": "Gemini 1.5 Pro Experimental",
      "gemini-1.5-pro-exp-0801": "Gemini 1.5 Pro Experimental",
      "gemini-1.5-flash": "Gemini 1.5 Flash",
      "gemini-1.5-flash-latest": "Gemini 1.5 Flash",
      "gemini-1.5-flash-exp-0827": "Gemini 1.5 Flash Experimental",
      "gemini-1.5-flash-8b": "Gemini 1.5 Flash 8B",
      "gemini-1.5-flash-8b-latest": "Gemini 1.5 Flash 8B",
      "gemini-1.5-flash-8b-exp-0924": "Gemini 1.5 Flash 8B Experimental",
      "gemini-1.5-flash-8b-exp-0827": "Gemini 1.5 Flash 8B Experimental",
      "gemini-exp-1206": "Gemini Experimental 1206",
      "gemini-exp-1121": "Gemini Experimental 1121",
      "gemini-exp-1114": "Gemini Experimental 1114",
      "gemini-pro": "Gemini 1.0 Pro",
      "gemini-1.0-pro": "Gemini 1.0 Pro",
      "gemini-1.0-pro-latest": "Gemini 1.0 Pro",
      "gemini-pro-vision": "Gemini 1.0 Pro Vision",
      "gemini-1.0-pro-vision": "Gemini 1.0 Pro Vision",
      "gemini-1.0-pro-vision-latest": "Gemini 1.0 Pro Vision",
      "deep-research-pro-preview-12-2025":
        "Deep Research Pro Preview (Dec-11-2025)",
      "gemini-2.5-computer-use-preview-10-2025":
        "Gemini 2.5 Computer Use Preview",
      "gemini-robotics-er-1.6-preview": "Gemini Robotics-ER 1.6 Preview",
      "gemini-robotics-er-1.5-preview": "Gemini Robotics-ER 1.5 Preview"
    } as const;

    public filterForGeminiHistoric(id: string) {
      return (
        this.filterForGemini(id) ||
        id === "gemini-3-pro-preview" ||
        id === "gemini-2.5-pro" ||
        id === "gemini-2.5-flash" ||
        id === "gemini-2.5-flash-image-preview" ||
        id === "gemini-2.0-flash-preview-image-generation" ||
        id === "gemini-2.0-flash-exp-image-generation" ||
        id === "gemini-2.5-pro-preview-06-05" ||
        id === "gemini-2.5-pro-preview-05-06" ||
        id === "gemini-2.5-pro-preview-03-25" ||
        id === "gemini-2.5-pro-exp-03-25" ||
        id === "gemini-2.5-flash-preview-09-2025" ||
        id === "gemini-2.5-flash-preview-05-20" ||
        id === "gemini-2.5-flash-preview-04-17" ||
        id === "gemini-2.5-flash-preview-04-17-thinking" ||
        id === "gemini-2.5-flash-lite-preview-09-2025" ||
        id === "gemini-2.5-flash-lite-preview-06-17" ||
        id === "gemini-2.0-pro-exp" ||
        id === "gemini-2.0-pro-exp-02-05" ||
        id === "gemini-2.0-flash" ||
        id === "gemini-2.0-flash-exp" ||
        id === "gemini-2.0-flash-thinking-exp" ||
        id === "gemini-2.0-flash-thinking-exp-01-21" ||
        id === "gemini-2.0-flash-thinking-exp-1219" ||
        id === "gemini-2.0-flash-lite" ||
        id === "gemini-2.0-flash-lite-preview" ||
        id === "gemini-2.0-flash-lite-preview-02-05" ||
        id === "gemini-1.5-pro" ||
        id === "gemini-1.5-pro-latest" ||
        id === "gemini-1.5-pro-exp-0827" ||
        id === "gemini-1.5-pro-exp-0801" ||
        id === "gemini-1.5-flash" ||
        id === "gemini-1.5-flash-latest" ||
        id === "gemini-1.5-flash-exp-0827" ||
        id === "gemini-1.5-flash-8b" ||
        id === "gemini-1.5-flash-8b-latest" ||
        id === "gemini-1.5-flash-8b-exp-0924" ||
        id === "gemini-1.5-flash-8b-exp-0827" ||
        id === "gemini-exp-1206" ||
        id === "gemini-exp-1121" ||
        id === "gemini-exp-1114" ||
        id === "gemini-pro" ||
        id === "gemini-1.0-pro" ||
        id === "gemini-1.0-pro-latest" ||
        id === "gemini-pro-vision" ||
        id === "gemini-1.0-pro-vision" ||
        id === "gemini-1.0-pro-vision-latest" ||
        id === "deep-research-pro-preview-12-2025" ||
        id === "gemini-2.5-computer-use-preview-10-2025" ||
        id === "gemini-robotics-er-1.6-preview" ||
        id === "gemini-robotics-er-1.5-preview"
      );
    }

    public toGeminiDisplayNameHistoric(id: string) {
      if (this.filterForGeminiHistoric(id)) {
        return this.GEMINI_NAME_OVERRIDES_HISTORIC[id];
      } else throw new Error("error in toGeminiDisplayNameHistoric");
    }
    public toGeminiDisplayName(id: string) {
      if (this.filterForGemini(id)) {
        return this.GEMINI_NAME_OVERRIDES[id];
      } else throw new Error("error in toGeminiDisplayName");
    }

    public reasoningKind = {
      CONFIGURABLE: "CONFIGURABLE",
      TOGGLE: "TOGGLE",
      NOT_SUPPORTED: "NOT_SUPPORTED"
    } as const;

    public get geminiReasoning() {
      const { CONFIGURABLE, NOT_SUPPORTED } = this.reasoningKind;
      return {
        "gemini-helium": {
          kind: CONFIGURABLE,
          supports: ["minimal", "low", "medium", "high", "xhigh"],
          default: "high"
        },
        "gemini-4-neon": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh"],
          default: "high"
        },
        "gemini-4-hydrogen": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh"],
          default: "high"
        },
        "gemini-4-carbon": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high"],
          default: "medium"
        },
        "gemini-4-argon": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high"],
          default: "medium"
        },
        "gemini-3.8-flash": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high"],
          default: "medium"
        },
        "gemini-3.7-flash": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high"],
          default: "medium"
        },
        "gemini-3.6-flash": {
          kind: CONFIGURABLE,
          supports: ["minimal", "low", "medium", "high"],
          default: "medium"
        },
        "gemini-3.5-flash": {
          kind: CONFIGURABLE,
          supports: ["minimal", "low", "medium", "high"],
          default: "medium"
        },
        "gemini-3.5-flash-lite": {
          kind: CONFIGURABLE,
          supports: ["minimal", "low", "medium", "high"],
          default: "minimal"
        },
        "gemini-3.1-pro-preview": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high"],
          default: "high"
        },
        "gemini-3.1-pro-preview-customtools": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high"],
          default: "high"
        },
        "gemini-3.1-flash-lite-preview": {
          kind: CONFIGURABLE,
          supports: ["minimal", "low", "medium", "high"],
          default: "minimal"
        },
        "gemini-3-flash-preview": {
          kind: CONFIGURABLE,
          supports: ["minimal", "low", "medium", "high"],
          default: "high"
        },
        "gemini-nano-banana-3": {
          kind: CONFIGURABLE,
          supports: ["minimal", "medium", "high"],
          default: "medium"
        },
        "gemini-nano-banana-2.1": {
          kind: CONFIGURABLE,
          supports: ["minimal", "medium", "high"],
          default: "medium"
        },
        "gemini-3.1-flash-lite-image": {
          kind: CONFIGURABLE,
          supports: ["minimal", "high"],
          default: "minimal"
        },
        "gemini-3.1-flash-image-preview": {
          kind: CONFIGURABLE,
          supports: ["minimal", "high"],
          default: "minimal"
        },
        "gemini-3-pro-image-preview": {
          kind: CONFIGURABLE,
          supports: ["high"],
          default: "high"
        },
        "gemini-2.5-flash-image": {
          kind: "NOT_SUPPORTED",
          supports: [],
          default: undefined
        },
        /**
         * https://colab.research.google.com/github/google-gemini/cookbook/blob/main/quickstarts/Get_started_Omni.ipynb#scrollTo=a651ee338a83
         */
        "gemini-omni-1.2-flash": {
          kind: CONFIGURABLE,
          supports: ["low", "high"],
          default: "high"
        },
        "gemini-omni-1.1-flash": {
          kind: CONFIGURABLE,
          supports: ["low", "high"],
          default: "high"
        },
        "gemini-omni-flash-preview": {
          kind: CONFIGURABLE,
          supports: ["low", "high"],
          default: "high"
        },
        "lyria-3-clip-preview": {
          kind: NOT_SUPPORTED,
          supports: [],
          default: undefined
        },
        "lyria-3-pro-preview": {
          kind: NOT_SUPPORTED,
          supports: [],
          default: undefined
        },
        "lyria-3.5": {
          kind: NOT_SUPPORTED,
          supports: [],
          default: undefined
        },
        "lyria-4": {
          kind: NOT_SUPPORTED,
          supports: [],
          default: undefined
        },
        "gemini-2.5-flash-lite": {
          kind: CONFIGURABLE,
          supports: ["none", "low", "medium", "high"],
          default: "none"
        }
      } as const;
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
      "lyria-4",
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
      "gemini-helium",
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
    return ["gemini-2.5-flash-lite"] as const;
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
    "gemini-helium": "Gemini Helium",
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
    "lyria-4": "Lyria 4",
    "lyria-3.5": "Lyria 3.5",
    "lyria-3-pro-preview": "Lyria 3 Pro Preview",
    "lyria-3-clip-preview": "Lyria 3 Clip Preview",
    "gemini-omni-1.2-flash": "Gemini Omni 1.2 Flash",
    "gemini-omni-1.1-flash": "Gemini Omni 1.1 Flash",
    "gemini-omni-flash-preview": "Gemini Omni Flash Preview",
    "gemini-2.5-flash-lite": "Gemini 2.5 Flash-Lite",
    "deep-research-max-preview-04-2026":
      "Deep Research Max Preview (Apr-21-2026)",
    "deep-research-preview-04-2026": "Deep Research Preview (Apr-21-2026)"
  } as const;

  public filterForGemini(id: string) {
    return (
      id === "gemini-helium" ||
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
      id === "lyria-4" ||
      id === "lyria-3.5" ||
      id === "lyria-3-pro-preview" ||
      id === "lyria-3-clip-preview" ||
      id === "gemini-omni-1.2-flash" ||
      id === "gemini-omni-1.1-flash" ||
      id === "gemini-omni-flash-preview" ||
      id === "gemini-2.5-flash-lite" ||
      id === "deep-research-max-preview-04-2026" ||
      id === "deep-research-preview-04-2026"
    );
  }
  public GEMINI_NAME_OVERRIDES_HISTORIC = {
    ...this.GEMINI_NAME_OVERRIDES,
    "gemini-3-pro-preview": "Gemini 3 Pro Preview",
    "gemini-2.5-pro": "Gemini 2.5 Pro",
    "gemini-2.5-flash": "Gemini 2.5 Flash",
    "gemini-2.5-flash-image-preview": "Nano Banana Preview",
    "gemini-2.0-flash-preview-image-generation":
      "Gemini 2.0 Flash Preview Image Generation",
    "gemini-2.0-flash-exp-image-generation":
      "Gemini 2.0 Flash Experimental Image Generation",
    "gemini-2.5-pro-preview-06-05": "Gemini 2.5 Pro Preview",
    "gemini-2.5-pro-preview-05-06": "Gemini 2.5 Pro Preview",
    "gemini-2.5-pro-preview-03-25": "Gemini 2.5 Pro Preview",
    "gemini-2.5-pro-exp-03-25": "Gemini 2.5 Pro Experimental",
    "gemini-2.5-flash-preview-09-2025": "Gemini 2.5 Flash Preview",
    "gemini-2.5-flash-preview-05-20": "Gemini 2.5 Flash Preview",
    "gemini-2.5-flash-preview-04-17": "Gemini 2.5 Flash Preview",
    "gemini-2.5-flash-preview-04-17-thinking":
      "Gemini 2.5 Flash Preview Thinking",
    "gemini-2.5-flash-lite-preview-09-2025": "Gemini 2.5 Flash-Lite Preview",
    "gemini-2.5-flash-lite-preview-06-17": "Gemini 2.5 Flash-Lite Preview",
    "gemini-2.0-pro-exp": "Gemini 2.0 Pro Experimental",
    "gemini-2.0-pro-exp-02-05": "Gemini 2.0 Pro Experimental",
    "gemini-2.0-flash": "Gemini 2.0 Flash",
    "gemini-2.0-flash-exp": "Gemini 2.0 Flash Experimental",
    "gemini-2.0-flash-thinking-exp": "Gemini 2.0 Flash Thinking Experimental",
    "gemini-2.0-flash-thinking-exp-01-21":
      "Gemini 2.0 Flash Thinking Experimental",
    "gemini-2.0-flash-thinking-exp-1219":
      "Gemini 2.0 Flash Thinking Experimental",
    "gemini-2.0-flash-lite": "Gemini 2.0 Flash-Lite",
    "gemini-2.0-flash-lite-preview": "Gemini 2.0 Flash-Lite Preview",
    "gemini-2.0-flash-lite-preview-02-05": "Gemini 2.0 Flash-Lite Preview",
    "gemini-1.5-pro": "Gemini 1.5 Pro",
    "gemini-1.5-pro-latest": "Gemini 1.5 Pro",
    "gemini-1.5-pro-exp-0827": "Gemini 1.5 Pro Experimental",
    "gemini-1.5-pro-exp-0801": "Gemini 1.5 Pro Experimental",
    "gemini-1.5-flash": "Gemini 1.5 Flash",
    "gemini-1.5-flash-latest": "Gemini 1.5 Flash",
    "gemini-1.5-flash-exp-0827": "Gemini 1.5 Flash Experimental",
    "gemini-1.5-flash-8b": "Gemini 1.5 Flash 8B",
    "gemini-1.5-flash-8b-latest": "Gemini 1.5 Flash 8B",
    "gemini-1.5-flash-8b-exp-0924": "Gemini 1.5 Flash 8B Experimental",
    "gemini-1.5-flash-8b-exp-0827": "Gemini 1.5 Flash 8B Experimental",
    "gemini-exp-1206": "Gemini Experimental 1206",
    "gemini-exp-1121": "Gemini Experimental 1121",
    "gemini-exp-1114": "Gemini Experimental 1114",
    "gemini-pro": "Gemini 1.0 Pro",
    "gemini-1.0-pro": "Gemini 1.0 Pro",
    "gemini-1.0-pro-latest": "Gemini 1.0 Pro",
    "gemini-pro-vision": "Gemini 1.0 Pro Vision",
    "gemini-1.0-pro-vision": "Gemini 1.0 Pro Vision",
    "gemini-1.0-pro-vision-latest": "Gemini 1.0 Pro Vision",
    "deep-research-pro-preview-12-2025":
      "Deep Research Pro Preview (Dec-11-2025)",
    "gemini-2.5-computer-use-preview-10-2025":
      "Gemini 2.5 Computer Use Preview",
    "gemini-robotics-er-1.6-preview": "Gemini Robotics-ER 1.6 Preview",
    "gemini-robotics-er-1.5-preview": "Gemini Robotics-ER 1.5 Preview"
  } as const;
  public filterForGeminiHistoric(id: string) {
    return (
      this.filterForGemini(id) ||
      id === "gemini-2.5-pro" ||
      id === "gemini-2.5-flash" ||
      id === "gemini-3-pro-preview" ||
      id === "gemini-2.5-flash-image-preview" ||
      id === "gemini-2.0-flash-preview-image-generation" ||
      id === "gemini-2.0-flash-exp-image-generation" ||
      id === "gemini-2.5-pro-preview-06-05" ||
      id === "gemini-2.5-pro-preview-05-06" ||
      id === "gemini-2.5-pro-preview-03-25" ||
      id === "gemini-2.5-pro-exp-03-25" ||
      id === "gemini-2.5-flash-preview-09-2025" ||
      id === "gemini-2.5-flash-preview-05-20" ||
      id === "gemini-2.5-flash-preview-04-17" ||
      id === "gemini-2.5-flash-preview-04-17-thinking" ||
      id === "gemini-2.5-flash-lite-preview-09-2025" ||
      id === "gemini-2.5-flash-lite-preview-06-17" ||
      id === "gemini-2.0-pro-exp" ||
      id === "gemini-2.0-pro-exp-02-05" ||
      id === "gemini-2.0-flash" ||
      id === "gemini-2.0-flash-exp" ||
      id === "gemini-2.0-flash-thinking-exp" ||
      id === "gemini-2.0-flash-thinking-exp-01-21" ||
      id === "gemini-2.0-flash-thinking-exp-1219" ||
      id === "gemini-2.0-flash-lite" ||
      id === "gemini-2.0-flash-lite-preview" ||
      id === "gemini-2.0-flash-lite-preview-02-05" ||
      id === "gemini-1.5-pro" ||
      id === "gemini-1.5-pro-latest" ||
      id === "gemini-1.5-pro-exp-0827" ||
      id === "gemini-1.5-pro-exp-0801" ||
      id === "gemini-1.5-flash" ||
      id === "gemini-1.5-flash-latest" ||
      id === "gemini-1.5-flash-exp-0827" ||
      id === "gemini-1.5-flash-8b" ||
      id === "gemini-1.5-flash-8b-latest" ||
      id === "gemini-1.5-flash-8b-exp-0924" ||
      id === "gemini-1.5-flash-8b-exp-0827" ||
      id === "gemini-exp-1206" ||
      id === "gemini-exp-1121" ||
      id === "gemini-exp-1114" ||
      id === "gemini-pro" ||
      id === "gemini-1.0-pro" ||
      id === "gemini-1.0-pro-latest" ||
      id === "gemini-pro-vision" ||
      id === "gemini-1.0-pro-vision" ||
      id === "gemini-1.0-pro-vision-latest" ||
      id === "deep-research-pro-preview-12-2025" ||
      id === "gemini-2.5-computer-use-preview-10-2025" ||
      id === "gemini-robotics-er-1.6-preview" ||
      id === "gemini-robotics-er-1.5-preview"
    );
  }

  public toGeminiDisplayName(id: string) {
    if (this.filterForGemini(id)) {
      return this.GEMINI_NAME_OVERRIDES[id];
    } else throw new Error("error in toGeminiDisplayName");
  }
  public toGeminiDisplayNameHistoric(id: string) {
    if (this.filterForGeminiHistoric(id)) {
      return this.GEMINI_NAME_OVERRIDES_HISTORIC[id];
    } else throw new Error("error in toGeminiDisplayNameHistoric");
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
      s === "lyria-4" ||
      s === "lyria-3-clip-preview" ||
      s === "lyria-3-pro-preview" ||
      s === "lyria-3.5"
    );
  }

  public filterForGeminiGen4Models(s: string) {
    return (
      s === "gemini-helium" ||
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

  public reasoningKind = {
    CONFIGURABLE: "CONFIGURABLE",
    TOGGLE: "TOGGLE",
    NOT_SUPPORTED: "NOT_SUPPORTED"
  } as const;
  public get geminiReasoning() {
    const { CONFIGURABLE, NOT_SUPPORTED } = this.reasoningKind;
    return {
      "gemini-helium": {
        kind: CONFIGURABLE,
        supports: ["minimal", "low", "medium", "high", "xhigh"],
        default: "high"
      },
      "gemini-4-neon": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh"],
        default: "high"
      },
      "gemini-4-hydrogen": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh"],
        default: "high"
      },
      "gemini-4-carbon": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high"],
        default: "medium"
      },
      "gemini-4-argon": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high"],
        default: "medium"
      },
      "gemini-3.8-flash": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high"],
        default: "medium"
      },
      "gemini-3.7-flash": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high"],
        default: "medium"
      },
      "gemini-3.6-flash": {
        kind: CONFIGURABLE,
        supports: ["minimal", "low", "medium", "high"],
        default: "medium"
      },
      "gemini-3.5-flash": {
        kind: CONFIGURABLE,
        supports: ["minimal", "low", "medium", "high"],
        default: "medium"
      },
      "gemini-3.5-flash-lite": {
        kind: CONFIGURABLE,
        supports: ["minimal", "low", "medium", "high"],
        default: "minimal"
      },
      "gemini-3.1-pro-preview": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high"],
        default: "high"
      },
      "gemini-3.1-pro-preview-customtools": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high"],
        default: "high"
      },
      "gemini-3.1-flash-lite-preview": {
        kind: CONFIGURABLE,
        supports: ["minimal", "low", "medium", "high"],
        default: "minimal"
      },
      "gemini-3-flash-preview": {
        kind: CONFIGURABLE,
        supports: ["minimal", "low", "medium", "high"],
        default: "high"
      },
      "gemini-nano-banana-3": {
        kind: CONFIGURABLE,
        supports: ["minimal", "medium", "high"],
        default: "medium"
      },
      "gemini-nano-banana-2.1": {
        kind: CONFIGURABLE,
        supports: ["minimal", "medium", "high"],
        default: "medium"
      },
      "gemini-3.1-flash-lite-image": {
        kind: CONFIGURABLE,
        supports: ["minimal", "high"],
        default: "minimal"
      },
      "gemini-3.1-flash-image-preview": {
        kind: CONFIGURABLE,
        supports: ["minimal", "high"],
        default: "minimal"
      },
      "gemini-3-pro-image-preview": {
        kind: CONFIGURABLE,
        supports: ["high"],
        default: "high"
      },
      "gemini-2.5-flash-image": {
        kind: "NOT_SUPPORTED",
        supports: [],
        default: undefined
      },
      /**
       * https://colab.research.google.com/github/google-gemini/cookbook/blob/main/quickstarts/Get_started_Omni.ipynb#scrollTo=a651ee338a83
       */
      "gemini-omni-1.2-flash": {
        kind: CONFIGURABLE,
        supports: ["low", "high"],
        default: "high"
      },
      "gemini-omni-1.1-flash": {
        kind: CONFIGURABLE,
        supports: ["low", "high"],
        default: "high"
      },
      "gemini-omni-flash-preview": {
        kind: CONFIGURABLE,
        supports: ["low", "high"],
        default: "high"
      },
      "lyria-3-clip-preview": {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      },
      "lyria-3-pro-preview": {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      },
      "lyria-3.5": {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      },
      "lyria-4": {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      },
      "gemini-2.5-flash-lite": {
        kind: CONFIGURABLE,
        supports: ["none", "low", "medium", "high"],
        default: "none"
      }
    } as const;
  }
}
