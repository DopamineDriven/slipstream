import type { MetaImgGenModels, MetaModelIdUnion } from "@/models.ts";
import type {
  DX,
  EitherOrientation,
  Pixels,
  ReducedRatio,
  Repeater
} from "@/utils.ts";

export type MuseImage2Size = EitherOrientation<
  | "1024x1024"
  | "1536x1536"
  | "2048x2048"
  | "1024x2048"
  | "1280x2560"
  | "512x1536"
  | "768x2304"
  | "1024x3072"
  | "512x2048"
  | "768x3072"
  | "1024x4096"
  | "1024x1536"
  | "1536x2304"
  | "1152x1536"
  | "1536x2048"
  | "1024x1280"
  | "1536x1920"
  | "1152x2048"
  | "1440x2560"
  | "960x1536"
  | "1280x2048"
  | "1600x2560"
  | "864x2016"
  | "1152x2688"
>;

export type RatioLabels = {
  "5:8": "10:16";
  "8:5": "16:10";
  "3:7": "9:21";
  "7:3": "21:9";
};

export type MuseImage2AspectRatio<S extends MuseImage2Size> =
  S extends `${infer W}x${infer H}`
    ? ReducedRatio<Pixels<W>, Pixels<H>> extends infer R extends string
      ? R extends keyof RatioLabels
        ? RatioLabels[R]
        : R
      : never
    : never;

// Sizes that map to the same key form one union, so Extract can select an entire ratio.
export type SizesByRatio = {
  [S in MuseImage2Size as MuseImage2AspectRatio<S>]: S;
};

export type MuseImage2SizesUnion = {
  [A in keyof SizesByRatio]: { ar: A; sizes: SizesByRatio[A] };
}[keyof SizesByRatio];

export type ToolEnablementProps = {
  /**
   * default: false
   */
  enable_image_search?: boolean;
  /**
   * default: false
   */
  enable_web_search?: boolean;
  /**
   * default: false
   */
  enable_shell?: boolean;
};
export type MetaImgSize = MuseImage2SizesUnion["sizes"] | "auto";
export type MetaImgSizeMap = {
  [P in keyof MetaModelImgARWorkup]?: MetaModelImgARWorkup[P];
};
export type MetaModelImgARWorkup = DX<
  Record<MetaImgGenModels, MetaImgSize> &
    Record<Exclude<MetaModelIdUnion, MetaImgGenModels>, undefined>
>;
export type MetaImgGenOpts = {
  model: MetaImgGenModels;
  /**
   * Number of edited images to generate. Range: 1-10. Defaults to 1. (minimum: 1, maximum: 10, default: 1)
   */
  n?: number;

  prompt: string;
  image?: Repeater<{ image_url: string }, 1, 10, false>;
  /**
   * Requested image shape as width x height (e.g., '1024x1024'). The value is converted into an aspect ratio only; the image is produced at the generator's own fixed output resolution, so the returned pixel dimensions stay constant regardless of the numbers supplied — only the aspect ratio changes.
   */
  size?: MetaImgSizeMap["muse-image-1.0" | "muse-image-2.0"];
  /**
   * Format for returned images. One of: url, b64_json. Defaults to b64_json. (default: b64_json)
   */
  response_format?: "url" | "b64_json";
  /**
   *
   * How much reasoning the image generator applies before producing the image. One of low or high. low returns after a single generation pass (no self-refinement); high (the default) lets the generator iteratively refine. (default: high)
   */
  reasoning_strength?: "low" | "high";
  /**
   * Requested file type for the generated images. One of png, jpeg, or webp. Defaults to webp when omitted; any other value is rejected.
   */
  output_format?: "png" | "webp" | "jpeg";
  /**
   *
   * Moderation level for the safety pipeline. One of auto, low, or none. Supported only on models that accept this parameter; other models reject it with a 400. An unrecognized value is rejected with a 400. none additionally requires per-application access.
   */
  moderation?: "auto" | "low" | "none";

  /**
   * Number of partial images to generate during streaming. Range: 0-3. Accepted but ignored. (minimum: 0, maximum: 3, default: 0)
   */
  partial_images?: number;
  /**
   * default: false
   */
  stream?: boolean;
  /**
   * A stable end-user identifier that helps detect and mitigate abuse. Use it on the images endpoints; on the Responses and Chat Completions endpoints, use safety_identifier instead.
   */
  user?: string;
  /**
   * Per-tool controls for the image generator's planner. Omit to keep the default (all tools available).
   */
  tool_enablement?: ToolEnablementProps;
};
