import type {
  AttachmentBlockSingleton,
  AttachmentSingleton,
  ImageSingleton,
  InlineImageGenOutputSingleton
} from "@/types.ts";
import type { DX, Rm } from "@/utils.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";

export type InlineImageGenAggProps = DX<
  Rm<
    AttachmentSingleton<true>,
    | "allBlocksDeletedAt"
    | "id"
    | "imageGenOutput"
    | "batchId"
    | "draftId"
    | "messageBlockId"
    | "audioGenOutput"
    | "createdAt"
    | "updatedAt"
    | "messageId"
    | "messageBlock"
    | "inlineImageGenOutput"
    | "attBlocks"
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
    > | null;
    image: Rm<
      ImageSingleton<true>,
      | "id"
      | "attBlockId"
      | "attBlock"
      | "attachmentId"
      | "createdAt"
      | "updatedAt"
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
