import type {
  AttachmentBlockSingleton,
  AttachmentSingleton,
  ImageSingleton,
  PosterSingleton
} from "@/types.ts";
import type { DX, Rm } from "@/utils.ts";

export type AIChatResponsePosterSubFields = DX<
  Rm<
    AttachmentSingleton<true>,
    | "attBlocks"
    | "id"
    | "videoGenOutput"
    | "batchId"
    | "draftId"
    | "messageBlockId"
    | "messageBlock"
    | "imageGenOutput"
    | "audioGenOutput"
    | "messageId"
    | "createdAt"
    | "updatedAt"
    | "poster"
  > & {
    attBlock: Rm<
      AttachmentBlockSingleton<true>,
      | "id"
      | "attachment"
      | "attachmentId"
      | "image"
      | "video"
      | "audio"
      | "document"
      | "createdAt"
      | "updatedAt"
    >;
    poster: Rm<
      PosterSingleton<true>,
      | "id"
      | "createdAt"
      | "updatedAt"
      | "attachment"
      | "audio"
      | "video"
      | "attachmentId"
      | "videoGenOutput"
      | "videoId"
      | "audioId"
    >;
    image: Rm<
      ImageSingleton<true>,
      | "attachmentId"
      | "createdAt"
      | "updatedAt"
      | "id"
      | "attBlockId"
      | "attBlock"
    >;
  }
>;
