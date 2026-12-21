import type {
  BlockBearingMessage,
  BlockType,
  MessageMedia,
  RenderableBlock
} from "@/types.ts";
import { CliIdentityConfigService } from "@/identity-config.ts";

export class MessageBlocksService extends CliIdentityConfigService {
  constructor(wsUrl?: string) {
    super(wsUrl);
  }

  public isReasoningBlock(type: BlockType | null) {
    return type === "THINKING" || type === "ENCRYPTED_THINKING";
  }

  public renderableBlocks(msg: BlockBearingMessage) {
    const blocks = msg.messageBlocks;
    if (blocks && blocks.length > 0) {
      return [...blocks]
        .sort((a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0))
        .filter(
          (
            b
          ): b is {
            type: BlockType;
            content: string;
            ordinal: number | null;
          } =>
            b.type !== null &&
            b.type !== "ENCRYPTED_THINKING" &&
            typeof b.content === "string" &&
            b.content.length > 0
        )
        .map(
          b => ({ type: b.type, content: b.content }) satisfies RenderableBlock
        );
    }
    return msg.content.length > 0
      ? [{ type: "TEXT", content: msg.content } satisfies RenderableBlock]
      : Array.of<RenderableBlock>();
  }

  public messageAnswerText(msg: BlockBearingMessage) {
    const textBlocks = this.renderableBlocks(msg).filter(
      b => b.type === "TEXT"
    );
    return textBlocks.length > 0
      ? textBlocks.map(b => b.content).join("")
      : msg.content;
  }

  /**
   * every finished file on a message, once each: images the model drew
   * inline first (their blocks carry the url), then attachments. The url is
   * the ORIGINAL block's, the copy a person sees — compat copies are for the
   * models. A job's in-progress partials are not results.
   */
  public messageMedia(msg: BlockBearingMessage) {
    const media = new Map<string, MessageMedia>();
    for (const block of [...(msg.messageBlocks ?? [])].sort(
      (a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0)
    )) {
      if (block.type !== "IMAGE_GEN" || !block.cdnUrl) continue;
      media.set(block.cdnUrl, {
        assetType: "IMAGE",
        url: block.cdnUrl,
        detail: this.imageDimensions(block.width, block.height)
      });
    }
    for (const attachment of msg.attachments ?? []) {
      if (attachment.imageGenOutput?.kind === "PARTIAL") continue;
      const original = attachment.attBlocks?.find(b => b.kind === "ORIGINAL");
      if (!original || media.has(original.cdnUrl)) continue;
      media.set(original.cdnUrl, {
        assetType: attachment.assetType,
        url: original.cdnUrl,
        detail: original.filename ?? undefined
      });
    }
    return Array.from(media.values());
  }

  protected imageDimensions(width?: number | null, height?: number | null) {
    return width && height ? `${width}×${height}` : undefined;
  }
}
