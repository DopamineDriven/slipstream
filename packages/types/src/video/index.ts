import type {
  GeminiVideoGenModels,
  GrokVideoGenModels,
  MetaVideoGenModels
} from "@/models.ts";
import type { Repeater, UTR, XOR } from "@/utils.ts";

export namespace VideoGen {
  export namespace Grok {
    export type GenerationsUrl = "https://api.x.ai/v1/videos/generations";
    export type EditsUrl = "https://api.x.ai/v1/videos/edits";
    export type ExtensionsUrl = "https://api.x.ai/v1/videos/extensions";
    export type GetResultsUrl<RequestId extends string = string> =
      `https://api.x.ai/v1/videos/${RequestId}`;

    export namespace Params {
      /**
       * default: eve
       */
      export type Voice =
        | "altair"
        | "ara"
        | "atlas"
        | "aurora"
        | "carina"
        | "castor"
        | "celeste"
        | "cosmo"
        | "eve"
        | "helios"
        | "helix"
        | "iris"
        | "kepler"
        | "leo"
        | "liora"
        | "lumen"
        | "luna"
        | "lux"
        | "nakash"
        | "orion"
        | "perseus"
        | "rex"
        | "sal"
        | "sirius"
        | "una"
        | "ursa"
        | "zagan"
        | "zenith"
        | "zigel";
      /**
       * default: model-decided
       */
      export type AspectRatio =
        | "1:1"
        | "16:9"
        | "9:16"
        | "4:3"
        | "3:4"
        | "3:2"
        | "2:3"
        | "21:9"
        | "5:2";
      /**
       * default: "480p"
       */
      export type Resolution<
        M extends Model = "grok-imagine-video-1.5",
        Ref extends boolean = false
      > = M extends "grok-imagine-video-1.5-lite"
        ? Ref extends true
          ? never
          : "480p" | "720p" | "1080p"
        : M extends "grok-imagine-video-1.5"
          ? Ref extends true
            ? "480p" | "720p"
            : "480p" | "720p" | "1080p"
          : "480p" | "720p";

      /**
       * default: 8; max: 15; min: 1
       * if reference generation true:
       *
       * - grok-imagine-video's duration has a max of 10
       * - grok-imagine-video-1.5-lite is disallowed (unsupported)
       * - grok-imagine-video-1.5's duration remains unchanged at 15
       */
      export type GenerateDuration<
        M extends Model = "grok-imagine-video-1.5",
        Ref extends boolean = false
      > = M extends "grok-imagine-video"
        ? Ref extends true
          ? 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
          : 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15
        : M extends "grok-imagine-video-1.5-lite"
          ? Ref extends true
            ? never
            : 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15
          : 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15;

      export type Model = GrokVideoGenModels;

      /**
       * Acts as the referenced "first_frame"
       *
       * Image input for generation and editing requests. Accepts a public URL, a base64-encoded data URL. or a file_id from the xAI Files API
       *
       *  JPEG, PNG, or WebP only
       */
      export type ImageInput = XOR<{ url: string }, { file_id: string }>;
      /**
       * acts as the referenced last_frame
       */
      export type LastFrame<M extends Model = "grok-imagine-video-1.5"> =
        M extends "grok-imagine-video-1.5" ? ImageInput : never;
      /**
       * singleton for keyframes
       */
      export interface Keyframe {
        image: ImageInput;
        timestamp_s: number;
      }
      /**
       * Optional mid-video keyframe anchors, strictly between the endpoint pins (`image` as the first frame, `last_frame` as the last).
       * Each entry pins an image to appear literally at its timestamp. Only supported by select video models.
       *
       * Max: 4 entries
       *
       * `url`: Public URL or base64-encoded data URL of the image (JPEG, PNG, or WebP).
       *
       * `file_id`: File ID from the xAI Files API. Mutually exclusive with url. The file must be an image (JPEG, PNG, or WebP) and fully uploaded.
       *
       * `timestamp_s`: Anchor time in seconds, strictly inside the clip (0 < t < duration).
       */
      export type Keyframes<M extends Model = "grok-imagine-video-1.5"> =
        M extends "grok-imagine-video-1.5" ? Repeater<Keyframe, 1, 4> : never;
      /**
       * Output destination for generated video.
       */
      export type Output = {
        /**
         * Signed URL to upload the generated video via HTTP PUT.
         */
        upload_url: string;
      };
      /**
       * singleton for reference_audios
       */
      export type ReferenceAudio = XOR<{ url: string }, { voice_id: Voice }>;
      /**
       * Optional reference audio clips (voice identity) for reference-to-video generation. Each entry supplies a clip via `url` or a selects a voice via `voice_id`.
       *
       * caller-supplied clips must be at most 15 seconds long
       *
       * max: 3 entries
       */
      export type ReferenceAudios<M extends Model = "grok-imagine-video-1.5"> =
        M extends "grok-imagine-video-1.5"
          ? Repeater<ReferenceAudio, 1, 3>
          : never;
      /**
       * singleton for reference_images
       */
      export type ReferenceImage = XOR<{ url: string }, { file_id: string }>;
      /**
       * Optional reference images for reference-to-video (R2V) generation. When provided generates video using these images as style/content references.
       *
       * "grok-imagine-video-1.5": up to 14 total
       *
       * "grok-imagine-video": up to 7 total
       *
       * "grok-imagine-video-1.5-lite": not supported
       */
      export type ReferenceImages<M extends Model = "grok-imagine-video-1.5"> =
        M extends "grok-imagine-video-1.5"
          ? Repeater<ReferenceImage, 1, 14>
          : M extends "grok-imagine-video"
            ? Repeater<ReferenceImage, 1, 7>
            : never;
      /**
       * Configuration for storing generation output in the Files API. When provided in a generation request, the output is stored as a permanent file and a `file_output` reference is included in the response.
       */
      export type StorageOptions = {
        /**
         * Seconds from now until the file auto-expires. Maximum 2592000 (30 days). If omitted, the file does not expire.
         */
        expires_after: number | null;
        /**
         * Filename for the stored file.
         */
        filename: string;
        /**
         * Accepts either `true` (create public URL with defaults) or a configuration object with explicit options.
         *
         * **Variant order matters for `#[serde(untagged)]`:** `Flag` must come before `Options` so that JSON `true`/`false` match `Flag` rather than falling through to the object variant.
         *
         * Serialization note: Proto->REST readback always constructs `Options(...)`, never `Flag`, so responses always emit the object form. `Flag` only appears on the deserialization (request) path.
         *
         * `true`: create public URL with default options (no independent expiry)
         *
         * `false`:  no public URL (equivalent to omitting the field).
         *
         * `expires_after` (object): Seconds from now until the public URL expires. Must be between 3600 (1 hour) and 2592000 (30 days). If omitted and the file has a TTL (`expires_after` on the file),
         *  the public URL inherits the file's expiry. If omitted and the file has no TTL, the public URL remains valid indefinitely until the file is deleted or the URL is explicitly revoked via `POST /v1/files/{file_id}/public-url/revoke`.
         */
        public_url: boolean | { expires_after: number | null };
      };
      /**
       * Video input for editing and extension requests. Accepts a public URL, a base64-encoded data URL, or a file_id from the xAI Files API.
       *
       * `file_id`: File ID from the xAI Files API. Mutually exclusive with `url`. The file must be a video (e.g., MP4) and fully uploaded.
       *
       * `url`: URL of the video (public URL or base64-encoded data URL). The video must have the `.mp4` file extension and be encoded with `.mp4` supported codecs such as H.265, H.264, AV1, etc. Required when `file_id` is not set.
       */
      export type Video = XOR<{ file_id: string }, { url: string }>;
      /**
       * Input: `.mp4` with a supported codec such as H.264, H.265, or AV1 up to **8.7 seconds** in length
       *
       * Output: Same duration, aspect ratio, and resolution as the source input, capped at **720p**
       *
       * Note: `duration`, `aspect_ratio`, `resolution` (as params) **not supported**
       */
      export type DurationEditMax = 8.7;
      /**
       * Duration of the extension segment to generate in seconds (2-10). Defaults to 6 seconds if not specified.
       *
       * default: 6; max: 10; min: 2;
       */
      export type DurationExtension = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
    }
    export namespace Input {
      export type ImageContentMimeType =
        "image/jpeg" | "image/png" | "image/webp";

      export type VideoContentMimeType = "video/mp4";
    }

    export interface GenerationBaseInputs<
      M extends Params.Model = "grok-imagine-video-1.5"
    > {
      model: M;
      prompt: string;
      user?: string;
      aspect_ratio?: Params.AspectRatio;
      output?: Params.Output;
      storage_options?: Params.StorageOptions;
      /**
       * defaults to true
       */
      generate_audio?: boolean;
    }
    export interface NonReferenceParams<
      M extends Params.Model = "grok-imagine-video"
    > extends GenerationBaseInputs<M> {
      kind: `${M}:non-reference`;
      image?: Params.ImageInput;
      resolution?: Params.Resolution<M, false>;
      duration?: Params.GenerateDuration<M, false>;
    }

    export interface GrokImagineVideoR2V extends GenerationBaseInputs<"grok-imagine-video"> {
      kind: "grok-imagine-video:reference";
      resolution?: Params.Resolution<"grok-imagine-video", true>;
      duration?: Params.GenerateDuration<"grok-imagine-video", true>;
      reference_images?: Params.ReferenceImages<"grok-imagine-video">;
    }

    export interface GrokImagineVideoOneDotFiveR2V extends GenerationBaseInputs<"grok-imagine-video-1.5"> {
      kind: "grok-imagine-video-1.5:reference";
      image?: Params.ImageInput;
      resolution?: Params.Resolution<"grok-imagine-video-1.5", true>;
      duration?: Params.GenerateDuration<"grok-imagine-video-1.5", true>;
      last_frame?: Params.LastFrame<"grok-imagine-video-1.5">;
      keyframes?: Params.Keyframes<"grok-imagine-video-1.5">;
      reference_audios?: Params.ReferenceAudios<"grok-imagine-video-1.5">;
      reference_images?: Params.ReferenceImages<"grok-imagine-video-1.5">;
    }

    /**
     * grok-imagine-video only. Source video to edit up to 8.7 s
     */
    export interface EditParams<M extends Params.Model = "grok-imagine-video"> {
      kind: `${M}:edit`;
      /**
       * Prompt for video editing.
       */
      prompt: string;
      video: Params.Video;
      model: Exclude<
        M,
        "grok-imagine-video-1.5" | "grok-imagine-video-1.5-lite"
      >;
      /**
       * A unique identifier representing the end-user.
       */
      user?: string;
      output?: Params.Output;
      storage_options?: Params.StorageOptions;
    }
    /**
     * grok-imagine-video only. Adds 2–10 s to source video.
     */
    export interface ExtensionParams<
      M extends Params.Model = "grok-imagine-video"
    > {
      kind: `${M}:extension`;
      /**
       * Prompt describing what should happen next in the video.
       */
      prompt: string;
      video: Params.Video;
      model: Exclude<
        M,
        "grok-imagine-video-1.5" | "grok-imagine-video-1.5-lite"
      >;
      duration?: Params.DurationExtension;
      output?: Params.Output;
      storage_options?: Params.StorageOptions;
    }
    export type ParamsUnion =
      | GrokImagineVideoOneDotFiveR2V
      | GrokImagineVideoR2V
      | NonReferenceParams<"grok-imagine-video">
      | NonReferenceParams<"grok-imagine-video-1.5">
      | NonReferenceParams<"grok-imagine-video-1.5-lite">
      | EditParams<"grok-imagine-video">
      | ExtensionParams<"grok-imagine-video">;

    export type ParamsObject = UTR<ParamsUnion, "kind", true>;

    export type ParamsObjectKeys = keyof ParamsObject;

    export namespace Responses {
      export interface EditOutput {
        request_id: string;
      }
      export interface ExtensionOutput {
        request_id: string;
      }
      export interface GenerationOutput {
        request_id: string;
      }

      export type ErrorCode =
        | "invalid_argument"
        | "permission_denied"
        | "failed_precondition"
        | "service_unavailable"
        | "internal_error";
      export type Status = "pending" | "done" | "failed" | "expired";
      export type FileOutput = {
        /**
         * Unix timestamp (seconds) when the stored file expires and will be automatically deleted. Only present when the file has an expiration.
         */
        expires_at?: number;
        /**
         * Files API file_id of the stored file.
         */
        file_id: string;
        /**
         * Public URL for the stored file. Only present when the request included `storage_options.public_url` and creation succeeded
         */
        public_url?: string;
        /**
         * Human-readable error when `storage_options.public_url` was set but public URL creation failed. The file was stored successfully.
         */
        public_url_error?: string;
        /**
         * Unix timestamp (seconds) when the public URL expires. Present when the public URL has an expiry, either from an explicit `expires_after` in the request or inherited from teh file's TTL.
         */
        public_url_expires_at?: number;
      };
      export interface InputTokensDetails {
        /**
         * text tokens served from cache from previous requests (a subset of `text_tokens`)
         */
        cached_tokens: number;
        /**
         * Input image tokens, as reported by the image engine.
         */
        image_tokens: number;
        /**
         * Prompt text tokens consumed by the prompt-rewriting (upsampler) LLM, including any served from cache.
         */
        text_tokens: number;
      }

      export interface OutputTokensDetails {
        /**
         * Reasoning (thinking) tokens generated by the prompt-rewriting (upsampler) LLM.
         */
        reasoning_tokens: number;
        /**
         * Generated image tokens, as reported by the image engine.
         */
        image_tokens: number;
        /**
         * Rewritten-prompt text tokens generated by the prompt-rewriting (upsampler) LLM, excluding reasoning tokens.
         */
        text_tokens: number;
      }

      export interface Usage {
        /**
         * The cost of this request expressed in USD ticks. One USD cent equals 100,000,000 ticks, so one US dollar equals 10,000,000,000 ticks.
         */
        cost_in_usd_ticks: number;
        /**
         * Total input tokens: prompt text tokens + input image tokens (the sum of `input_tokens_details`, where `cached_tokens` is a subset of `text_tokens`, not additive).
         */
        input_tokens?: number;
        input_tokens_details?: InputTokensDetails;
        /**
         * Total output tokens: rewritten-prompt text tokens + reasoning tokens + generated image tokens (the sum of `output_tokens_details`).
         */
        output_tokens?: number;
        output_tokens_details?: OutputTokensDetails;
        /**
         * Total tokens (input + output).
         */
        total_tokens?: number;
      }

      export type VideoOutput = XOR<
        {
          /**
           * Whether the video generated by the model respects moderation rules. The field will be true if the video respects moderation rules. Otherwise the field will be false and the video url field will be empty.
           */
          respect_moderation: true;
          /**
           * Human-readable error when `storage_options` was set but the upload failed. Absent on success or when storage was not requested.
           */
          storage_error?: string;
          /**
           * A url to the generated video only present when `respect_moderation=true`
           */
          url: string;
          /**
           * duration in seconds
           */
          duration: number;
          file_output?: FileOutput;
        },
        {
          /**
           * Whether the video generated by the model respects moderation rules. The field will be true if the video respects moderation rules. Otherwise the field will be false and the video url field will be empty.
           */
          respect_moderation: false;
          /**
           * Human-readable error when `storage_options` was set but the upload failed. Absent on success or when storage was not requested.
           */
          storage_error?: string;
          /**
           * A url to the generated video only present when `respect_moderation=true`
           */
          url: null;
          /**
           * duration in seconds
           */
          duration: number;
          file_output?: FileOutput;
        }
      >;

      export interface FailedResult {
        status: "failed";
        error: { code: ErrorCode; message: string };
        usage?: Usage;
      }

      export interface PendingResult {
        status: "pending"; /**
         * The model used to generate the video.
         */
        model: Params.Model;
        /**
         * min: 0; max: 100
         *
         *  When status is "pending": progress is between 0-99, indicating current completion. - When status is "done": progress is 100.
         */
        progress: number;

        usage?: Usage;

        video?: VideoOutput;
      }

      export interface DoneResult {
        status: "done";
        /**
         * The model used to generate the video.
         */
        model: Params.Model;
        /**
         * min: 0; max: 100
         *
         *  When status is "pending": progress is between 0-99, indicating current completion. - When status is "done": progress is 100.
         */
        progress: number;

        usage: Usage;

        video: VideoOutput;
      }

      export type GetResults<S extends Status = "pending"> = S extends "failed"
        ? FailedResult
        : S extends "pending"
          ? PendingResult
          : S extends "done"
            ? DoneResult
            : never;

      export type GetResultsUnion = FailedResult | PendingResult | DoneResult;

      export type GetResultsObject = UTR<GetResultsUnion, "status">;
    }
    export type Responses =
      | Responses.GetResultsUnion
      | Responses.ExtensionOutput
      | Responses.EditOutput
      | Responses.GenerationOutput;
  }
  export namespace Google {
    export namespace Params {
      /**
       * default: "720p"
       */
      export type Resolution = "360p" | "720p" | "1080p" | "4k";
      /**
       * default: "16:9"
       */
      export type AspectRatio = "9:16" | "16:9";
      /**
       * default: "inline"
       */
      export type DeliveryMode = "inline" | "uri";
      /**
       * default: "10"; max: "10"; min: "3"
       */
      export type Duration = "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10";

      export type ExtensionDuration =
        "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10";
      export type Model = GeminiVideoGenModels;
      /**
       * use the task parameter in the `generationConfig: { videoConfig: { task: "text_to_video" | "image_to_video" | "reference_to_video" | "edit" | "extend" } }` field;
       *
       * recommended to rely primarily on prompting and using the task parameter only when prompting doesn't work and you need to help the model understand which mode it should use, as using the task field adds some constraints.
       */
      export type Task =
        | "text_to_video"
        | "image_to_video"
        | "reference_to_video"
        | "edit"
        | "extend";
    }
    export namespace Input {
      export type MediaResolution = "high" | "low" | "medium" | "ultra_high";
      export type ImageContentMimeType =
        | "image/bmp"
        | "image/gif"
        | "image/heic"
        | "image/heif"
        | "image/jpeg"
        | "image/png"
        | "image/tiff"
        | "image/webp";

      export interface ImageContentBase {
        resolution?: MediaResolution;
        mime_type?: ImageContentMimeType;
        type: "image";
      }
      export interface ImageContentFileUri extends ImageContentBase {
        /**
         * The URI of the image.
         */
        uri: string;
      }
      export interface ImageContentBase64 extends ImageContentBase {
        /**
         * The image content.
         */
        data: string;
      }

      export type ImageContent = XOR<ImageContentFileUri, ImageContentBase64>;

      export type VideoContentMimeType =
        | "video/3gpp"
        | "video/avi"
        | "video/mov"
        | "video/mp4"
        | "video/mpeg"
        | "video/mpg"
        | "video/webm"
        | "video/wmv"
        | "video/x-flv";

      export type ProcessingEnum = "static" | "agentic";

      export type MediaProcessing = {
        /** The end offset of the video. */
        end_offset?: string;
        /** The frame rate of the video sent to the model. If not specified, the default value is 1.0. The valid range is (0.0, 24.0]. */
        fps?: number;
        /** The start offset of the video. */
        start_offset?: string;
        type: "static";
      };

      export interface VideoContentBase {
        type: "video";
        mime_type?: VideoContentMimeType;
        /**
         * A user-defined name for this content block. Can be referenced by the model
         *
         * @remarks
         * in the final response.
         */
        name?: string;
        /**
         * How the model processes this video for understanding.
         */
        processing?: MediaProcessing | ProcessingEnum;
        resolution?: MediaResolution;
      }

      export interface VideoContentFileUri extends VideoContentBase {
        uri: string;
      }
      export interface VideoContentBase64 extends VideoContentBase {
        data: string;
      }
      export type VideoContent = XOR<VideoContentFileUri, VideoContentBase64>;

      export type ReferenceImages = Repeater<ImageContent, 1, 10>;

      export type ReferenceVideos = Repeater<VideoContent, 1, 3>;
    }
  }
  export namespace Meta {
    export namespace Params {
      /**
       * default: "720p"
       */
      export type Resolution = "720p";
      /**
       * default: "16:9"
       */
      export type Ratio = "9:16" | "16:9" | "4:3" | "3:4" | "1:1" | "21:9";
      /**
       * default: "10"; max: "30"; min: "4"
       */
      export type Duration =
        | "4"
        | "5"
        | "6"
        | "7"
        | "8"
        | "9"
        | "10"
        | "11"
        | "12"
        | "13"
        | "14"
        | "15"
        | "16"
        | "17"
        | "18"
        | "19"
        | "20"
        | "21"
        | "22"
        | "23"
        | "24"
        | "25"
        | "26"
        | "27"
        | "28"
        | "29"
        | "30";

      export type ExtensionDuration =
      "8" | "9" | "10";

      export type ReferenceImages = Repeater<
        { image_url: string },
        1,
        20,
        false
      >;
      export type ReferenceVideos = Repeater<{video_url: string}, 1, 5, false>;
      export type ReferenceAudios = Repeater<{audio_url: string}, 1, 5, false>;

      export type PreviousVideo = {video_url: string};
      export type Model = MetaVideoGenModels;
    }

    export interface Input{
      model: Params.Model;
      prompt: string;
      reference_images?: Params.ReferenceImages;
      reference_audios?: Params.ReferenceAudios;
      reference_videos?: Params.ReferenceVideos;
      previous_video?: Params.PreviousVideo;
      duration?: Params.Duration;
      ratio?: Params.Ratio;
      resolution?: Params.Resolution;
      safety_identifier?: string;
    }
  }
}
