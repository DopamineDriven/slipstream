import type { PrismaClientBase } from "@/lib/prisma";
import { ErrorHelperService } from "@/orm/err-helper";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  AttachmentBlockInclude,
  AttachmentInclude
} from "@slipstream/db/node/generated/models";
import type {
  AttachmentBlockSingleton,
  AttachmentSingleton,
  ConversationSingleton,
  MessageSingleton,
  Rm,
  TTSJobSingleton
} from "@slipstream/types";

export class PrismaUserMessageService extends ErrorHelperService {
  constructor(public prismaClient: PrismaClientBase) {
    super();
  }

  private get attBlockInclude() {
    return {
      image: true,
      video: { include: { poster: true } },
      document: true,
      audio: { include: { poster: true } }
    } as const satisfies AttachmentBlockInclude;
  }

  private get attachmentInclude() {
    return {
      audioGenOutput: true,
      imageRefs: true,
      attBlocks: { include: { ...this.attBlockInclude } },
      audioRefs: true,
      imageGenOutput: true,
      inlineImageGenOutput: true,
      messageBlock: true,
      videoGenOutput: { include: { poster: true } }
    } as const satisfies AttachmentInclude;
  }

  public sanitizeTitle(generatedTitle: string) {
    return generatedTitle.trim().replace(/^(['"])(.*?)\1$/, "$2");
  }

  public async getSidebarData(userId: string) {
    return await this.prismaClient.conversation
      .findMany({
        where: { userId },
        orderBy: [{ updatedAt: "desc" }]
      })
      .then(t => {
        return t.map(v => ({
          id: v.id,
          title: this.sanitizeTitle(v.title ?? "Untitled"),
          updatedAt: v.updatedAt
        }));
      });
  }

  public async getMessagesByConversationId(conversationId: string) {
    return await this.prismaClient.conversation.findUnique({
      where: { id: conversationId },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
          include: { messageBlocks: { orderBy: { ordinal: "asc" } } }
        },
        conversationSettings: true
      }
    });
  }

  public bigIntToIntMsg(
    messages: Rm<MessageSingleton<true | false>, "userKey">[]
  ) {
    return messages.map(msg => {
      let t: TTSJobSingleton<true | false> | undefined;
      const { attachments, ttsJob, ...rest } = msg;
      if (ttsJob) {
        t = ttsJob;
      } else {
        t = undefined;
      }
      const atts = attachments.map(att => {
        const { attBlocks, ...attRest } = att;
        return {
          ttsJob: t
            ? ({
                ...t,
                sizeBytes: t?.sizeBytes ? Number(t.sizeBytes) : null
              } as const)
            : undefined,
          ...attRest,
          attBlocks: attBlocks?.map(block => {
            return { ...block, size: block.size ? Number(block.size) : null };
          })
        } as Rm<AttachmentSingleton<true>, "providerLinks">;
      });
      return {
        ttsJob: t
          ? ({
              ...t,
              sizeBytes: t?.sizeBytes ? Number(t.sizeBytes) : null
            } as const)
          : undefined,
        ...rest,
        attachments: atts
      } as Rm<MessageSingleton<true>, "userKey">;
    });
  }

  public async inlineImageGenSpecsByAttachmentId(
    attachmentId: string
    // target: "InlineImageGenOutput" | "ImageGenOutput"
  ) {
    const data = await this.prismaClient.attachment.findUnique({
      where: { id: attachmentId },
      select: {
        attBlocks: { where: { kind: "ORIGINAL" }, select: { cdnUrl: true } },
        conversationId: true,
        inlineImageGenOutput: {
          select: {
            width: true,
            height: true,
            ext: true,
            revisedPrompt: true,
            facilitatingModel: true,
            generatingModel: true,
            provider: true
          }
        }
      }
    });
    const cdnUrl = data?.attBlocks[0]?.cdnUrl;
    if (!cdnUrl || !data?.inlineImageGenOutput || !data.conversationId) {
      return;
    }
    const attr = {
      facilitatingModel: data.inlineImageGenOutput.facilitatingModel,

      generatingModel: data.inlineImageGenOutput.generatingModel,
      provider: data.inlineImageGenOutput.provider
    };
    const img = {
      src: cdnUrl,
      width: data.inlineImageGenOutput.width,
      height: data.inlineImageGenOutput.height,
      caption: data.inlineImageGenOutput.revisedPrompt ?? undefined,
      format: data.inlineImageGenOutput.ext,
      alt: ""
    };
    return {
      img,attr,
      conversationId: data.conversationId ?? "new-chat"
    };
  }

  public bigintToInt({
    messages,
    ...rest
  }: ConversationSingleton<false | true>) {
    return {
      ...rest,
      messages: this.bigIntToIntMsg(messages)
    } as ConversationSingleton<true>;
  }

  public isHomeOrNewChat(conversationId: string) {
    return conversationId === "home" || conversationId === "new-chat";
  }

  public fromPrismaFormat(provider?: $Enums.Provider | null) {
    if (!provider) return null;
    return provider.toLowerCase() as Lowercase<$Enums.Provider>;
  }

  public async getMsgsByCursorId(
    conversationId: string,
    take = 25,
    id?: string
  ) {
    const cursor = id ? { id } : undefined;
    const skip = id ? 1 : undefined;

    const getMany = await this.prismaClient.message.findMany({
      where: { conversationId },
      cursor,
      take,
      skip,
      orderBy: { ordinal: "desc" },
      include: {
        ttsJob: true,
        audioGenJob: true,
        imageGenJob: true,
        messageBlocks: { orderBy: { ordinal: "asc" } },
        attachments: {
          orderBy: { createdAt: "asc" },
          include: { ...this.attachmentInclude }
        }
      }
    });
    const s = getMany.map(p => {
      const { attachments, ttsJob, ...rest } = p;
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

      const tts = ttsJob
        ? {
            ...ttsJob,
            sizeBytes: ttsJob?.sizeBytes ? Number(ttsJob.sizeBytes) : null
          }
        : undefined;
      return {
        ...rest,
        attachments: att,
        ttsJob: tts
      };
    });
    return s satisfies MessageSingleton<true>[];
  }

  /**
   * One ordinal-cursored page of a conversation, returned as the `{ convo, nextCursor, hasMore }` envelope the SWR
   * loader expects. `convo` is a `ConversationSingleton<true>` (same shape `ai_chat_response.convo` returns), so
   * the client tree ingests it without translation. Page 0 passes no cursor; older pages pass the previous page's
   * `nextCursor`.
   *
   * Ordinals are gapless `0..n-1` per conversation (`@@unique([conversationId, ordinal])`), so pagination is
   * probe-free: order `ordinal: "desc"`, take `take`, and the OLDEST row in the page (`.at(-1)`, smallest ordinal)
   * tells us exactly how many older rows remain — `hasMore = oldestOrdinal > 0`, next cursor = that ordinal. No
   * `take + 1` probe, no count query, no `createdAt` tie-break.
   */
  public async getConversationMessagesPage(
    conversationId: string,
    take = 25,
    cursorOrdinal?: number
  ) {
    const convo = await this.prismaClient.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: {
        messages: {
          where:
            typeof cursorOrdinal !== "undefined"
              ? { ordinal: { lt: cursorOrdinal } }
              : undefined,
          take,
          orderBy: { ordinal: "desc" },
          include: {
            ttsJob: true,
            imageGenJob: true,
            audioGenJob: true,
            messageBlocks: { orderBy: { ordinal: "asc" } },
            attachments: {
              orderBy: { createdAt: "asc" },
              include: { ...this.attachmentInclude }
            }
          }
        },
        conversationSettings: true
      }
    });
    const { messages, ...rest } = convo;
    const s = messages.map(p => {
      const { attachments, ttsJob, ...rest } = p;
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

      const tts = ttsJob
        ? {
            ...ttsJob,
            sizeBytes: ttsJob?.sizeBytes ? Number(ttsJob.sizeBytes) : null
          }
        : undefined;
      return {
        ...rest,
        attachments: att,
        ttsJob: tts
      };
    });

    const conversation = { ...rest, messages: s };
    // Ordered desc, so the last element is the smallest (oldest) ordinal in this page.
    const oldestOrdinal = messages.at(-1)?.ordinal ?? 0;
    const hasMore = oldestOrdinal > 0;
    return {
      convo: conversation satisfies ConversationSingleton<true>,
      nextCursor: hasMore ? oldestOrdinal : null,
      hasMore
    };
  }

  public async handleMetadata({
    params
  }: {
    params: Promise<{
      conversationId: string;
    }>;
  }) {
    const { conversationId } = await params;
    if (!this.isHomeOrNewChat(conversationId)) {
      const title = await this.getTitleByConversationId(conversationId);
      return {
        title
      };
    } else if (conversationId === "home") {
      return {
        title: "Home"
      };
    }
    return {
      title: "New Chat"
    };
  }

  public async getMessagesByConversationIdWithAssets(conversationId: string) {
    const convo = await this.prismaClient.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      include: {
        messages: {
          orderBy: { createdAt: "asc" },
          include: {
            ttsJob: true,
            imageGenJob: true,
            audioGenJob: true,
            messageBlocks: { orderBy: { ordinal: "asc" } },
            attachments: {
              orderBy: { createdAt: "asc" },
              include: { ...this.attachmentInclude }
            }
          }
        },
        conversationSettings: true
      }
    });
    const { messages, ...rest } = convo;
    const s = messages.map(p => {
      const { attachments, ttsJob, ...rest } = p;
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

      const tts = ttsJob
        ? {
            ...ttsJob,
            sizeBytes: ttsJob?.sizeBytes ? Number(ttsJob.sizeBytes) : null
          }
        : undefined;
      return {
        ...rest,
        attachments: att,
        ttsJob: tts
      };
    });
    const conversation = { ...rest, messages: s };
    return conversation satisfies ConversationSingleton<true>;
  }

  public async getTitleByConversationId(conversationId: string) {
    return await this.prismaClient.conversation
      .findUnique({
        where: { id: conversationId },
        select: { title: true }
      })
      .then(t => {
        return t?.title ?? "Untitled";
      });
  }

  public async updateConversationTitle(
    conversationId: string,
    updatedTitle: string
  ) {
    return await this.prismaClient.conversation.update({
      where: { id: conversationId },
      data: { title: updatedTitle }
    });
  }

  public async deleteConversation(conversationId: string) {
    return await this.prismaClient.conversation.delete({
      where: { id: conversationId }
    });
  }
}
