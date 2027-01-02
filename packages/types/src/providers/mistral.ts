import type { Constructor } from "@/providers/types.ts";
import { VercelRoster } from "@/providers/vercel.ts";

export function mistralMixin<TBase extends Constructor>(Base: TBase) {
  return class MistralRosterMixinClass extends Base {
    public get chatSmallMistral() {
      return ["mistral-small-latest"] as const;
    }

    public get chatMediumMistral() {
      return ["mistral-medium-3", "mistral-medium-3.5"] as const;
    }

    public get chatLargeMistral() {
      return ["mistral-large-4"] as const;
    }

    public get chatGen5Mistral() {
      return ["mistral-5-flash", "mistral-5-nano"] as const;
    }

    public get chatMistral() {
      return [
        ...this.chatGen5Mistral,
        ...this.chatLargeMistral,
        ...this.chatMediumMistral,
        ...this.chatSmallMistral
      ] as const;
    }

    public MISTRAL_NAME_OVERRIDES = {
      "mistral-5-flash": "Mistral 5 Flash",
      "mistral-5-nano": "Mistral 5 Nano",
      "mistral-large-4": "Mistral Large 4",
      "mistral-medium-3": "Mistral Medium 3",
      "mistral-medium-3.5": "Mistral Medium 3.5",
      "mistral-small-latest": "Mistral Small 4"
    } as const;

    public filterForMistral(id: string) {
      return (
        id === "mistral-5-flash" ||
        id === "mistral-5-nano" ||
        id === "mistral-large-4" ||
        id === "mistral-medium-3.5" ||
        id === "mistral-medium-3" ||
        id === "mistral-small-latest"
      );
    }

    public toMistralDisplayName(id: string) {
      if (this.filterForMistral(id)) {
        return this.MISTRAL_NAME_OVERRIDES[id];
      } else throw new Error("error in toMistralDisplayName");
    }

    public reasoningKind = {
      CONFIGURABLE: "CONFIGURABLE",
      TOGGLE: "TOGGLE",
      NOT_SUPPORTED: "NOT_SUPPORTED"
    } as const;

    public get mistralReasoning() {
      const { CONFIGURABLE } = this.reasoningKind;
      return {
        "mistral-5-flash": {
          kind: CONFIGURABLE,
          supports: ["low", "high", "max"],
          default: "high"
        },
        "mistral-5-nano": {
          kind: CONFIGURABLE,
          supports: ["low", "high", "max"],
          default: "high"
        },
        "mistral-large-4": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "max"],
          default: "medium"
        },
        "mistral-medium-3.5": {
          kind: CONFIGURABLE,
          supports: ["none", "high"],
          default: "high"
        },
        "mistral-medium-3": {
          kind: CONFIGURABLE,
          supports: ["none", "high"],
          default: "high"
        },
        "mistral-small-latest": {
          kind: CONFIGURABLE,
          supports: ["none", "high"],
          default: "high"
        }
      } as const;
    }
  };
}

export class MistralRoster extends VercelRoster {
  public get chatSmallMistral() {
    return ["mistral-small-latest"] as const;
  }

  public get chatMediumMistral() {
    return ["mistral-medium-3", "mistral-medium-3.5"] as const;
  }

  public get chatLargeMistral() {
    return ["mistral-large-4"] as const;
  }
  public get chatGen5Mistral() {
    return ["mistral-5-flash", "mistral-5-nano"] as const;
  }

  public get chatMistral() {
    return [
      ...this.chatGen5Mistral,
      ...this.chatLargeMistral,
      ...this.chatMediumMistral,
      ...this.chatSmallMistral
    ] as const;
  }

  public MISTRAL_NAME_OVERRIDES = {
    "mistral-5-flash": "Mistral 5 Flash",
    "mistral-5-nano": "Mistral 5 Nano",
    "mistral-large-4": "Mistral Large 4",
    "mistral-medium-3": "Mistral Medium 3",
    "mistral-medium-3.5": "Mistral Medium 3.5",
    "mistral-small-latest": "Mistral Small 4"
  } as const;

  public filterForMistral(id: string) {
    return (
      id === "mistral-5-flash" ||
      id === "mistral-5-nano" ||
      id === "mistral-large-4" ||
      id === "mistral-medium-3.5" ||
      id === "mistral-medium-3" ||
      id === "mistral-small-latest"
    );
  }

  public reasoningKind = {
    CONFIGURABLE: "CONFIGURABLE",
    TOGGLE: "TOGGLE",
    NOT_SUPPORTED: "NOT_SUPPORTED"
  } as const;

  public get mistralReasoning() {
    const { CONFIGURABLE } = this.reasoningKind;
    return {
      "mistral-5-flash": {
        kind: CONFIGURABLE,
        supports: ["low", "high", "max"],
        default: "high"
      },
      "mistral-5-nano": {
        kind: CONFIGURABLE,
        supports: ["low", "high", "max"],
        default: "high"
      },
      "mistral-large-4": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "max"],
        default: "medium"
      },
      "mistral-medium-3.5": {
        kind: CONFIGURABLE,
        supports: ["none", "high"],
        default: "high"
      },
      "mistral-medium-3": {
        kind: CONFIGURABLE,
        supports: ["none", "high"],
        default: "high"
      },
      "mistral-small-latest": {
        kind: CONFIGURABLE,
        supports: ["none", "high"],
        default: "high"
      }
    } as const;
  }
  public toMistralDisplayName(id: string) {
    if (this.filterForMistral(id)) {
      return this.MISTRAL_NAME_OVERRIDES[id];
    } else throw new Error("error in toMistralDisplayName");
  }
}
