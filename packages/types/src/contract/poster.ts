import type { AttachmentExcludeUnion } from "@/contract/index.ts";
import type {
  AttachmentSingleton,
  ImageSingleton,
  PosterSingleton
} from "@/types.ts";
import type { DX, Rm } from "@/utils.ts";

export type AIChatResponsePosterSubFields = DX<
  Rm<AttachmentSingleton<true>, AttachmentExcludeUnion> & {
    poster: Rm<
      PosterSingleton<true>,
      | "id"
      | "createdAt"
      | "updatedAt"
      | "attachment"
      | "attachmentId"
      | "videoGenOutput"
  | "videoId" | "audioId"
    > | null;
    image: Rm<
      ImageSingleton<true>,
      "attachmentId" | "createdAt" | "updatedAt" | "id" | "attBlockId" | "attBlock"
    > | null;
  }
>;
