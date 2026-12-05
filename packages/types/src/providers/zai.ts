import type { Constructor } from "@/providers/types.ts";
import { SakanaRoster } from "@/providers/sakana.ts";

export function zaiMixin<TBase extends Constructor>(Base: TBase) {
  return class ZaiRosterMixinClass extends Base {
    public get chatGlm5Zai() {
      return [
        "glm-5.4",
        "glm-5.3",
        "glm-5.3-fast",
        "glm-5.3-flash",
        "glm-5.3-flashx",
        "glm-5.3-flashx-legal",
        "glm-5.2",
        "glm-5.2-fast",
        "glm-5.1",
        "glm-5"
      ] as const;
    }

    public get chatGlm4Zai() {
      return ["glm-4.7", "glm-4.6", "glm-4.5"] as const;
    }

    public get chatZai() {
      return [...this.chatGlm5Zai, ...this.chatGlm4Zai] as const;
    }

    public ZAI_NAME_OVERRIDES = {
      "glm-5.4": "GLM 5.4",
      "glm-5.3": "GLM 5.3",
      "glm-5.3-flashx-legal": "GLM 5.3 FlashX Legal",
      "glm-5.3-flashx": "GLM 5.3 FlashX",
      "glm-5.3-flash": "GLM 5.3 Flash",
      "glm-5.3-fast": "GLM 5.3 Fast",
      "glm-5.2": "GLM 5.2",
      "glm-5.2-fast": "GLM 5.2 Fast",
      "glm-5.1": "GLM 5.1",
      "glm-5": "GLM 5",
      "glm-4.7": "GLM 4.7",
      "glm-4.6": "GLM 4.6",
      "glm-4.5": "GLM 4.5"
    } as const;

    public filterForZai(id: string) {
      return (
        id === "glm-5.4" ||
        id === "glm-5.3" ||
        id === "glm-5.3-fast" ||
        id === "glm-5.3-flash" ||
        id === "glm-5.3-flashx" ||
        id === "glm-5.3-flashx-legal" ||
        id === "glm-5.2" ||
        id === "glm-5.2-fast" ||
        id === "glm-5.1" ||
        id === "glm-5" ||
        id === "glm-4.7" ||
        id === "glm-4.6" ||
        id === "glm-4.5"
      );
    }

    public toZaiDisplayName(id: string) {
      if (this.filterForZai(id)) {
        return this.ZAI_NAME_OVERRIDES[id];
      } else throw new Error("error in toZaiDisplayName");
    }
  };
}
export class ZaiRoster extends SakanaRoster {
  public get chatGlm5Zai() {
    return [
      "glm-5.4",
      "glm-5.3",
      "glm-5.3-fast",
      "glm-5.3-flash",
      "glm-5.3-flashx",
      "glm-5.3-flashx-legal",
      "glm-5.2",
      "glm-5.2-fast",
      "glm-5.1",
      "glm-5"
    ] as const;
  }

  public get chatGlm4Zai() {
    return ["glm-4.7", "glm-4.6", "glm-4.5"] as const;
  }

  public get chatZai() {
    return [...this.chatGlm5Zai, ...this.chatGlm4Zai] as const;
  }

  public ZAI_NAME_OVERRIDES = {
    "glm-5.4": "GLM 5.4",
    "glm-5.3": "GLM 5.3",
    "glm-5.3-flashx-legal": "GLM 5.3 FlashX Legal",
    "glm-5.3-flashx": "GLM 5.3 FlashX",
    "glm-5.3-flash": "GLM 5.3 Flash",
    "glm-5.3-fast": "GLM 5.3 Fast",
    "glm-5.2": "GLM 5.2",
    "glm-5.2-fast": "GLM 5.2 Fast",
    "glm-5.1": "GLM 5.1",
    "glm-5": "GLM 5",
    "glm-4.7": "GLM 4.7",
    "glm-4.6": "GLM 4.6",
    "glm-4.5": "GLM 4.5"
  } as const;

  public filterForZai(id: string) {
    return (
      id === "glm-5.4" ||
      id === "glm-5.3" ||
      id === "glm-5.3-fast" ||
      id === "glm-5.3-flash" ||
      id === "glm-5.3-flashx" ||
      id === "glm-5.3-flashx-legal" ||
      id === "glm-5.2" ||
      id === "glm-5.2-fast" ||
      id === "glm-5.1" ||
      id === "glm-5" ||
      id === "glm-4.7" ||
      id === "glm-4.6" ||
      id === "glm-4.5"
    );
  }

  public toZaiDisplayName(id: string) {
    if (this.filterForZai(id)) {
      return this.ZAI_NAME_OVERRIDES[id];
    } else throw new Error("error in toZaiDisplayName");
  }
}
