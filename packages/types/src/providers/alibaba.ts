import type { Constructor } from "@/providers/types.ts";
import { DeepSeekRoster } from "@/providers/deepseek.ts";

export function alibabaMixin<TBase extends Constructor>(Base: TBase) {
  return class AlibabaRosterMixinClass extends Base {
    public get chatQwenAlibaba() {
      return [
        "qwen4-max",
        "qwen3.8-max-0902",
        "qwen3.8-max",
        "qwen3.8-flash-next",
        "qwen3.8-flash",
        "qwen3.7-max",
        "qwen3.7-plus",
        "qwen3.7-flash",
        "qwen3.6-plus",
        "qwen3.5-plus",
        "qwen3.5-flash"
      ] as const;
    }
    public get chatAlibaba() {
      return [...this.chatQwenAlibaba] as const;
    }

    public filterForAlibaba(id: string) {
      return (
        id === "qwen3.8-flash" ||
        id === "qwen3.8-flash-next" ||
        id === "qwen3.8-max" ||
        id === "qwen3.8-max-0902" ||
        id === "qwen4-max" ||
        id === "qwen3.7-flash" ||
        id === "qwen3.7-max" ||
        id === "qwen3.7-plus" ||
        id === "qwen3.6-plus" ||
        id === "qwen3.5-flash" ||
        id === "qwen3.5-plus"
      );
    }

    public ALIBABA_NAME_OVERRIDES = {
      "qwen4-max": "Qwen 4 Max",
      "qwen3.8-flash": "Qwen 3.8 Flash",
      "qwen3.8-flash-next": "Qwen 3.8 Flash Next",
      "qwen3.8-max": "Qwen 3.8 Max",
      "qwen3.8-max-0902": "Qwen 3.8 Max 0902",
      "qwen3.7-flash": "Qwen 3.7 Flash",
      "qwen3.7-max": "Qwen 3.7 Max",
      "qwen3.7-plus": "Qwen 3.7 Plus",
      "qwen3.6-plus": "Qwen 3.6 Plus",
      "qwen3.5-flash": "Qwen 3.5 Flash",
      "qwen3.5-plus": "Qwen 3.5 Plus"
    } as const;

    public toAlibabaDisplayName(id: string) {
      if (this.filterForAlibaba(id)) {
        return this.ALIBABA_NAME_OVERRIDES[id];
      } else throw new Error("error in toAlibabaDisplayName");
    }
  };
}
export class AlibabaRoster extends DeepSeekRoster {
  public get chatQwenAlibaba() {
    return [
      "qwen4-max",
      "qwen3.8-max-0902",
      "qwen3.8-max",
      "qwen3.8-flash-next",
      "qwen3.8-flash",
      "qwen3.7-max",
      "qwen3.7-plus",
      "qwen3.7-flash",
      "qwen3.6-plus",
      "qwen3.5-plus",
      "qwen3.5-flash"
    ] as const;
  }
  public get chatAlibaba() {
    return [...this.chatQwenAlibaba] as const;
  }

  public filterForAlibaba(id: string) {
    return (
      id === "qwen3.8-flash" ||
      id === "qwen3.8-flash-next" ||
      id === "qwen3.8-max" ||
      id === "qwen3.8-max-0902" ||
      id === "qwen4-max" ||
      id === "qwen3.7-flash" ||
      id === "qwen3.7-max" ||
      id === "qwen3.7-plus" ||
      id === "qwen3.6-plus" ||
      id === "qwen3.5-flash" ||
      id === "qwen3.5-plus"
    );
  }

  public ALIBABA_NAME_OVERRIDES = {
    "qwen4-max": "Qwen 4 Max",
    "qwen3.8-flash": "Qwen 3.8 Flash",
    "qwen3.8-flash-next": "Qwen 3.8 Flash Next",
    "qwen3.8-max": "Qwen 3.8 Max",
    "qwen3.8-max-0902": "Qwen 3.8 Max 0902",
    "qwen3.7-flash": "Qwen 3.7 Flash",
    "qwen3.7-max": "Qwen 3.7 Max",
    "qwen3.7-plus": "Qwen 3.7 Plus",
    "qwen3.6-plus": "Qwen 3.6 Plus",
    "qwen3.5-flash": "Qwen 3.5 Flash",
    "qwen3.5-plus": "Qwen 3.5 Plus"
  } as const;

  public toAlibabaDisplayName(id: string) {
    if (this.filterForAlibaba(id)) {
      return this.ALIBABA_NAME_OVERRIDES[id];
    } else throw new Error("error in toAlibabaDisplayName");
  }
}
