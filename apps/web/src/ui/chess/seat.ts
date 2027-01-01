import type {
  ChessEffortOrReasoning,
  ChessMatchStart,
  ChessSeat,
  ChessSeatCapabilities,
  CTR,
  Provider,
  Rm
} from "@slipstream/types";

// the providers with a chess lane: the same list as ChessMatchService.hasLane
export const chessLaneProviders = [
  "openai",
  "anthropic",
  "gemini"
] as const satisfies readonly Provider[];

export type ChessLaneProvider = (typeof chessLaneProviders)[number];

export const chessEfforts = [
  "high",
  "xhigh",
  "max"
] as const satisfies readonly ChessEffortOrReasoning[];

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
  [P in ChessLaneProvider]: Rm<
    CTR<ChessSeat<P>, "effortOrReasoning">,
    "capabilities"
  > & {
    capabilities: CTR<
      ChessSeatCapabilities,
      "hint" | "hintDepth" | "hintMaxDepth"
    >;
  };
}[ChessLaneProvider];
