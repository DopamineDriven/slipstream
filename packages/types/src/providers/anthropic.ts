import type { Constructor } from "@/providers/types.ts";
import { MoonshotaiRoster } from "@/providers/moonshotai.ts";

export function anthropicMixin<TBase extends Constructor>(Base: TBase) {
  return class AnthropicRosterMixinClass extends Base {
    public get chatClaude5Anthropic() {
      return [
        "claude-fable-5-2",
        "claude-haiku-5-5",
        "claude-sonnet-5-5",
        "claude-opus-5-5",
        "claude-fable-5-1",
        "claude-opus-5",
        "claude-sonnet-5",
        "claude-fable-5"
      ] as const;
    }

    public get chatClaude4Anthropic() {
      return [
        "claude-opus-4-8",
        "claude-opus-4-7",
        "claude-opus-4-6",
        "claude-sonnet-4-6",
        "claude-opus-4-5-20251101",
        "claude-haiku-4-5-20251001"
      ] as const;
    }

    public get chatAnthropic() {
      return [
        ...this.chatClaude5Anthropic,
        ...this.chatClaude4Anthropic
      ] as const;
    }

    public ANTHROPIC_NAME_OVERRIDES = {
      "claude-fable-5-2": "Claude Fable 5.2",
      "claude-haiku-5-5": "Claude Haiku 5.5",
      "claude-sonnet-5-5": "Claude Sonnet 5.5",
      "claude-opus-5-5": "Claude Opus 5.5",
      "claude-fable-5-1": "Claude Fable 5.1",
      "claude-opus-5": "Claude Opus 5",
      "claude-sonnet-5": "Claude Sonnet 5",
      "claude-fable-5": "Claude Fable 5",
      "claude-opus-4-8": "Claude Opus 4.8",
      "claude-opus-4-7": "Claude Opus 4.7",
      "claude-opus-4-6": "Claude Opus 4.6",
      "claude-sonnet-4-6": "Claude Sonnet 4.6",
      "claude-opus-4-5-20251101": "Claude Opus 4.5",
      "claude-haiku-4-5-20251001": "Claude Haiku 4.5"
    } as const;

    public filterForAnthropic(id: string) {
      return (
        id === "claude-fable-5-2" ||
        id === "claude-haiku-5-5" ||
        id === "claude-sonnet-5-5" ||
        id === "claude-opus-5-5" ||
        id === "claude-fable-5-1" ||
        id === "claude-opus-5" ||
        id === "claude-sonnet-5" ||
        id === "claude-fable-5" ||
        id === "claude-opus-4-8" ||
        id === "claude-opus-4-7" ||
        id === "claude-opus-4-6" ||
        id === "claude-sonnet-4-6" ||
        id === "claude-opus-4-5-20251101" ||
        id === "claude-haiku-4-5-20251001"
      );
    }

    public toAnthropicDisplayName(id: string) {
      if (this.filterForAnthropic(id)) {
        return this.ANTHROPIC_NAME_OVERRIDES[id];
      } else throw new Error("error in toAnthropicDisplayName");
    }
  };
}
export class AnthropicRoster extends MoonshotaiRoster {
  public get chatClaude5Anthropic() {
    return [
      "claude-fable-5-2",
      "claude-haiku-5-5",
      "claude-sonnet-5-5",
      "claude-opus-5-5",
      "claude-fable-5-1",
      "claude-opus-5",
      "claude-sonnet-5",
      "claude-fable-5"
    ] as const;
  }

  public get chatClaude4Anthropic() {
    return [
      "claude-opus-4-8",
      "claude-opus-4-7",
      "claude-opus-4-6",
      "claude-sonnet-4-6",
      "claude-opus-4-5-20251101",
      "claude-haiku-4-5-20251001"
    ] as const;
  }

  public get chatAnthropic() {
    return [
      ...this.chatClaude5Anthropic,
      ...this.chatClaude4Anthropic
    ] as const;
  }

  public ANTHROPIC_NAME_OVERRIDES = {
    "claude-fable-5-2": "Claude Fable 5.2",
    "claude-haiku-5-5": "Claude Haiku 5.5",
    "claude-sonnet-5-5": "Claude Sonnet 5.5",
    "claude-opus-5-5": "Claude Opus 5.5",
    "claude-fable-5-1": "Claude Fable 5.1",
    "claude-opus-5": "Claude Opus 5",
    "claude-sonnet-5": "Claude Sonnet 5",
    "claude-fable-5": "Claude Fable 5",
    "claude-opus-4-8": "Claude Opus 4.8",
    "claude-opus-4-7": "Claude Opus 4.7",
    "claude-opus-4-6": "Claude Opus 4.6",
    "claude-sonnet-4-6": "Claude Sonnet 4.6",
    "claude-opus-4-5-20251101": "Claude Opus 4.5",
    "claude-haiku-4-5-20251001": "Claude Haiku 4.5"
  } as const;

  public filterForAnthropic(id: string) {
    return (
      id === "claude-fable-5-2" ||
      id === "claude-haiku-5-5" ||
      id === "claude-sonnet-5-5" ||
      id === "claude-opus-5-5" ||
      id === "claude-fable-5-1" ||
      id === "claude-opus-5" ||
      id === "claude-sonnet-5" ||
      id === "claude-fable-5" ||
      id === "claude-opus-4-8" ||
      id === "claude-opus-4-7" ||
      id === "claude-opus-4-6" ||
      id === "claude-sonnet-4-6" ||
      id === "claude-opus-4-5-20251101" ||
      id === "claude-haiku-4-5-20251001"
    );
  }

  public toAnthropicDisplayName(id: string) {
    if (this.filterForAnthropic(id)) {
      return this.ANTHROPIC_NAME_OVERRIDES[id];
    } else throw new Error("error in toAnthropicDisplayName");
  }
}
