import type { $Enums } from "@slipstream/db/node/generated/client";
import type { ChatChunkAndResInlineImageData } from "./inline-image-gen.ts";

export type ChatChunkAndResMsgBlock<
  T extends $Enums.MessageBlockType = $Enums.MessageBlockType
> = {
  type: T;
  content: string;
  ordinal: number;
  conversationId: string;
  durationMs: number;
  inlineImageData?: ChatChunkAndResInlineImageData;
  genMode?: $Enums.MessageBlockGenMode;
};

export type ChatChunkAndResBlock<
  T extends $Enums.MessageBlockType = $Enums.MessageBlockType
> = T extends "IMAGE_GEN"
  ? {
      [
        Q in keyof ChatChunkAndResMsgBlock<"IMAGE_GEN">
      ]-?: ChatChunkAndResMsgBlock<"IMAGE_GEN">[Q];
    }
  : {
      [Q in keyof ChatChunkAndResMsgBlock<T>]: ChatChunkAndResMsgBlock<T>[Q];
    };
