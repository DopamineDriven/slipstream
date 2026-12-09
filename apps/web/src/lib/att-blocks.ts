import type {
  AttachmentBlockSingleton,
  AttachmentSingleton,
  Repeater,
  Rm
} from "@slipstream/types";

class AttBlocks {
  public attBlockHandler(
    att:
      | AttachmentSingleton<true>
      | Rm<AttachmentSingleton<true>, "id" | "createdAt" | "updatedAt">
  ) {
    let t: Repeater<AttachmentBlockSingleton<true>, 1, 2, true> | undefined =
      undefined;
    if (!att.attBlocks)
      throw new Error("attachment should always have at least one block");
    let original: AttachmentBlockSingleton<true> | null = null;
    let compat: AttachmentBlockSingleton<true> | null = null;
    for (const block of att.attBlocks) {
      if (att.compatStatus === "ACTIVE") {
        if (block.kind === "COMPAT") {
          compat = block;
        }
        if (block.kind === "ORIGINAL") {
          original = block;
        }
      } else {
        original = block;
      }
    }
    if (att.compatStatus === "ACTIVE" && original && compat) {
      t = [original, compat] as const;
    } else if (original) {
      t = [original] as const;
    }
    if (!t) throw new Error("attachment blocks should always be defined.");
    return t;
  }

  /** the block a person sees: the ORIGINAL; undefined while a row has no block yet */
  public attBlockOriginal(att: AttachmentSingleton<true>) {
    return att.attBlocks?.find(block => block.kind === "ORIGINAL");
  }

  public attBlockSurfaced(
    att: Repeater<AttachmentBlockSingleton<true>, 1, 2, true>
  ) {
    if (att.length === 2) {
      return att[1];
    } else {
      return att[0];
    }
  }

  public attBlockConvoHistory(att: AttachmentSingleton<true>) {
    const blocks = this.attBlockHandler(att);
    let cdnUrl: string;
    let mime: string | null;
    let ext: string;
    let name: string;
    let size: number;
    if (blocks.length === 2) {
      cdnUrl = blocks[1].cdnUrl;
      mime = blocks[1].mime;
      ext = blocks[1].ext ?? cdnUrl.slice(cdnUrl.lastIndexOf(".") + 1);
      size = blocks[1].size ?? 0;
      const og = blocks[0].filename ?? "attachment";
      const stem =
        og.lastIndexOf(".") === -1 ? og : og.slice(0, og.lastIndexOf("."));
      name = `${stem}.${ext}`;
    } else {
      cdnUrl = blocks[0].cdnUrl;
      const pathname = cdnUrl.slice(cdnUrl.lastIndexOf("/") + 1);

      mime = blocks[0].mime;
      ext = blocks[0].ext ?? cdnUrl.slice(cdnUrl.lastIndexOf(".") + 1);
      size = blocks[0].size ?? 0;
      name = pathname.startsWith("att_") ? pathname : pathname.slice(14);
    }

    const { assetType } = att;

    return { cdnUrl, assetType, name, mime, ext, size };
  }
}

export const attBlockHelper = new AttBlocks();
