import type { Constructor } from "@/providers/types.ts";
import { MiniMaxRoster } from "@/providers/minimax.ts";

export function sakanaMixin<TBase extends Constructor>(Base: TBase) {
  return class SakanaRosterMixinClass extends Base {
    public get chatFuguSakana() {
      return ["fugu-max", "fugu-ultra", "fugu", "fugu-cyber"] as const;
    }

    public get chatNamazuSakana() {
      return ["sakana-namazu"] as const;
    }

    public get chatSakana() {
      return [...this.chatFuguSakana, ...this.chatNamazuSakana] as const;
    }
    public SAKANA_NAME_OVERRIDES = {
      fugu: "Fugu",
      "fugu-cyber": "Fugu Cyber",
      "fugu-max": "Fugu Max",
      "fugu-ultra": "Fugu Ultra",
      "sakana-namazu": "Sakana Namazu"
    } as const;

    public filterForSakana(id: string) {
      return (
        id === "fugu" ||
        id === "fugu-cyber" ||
        id === "fugu-max" ||
        id === "fugu-ultra" ||
        id === "sakana-namazu"
      );
    }
    public toSakanaDisplayName(id: string) {
      if (this.filterForSakana(id)) {
        return this.SAKANA_NAME_OVERRIDES[id];
      } else throw new Error("error in toSakanaDisplayName");
    }
  };
}
export class SakanaRoster extends MiniMaxRoster {
  public get chatFuguSakana() {
    return ["fugu-max", "fugu-ultra", "fugu", "fugu-cyber"] as const;
  }

  public get chatNamazuSakana() {
    return ["sakana-namazu"] as const;
  }

  public get chatSakana() {
    return [...this.chatFuguSakana, ...this.chatNamazuSakana] as const;
  }
  public SAKANA_NAME_OVERRIDES = {
    fugu: "Fugu",
    "fugu-cyber": "Fugu Cyber",
    "fugu-max": "Fugu Max",
    "fugu-ultra": "Fugu Ultra",
    "sakana-namazu": "Sakana Namazu"
  } as const;

  public filterForSakana(id: string) {
    return (
      id === "fugu" ||
      id === "fugu-cyber" ||
      id === "fugu-max" ||
      id === "fugu-ultra" ||
      id === "sakana-namazu"
    );
  }
  public toSakanaDisplayName(id: string) {
    if (this.filterForSakana(id)) {
      return this.SAKANA_NAME_OVERRIDES[id];
    } else throw new Error("error in toSakanaDisplayName");
  }
}
