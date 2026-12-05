import type { Constructor } from "@/providers/types.ts";
import { GrokRoster } from "@/providers/xai.ts";

export function deepSeekMixin<TBase extends Constructor>(Base: TBase) {
  return class DeepSeekRosterMixinClass extends Base {
    public get chatV4DeepSeek() {
      return [
        "deepseek-v4.1-flash",
        "deepseek-v4-pro-0813",
        "deepseek-v4-pro",
        "deepseek-v4-flash-0731",
        "deepseek-v4-flash"
      ] as const;
    }

    public get chatR1DeepSeek() {
      return ["deepseek-r1"] as const;
    }

    public get chatDeepSeek() {
      return [...this.chatV4DeepSeek, ...this.chatR1DeepSeek] as const;
    }

    public DEEPSEEK_NAME_OVERRIDES = {
      "deepseek-r1": "DeepSeek R1",
      "deepseek-v4.1-flash": "DeepSeek V4.1 Flash",
      "deepseek-v4-flash-0731": "DeepSeek V4 Flash 0731",
      "deepseek-v4-flash": "DeepSeek V4 Flash",
      "deepseek-v4-pro-0813": "DeepSeek V4 Pro 0813",
      "deepseek-v4-pro": "DeepSeek V4 Pro"
    } as const;

    public filterForDeepseek(id: string) {
      return (
        id === "deepseek-r1" ||
        id === "deepseek-v4-pro" ||
        id === "deepseek-v4-pro-0813" ||
        id === "deepseek-v4-flash" ||
        id === "deepseek-v4-flash-0731" ||
        id === "deepseek-v4.1-flash"
      );
    }

    public toDeepseekDisplayName(id: string) {
      if (this.filterForDeepseek(id)) {
        return this.DEEPSEEK_NAME_OVERRIDES[id];
      } else throw new Error("error in toDeepseekDisplayName");
    }
  };
}
export class DeepSeekRoster extends GrokRoster {
  public get chatV4DeepSeek() {
    return [
      "deepseek-v4.1-flash",
      "deepseek-v4-pro-0813",
      "deepseek-v4-pro",
      "deepseek-v4-flash-0731",
      "deepseek-v4-flash"
    ] as const;
  }

  public get chatR1DeepSeek() {
    return ["deepseek-r1"] as const;
  }

  public get chatDeepSeek() {
    return [...this.chatV4DeepSeek, ...this.chatR1DeepSeek] as const;
  }

  public DEEPSEEK_NAME_OVERRIDES = {
    "deepseek-r1": "DeepSeek R1",
    "deepseek-v4.1-flash": "DeepSeek V4.1 Flash",
    "deepseek-v4-flash-0731": "DeepSeek V4 Flash 0731",
    "deepseek-v4-flash": "DeepSeek V4 Flash",
    "deepseek-v4-pro-0813": "DeepSeek V4 Pro 0813",
    "deepseek-v4-pro": "DeepSeek V4 Pro"
  } as const;

  public filterForDeepseek(id: string) {
    return (
      id === "deepseek-r1" ||
      id === "deepseek-v4-pro" ||
      id === "deepseek-v4-pro-0813" ||
      id === "deepseek-v4-flash" ||
      id === "deepseek-v4-flash-0731" ||
      id === "deepseek-v4.1-flash"
    );
  }

  public toDeepseekDisplayName(id: string) {
    if (this.filterForDeepseek(id)) {
      return this.DEEPSEEK_NAME_OVERRIDES[id];
    } else throw new Error("error in toDeepseekDisplayName");
  }
}
