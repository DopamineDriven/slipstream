import type { Constructor } from "@/providers/types.ts";
import { MoonshotaiRoster } from "@/providers/moonshotai.ts";

export function anthropicMixin<TBase extends Constructor>(Base: TBase) {
  return class AnthropicRosterMixinClass extends Base {
    public get chatClaude5Anthropic() {
      return [
        "claude-opus-5-6",
        "claude-sonnet-5-6",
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
      "claude-opus-5-6": "Claude Opus 5.6",
      "claude-sonnet-5-6": "Claude Sonnet 5.6",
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

    public ANTHROPIC_NAME_OVERRIDES_HISTORIC = {
      ...this.ANTHROPIC_NAME_OVERRIDES,
      "claude-sonnet-4-5-20250929": "Claude Sonnet 4.5",
      "claude-opus-4-1-20250805": "Claude Opus 4.1",
      "claude-opus-4-20250514": "Claude Opus 4",
      "claude-sonnet-4-20250514": "Claude Sonnet 4",
      "claude-3-7-sonnet-20250219": "Claude Sonnet 3.7",
      "claude-3-5-sonnet-20241022": "Claude Sonnet 3.5",
      "claude-3-5-sonnet-20240620": "Claude Sonnet 3.5",
      "claude-3-5-haiku-20241022": "Claude Haiku 3.5",
      "claude-3-opus-20240229": "Claude Opus 3",
      "claude-3-sonnet-20240229": "Claude Sonnet 3",
      "claude-3-haiku-20240307": "Claude Haiku 3"
    } as const;

    public filterForAnthropic(id: string) {
      return (
        id === "claude-opus-5-6" ||
        id === "claude-sonnet-5-6" ||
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
    public filterForAnthropicHistoric(id: string) {
      return (
        this.filterForAnthropic(id) ||
        id === "claude-sonnet-4-5-20250929" ||
        id === "claude-opus-4-1-20250805" ||
        id === "claude-opus-4-20250514" ||
        id === "claude-sonnet-4-20250514" ||
        id === "claude-3-7-sonnet-20250219" ||
        id === "claude-3-5-sonnet-20241022" ||
        id === "claude-3-5-sonnet-20240620" ||
        id === "claude-3-5-haiku-20241022" ||
        id === "claude-3-opus-20240229" ||
        id === "claude-3-sonnet-20240229" ||
        id === "claude-3-haiku-20240307"
      );
    }

    public toAnthropicDisplayNameHistoric(id: string) {
      if (this.filterForAnthropicHistoric(id)) {
        return this.ANTHROPIC_NAME_OVERRIDES_HISTORIC[id];
      } else throw new Error("error in toAnthropicDisplayNameHistoric");
    }

    public toAnthropicDisplayName(id: string) {
      if (this.filterForAnthropic(id)) {
        return this.ANTHROPIC_NAME_OVERRIDES[id];
      } else throw new Error("error in toAnthropicDisplayName");
    }

    public reasoningKind = {
      CONFIGURABLE: "CONFIGURABLE",
      TOGGLE: "TOGGLE",
      NOT_SUPPORTED: "NOT_SUPPORTED"
    } as const;
    public filterForAnthropicEffort(s: string | undefined) {
      return (
        s === "low" ||
        s === "medium" ||
        s === "high" ||
        s === "xhigh" ||
        s === "max"
      );
    }
    public get anthropicReasoning() {
      const { CONFIGURABLE, TOGGLE } = this.reasoningKind;
      return {
        "claude-opus-5-6": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh", "max"],
          default: "medium"
        },
        "claude-sonnet-5-6": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh", "max"],
          default: "medium"
        },
        "claude-fable-5-2": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh", "max"],
          default: "high"
        },
        "claude-haiku-5-5": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh", "max"],
          default: "medium"
        },
        "claude-sonnet-5-5": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh", "max"],
          default: "high"
        },
        "claude-opus-5-5": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh", "max"],
          default: "medium"
        },
        "claude-fable-5-1": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh", "max"],
          default: "high"
        },
        "claude-opus-5": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh", "max"],
          default: "high"
        },
        "claude-sonnet-5": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh", "max"],
          default: "high"
        },
        "claude-fable-5": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh", "max"],
          default: "high"
        },
        "claude-opus-4-8": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh", "max"],
          default: "high"
        },
        "claude-opus-4-7": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "xhigh", "max"],
          default: "high"
        },
        "claude-opus-4-6": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "max"],
          default: "high"
        },
        "claude-sonnet-4-6": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high", "max"],
          default: "high"
        },
        "claude-opus-4-5-20251101": {
          kind: CONFIGURABLE,
          supports: ["low", "medium", "high"],
          default: "high"
        },
        // thinking on or off; no effort levels
        "claude-haiku-4-5-20251001": {
          kind: TOGGLE,
          supports: [false, true],
          default: false
        }
      } as const;
    }
  };
}

export class AnthropicRoster extends MoonshotaiRoster {
  public get chatClaude5Anthropic() {
    return [
      "claude-opus-5-6",
      "claude-sonnet-5-6",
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
    "claude-opus-5-6": "Claude Opus 5.6",
    "claude-sonnet-5-6": "Claude Sonnet 5.6",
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
  public ANTHROPIC_NAME_OVERRIDES_HISTORIC = {
    ...this.ANTHROPIC_NAME_OVERRIDES,
    "claude-sonnet-4-5-20250929": "Claude Sonnet 4.5",
    "claude-opus-4-1-20250805": "Claude Opus 4.1",
    "claude-opus-4-20250514": "Claude Opus 4",
    "claude-sonnet-4-20250514": "Claude Sonnet 4",
    "claude-3-7-sonnet-20250219": "Claude Sonnet 3.7",
    "claude-3-5-sonnet-20241022": "Claude Sonnet 3.5",
    "claude-3-5-sonnet-20240620": "Claude Sonnet 3.5",
    "claude-3-5-haiku-20241022": "Claude Haiku 3.5",
    "claude-3-opus-20240229": "Claude Opus 3",
    "claude-3-sonnet-20240229": "Claude Sonnet 3",
    "claude-3-haiku-20240307": "Claude Haiku 3"
  } as const;
  public filterForAnthropic(id: string) {
    return (
      id === "claude-opus-5-6" ||
      id === "claude-sonnet-5-6" ||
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
  public filterForAnthropicHistoric(id: string) {
    return (
      this.filterForAnthropic(id) ||
      id === "claude-sonnet-4-5-20250929" ||
      id === "claude-opus-4-1-20250805" ||
      id === "claude-opus-4-20250514" ||
      id === "claude-sonnet-4-20250514" ||
      id === "claude-3-7-sonnet-20250219" ||
      id === "claude-3-5-sonnet-20241022" ||
      id === "claude-3-5-sonnet-20240620" ||
      id === "claude-3-5-haiku-20241022" ||
      id === "claude-3-opus-20240229" ||
      id === "claude-3-sonnet-20240229" ||
      id === "claude-3-haiku-20240307"
    );
  }

  public toAnthropicDisplayNameHistoric(id: string) {
    if (this.filterForAnthropicHistoric(id)) {
      return this.ANTHROPIC_NAME_OVERRIDES_HISTORIC[id];
    } else throw new Error("error in toAnthropicDisplayNameHistoric");
  }
  public toAnthropicDisplayName(id: string) {
    if (this.filterForAnthropic(id)) {
      return this.ANTHROPIC_NAME_OVERRIDES[id];
    } else throw new Error("error in toAnthropicDisplayName");
  }
  public reasoningKind = {
    CONFIGURABLE: "CONFIGURABLE",
    TOGGLE: "TOGGLE",
    NOT_SUPPORTED: "NOT_SUPPORTED"
  } as const;
  public filterForAnthropicEffort(s: string | undefined) {
    return (
      s === "low" ||
      s === "medium" ||
      s === "high" ||
      s === "xhigh" ||
      s === "max"
    );
  }
  public get anthropicReasoning() {
    const { CONFIGURABLE, TOGGLE } = this.reasoningKind;
    return {
      "claude-opus-5-6": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "medium"
      },
      "claude-sonnet-5-6": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "medium"
      },
      "claude-fable-5-2": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "high"
      },
      "claude-haiku-5-5": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "medium"
      },
      "claude-sonnet-5-5": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "high"
      },
      "claude-opus-5-5": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "medium"
      },
      "claude-fable-5-1": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "high"
      },
      "claude-opus-5": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "high"
      },
      "claude-sonnet-5": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "high"
      },
      "claude-fable-5": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "high"
      },
      "claude-opus-4-8": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "high"
      },
      "claude-opus-4-7": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "xhigh", "max"],
        default: "high"
      },
      "claude-opus-4-6": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "max"],
        default: "high"
      },
      "claude-sonnet-4-6": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high", "max"],
        default: "high"
      },
      "claude-opus-4-5-20251101": {
        kind: CONFIGURABLE,
        supports: ["low", "medium", "high"],
        default: "high"
      },
      // thinking on or off; no effort levels
      "claude-haiku-4-5-20251001": {
        kind: TOGGLE,
        supports: [false, true],
        default: false
      }
    } as const;
  }
}
