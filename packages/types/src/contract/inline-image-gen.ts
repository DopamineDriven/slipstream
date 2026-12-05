import type { AttachmentExcludeUnion } from "@/contract/index.ts";
import type {
  AttachmentSingleton,
  ImageSingleton,
  InlineImageGenOutputSingleton
} from "@/types.ts";
import type { DX, Rm } from "@/utils.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";

export type InlineImageGenAggProps = DX<
  Rm<AttachmentSingleton<true>, AttachmentExcludeUnion | "attBlocks"> & {
    image: Rm<
      ImageSingleton<true>,
     "id" | "attBlockId" | "attachmentId" | "createdAt" | "updatedAt"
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
