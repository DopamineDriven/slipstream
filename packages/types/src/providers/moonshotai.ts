import type { Constructor } from "@/providers/types.ts";
import { ZaiRoster } from "@/providers/zai.ts";

export function moonshotaiMixin<TBase extends Constructor>(Base: TBase) {
  return class MoonshotaiRosterMixinClass extends Base {
    public get chatK3MoonshotAI() {
      return [
        "kimi-k3.2-flash",
        "kimi-k3.1-pro",
        "kimi-k3",
        "kimi-k3-fast"
      ] as const;
    }

    public get chatK2MoonshotAI() {
      return [
        "kimi-k2.7-code",
        "kimi-k2.7-code-highspeed",
        "kimi-k2.6",
        "kimi-k2.5",
        "kimi-k2-thinking"
      ] as const;
    }

    public get chatMoonshotAI() {
      return [...this.chatK3MoonshotAI, ...this.chatK2MoonshotAI] as const;
    }
    public MOONSHOTAI_NAME_OVERRIDES = {
      "kimi-k3.2-flash": "Kimi K3.2 Flash",
      "kimi-k3.1-pro": "Kimi K3.1 Pro",
      "kimi-k3": "Kimi K3",
      "kimi-k3-fast": "Kimi K3 Fast",
      "kimi-k2.7-code": "Kimi K2.7 Code",
      "kimi-k2.7-code-highspeed": "Kimi K2.7 Code Highspeed",
      "kimi-k2.6": "Kimi K2.6",
      "kimi-k2.5": "Kimi K2.5",
      "kimi-k2-thinking": "Kimi K2 Thinking"
    } as const;

    public filterForMoonshotAI(id: string) {
      return (
        id === "kimi-k3.2-flash" ||
        id === "kimi-k2-thinking" ||
        id === "kimi-k2.5" ||
        id === "kimi-k2.6" ||
        id === "kimi-k2.7-code" ||
        id === "kimi-k2.7-code-highspeed" ||
        id === "kimi-k3-fast" ||
        id === "kimi-k3" ||
        id === "kimi-k3.1-pro"
      );
    }
    public toMoonshotAIDisplayName(id: string) {
      if (this.filterForMoonshotAI(id)) {
        return this.MOONSHOTAI_NAME_OVERRIDES[id];
      } else throw new Error("error in toMoonshotAIDisplayName");
    }
  };
}
export class MoonshotaiRoster extends ZaiRoster {
  public get chatK3MoonshotAI() {
    return [
      "kimi-k3.2-flash",
      "kimi-k3.1-pro",
      "kimi-k3",
      "kimi-k3-fast"
    ] as const;
  }

  public get chatK2MoonshotAI() {
    return [
      "kimi-k2.7-code",
      "kimi-k2.7-code-highspeed",
      "kimi-k2.6",
      "kimi-k2.5",
      "kimi-k2-thinking"
    ] as const;
  }

  public get chatMoonshotAI() {
    return [...this.chatK3MoonshotAI, ...this.chatK2MoonshotAI] as const;
  }
  public MOONSHOTAI_NAME_OVERRIDES = {
    "kimi-k3.2-flash": "Kimi K3.2 Flash",
    "kimi-k3.1-pro": "Kimi K3.1 Pro",
    "kimi-k3": "Kimi K3",
    "kimi-k3-fast": "Kimi K3 Fast",
    "kimi-k2.7-code": "Kimi K2.7 Code",
    "kimi-k2.7-code-highspeed": "Kimi K2.7 Code Highspeed",
    "kimi-k2.6": "Kimi K2.6",
    "kimi-k2.5": "Kimi K2.5",
    "kimi-k2-thinking": "Kimi K2 Thinking"
  } as const;

  public filterForMoonshotAI(id: string) {
    return (
      id === "kimi-k3.2-flash" ||
      id === "kimi-k2-thinking" ||
      id === "kimi-k2.5" ||
      id === "kimi-k2.6" ||
      id === "kimi-k2.7-code" ||
      id === "kimi-k2.7-code-highspeed" ||
      id === "kimi-k3-fast" ||
      id === "kimi-k3" ||
      id === "kimi-k3.1-pro"
    );
  }
  public toMoonshotAIDisplayName(id: string) {
    if (this.filterForMoonshotAI(id)) {
      return this.MOONSHOTAI_NAME_OVERRIDES[id];
    } else throw new Error("error in toMoonshotAIDisplayName");
  }
}
