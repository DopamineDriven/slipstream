import type { $Enums } from "@slipstream/db/node/generated/client";
import type { AIChatResponsePosterSubFields } from "@/contract/poster.ts";
import type {
  AttachmentBlockSingleton,
  AttachmentSingleton,
  AudioRefSingleton,
  DocumentRefSingleton,
  ImageRefSingleton,
  KeyframeSingleton,
  VideoGenOutputSingleton,
  VideoRefSingleton,
  VideoSingleton
} from "@/types.ts";
import type { DX, Repeater, Rm, UTR } from "@/utils.ts";
import type { VideoGen } from "@/video/index.ts";

export type ImageRefWireProps = Rm<
  ImageRefSingleton<true>,
  | "id"
  | "attachment"
  | "audioGenJob"
  | "createdAt"
  | "updatedAt"
  | "generatingProvider"
  | "generatingModel"
  | "facilitatingModel"
  | "compatAspectRatio"
  | "compatCdnUrl"
  | "compatHeight"
  | "compatMime"
  | "compatWidth"
  | "resolution"
  | "aspectRatio"
  | "facilitatingProvider"
  | "firstFrameForVideoGenJob"
  | "lastFrameForVideoGenJob"
  | "sourceForVideoGenJob"
  | "videoGenJob"
  | "imageGenJobId"
  | "imageGenJob"
  | "videoGenJobId"
  | "audioGenJobId"
>;

export type VideoRefWireProps = Rm<
  VideoRefSingleton<true>,
  | "attachment"
  | "facilitatingModel"
  | "facilitatingProvider"
  | "generatingModel"
  | "resolution"
  | "compatAspectRatio"
  | "compatCdnUrl"
  | "compatHeight"
  | "compatMime"
  | "compatWidth"
  | "generatingProvider"
  | "id"
  | "aspectRatio"
  | "sourceForVideoGenJob"
  | "imageGenJob"
  | "videoGenJob"
  | "imageGenJobId"
  | "videoGenJobId"
  | "updatedAt"
  | "createdAt"
>;

export type KeyframeWireProps = Rm<
  KeyframeSingleton<true>,
  | "id"
  | "attachment"
  | "videoGenJobId"
  | "videoGenJob"
  | "createdAt"
  | "updatedAt"
  | "compatAspectRatio"
  | "compatCdnUrl"
  | "aspectRatio"
  | "compatHeight"
  | "compatMime"
  | "compatWidth"
>;

export type AudioRefWireProps = Rm<
  AudioRefSingleton<true>,
  | "id"
  | "attachment"
  | "facilitatingModel"
  | "facilitatingProvider"
  | "generatingModel"
  | "generatingProvider"
  | "videoGenJob"
  | "videoGenJobId"
  | "createdAt"
  | "updatedAt"
  | "compatCdnUrl"
  | "compatMime"
>;

export type DocumentRefWireProps = Rm<
  DocumentRefSingleton<true>,
  | "id"
  | "createdAt"
  | "updatedAt"
  | "videoGenJob"
  | "videoGenJobId"
  | "imageGenJob"
  | "imageGenJobId"
  | "audioGenJob"
  | "audioGenJobId"
  | "attachment"
  | "facilitatingModel"
  | "facilitatingProvider"
  | "generatingModel"
  | "generatingProvider"
  | "compatCdnUrl"
  | "compatMime"
>;
export type ImageRefWireExtended = ImageRefWireProps & { __type: "imageRef" };
export type VideoRefWireExtended = { __type: "videoRef" } & VideoRefWireProps;
export type DocumentRefWireExtended = DocumentRefWireProps & {
  __type: "documentRef";
};

export type AudioRefWireExtended = { __type: "audioRef" } & AudioRefWireProps;

export type RefWireExtendedUnion =
  | ImageRefWireExtended
  | AudioRefWireExtended
  | DocumentRefWireExtended
  | VideoRefWireExtended;

export type RefWireObject = UTR<RefWireExtendedUnion, "__type", true>;

export type RefWireMap<T extends keyof RefWireObject = keyof RefWireObject> = {
  [P in T]: RefWireObject[P];
}[T];

export type AIChatRequestVideoGenFields = {
  intent: VideoGen.Google.Params.Task;
  setIntent: boolean;
  aspectRatio?:
    | VideoGen.Grok.Params.AspectRatio
    | VideoGen.Google.Params.AspectRatio;
  resolution?:
    | VideoGen.Google.Params.Resolution
    | VideoGen.Grok.Params.Resolution<"grok-imagine-video-1.5", false>;
  durationSeconds?: number;
  /**
   * the clip being edited or extended (any earlier turn; generated rows have no batchId)
   *
   * grok: edits and extensions, grok-imagine-video only
   *
   * gemini: the server reads previous_interaction_id off this clip's message (store: true on omni)
   */
  sourceVideo?: VideoRefWireProps;

  /**
   * gemini only: up to 3 reference clips, 3 seconds max each, wire order (<VIDEO_REF_n> indexes this list)
   *
   * gemini example: `[# References <IMAGE_REF_0>@Image1 <VIDEO_REF_0>@Video1] The woman in <VIDEO_REF_0> is playing the violin shown in <IMAGE_REF_0>. Use Video1 as a character reference and Image1 as an object reference.`
   *
   * gemini docs: Video references work best with likenesses; any audio in a video reference is ignored. Video references support a maximum of 3 clips, up to 3 seconds each.
   */
  videoRefs?: Repeater<VideoRefWireProps, 1, 3>;
  /**
   * the I2V input
   *
   * grok: `image` is also the first frame, so the workup copies it into firstFrameAttachmentId when none is pinned
   *
   * gemini: its role is the model's call unless tagged <FIRST_FRAME>
   */
  sourceImage?: ImageRefWireProps;
  /**
   * an explicitly pinned first frame
   *
   * gemini example: `[# Sources <FIRST_FRAME>@Image1] [# References <IMAGE_REF_0>@Image2] a woman <IMAGE_REF_0> is walking. Use Image1 as the starting frame. Use Image2 as a reference for the video generation.`
   */
  firstFrame?: ImageRefWireProps;
  /**
   * `last_frame` pin, 1.5 only for grok; gemini-omni supports this too
   *
   * gemini: <LAST_FRAME> must be used with <FIRST_FRAME>
   */
  lastFrame?: ImageRefWireProps;
  /**
   * reference images, wire order (<IMAGE_REF_n> / <IMAGE_n> index this list)
   *
   * grok-imagine-video: 7; grok-imagine-video-1.5: 14; grok-imagine-video-1.5-lite: 0; omni: 10
   *
   * omni example: `[0-3s] A studio fashion sequence. Starting with woman <IMAGE_REF_0>, she is holding <IMAGE_REF_1> [3-6s] Then we see the man <IMAGE_REF_2> holding <IMAGE_REF_3> [6-10s] And finally another woman <IMAGE_REF_4> who is holding <IMAGE_REF_5> while walking.`
   */
  imageRefs?: Repeater<ImageRefWireProps, 1, 14>;
  /**
   * grok-imagine-video-1.5 only, ≤ 4; timestamp_s strictly inside (0, duration), on the 1/3-second grid, ≥ 1/3 s apart
   */
  keyframes?: Repeater<KeyframeWireProps, 1, 4>;
  /**
   * grok-imagine-video-1.5 only, ≤ 3, wire order (<AUDIO_n> indexes this list)
   *
   * each entry is a roster voice_id or an audio attachment id; the server builds the `{ voice_id }` / `{ url }` arm
   */
  audioRefs?: Repeater<AudioRefWireProps, 1, 3>;
  generateAudio?: boolean; // grok `generate_audio`, default true
};

export type AIChatResponseVideoGenSubFields = DX<
  Rm<
    AttachmentSingleton<true>,
    | "attBlocks"
    | "id"
    | "videoGenOutput"
    | "audioGenOutput"
    | "batchId"
    | "draftId"
    | "messageBlockId"
    | "imageGenOutput"
    | "messageBlock"
    | "messageId"
    | "createdAt"
    | "updatedAt"
    | "poster"
  > & {
    attBlock: Rm<
      AttachmentBlockSingleton<true>,
      | "id"
      | "attachment"
      | "createdAt"
      | "updatedAt"
      | "attachmentId"
      | "image"
      | "video"
      | "audio"
      | "document"
    > | null;
    videoGenOutput: Rm<
      VideoGenOutputSingleton<true>,
      | "id"
      | "posterId"
      | "job"
      | "createdAt"
      | "updatedAt"
      | "poster"
      | "attachment"
      | "attachmentId"
    > | null;
    video: Rm<
      VideoSingleton<true>,
      | "attachmentId"
      | "id"
      | "attBlock"
      | "attBlockId"
      | "posterId"
      | "createdAt"
      | "updatedAt"
      | "poster"
    > | null;
  }
>;

export type AIChatResponseVideoGenFields = {
  outputMime?: string;
  /**
   * ms, generation duration
   */
  generationDuration?: number;
  /**
   * ms, the clip's length
   */
  playbackDuration?: number;
  /**
   * ms, upload (to s3) duration
   */
  uploadDuration?: number;
  /**
   * bytes
   */
  size?: number;
  stage?: $Enums.VideoGenStage;
  /**
   * 0..100
   */
  progress?: number;
  video?: AIChatResponseVideoGenSubFields;
  poster?: AIChatResponsePosterSubFields;
};
