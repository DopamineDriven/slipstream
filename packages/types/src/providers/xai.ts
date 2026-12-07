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

    public toGrokDisplayName(id: string) {
      if (this.filterForGrok(id)) {
        return this.GROK_NAME_OVERRIDES[id];
      } else throw new Error("error in toGrokDisplayName");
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

  public toGrokDisplayName(id: string) {
    if (this.filterForGrok(id)) {
      return this.GROK_NAME_OVERRIDES[id];
    } else throw new Error("error in toGrokDisplayName");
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
}
