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

    public get chatMistral() {
      return [
        ...this.chatLargeMistral,
        ...this.chatMediumMistral,
        ...this.chatSmallMistral
      ] as const;
    }

    public MISTRAL_NAME_OVERRIDES = {
      "mistral-large-4": "Mistral Large 4",
      "mistral-medium-3": "Mistral Medium 3",
      "mistral-medium-3.5": "Mistral Medium 3.5",
      "mistral-small-latest": "Mistral Small 4"
    } as const;

    public filterForMistral(id: string) {
      return (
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

  public get chatMistral() {
    return [
      ...this.chatLargeMistral,
      ...this.chatMediumMistral,
      ...this.chatSmallMistral
    ] as const;
  }

  public MISTRAL_NAME_OVERRIDES = {
    "mistral-large-4": "Mistral Large 4",
    "mistral-medium-3": "Mistral Medium 3",
    "mistral-medium-3.5": "Mistral Medium 3.5",
    "mistral-small-latest": "Mistral Small 4"
  } as const;

  public filterForMistral(id: string) {
    return (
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
}
