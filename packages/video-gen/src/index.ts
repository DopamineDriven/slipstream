export { VideoGenValidation } from "@/provider-validation/index.ts";
export type {
  AllNonVideoGenModels,
  AllVideoGenModels,
  GeminiResolutionRange,
  GrokResolutionRange,
  MetaResolutionRange,
  ModelToAspectRatio,
  ModelToAspectRatioOutput,
  ModelToDuration,
  ModelToDurationOutput,
  ModelToResolution,
  ModelToResolutionOutput,
  OutputAspectRatioRT,
  OutputAspectRatioFloatRT,
  OutputResolutionRT,
  VideoGenCountsProps,
  VideoGenProviders
} from "@/provider-validation/index.ts";

declare global {
  interface JSON {
    parse<T = unknown>(
      text: string,
      reviver?: (this: any, key: string, value: any) => any
    ): T;
  }
  interface Body {
    json<T = unknown>(): Promise<T>;
  }
}
