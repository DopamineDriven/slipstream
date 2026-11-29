import type { AttachmentExcludeUnion } from "@/contract/index.ts";
import type {
  AttachmentSingleton,
  ImageMetadataSingleton,
  InlineImageGenOutputSingleton,
  OriginalImageSingleton
} from "@/types.ts";
import type { CTR, DX, Rm } from "@/utils.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";

export type InlineImageGenAggProps = DX<
  CTR<Rm<AttachmentSingleton<true>, AttachmentExcludeUnion>> & {
    originalImage: Rm<
      OriginalImageSingleton,
      "attachmentId" | "createdAt" | "updatedAt"
    >;
    image: Rm<
      ImageMetadataSingleton,
      "attachmentId" | "createdAt" | "updatedAt"
    >;
    inlineImageGenOutput: Rm<
      InlineImageGenOutputSingleton<true>,
      "id" | "attachmentId" | "createdAt" | "updatedAt" | "attachment"
    >;
  }
>;

export type ChatChunkAndResInlineImageData = {
  width: number;
  height: number;
  cdnUrl: string;
  kind: $Enums.ImageGenOutputKind;
};
