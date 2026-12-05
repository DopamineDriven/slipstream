import type { Constructor } from "@/providers/types.ts";
import { MistralRoster } from "@/providers/mistral.ts";

export function miniMaxMixin<TBase extends Constructor>(Base: TBase) {
  return class MiniMaxRosterMixinClass extends Base {
  public get chatM3MiniMax() {
    return ["minimax-m3.1-flash", "minimax-m3"] as const;
  }

  public get chatM2MiniMax() {
    return ["minimax-m2.7", "minimax-m2.5", "minimax-m2.1"] as const;
  }

  public get chatMiniMax() {
    return [...this.chatM3MiniMax, ...this.chatM2MiniMax] as const;
  }
  public MINIMAX_NAME_OVERRIDES = {
    "minimax-m3.1-flash": "MiniMax-M3.1-Flash",
    "minimax-m3": "MiniMax-M3",
    "minimax-m2.7": "MiniMax-M2.7",
    "minimax-m2.5": "MiniMax-M2.5",
    "minimax-m2.1": "MiniMax-M2.1"
  } as const;

  public filterForMinimax(id: string) {
    return (
      id === "minimax-m3.1-flash" ||
      id === "minimax-m3" ||
      id === "minimax-m2.7" ||
      id === "minimax-m2.5" ||
      id === "minimax-m2.1"
    );
  }
  public toMinimaxDisplayName(id: string) {
    if (this.filterForMinimax(id)) {
      return this.MINIMAX_NAME_OVERRIDES[id];
    } else throw new Error("error in toMinimaxDisplayName");
  }
  };
}

export class MiniMaxRoster extends MistralRoster {
  public get chatM3MiniMax() {
    return ["minimax-m3.1-flash", "minimax-m3"] as const;
  }

  public get chatM2MiniMax() {
    return ["minimax-m2.7", "minimax-m2.5", "minimax-m2.1"] as const;
  }

  public get chatMiniMax() {
    return [...this.chatM3MiniMax, ...this.chatM2MiniMax] as const;
  }
  public MINIMAX_NAME_OVERRIDES = {
    "minimax-m3.1-flash": "MiniMax-M3.1-Flash",
    "minimax-m3": "MiniMax-M3",
    "minimax-m2.7": "MiniMax-M2.7",
    "minimax-m2.5": "MiniMax-M2.5",
    "minimax-m2.1": "MiniMax-M2.1"
  } as const;

  public filterForMinimax(id: string) {
    return (
      id === "minimax-m3.1-flash" ||
      id === "minimax-m3" ||
      id === "minimax-m2.7" ||
      id === "minimax-m2.5" ||
      id === "minimax-m2.1"
    );
  }
  public toMinimaxDisplayName(id: string) {
    if (this.filterForMinimax(id)) {
      return this.MINIMAX_NAME_OVERRIDES[id];
    } else throw new Error("error in toMinimaxDisplayName");
  }
}
