import type { AttachmentExcludeUnion } from "@/contract/index.ts";
import type {
  AttachmentSingleton,
  ImageMetadataSingleton,
  OriginalImageSingleton,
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
    > | null;
    image: Rm<
      ImageMetadataSingleton,
      "attachmentId" | "createdAt" | "updatedAt"
    > | null;
    originalImage: Rm<
      OriginalImageSingleton,
      "createdAt" | "updatedAt" | "attachmentId"
    > | null;
  }
>;
