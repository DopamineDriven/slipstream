"use server";

import type {
  AttachmentBlockInclude,
  AttachmentInclude
} from "@slipstream/db/node/generated/models";
import type {
  AttachmentBlockSingleton,
  AttachmentSingleton,
  MessageSingleton
} from "@slipstream/types";
import { refresh } from "next/cache";
import { prismaClient } from "@/lib/prisma";
import { rxnObject } from "@/lib/rxn-object";

const attBlockInclude = {
  image: true,
  video: { include: { poster: true } },
  document: true,
  audio: { include: { poster: true } }
} as const satisfies AttachmentBlockInclude;

const attachmentInclude = {
  audioGenOutput: true,
  imageRefs: true,
  attBlocks: { include: { ...attBlockInclude } },
  audioRefs: true,
  imageGenOutput: true,
  inlineImageGenOutput: true,
  messageBlock: true,
  videoGenOutput: { include: { poster: true } }
} as const satisfies AttachmentInclude;

function extractId(dataMsgId: string) {
  if (/^(?:msg-)+(?:\w+)$/gim.test(dataMsgId)) {
    return dataMsgId
      .split(/(?:(msg-)+){1,2}/gim)
      .map((t) => t)
      .filter((tt) => !tt.startsWith("msg-"))
      .filter((ttt) => ttt.length > 1)?.[0];
  } else {
    return dataMsgId;
  }
}

export async function rxnAction(
  action: keyof typeof rxnObject,
  dataMsgId: string
) {
  const msgId = extractId(dataMsgId);
  const res = await prismaClient.message.update({
    where: { id: msgId },
    data: rxnObject[action],
    include: {
      messageBlocks: true,
      imageGenJob: true,
      attachments: {
        orderBy: { createdAt: "asc" },
        include: { ...attachmentInclude }
      }
    }
  });
  refresh();
  const { attachments, ...rest } = res;
  const att = attachments.map(v => {
    const attBlocks = v.attBlocks.map(tt => {
      return {
        ...tt,
        size: tt.size ? Number(tt.size) : null,
        video: tt.video
          ? { ...tt.video, poster: tt.video.poster ?? undefined }
          : undefined,
        audio: tt.audio
          ? { ...tt.audio, poster: tt.audio.poster ?? undefined }
          : undefined,
        image: tt.image ?? undefined,
        document: tt.document ?? undefined
      };
    }) satisfies AttachmentBlockSingleton<true>[];
    return {
      ...v,
      attBlocks,
      inlineImageGenOutput: v.inlineImageGenOutput ?? undefined,
      messageBlock: v.messageBlock ?? undefined
    } satisfies AttachmentSingleton<true>;
  });
  return { ...rest, attachments: att } satisfies MessageSingleton<true>;
}
