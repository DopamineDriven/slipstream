import type {
  AIChatRequestVideoGenFields,
  AllModelsUnion,
  Include,
  Provider,
  VideoGen
} from "@slipstream/types";
import { ProviderRosters } from "@slipstream/types";

export type VideoGenCountsProps = {
  readonly firstFrame: 0 | 1;
  readonly lastFrame: 0 | 1;
  readonly videoRefs: 0 | 1 | 2 | 3 | 4 | 5;
  readonly audioRefs: 0 | 1 | 2 | 3 | 4 | 5;
  readonly imageRefs:
    | 0
    | 1
    | 2
    | 3
    | 4
    | 5
    | 6
    | 7
    | 8
    | 9
    | 10
    | 11
    | 12
    | 13
    | 14
    | 15
    | 16
    | 17
    | 18
    | 19
    | 20;
  readonly keyframes: 0 | 1 | 2 | 3 | 4;
  readonly sourceVideo: 0 | 1;
  readonly sourceImage: 0 | 1;
};
export type VideoGenProviders = Include<Provider, "gemini" | "grok" | "meta">;
export type AllVideoGenModels =
  | VideoGen.Google.Params.Model
  | VideoGen.Grok.Params.Model
  | VideoGen.Meta.Params.Model;

export type AllNonVideoGenModels = Exclude<AllModelsUnion, AllVideoGenModels>;

export type GrokResolutionRange = VideoGen.Grok.Params.Resolution<
  "grok-imagine-video-1.5",
  false
>;

export type OutputAspectRatioFloatRT =
  0.5625 | 0.66667 | 0.75 | 1.0 | 1.33333 | 1.5 | 1.77778 | 2.33333 | 2.5;
export type GeminiResolutionRange = VideoGen.Google.Params.Resolution;

export type MetaResolutionRange = VideoGen.Meta.Params.Resolution;

export type OutputResolutionRT =
  GeminiResolutionRange | GrokResolutionRange | MetaResolutionRange | undefined;

export type OutputAspectRatioRT =
  | VideoGen.Grok.Params.AspectRatio
  | VideoGen.Google.Params.AspectRatio
  | VideoGen.Meta.Params.Ratio
  | undefined;

export type ModelToAspectRatio<T extends AllModelsUnion> =
  T extends VideoGen.Grok.Params.Model
    ? VideoGen.Grok.Params.AspectRatio
    : T extends VideoGen.Google.Params.Model
      ? VideoGen.Google.Params.AspectRatio
      : T extends VideoGen.Meta.Params.Model
        ? VideoGen.Meta.Params.Ratio
        : undefined;

export type ModelToResolution<
  T extends AllModelsUnion,
  V extends VideoGen.Google.Params.Task
> = T extends VideoGen.Google.Params.Model
  ? VideoGen.Google.Params.Resolution
  : T extends VideoGen.Grok.Params.Model
    ? T extends "grok-imagine-video-1.5"
      ? V extends "reference_to_video"
        ? VideoGen.Grok.Params.Resolution<"grok-imagine-video-1.5", true>
        : VideoGen.Grok.Params.Resolution<"grok-imagine-video-1.5", false>
      : T extends "grok-imagine-video"
        ? VideoGen.Grok.Params.Resolution<"grok-imagine-video", false>
        : VideoGen.Grok.Params.Resolution<"grok-imagine-video-1.5-lite", false>
    : T extends VideoGen.Meta.Params.Model
      ? VideoGen.Meta.Params.Resolution
      : undefined;

export type ModelToDuration<
  T extends AllModelsUnion,
  V extends VideoGen.Google.Params.Task
> = T extends VideoGen.Meta.Params.Model
  ? V extends "extend"
    ? 8 | 9 | 10 | undefined
    :
        | 4
        | 5
        | 6
        | 7
        | 8
        | 9
        | 10
        | 11
        | 12
        | 13
        | 14
        | 15
        | 16
        | 17
        | 18
        | 19
        | 20
        | 21
        | 22
        | 23
        | 24
        | 25
        | 26
        | 27
        | 28
        | 29
        | 30
        | undefined
  : T extends VideoGen.Grok.Params.Model
    ? T extends "grok-imagine-video"
      ? V extends "reference_to_video"
        ? | VideoGen.Grok.Params.GenerateDuration<"grok-imagine-video", true>
          | undefined
        : V extends "extend"
          ? VideoGen.Grok.Params.DurationExtension | undefined
          : | VideoGen.Grok.Params.GenerateDuration<"grok-imagine-video", false>
            | undefined
      : T extends "grok-imagine-video-1.5"
        ? V extends "reference_to_video"
          ? | VideoGen.Grok.Params.GenerateDuration<
                "grok-imagine-video-1.5",
                true
              >
            | undefined
          : | VideoGen.Grok.Params.GenerateDuration<
                "grok-imagine-video-1.5",
                false
              >
            | undefined
        : | VideoGen.Grok.Params.GenerateDuration<
              "grok-imagine-video-1.5-lite",
              false
            >
          | undefined
    : T extends VideoGen.Google.Params.Model
      ? 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | undefined
      : undefined;

export type ModelToAspectRatioOutput<Q extends AllModelsUnion> = {
  aspect_ratio: ModelToAspectRatio<Q>;
};

export type ModelToResolutionOutput<
  Q extends AllModelsUnion,
  V extends VideoGen.Google.Params.Task
> = {
  resolution: ModelToResolution<Q, V>;
};

export type ModelToDurationOutput<
  T extends AllModelsUnion,
  V extends VideoGen.Google.Params.Task
> = {
  duration?: ModelToDuration<T, V>;
};

export class VideoGenValidation extends ProviderRosters {
  public geminiVideoMimeInputValid(v: string) {
    return (
      v === "video/mp4" ||
      v === "video/mpeg" ||
      v === "video/mpg" ||
      v === "video/mov" ||
      v === "video/avi" ||
      v === "video/x-flv" ||
      v === "video/webm" ||
      v === "video/wmv" ||
      v === "video/3gpp"
    );
  }
  public geminiAudioMimeInputValid(m: string) {
    return (
      m === "audio/aac" ||
      m === "audio/aiff" ||
      m === "audio/alaw" ||
      m === "audio/flac" ||
      m === "audio/l16" ||
      m === "audio/m4a" ||
      m === "audio/mp3" ||
      m === "audio/mpeg" ||
      m === "audio/mulaw" ||
      m === "audio/ogg" ||
      m === "audio/opus" ||
      m === "audio/wav" ||
      m === "audio/webm"
    );
  }

  public metaVideoMimeInputValid(v: string) {
    return v === "video/mp4" || v === "video/mov";
  }
  public metaAudioMimeInputValid(m: string) {
    return m === "audio/wav" || m === "audio/mpeg";
  }
  public metaImageMimeInputValid(m: string) {
    return (
      m === "image/jpeg" ||
      m === "image/png" ||
      m === "image/webp" ||
      m === "image/gif" ||
      m === "image/x-icon"
    );
  }

  public isMetaVideoGenModel(m: string) {
    return this.filterForMetaVideoGenModel(m);
  }
  public isGrokVideoGenModel(m: string) {
    return this.filterForGrokVideoGenModel(m);
  }
  public isGeminiVideoGenModel(m: string) {
    return this.filterForGeminiVideoGenModels(m);
  }

  public isVideoGenModel(m: string) {
    return (
      this.isGeminiVideoGenModel(m) ||
      this.isGrokVideoGenModel(m) ||
      this.isMetaVideoGenModel(m)
    );
  }
  public geminiValidAspectRatio(v: string) {
    return v === "16:9" || v === "9:16";
  }

  public metaValidAspectRatio(v: string) {
    return (
      v === "16:9" ||
      v === "1:1" ||
      v === "21:9" ||
      v === "3:4" ||
      v === "4:3" ||
      v === "9:16"
    );
  }

  public grokValidAspectRatio(v: string) {
    return (
      v === "16:9" ||
      v === "1:1" ||
      v === "21:9" ||
      v === "2:3" ||
      v === "3:2" ||
      v === "3:4" ||
      v === "4:3" ||
      v === "5:2" ||
      v === "9:16"
    );
  }

  public isValidAspectRatio(v: string) {
    return (
      this.geminiValidAspectRatio(v) ||
      this.grokValidAspectRatio(v) ||
      this.metaValidAspectRatio(v)
    );
  }

  public grokImagineVideoResolution(r: string) {
    return r === "480p" || r === "720p";
  }

  public metaMuseVideoResolution(r: string) {
    return r === "720p";
  }

  public grokImagineVideoResolutionR2V(r: string) {
    return this.grokImagineVideoResolution(r);
  }

  public grokImagineVideoOneDotFiveResolution(r: string) {
    return r === "480p" || r === "720p" || r === "1080p";
  }

  public grokImagineVideoOneDotFiveResolutionR2V(r: string) {
    return r === "480p" || r === "720p";
  }

  public grokImagineVideoOneDotFiveLiteResolution(r: string) {
    return r === "480p" || r === "720p" || r === "1080p";
  }

  public geminiOmniResolution(r: string) {
    return r === "360p" || r === "720p" || r === "1080p" || r === "4k";
  }

  public isValidResolution(r: string) {
    return (
      this.geminiOmniResolution(r) ||
      this.grokImagineVideoOneDotFiveResolution(r) ||
      this.metaMuseVideoResolution(r)
    );
  }

  public grokImagineVideoDurationR2V(d: number) {
    return (
      d === 1 ||
      d === 2 ||
      d === 3 ||
      d === 4 ||
      d === 5 ||
      d === 6 ||
      d === 7 ||
      d === 8 ||
      d === 9 ||
      d === 10
    );
  }
  public grokImagineVideoDuration(d: number) {
    return (
      this.grokImagineVideoDurationR2V(d) ||
      d === 11 ||
      d === 12 ||
      d === 13 ||
      d === 14 ||
      d === 15
    );
  }

  public grokImagineVideoDurationExtension(d: number) {
    return (
      d === 2 ||
      d === 3 ||
      d === 4 ||
      d === 5 ||
      d === 6 ||
      d === 7 ||
      d === 8 ||
      d === 9 ||
      d === 10
    );
  }

  public grokImagineVideoOneDotFiveDuration(d: number) {
    return (
      d === 1 ||
      d === 2 ||
      d === 3 ||
      d === 4 ||
      d === 5 ||
      d === 6 ||
      d === 7 ||
      d === 8 ||
      d === 9 ||
      d === 10 ||
      d === 11 ||
      d === 12 ||
      d === 13 ||
      d === 14 ||
      d === 15
    );
  }

  public grokImagineVideoOneDotFiveDurationR2V(d: number) {
    return this.grokImagineVideoOneDotFiveDuration(d);
  }

  public grokImagineVideoOneDotFiveLiteDuration(d: number) {
    return (
      d === 1 ||
      d === 2 ||
      d === 3 ||
      d === 4 ||
      d === 5 ||
      d === 6 ||
      d === 7 ||
      d === 8 ||
      d === 9 ||
      d === 10 ||
      d === 11 ||
      d === 12 ||
      d === 13 ||
      d === 14 ||
      d === 15
    );
  }

  public metaVideoDuration(d: number) {
    return (
      d === 4 ||
      d === 5 ||
      d === 6 ||
      d === 7 ||
      d === 8 ||
      d === 9 ||
      d === 10 ||
      d === 11 ||
      d === 12 ||
      d === 13 ||
      d === 14 ||
      d === 15 ||
      d === 16 ||
      d === 17 ||
      d === 18 ||
      d === 19 ||
      d === 20 ||
      d === 21 ||
      d === 22 ||
      d === 23 ||
      d === 24 ||
      d === 25 ||
      d === 26 ||
      d === 27 ||
      d === 28 ||
      d === 29 ||
      d === 30
    );
  }

  public metaVideoDurationExtension(d: number) {
    return (
     d === 8 || d === 9 || d === 10
    );
  }

  /**
   * note: number must be converted to string for omni before passing to gemini interactions api config
   */
  public geminiDuration(d: number) {
    return (
      d === 3 ||
      d === 4 ||
      d === 5 ||
      d === 6 ||
      d === 7 ||
      d === 8 ||
      d === 9 ||
      d === 10
    );
  }

  public isValidDuration(d: number) {
    return (
      this.geminiDuration(d) ||
      this.grokImagineVideoOneDotFiveDuration(d) ||
      this.metaVideoDuration(d)
    );
  }

  public isValidDurationR2V(d: number) {
    return (
      this.geminiDuration(d) ||
      this.grokImagineVideoOneDotFiveDurationR2V(d) ||
      this.metaVideoDuration(d)
    );
  }

  public isValidDurationExtension(d: number) {
    return (
      this.grokImagineVideoDurationExtension(d) ||
      this.geminiDuration(d) ||
      this.metaVideoDurationExtension(d)
    );
  }

  public handleDuration(m: AllModelsUnion, d?: number) {
    if (!this.isVideoGenModel(m)) return;
    if (this.isGeminiVideoGenModel(m)) {
      if (d && this.geminiDuration(d)) {
        return d;
      } else return 10 as const;
    } else if (this.isMetaVideoGenModel(m)) {
      if (d && this.metaVideoDuration(d)) {
        return d;
      } else return 10 as const;
    } else {
      if (d && this.grokImagineVideoOneDotFiveDuration(d)) {
        return d;
      } else return 15 as const;
    }
  }
  public handleDurationR2V(m: AllModelsUnion, d?: number) {
    if (!this.isVideoGenModel(m)) return;
    if (m === "grok-imagine-video-1.5-lite") return;
    if (this.isMetaVideoGenModel(m)) {
      if (d && this.metaVideoDuration(d)) {
        return d;
      } else return 10 as const;
    }
    if (this.isGeminiVideoGenModel(m)) {
      if (d && this.geminiDuration(d)) {
        return d;
      } else return 10 as const;
    } else {
      if (m === "grok-imagine-video") {
        if (d && this.grokImagineVideoDurationR2V(d)) {
          return d;
        } else return 10 as const;
      } else {
        if (d && this.grokImagineVideoOneDotFiveDurationR2V(d)) {
          return d;
        } else return 15 as const;
      }
    }
  }

  public handleDurationExtension(m: AllModelsUnion, d?: number) {
    if (!this.isVideoGenModel(m)) return;
    if (this.isMetaVideoGenModel(m)) {
      if (d && this.metaVideoDurationExtension(d)) {
        return d;
      } else return 10 as const;
    }
    if (this.isGeminiVideoGenModel(m)) {
      if (d && this.geminiDuration(d)) {
        return d;
      } else return 10 as const;
    } else {
      if (m !== "grok-imagine-video") return;
      if (d && this.grokImagineVideoDurationExtension(d)) {
        return d;
      } else return 10 as const;
    }
  }

  public grokVoiceId(v: string) {
    return (
      v === "altair" ||
      v === "ara" ||
      v === "atlas" ||
      v === "aurora" ||
      v === "carina" ||
      v === "castor" ||
      v === "celeste" ||
      v === "cosmo" ||
      v === "eve" ||
      v === "helios" ||
      v === "helix" ||
      v === "iris" ||
      v === "kepler" ||
      v === "leo" ||
      v === "liora" ||
      v === "lumen" ||
      v === "luna" ||
      v === "lux" ||
      v === "nakash" ||
      v === "orion" ||
      v === "perseus" ||
      v === "rex" ||
      v === "sal" ||
      v === "sirius" ||
      v === "una" ||
      v === "ursa" ||
      v === "zagan" ||
      v === "zenith" ||
      v === "zigel"
    );
  }

  public isValidVoiceId(v: string) {
    return this.grokVoiceId(v);
  }

  public metaVideoReferenceImageCheck(d: number) {
    return (
      d === 0 ||
      d === 1 ||
      d === 2 ||
      d === 3 ||
      d === 4 ||
      d === 5 ||
      d === 6 ||
      d === 7 ||
      d === 8 ||
      d === 9 ||
      d === 10 ||
      d === 11 ||
      d === 12 ||
      d === 13 ||
      d === 14 ||
      d === 15 ||
      d === 16 ||
      d === 17 ||
      d === 18 ||
      d === 19 ||
      d === 20
    );
  }

  public metaVideoReferenceAudioCheck(d: number) {
    return d === 0 || d === 1 || d === 2 || d === 3 || d === 4 || d === 5;
  }

  public metaVideoReferenceVideoCheck(d: number) {
    return d === 0 || d === 1 || d === 2 || d === 3 || d === 4 || d === 5;
  }

  public grokImagineVideoOneDotFiveReferenceImageCheck(d: number) {
    return (
      d === 0 ||
      d === 1 ||
      d === 2 ||
      d === 3 ||
      d === 4 ||
      d === 5 ||
      d === 6 ||
      d === 7 ||
      d === 8 ||
      d === 9 ||
      d === 10 ||
      d === 11 ||
      d === 12 ||
      d === 13 ||
      d === 14
    );
  }

  public grokImagineVideoReferenceImageCheck(d: number) {
    return (
      d === 0 ||
      d === 1 ||
      d === 2 ||
      d === 3 ||
      d === 4 ||
      d === 5 ||
      d === 6 ||
      d === 7
    );
  }

  public geminiReferenceImageCheck(d: number) {
    return (
      d === 0 ||
      d === 1 ||
      d === 2 ||
      d === 3 ||
      d === 4 ||
      d === 5 ||
      d === 6 ||
      d === 7 ||
      d === 8 ||
      d === 9 ||
      d === 10
    );
  }

  public handleReferenceImageCount(model: AllModelsUnion, n?: number) {
    if (!this.isVideoGenModel(model)) return;
    if (this.isMetaVideoGenModel(model)) {
      if (n && this.metaVideoReferenceImageCheck(n)) {
        if (n === 0) return;
        else return n;
      } else {
        return;
      }
    }
    if (this.isGeminiVideoGenModel(model)) {
      if (n && this.geminiReferenceImageCheck(n)) {
        if (n === 0) return;
        else return n;
      } else {
        return;
      }
    } else {
      if (model === "grok-imagine-video") {
        if (n && this.grokImagineVideoReferenceImageCheck(n)) {
          if (n === 0) return;
          else return n;
        } else {
          return;
        }
      } else if (model === "grok-imagine-video-1.5") {
        if (n && this.grokImagineVideoOneDotFiveReferenceImageCheck(n)) {
          if (n === 0) return;
          else return n;
        } else {
          return;
        }
      } else {
        return;
      }
    }
  }

  public grokImagineVideoReferenceVideoCheck(n: number) {
    return n === 0 || n === 1;
  }

  public geminiReferenceVideoCheck(n: number) {
    return n === 0 || n === 1 || n === 2 || n === 3;
  }

  public handleReferenceVideoCount(m: AllModelsUnion, n?: number) {
    if (!this.isVideoGenModel(m)) return;
    if (this.isMetaVideoGenModel(m)) {
      if (n && this.metaVideoReferenceVideoCheck(n)) {
        if (n === 0) return;
        else return n;
      } else {
        return;
      }
    }
    if (this.isGrokVideoGenModel(m)) {
      if (m === "grok-imagine-video") {
        if (n && this.grokImagineVideoReferenceVideoCheck(n)) {
          if (n === 0) return;
          else return n;
        } else {
          return;
        }
      } else {
        return;
      }
    } else {
      if (n && this.geminiReferenceVideoCheck(n)) {
        if (n === 0) return;
        else return n;
      } else {
        return;
      }
    }
  }

  public grokImagineVideoOneDotFiveKeyframesCheck(n: number) {
    return n === 0 || n === 1 || n === 2 || n === 3 || n === 4;
  }

  public grokImagineVideoOneDotFiveAudioReferenceCheck(n: number) {
    return n === 0 || n === 1 || n === 2 || n === 3;
  }

  public handleKeyframesCount(m: AllModelsUnion, n?: number) {
    if (m !== "grok-imagine-video-1.5") return;
    if (n && this.grokImagineVideoOneDotFiveKeyframesCheck(n)) {
      if (n === 0) return;
      else return n;
    } else return;
  }

  public handleReferenceAudiosCount(m: AllModelsUnion, n?: number) {
    if (this.isMetaVideoGenModel(m)) {
      if (n && this.metaVideoReferenceAudioCheck(n)) {
        if (n === 0) return;
        else return n;
      } else return;
    }
    if (m !== "grok-imagine-video-1.5") return;
    if (n && this.grokImagineVideoOneDotFiveAudioReferenceCheck(n)) {
      if (n === 0) return;
      else return n;
    } else return;
  }

  public handleAspectRatio(m: AllModelsUnion, ar?: string) {
    if (!this.isVideoGenModel(m)) return;
    if (this.isMetaVideoGenModel(m)) {
      if (ar && this.metaValidAspectRatio(ar)) {
        return ar;
      } else return "16:9" as const;
    }
    if (this.isGrokVideoGenModel(m)) {
      if (ar && this.grokValidAspectRatio(ar)) {
        return ar;
      } else return "16:9" as const;
    } else {
      if (ar && this.geminiValidAspectRatio(ar)) {
        return ar;
      } else return "16:9" as const;
    }
  }

  public handleResolution(m: AllModelsUnion, r?: string) {
    if (!this.isVideoGenModel(m)) return;
    if (this.isMetaVideoGenModel(m)) return "720p" as const;
    if (this.isGeminiVideoGenModel(m)) {
      if (r && this.geminiOmniResolution(r)) {
        return r;
      } else return "1080p" as const;
    } else {
      if (m === "grok-imagine-video") {
        if (r && this.grokImagineVideoResolution(r)) {
          return r;
        } else return "720p" as const;
      } else {
        if (r && this.grokImagineVideoOneDotFiveResolution(r)) {
          return r;
        } else return "1080p" as const;
      }
    }
  }

  public handleResolutionR2V(m: AllModelsUnion, r?: string) {
    if (!this.isVideoGenModel(m)) return;
    if (this.isMetaVideoGenModel(m)) return "720p" as const;
    if (m === "grok-imagine-video-1.5-lite") return;
    if (this.isGeminiVideoGenModel(m)) {
      if (r && this.geminiOmniResolution(r)) {
        return r;
      } else return "1080p" as const;
    } else {
      if (m === "grok-imagine-video") {
        if (r && this.grokImagineVideoResolution(r)) {
          return r;
        } else return "720p" as const;
      } else {
        if (r && this.grokImagineVideoOneDotFiveResolutionR2V(r)) {
          return r;
        } else return "720p" as const;
      }
    }
  }

  public handleResolutionExtension(m: AllModelsUnion, r?: string) {
    if (!this.isVideoGenModel(m)) return;
    if (this.isMetaVideoGenModel(m)) return "720p" as const;
    if (this.isGeminiVideoGenModel(m)) {
      if (r && this.geminiOmniResolution(r)) {
        return r;
      } else return "1080p" as const;
    } else {
      if (m !== "grok-imagine-video") return;
      if (r && this.grokImagineVideoResolution(r)) {
        return r;
      } else return "720p" as const;
    }
  }

  public modelToDuration<
    const T extends AllModelsUnion = AllModelsUnion,
    const V extends VideoGen.Google.Params.Task = VideoGen.Google.Params.Task
  >(m: T, n?: number, task?: V) {
    if (task === "reference_to_video") {
      return this.handleDurationR2V(m, n);
    } else if (task === "extend") {
      return this.handleDurationExtension(m, n);
    } else {
      return this.handleDuration(m, n);
    }
  }

  public isArFloat(n: number) {
    return (
      n === 1.0 ||
      n === 0.66667 ||
      n === 1.5 ||
      n === 0.75 ||
      n === 1.33333 ||
      n === 2.5 ||
      n === 0.5625 ||
      n === 1.77778 ||
      n === 2.33333
    );
  }

  public get arToFloat() {
    return {
      "1:1": 1.0,
      "2:3": 0.66667,
      "3:2": 1.5,
      "3:4": 0.75,
      "4:3": 1.33333,
      "5:2": 2.5,
      "9:16": 0.5625,
      "16:9": 1.77778,
      "21:9": 2.33333
    } as const satisfies Record<
      Exclude<OutputAspectRatioRT, undefined>,
      OutputAspectRatioFloatRT
    >;
  }

  public get floatToAr() {
    return {
      1.0: "1:1",
      0.66667: "2:3",
      1.5: "3:2",
      0.75: "3:4",
      1.33333: "4:3",
      2.5: "5:2",
      0.5625: "9:16",
      1.77778: "16:9",
      2.33333: "21:9"
    } as const satisfies Record<
      OutputAspectRatioFloatRT,
      Exclude<OutputAspectRatioRT, undefined>
    >;
  }

  public toFloat(p: Exclude<OutputAspectRatioRT, undefined>) {
    return this.arToFloat[p];
  }

  public toAr(p: OutputAspectRatioFloatRT) {
    return this.floatToAr[p];
  }

  public epimerizeAR(
    p: OutputAspectRatioFloatRT
  ): Exclude<OutputAspectRatioRT, undefined>;
  public epimerizeAR(
    p: Exclude<OutputAspectRatioRT, undefined>
  ): OutputAspectRatioFloatRT;
  public epimerizeAR(
    p: Exclude<OutputAspectRatioRT, undefined> | OutputAspectRatioFloatRT
  ) {
    if (typeof p === "string") {
      return this.toFloat(p);
    } else {
      return this.toAr(p);
    }
  }

  private getVideoGenJobCountsWorkup(props?: AIChatRequestVideoGenFields) {
    if (!props) {
      return { isVideoGenJob: false, data: undefined } as const;
    }
    const counts = {
      firstFrame: props.firstFrame?.attachmentId ? 1 : 0,
      lastFrame: props.lastFrame?.attachmentId ? 1 : 0,
      videoRefs: props.videoRefs ? props.videoRefs.length : 0,
      audioRefs: props.audioRefs ? props.audioRefs.length : 0,
      imageRefs: props.imageRefs ? props.imageRefs.length : 0,
      keyframes: props.keyframes ? props.keyframes.length : 0,
      sourceVideo: props.sourceVideo?.attachmentId ? 1 : 0,
      sourceImage: props.sourceImage?.attachmentId ? 1 : 0
    } as const;
    return {
      isVideoGenJob: true,
      data: counts
    } as const;
  }

  public getVideoGenJobCounts(props?: AIChatRequestVideoGenFields) {
    const countsHelper = this.getVideoGenJobCountsWorkup(props);
    let counts: VideoGenCountsProps;
    if (countsHelper.isVideoGenJob) {
      counts = countsHelper.data;
    } else {
      counts = {
        audioRefs: 0,
        firstFrame: 0,
        imageRefs: 0,
        keyframes: 0,
        lastFrame: 0,
        sourceImage: 0,
        sourceVideo: 0,
        videoRefs: 0
      } as const;
    }
    return counts;
  }

  public getRouting(
    counts: VideoGenCountsProps,
    intent: VideoGen.Google.Params.Task
  ) {
    const isEdit = intent === "edit" && counts.sourceVideo === 1;
    const isR2V =
      intent === "reference_to_video" &&
      (counts.imageRefs > 0 ||
        counts.videoRefs > 0 ||
        counts.keyframes > 0 ||
        counts.lastFrame > 0 ||
        counts.audioRefs > 0);
    const isExtension = intent === "extend" && counts.sourceVideo === 1;
    const isI2V =
      intent === "image_to_video" &&
      (counts.sourceImage > 0 || counts.firstFrame > 0);
    const isT2V =
      intent === "text_to_video" &&
      counts.audioRefs === 0 &&
      counts.firstFrame === 0 &&
      counts.imageRefs === 0 &&
      counts.keyframes === 0 &&
      counts.lastFrame === 0 &&
      counts.sourceImage === 0 &&
      counts.sourceVideo === 0 &&
      counts.videoRefs === 0;
    const isConsistent = isEdit || isR2V || isExtension || isI2V || isT2V;
    return { isEdit, isR2V, isExtension, isI2V, isT2V, isConsistent } as const;
  }
  public providerHelper(provider?: Provider) {
    return provider === "gemini"
      ? "gemini"
      : provider === "meta"
        ? "meta"
        : "grok";
  }
  public modelHelper(
    provider: Provider,
    isEdit: boolean,
    isExtension: boolean,
    model?: AllModelsUnion
  ) {
    const p = this.providerHelper(provider);
    return model && this.isVideoGenModel(model)
      ? model
      : p === "gemini"
        ? "gemini-omni-1.1-flash"
        : p === "meta"
          ? "muse-video-2.0"
          : isEdit || isExtension
            ? "grok-imagine-video"
            : "grok-imagine-video-1.5";
  }
  public videoGenJobHelper(
    p?: Provider,
    m?: AllModelsUnion,
    data?: AIChatRequestVideoGenFields
  ) {
    const vidFields = data;

    const counts = this.getVideoGenJobCounts(data);

    const intent = vidFields?.intent ?? "text_to_video";

    const { isExtension, isEdit, isI2V, isR2V, isT2V, isConsistent } =
      this.getRouting(counts, intent);

    const provider = this.providerHelper(p);

    const model = this.modelHelper(provider, isEdit, isExtension, m);

    const setIntent = provider === "grok" ? true : (data?.setIntent ?? false);

    const requestedMode = this.intentToRequestedMode(intent);

    return {
      provider,
      model,
      intent,
      counts,
      vidFields,
      isConsistent,
      isEdit,
      isExtension,
      isI2V,
      isR2V,
      isT2V,
      setIntent,
      requestedMode
    } as const;
  }

  public durationValidation(
    p?: Provider,
    m?: AllModelsUnion,
    data?: AIChatRequestVideoGenFields
  ) {
    const { model, vidFields, counts, isExtension, isI2V, isR2V, isT2V } =
      this.videoGenJobHelper(p, m, data);

    let durRequested:
      | 1
      | 2
      | 3
      | 4
      | 5
      | 6
      | 7
      | 8
      | 9
      | 10
      | 11
      | 12
      | 13
      | 14
      | 15
      | 16
      | 17
      | 18
      | 19
      | 20
      | 21
      | 22
      | 23
      | 24
      | 25
      | 26
      | 27
      | 28
      | 29
      | 30
      | undefined;

    if (
      vidFields?.durationSeconds &&
      this.isValidDuration(vidFields.durationSeconds)
    ) {
      if (isR2V) {
        durRequested = this.handleDurationR2V(model, vidFields.durationSeconds);
      } else if (isExtension) {
        durRequested = this.handleDurationExtension(
          model,
          vidFields.durationSeconds
        );
      } else if (isI2V || isT2V) {
        durRequested = this.handleDuration(model, vidFields.durationSeconds);
      } else {
        durRequested = undefined;
      }
    } else {
      if (isR2V) {
        if (this.isMetaVideoGenModel(model)) {
          durRequested = 10;
        } else if (
          model === "grok-imagine-video-1.5" &&
          counts.videoRefs === 0 &&
          counts.sourceVideo === 0
        ) {
          durRequested = 15;
        } else if (
          this.isGeminiVideoGenModel(model) &&
          counts.audioRefs === 0 &&
          counts.keyframes === 0
        ) {
          durRequested = 10;
        } else if (
          model === "grok-imagine-video" &&
          counts.imageRefs > 0 &&
          counts.audioRefs === 0 &&
          counts.keyframes === 0 &&
          counts.lastFrame === 0 &&
          counts.videoRefs === 0 &&
          counts.sourceVideo === 0
        ) {
          durRequested = 10;
        } else {
          durRequested = undefined;
        }
      } else if (isExtension) {
        if (
          model === "grok-imagine-video" ||
          this.isGeminiVideoGenModel(model) ||
          this.isMetaVideoGenModel(model)
        ) {
          durRequested = 10;
        } else {
          durRequested = undefined;
        }
      } else if (isT2V || isI2V) {
        if (this.isGrokVideoGenModel(model)) {
          durRequested = 15;
        } else if (
          this.isGeminiVideoGenModel(model) ||
          this.isMetaVideoGenModel(model)
        ) {
          durRequested = 10;
        } else {
          durRequested = undefined;
        }
      } else {
        durRequested = undefined;
      }
    }
    return durRequested;
  }

  public aspectRatioValidation(
    p?: Provider,
    m?: AllModelsUnion,
    vidFields?: AIChatRequestVideoGenFields
  ) {
    const { model } = this.videoGenJobHelper(p, m, vidFields);
    let requestedAspectRatio: OutputAspectRatioFloatRT | undefined;
    if (
      vidFields?.aspectRatio &&
      this.isValidAspectRatio(vidFields.aspectRatio)
    ) {
      if (this.isGeminiVideoGenModel(model)) {
        if (this.geminiValidAspectRatio(vidFields.aspectRatio)) {
          requestedAspectRatio = this.arToFloat[vidFields.aspectRatio];
        } else {
          requestedAspectRatio = this.arToFloat["16:9"];
        }
      } else if (this.isMetaVideoGenModel(model)) {
        if (this.metaValidAspectRatio(vidFields.aspectRatio)) {
          requestedAspectRatio = this.arToFloat[vidFields.aspectRatio];
        } else {
          requestedAspectRatio = this.arToFloat["16:9"];
        }
      } else {
        if (this.grokValidAspectRatio(vidFields.aspectRatio)) {
          requestedAspectRatio = this.arToFloat[vidFields.aspectRatio];
        } else {
          requestedAspectRatio = this.arToFloat["16:9"];
        }
      }
    } else {
      requestedAspectRatio = this.arToFloat["16:9"];
    }
    return requestedAspectRatio;
  }

  public resolutionValidation(
    p?: Provider,
    m?: AllModelsUnion,
    vidFields?: AIChatRequestVideoGenFields
  ) {
    const { model, isR2V, isI2V, isT2V } = this.videoGenJobHelper(
      p,
      m,
      vidFields
    );

    let requestedResolution: OutputResolutionRT;

    if (this.isMetaVideoGenModel(model)) {
      requestedResolution = "720p";
    } else if (
      vidFields?.resolution &&
      this.isValidResolution(vidFields.resolution)
    ) {
      if (isR2V) {
        if (
          model === "grok-imagine-video-1.5" ||
          model === "grok-imagine-video"
        ) {
          if (this.grokImagineVideoResolution(vidFields.resolution)) {
            requestedResolution = vidFields.resolution;
          } else {
            requestedResolution = "720p";
          }
        } else if (
          this.isGeminiVideoGenModel(model) &&
          vidFields.resolution !== "480p"
        ) {
          requestedResolution = vidFields.resolution;
        } else {
          requestedResolution = "1080p";
        }
      } else if (isI2V || isT2V) {
        if (this.isGrokVideoGenModel(model)) {
          if (this.grokImagineVideoOneDotFiveResolution(vidFields.resolution)) {
            if (model === "grok-imagine-video") {
              if (this.grokImagineVideoResolution(vidFields.resolution)) {
                requestedResolution = vidFields.resolution;
              } else {
                requestedResolution = "720p";
              }
            } else {
              requestedResolution = vidFields.resolution;
            }
          } else {
            if (model === "grok-imagine-video") {
              requestedResolution = "720p";
            } else {
              requestedResolution = "1080p";
            }
          }
        } else {
          if (this.geminiOmniResolution(vidFields.resolution)) {
            requestedResolution = vidFields.resolution;
          } else {
            requestedResolution = "1080p";
          }
        }
      } else {
        if (this.isGeminiVideoGenModel(model)) {
          if (this.geminiOmniResolution(vidFields.resolution)) {
            requestedResolution = vidFields.resolution;
          } else {
            requestedResolution = "1080p";
          }
        } else {
          if (
            model === "grok-imagine-video" &&
            this.grokImagineVideoResolution(vidFields.resolution)
          ) {
            requestedResolution = vidFields.resolution;
          } else {
            requestedResolution = "720p";
          }
        }
      }
    } else {
      if (this.isGeminiVideoGenModel(model)) {
        requestedResolution = "1080p";
      } else {
        if (model === "grok-imagine-video-1.5-lite") {
          if (isI2V || isT2V) {
            requestedResolution = "1080p";
          } else {
            requestedResolution = undefined;
          }
        } else if (model === "grok-imagine-video-1.5") {
          if (isI2V || isT2V) {
            requestedResolution = "1080p";
          } else if (isR2V) {
            requestedResolution = "720p";
          } else {
            requestedResolution = undefined;
          }
        } else {
          requestedResolution = "720p";
        }
      }
    }
    return requestedResolution;
  }

  public intentToRequestedMode(intent?: VideoGen.Google.Params.Task) {
    return intent === "edit"
      ? "EDIT"
      : intent === "extend"
        ? "EXTENSION"
        : intent === "image_to_video"
          ? "IMAGE_TO_VIDEO"
          : intent === "reference_to_video"
            ? "REFERENCE_TO_VIDEO"
            : intent === "text_to_video"
              ? "TEXT_TO_VIDEO"
              : "TEXT_TO_VIDEO";
  }

  public canParseKeyframe(k: string) {
    return /^[a-z0-9]{24}:(?:0|[1-9]\d*)(?:\.\d+)?$/.test(k);
  }

  public videoRefsToDb(v: AIChatRequestVideoGenFields["videoRefs"]) {
    if (!v) return;
    return v.map(t => t);
  }

  public imageRefsToDb(v: AIChatRequestVideoGenFields["imageRefs"]) {
    if (!v) return;
    return v.map(t => t);
  }

  public audioRefsToDb(v: AIChatRequestVideoGenFields["audioRefs"]) {
    if (!v) return;
    return v.map(t => t);
  }
}
