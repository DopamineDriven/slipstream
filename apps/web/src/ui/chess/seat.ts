import type {
  ChessEffortOrReasoning,
  ChessMatchStart,
  ChessSeat,
  ChessSeatCapabilities,
  CTR,
  Provider,
  Rm
} from "@slipstream/types";
import { imgCtx } from "@/lib/img-ctx";

// the providers with a chess lane: the same list as ChessMatchService.hasLane
export const chessLaneProviders = [
  "openai",
  "anthropic",
  "gemini",
  "sakana",
  "grok"
] as const satisfies readonly Provider[];

export type ChessLaneProvider = (typeof chessLaneProviders)[number];

// every value a seat's effort can hold; a model offers the ones its roster entry supports
export const chessEffortLevels = [
  "none",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
  "false",
  "true"
] as const satisfies readonly ChessEffortOrReasoning[];

export type ChessSeatReasoning = {
  readonly kind: "CONFIGURABLE" | "TOGGLE" | "NOT_SUPPORTED";
  readonly supports: readonly (string | boolean)[];
  readonly default: string | boolean | undefined;
};

/** a model's entry in its provider's reasoning table; undefined for a model the table does not list */
export function chessSeatReasoning(provider: ChessLaneProvider, model: string) {
  const byProvider = {
    openai: imgCtx.openAIReasoning,
    anthropic: imgCtx.anthropicReasoning,
    gemini: imgCtx.geminiReasoning,
    sakana: imgCtx.sakanaReasoning,
    grok: imgCtx.xaiReasoning
  } satisfies Record<ChessLaneProvider, Record<string, ChessSeatReasoning>>;
  const table: Record<string, ChessSeatReasoning | undefined> =
    byProvider[provider];
  return table[model];
}

/** the level a seat starts at: the provider's own default for the model. Undefined for a model with no setting */
export function chessDefaultEffort(provider: ChessLaneProvider, model: string) {
  const reasoning = chessSeatReasoning(provider, model);
  if (typeof reasoning === "undefined") return undefined;
  // a toggle's default is a boolean in the table and a string on the seat
  return chessEffortLevels.find(level => level === String(reasoning.default));
}

export type ChessTimeControl = NonNullable<ChessMatchStart["timeControl"]>;

export const chessTimeControls = [
  { value: "BULLET_1_0", label: "1 | 0" },
  { value: "BLITZ_3_0", label: "3 | 0" },
  { value: "BLITZ_5_0", label: "5 | 0" },
  { value: "RAPID_10_0", label: "10 | 0" },
  { value: "UNLIMITED", label: "Unlimited" }
] as const satisfies readonly { value: ChessTimeControl; label: string }[];

export type ChessSeatSide = Extract<keyof ChessMatchStart, "white" | "black">;

export type ChessSeatDraft = {
  // effortOrReasoning stays optional: a model with no reasoning setting has none
  [P in ChessLaneProvider]: Rm<ChessSeat<P>, "capabilities"> & {
    capabilities: CTR<
      ChessSeatCapabilities,
      "hint" | "hintDepth" | "hintMaxDepth"
    >;
  };
}[ChessLaneProvider];
