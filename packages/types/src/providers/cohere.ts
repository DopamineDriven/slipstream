import type { Constructor } from "./types.ts";

export function cohereMixin<TBase extends Constructor>(Base: TBase) {
  return class CohereRosterMixinClass extends Base {
    public get chatCommandACohere() {
      return [
        "command-a-plus-05-2026",
        "command-a-reasoning-08-2025",
        "command-a-03-2025"
      ] as const;
    }

    public get chatCohere() {
      return [...this.chatCommandACohere] as const;
    }

    public COHERE_NAME_OVERRIDES = {
      "command-a-plus-05-2026": "Command A Plus",
      "command-a-reasoning-08-2025": "Command A Reasoning",
      "command-a-03-2025": "Command A"
    } as const;

    public filterForCohere(id: string) {
      return (
        id === "command-a-plus-05-2026" ||
        id === "command-a-reasoning-08-2025" ||
        id === "command-a-03-2025"
      );
    }

    public toCohereDisplayName(id: string) {
      if (this.filterForCohere(id)) {
        return this.COHERE_NAME_OVERRIDES[id];
      } else throw new Error("error in toCohereDisplayName");
    }
  };
}

export class CohereRoster {
  public get chatCommandACohere() {
    return [
      "command-a-plus-05-2026",
      "command-a-reasoning-08-2025",
      "command-a-03-2025"
    ] as const;
  }

  public get chatCohere() {
    return [...this.chatCommandACohere] as const;
  }

  public COHERE_NAME_OVERRIDES = {
    "command-a-plus-05-2026": "Command A Plus",
    "command-a-reasoning-08-2025": "Command A Reasoning",
    "command-a-03-2025": "Command A"
  } as const;

  public filterForCohere(id: string) {
    return (
      id === "command-a-plus-05-2026" ||
      id === "command-a-reasoning-08-2025" ||
      id === "command-a-03-2025"
    );
  }

  public toCohereDisplayName(id: string) {
    if (this.filterForCohere(id)) {
      return this.COHERE_NAME_OVERRIDES[id];
    } else throw new Error("error in toCohereDisplayName");
  }
}
