import type { Constructor } from "@/providers/types.ts";
import { GeminiRoster } from "@/providers/gemini.ts";

export function grokMixin<TBase extends Constructor>(Base: TBase) {
  return class GrokRosterMixinClass extends Base {
    public get imageFacilitatingGrok() {
      return ["grok-4.7", "grok-4.6"] as const;
    }

    public get imagePureGrok() {
      return ["grok-imagine-image-2.0", "grok-imagine-image"] as const;
    }

    public get imageGrok() {
      return [...this.imageFacilitatingGrok, ...this.imagePureGrok] as const;
    }

    public get videoImagineGrok() {
      return [
        "grok-imagine-video-1.5",
        "grok-imagine-video-1.5-lite",
        "grok-imagine-video"
      ] as const;
    }

    public get videoGrok() {
      return [...this.videoImagineGrok] as const;
    }

    public get chatGen4Grok() {
      return [
        "grok-4.5",
        "grok-4.3",
        "grok-4.20-multi-agent-0309",
        "grok-4.20-0309-reasoning",
        "grok-4.20-0309-non-reasoning"
      ] as const;
    }

    public get chatBuildGrok() {
      return ["grok-build-0.1"] as const;
    }

    public get chatGrok() {
      return [
        ...this.imageFacilitatingGrok,
        ...this.chatGen4Grok,
        ...this.chatBuildGrok,
        ...this.imagePureGrok,
        ...this.videoGrok
      ] as const;
    }
    public GROK_NAME_OVERRIDES = {
      "grok-4.7": "Grok 4.7",
      "grok-4.6": "Grok 4.6",
      "grok-4.5": "Grok 4.5",
      "grok-4.3": "Grok 4.3",
      "grok-4.20-multi-agent-0309": "Grok 4.20 Multi-Agent",
      "grok-4.20-0309-reasoning": "Grok 4.20 Reasoning",
      "grok-4.20-0309-non-reasoning": "Grok 4.20 Non-Reasoning",
      "grok-build-0.1": "Grok Build 0.1",
      "grok-imagine-image-2.0": "Grok Imagine Image 2.0",
      "grok-imagine-image": "Grok Imagine Image",
      "grok-imagine-video-1.5": "Grok Imagine Video 1.5",
      "grok-imagine-video-1.5-lite": "Grok Imagine Video 1.5 Lite",
      "grok-imagine-video": "Grok Imagine Video"
    } as const;

    public GROK_NAME_OVERRIDES_HISTORIC = {
      ...this.GROK_NAME_OVERRIDES,
      "grok-4.20-multi-agent-experimental-beta-0304":
        "Grok 4.20 Multi-Agent Beta",
      "grok-4-1-fast-non-reasoning": "Grok 4.1 Fast Non-Reasoning",
      "grok-4-1-fast-reasoning": "Grok 4.1 Fast Reasoning",
      "grok-4-fast-non-reasoning": "Grok 4 Fast Non-Reasoning",
      "grok-4-fast-reasoning": "Grok 4 Fast Reasoning",
      "grok-4-0709": "Grok 4",
      "grok-code-fast-1": "Grok Code Fast 1",
      "grok-3-fast": "Grok 3 Fast",
      "grok-3": "Grok 3",
      "grok-3-mini": "Grok 3 Mini",
      "grok-3-mini-fast": "Grok 3 Mini Fast",
      "grok-imagine-image-quality": "Grok Imagine Image Quality",
      "grok-imagine-image-pro": "Grok Imagine Image Pro",
      "grok-2-1212": "Grok 2",
      "grok-2-image-1212": "Grok 2 Image 1212",
      "grok-2-vision-1212": "Grok 2 Vision 1212",
      "grok-beta": "Grok Beta"
    } as const;

    public filterForGrokVideoGenModel(id: string) {
      return (
        id === "grok-imagine-video-1.5" ||
        id === "grok-imagine-video-1.5-lite" ||
        id === "grok-imagine-video"
      );
    }

    public filterForGrokImgModel(id: string) {
      return id === "grok-imagine-image-2.0" || id === "grok-imagine-image";
    }

    public filterForGrokImgGenFacilitatingModel(id: string) {
      return id === "grok-4.7" || id === "grok-4.6";
    }

    public filterForGrok(id: string) {
      return (
        id === "grok-4.7" ||
        id === "grok-4.6" ||
        id === "grok-4.5" ||
        id === "grok-4.3" ||
        id === "grok-4.20-multi-agent-0309" ||
        id === "grok-4.20-0309-reasoning" ||
        id === "grok-4.20-0309-non-reasoning" ||
        id === "grok-build-0.1" ||
        id === "grok-imagine-image-2.0" ||
        id === "grok-imagine-image" ||
        id === "grok-imagine-video-1.5" ||
        id === "grok-imagine-video-1.5-lite" ||
        id === "grok-imagine-video"
      );
    }

    public filterForGrokHistoric(id: string) {
      return (
        this.filterForGrok(id) ||
        id === "grok-4.20-multi-agent-experimental-beta-0304" ||
        id === "grok-4-1-fast-non-reasoning" ||
        id === "grok-4-1-fast-reasoning" ||
        id === "grok-4-fast-non-reasoning" ||
        id === "grok-4-fast-reasoning" ||
        id === "grok-4-0709" ||
        id === "grok-code-fast-1" ||
        id === "grok-3-fast" ||
        id === "grok-3" ||
        id === "grok-3-mini" ||
        id === "grok-3-mini-fast" ||
        id === "grok-imagine-image-quality" ||
        id === "grok-imagine-image-pro" ||
        id === "grok-2-1212" ||
        id === "grok-2-image-1212" ||
        id === "grok-2-vision-1212" ||
        id === "grok-beta"
      );
    }

    public toGrokDisplayNameHistoric(id: string) {
      if (this.filterForGrokHistoric(id)) {
        return this.GROK_NAME_OVERRIDES_HISTORIC[id];
      } else throw new Error("error in toGrokDisplayNameHistoric");
    }

    public toGrokDisplayName(id: string) {
      if (this.filterForGrok(id)) {
        return this.GROK_NAME_OVERRIDES[id];
      } else throw new Error("error in toGrokDisplayName");
    }
    public reasoningKind = {
      CONFIGURABLE: "CONFIGURABLE",
      TOGGLE: "TOGGLE",
      NOT_SUPPORTED: "NOT_SUPPORTED"
    } as const;

    public filterForGrokEffort(s: string | undefined) {
      return (
        s === "none" ||
        s === "low" ||
        s === "medium" ||
        s === "high" ||
        s === "xhigh"
      );
    }
    public get xaiReasoning() {
      const { CONFIGURABLE, NOT_SUPPORTED } = this.reasoningKind;

      return {
        "grok-4.7": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh"],
          default: "high"
        },
        "grok-4.6": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh"],
          default: "high"
        },
        "grok-4.5": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh"],
          default: "high"
        },
        "grok-4.3": {
          kind: CONFIGURABLE,
          supports: ["none", "low", "medium", "high", "xhigh"],
          default: "low"
        },
        "grok-4.20-multi-agent-0309": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh"],
          default: "low"
        },
        "grok-4.20-0309-reasoning": {
          kind: NOT_SUPPORTED,
          supports: [],
          default: undefined
        },
        "grok-4.20-0309-non-reasoning": {
          kind: NOT_SUPPORTED,
          supports: [],
          default: undefined
        },
        "grok-build-0.1": {
          kind: NOT_SUPPORTED,
          supports: [],
          default: undefined
        },
        "grok-imagine-image-2.0": {
          kind: NOT_SUPPORTED,
          supports: [],
          default: undefined
        },
        "grok-imagine-image": {
          kind: NOT_SUPPORTED,
          supports: [],
          default: undefined
        },
        "grok-imagine-video-1.5": {
          kind: NOT_SUPPORTED,
          supports: [],
          default: undefined
        },
        "grok-imagine-video-1.5-lite": {
          kind: NOT_SUPPORTED,
          supports: [],
          default: undefined
        },
        "grok-imagine-video": {
          kind: NOT_SUPPORTED,
          supports: [],
          default: undefined
        }
      } as const;
    }
  };
}

export class GrokRoster extends GeminiRoster {
  public get imageFacilitatingGrok() {
    return ["grok-4.7", "grok-4.6"] as const;
  }

  public get imagePureGrok() {
    return ["grok-imagine-image-2.0", "grok-imagine-image"] as const;
  }

  public get imageGrok() {
    return [...this.imageFacilitatingGrok, ...this.imagePureGrok] as const;
  }

  public get videoImagineGrok() {
    return [
      "grok-imagine-video-1.5",
      "grok-imagine-video-1.5-lite",
      "grok-imagine-video"
    ] as const;
  }

  public get videoGrok() {
    return [...this.videoImagineGrok] as const;
  }

  public get chatGen4Grok() {
    return [
      "grok-4.5",
      "grok-4.3",
      "grok-4.20-multi-agent-0309",
      "grok-4.20-0309-reasoning",
      "grok-4.20-0309-non-reasoning"
    ] as const;
  }

  public get chatBuildGrok() {
    return ["grok-build-0.1"] as const;
  }

  public get chatGrok() {
    return [
      ...this.imageFacilitatingGrok,
      ...this.chatGen4Grok,
      ...this.chatBuildGrok,
      ...this.imagePureGrok,
      ...this.videoGrok
    ] as const;
  }
  public GROK_NAME_OVERRIDES = {
    "grok-4.7": "Grok 4.7",
    "grok-4.6": "Grok 4.6",
    "grok-4.5": "Grok 4.5",
    "grok-4.3": "Grok 4.3",
    "grok-4.20-multi-agent-0309": "Grok 4.20 Multi-Agent",
    "grok-4.20-0309-reasoning": "Grok 4.20 Reasoning",
    "grok-4.20-0309-non-reasoning": "Grok 4.20 Non-Reasoning",
    "grok-build-0.1": "Grok Build 0.1",
    "grok-imagine-image-2.0": "Grok Imagine Image 2.0",
    "grok-imagine-image": "Grok Imagine Image",
    "grok-imagine-video-1.5": "Grok Imagine Video 1.5",
    "grok-imagine-video-1.5-lite": "Grok Imagine Video 1.5 Lite",
    "grok-imagine-video": "Grok Imagine Video"
  } as const;

  public GROK_NAME_OVERRIDES_HISTORIC = {
    ...this.GROK_NAME_OVERRIDES,
    "grok-4.20-multi-agent-experimental-beta-0304":
      "Grok 4.20 Multi-Agent Beta",
    "grok-4-1-fast-non-reasoning": "Grok 4.1 Fast Non-Reasoning",
    "grok-4-1-fast-reasoning": "Grok 4.1 Fast Reasoning",
    "grok-4-fast-non-reasoning": "Grok 4 Fast Non-Reasoning",
    "grok-4-fast-reasoning": "Grok 4 Fast Reasoning",
    "grok-4-0709": "Grok 4",
    "grok-code-fast-1": "Grok Code Fast 1",
    "grok-3-fast": "Grok 3 Fast",
    "grok-3": "Grok 3",
    "grok-3-mini": "Grok 3 Mini",
    "grok-3-mini-fast": "Grok 3 Mini Fast",
    "grok-imagine-image-quality": "Grok Imagine Image Quality",
    "grok-imagine-image-pro": "Grok Imagine Image Pro",
    "grok-2-1212": "Grok 2",
    "grok-2-image-1212": "Grok 2 Image 1212",
    "grok-2-vision-1212": "Grok 2 Vision 1212",
    "grok-beta": "Grok Beta"
  } as const;

  public filterForGrok(id: string) {
    return (
      id === "grok-4.7" ||
      id === "grok-4.6" ||
      id === "grok-4.5" ||
      id === "grok-4.3" ||
      id === "grok-4.20-multi-agent-0309" ||
      id === "grok-4.20-0309-reasoning" ||
      id === "grok-4.20-0309-non-reasoning" ||
      id === "grok-build-0.1" ||
      id === "grok-imagine-image-2.0" ||
      id === "grok-imagine-image" ||
      id === "grok-imagine-video-1.5" ||
      id === "grok-imagine-video-1.5-lite" ||
      id === "grok-imagine-video"
    );
  }
  public filterForGrokHistoric(id: string) {
    return (
      this.filterForGrok(id) ||
      id === "grok-4.20-multi-agent-experimental-beta-0304" ||
      id === "grok-4-1-fast-non-reasoning" ||
      id === "grok-4-1-fast-reasoning" ||
      id === "grok-4-fast-non-reasoning" ||
      id === "grok-4-fast-reasoning" ||
      id === "grok-4-0709" ||
      id === "grok-code-fast-1" ||
      id === "grok-3-fast" ||
      id === "grok-3" ||
      id === "grok-3-mini" ||
      id === "grok-3-mini-fast" ||
      id === "grok-imagine-image-quality" ||
      id === "grok-imagine-image-pro" ||
      id === "grok-2-1212" ||
      id === "grok-2-image-1212" ||
      id === "grok-2-vision-1212" ||
      id === "grok-beta"
    );
  }
  public toGrokDisplayName(id: string) {
    if (this.filterForGrok(id)) {
      return this.GROK_NAME_OVERRIDES[id];
    } else throw new Error("error in toGrokDisplayName");
  }
  public toGrokDisplayNameHistoric(id: string) {
    if (this.filterForGrokHistoric(id)) {
      return this.GROK_NAME_OVERRIDES_HISTORIC[id];
    } else throw new Error("error in toGrokDisplayNameHistoric");
  }
  public filterForGrokVideoGenModel(id: string) {
    return (
      id === "grok-imagine-video-1.5" ||
      id === "grok-imagine-video-1.5-lite" ||
      id === "grok-imagine-video"
    );
  }

  public filterForGrokImgModel(id: string) {
    return id === "grok-imagine-image-2.0" || id === "grok-imagine-image";
  }

  public filterForGrokImgGenFacilitatingModel(id: string) {
    return id === "grok-4.7" || id === "grok-4.6";
  }

  public reasoningKind = {
    CONFIGURABLE: "CONFIGURABLE",
    TOGGLE: "TOGGLE",
    NOT_SUPPORTED: "NOT_SUPPORTED"
  } as const;

  public filterForGrokEffort(s: string | undefined) {
    return (
      s === "none" ||
      s === "low" ||
      s === "medium" ||
      s === "high" ||
      s === "xhigh"
    );
  }
  public get xaiReasoning() {
    const { CONFIGURABLE, NOT_SUPPORTED } = this.reasoningKind;

    return {
      "grok-4.7": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh"],
        default: "high"
      },
      "grok-4.6": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh"],
        default: "high"
      },
      "grok-4.5": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh"],
        default: "high"
      },
      "grok-4.3": {
        kind: CONFIGURABLE,
        supports: ["none", "low", "medium", "high", "xhigh"],
        default: "low"
      },
      "grok-4.20-multi-agent-0309": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh"],
        default: "low"
      },
      "grok-4.20-0309-reasoning": {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      },
      "grok-4.20-0309-non-reasoning": {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      },
      "grok-build-0.1": {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      },
      "grok-imagine-image-2.0": {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      },
      "grok-imagine-image": {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      },
      "grok-imagine-video-1.5": {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      },
      "grok-imagine-video-1.5-lite": {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      },
      "grok-imagine-video": {
        kind: NOT_SUPPORTED,
        supports: [],
        default: undefined
      }
    } as const;
  }
}
