import type { ImageCompatService } from "@/image/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type { ProviderService } from "@/providers/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { TTSService } from "@/tts/index.ts";
import type {
  BigIntToCompatProps,
  HandleAiChatRequestRT
} from "@/types/index.ts";
import type { WSServer } from "@/ws-server/index.ts";
import type { Responses } from "openai/resources";
import type { WebSocket } from "ws";
import { ResolverAssetCompleteService } from "@/resolver/asset-complete.ts";
import type { S3Storage } from "@slipstream/storage-s3";
import type {
  EventTypeMap,
  MessageSingleton,
  Provider
} from "@slipstream/types";

export class ResolverChatUtilsService extends ResolverAssetCompleteService {
  constructor(
    wsServer: WSServer,
    providers: ProviderService,
    s3Service: S3Storage,
    region: string,
    imgCompatService: ImageCompatService,
    userVectorStore: UserStoreVectorService,
    xaiManagementApikey: string,
    logger: LoggerService,
    ttsService: TTSService
  ) {
    super(
      wsServer,
      providers,
      s3Service,
      region,
      imgCompatService,
      userVectorStore,
      xaiManagementApikey,
      logger,
      ttsService
    );
  }

  /**
   * Setter wiring (wsServer.setResolver precedent) — the memory service is
   * constructed alongside the providers in src/index.ts; threading a tenth
   * constructor arg through the whole resolver chain isn't worth the churn.
   */
  protected memoryService?: ConversationMemoryVectorService;

  public setMemoryService(memoryService: ConversationMemoryVectorService) {
    this.memoryService = memoryService;
  }

  /** watermark-driven and idempotent — safe to fire on every completed turn */
  protected scheduleConversationMemoryIndexing(
    conversationId: string,
    userId: string,
    conversationTitle?: string | null
  ) {
    const memory = this.memoryService;
    if (!memory) return;
    void memory
      .onTurnPersisted(conversationId, userId, conversationTitle)
      .catch(err => {
        this.logger.warn(
          { conversationId, err: this.wsServer.prisma.safeErrMsg(err) },
          "memory indexing schedule failed"
        );
      });
  }

  protected scheduleUserStoreIndexing(message: MessageSingleton<true>) {
    void this.userVectorStore
      .indexMessageAttachments(message)
      .then(results => {
        for (const result of results) {
          if (!result.ok) {
            this.logger.debug(
              { attachmentId: result.attachmentId, reason: result.reason },
              "skip indexing"
            );
          }
        }
      })
      .catch(err => {
        this.logger.warn(
          { messageId: message.id, err: this.wsServer.prisma.safeErrMsg(err) },
          "indexing failed"
        );
      });
  }

  protected handleAIChatRequestIndexing(
    msgs: MessageSingleton<true>[],
    requestMessageId: string | undefined
  ) {
    if (!requestMessageId) return;
    const requestMsg = msgs.find(m => m.id === requestMessageId);
    if (!requestMsg || requestMsg.attachments.length === 0) return;
    this.scheduleUserStoreIndexing(requestMsg);
  }

  public async titleGenUtil<
    const T extends "ai_chat_request" | "image_gen_request"
  >(
    type: T,
    {
      messages,
      prompt
    }: BigIntToCompatProps<typeof type>["rt"] & {
      prompt: string;
    }
  ) {
    const content = Array.of<Responses.ResponseInputContent>();
    const msgs = messages?.[0];

    const openaiSvc = this.providers.getInstance("openai");
    const openai = openaiSvc.getClient();

    if (msgs?.attachments) {
      for (const t of msgs.attachments) {
        if (typeof t !== "undefined") {
          const {
            mime,
            compatMime,
            compatCdnUrl,
            compatStatus,
            cdnUrl,
            assetType
          } = t;
          if (compatStatus != null && cdnUrl != null && mime != null) {
            const file_url =
              compatStatus === "ACTIVE" && compatCdnUrl != null
                ? compatCdnUrl
                : cdnUrl;
            const mimeType =
              compatStatus === "ACTIVE" && compatMime != null
                ? compatMime
                : mime;
            if (mimeType === "application/pdf" && assetType === "DOCUMENT") {
              content.push({ type: "input_file", file_url });
            }
            if (mimeType.startsWith("image") && assetType === "IMAGE") {
              content.push({
                type: "input_image",
                image_url: file_url,
                detail: "auto"
              });
            }
          }
        }
        break;
      }
      const text =
        msgs.messageBlocks?.map(t => t.content).join("\n") ?? msgs.content;
      content.push({ type: "input_text", text });
      try {
        const res = await openai.responses.create({
          model: "gpt-5.6-luna",
          store: false,
          reasoning: { effort: "medium" },
          instructions: `Generate a creative & descriptive yet concise title  ( **MAX 7-10 words** ) for this user-submitted-prompt and any attachments. Do **not** wrap the generated title in quotes.`,
          temperature: 1,
          input: [
            {
              role: "system",
              content:
                "Generate a creative & descriptive yet concise title ( **MAX 7-10 words** ) for this user-submitted-prompt and any attachments. Do **not** wrap the generated title in quotes."
            },
            { role: "user", content } as const
          ]
        });
        const title = res.output_text;
        console.log(`1. ` + title);
        return this.wsServer.prisma.sanitizeTitle(title);
      } catch {
        /**fall through */
      }
    }
    const text =
      msgs?.messageBlocks?.map(t => t.content).join("\n") ??
      msgs?.content ??
      prompt;
    content.push({ type: "input_text", text });
    try {
      const res = await openai.responses.create({
        model: "gpt-5.6-luna",
        store: false,
        reasoning: { effort: "medium" },
        instructions:
          "Generate a creative & descriptive yet concise title ( **MAX 7-10 words** ) for this user-submitted-prompt and any attachments. Do **not** wrap the generated title in quotes.",
        temperature: 1,
        input: [
          {
            role: "system",
            content:
              "Generate a creative & descriptive yet concise title ( **MAX 7-10 words** ) for this user-submitted-prompt and any attachments. Do **not** wrap the generated title in quotes."
          },
          { role: "user", content } as const
        ]
      });
      const title = res.output_text;
      console.log(`2. ` + title);
      return this.wsServer.prisma.sanitizeTitle(title);
    } catch {
      /**fall through */
    }
  }

  protected getCurrentMsgAttCounts(res: HandleAiChatRequestRT) {
    const userMsgAttCounts = {
      imgCounts: 0,
      docCounts: 0,
      audioCounts: 0,
      videoCounts: 0
    };
    const reqMsgId = res.requestMessageId;
    if (!res.requestMessageId) {
      const { docCounts, imgCounts, audioCounts, videoCounts } =
        userMsgAttCounts;
      return { docCounts, imgCounts, audioCounts, videoCounts };
    }
    const findMsgBoundAtts = res.messages.findLastIndex(t => t.id === reqMsgId);
    if (findMsgBoundAtts === -1) {
      this.logger.warn(
        `${reqMsgId} returned -1 when filtered for a match via findLastIndex....`
      );
      const { docCounts, imgCounts, audioCounts, videoCounts } =
        userMsgAttCounts;
      return { docCounts, imgCounts, audioCounts, videoCounts };
    } else {
      const userMsg = res.messages[findMsgBoundAtts];
      if (userMsg?.attachments) {
        const v = userMsg.attachments.filter(o => o.assetType === "IMAGE");
        const d = userMsg.attachments.filter(o => o.assetType === "DOCUMENT");
        const video = userMsg.attachments.filter(o => o.assetType === "VIDEO");
        const a = userMsg.attachments.filter(o => o.assetType === "AUDIO");
        userMsgAttCounts.imgCounts = v.length;
        userMsgAttCounts.docCounts = d.length;
        userMsgAttCounts.videoCounts = video.length;
        userMsgAttCounts.audioCounts = a.length;
      } else {
        userMsgAttCounts.imgCounts = 0;
        userMsgAttCounts.docCounts = 0;
        userMsgAttCounts.videoCounts = 0;
        userMsgAttCounts.audioCounts = 0;
      }
    }
    const { docCounts, imgCounts, audioCounts, videoCounts } = userMsgAttCounts;
    return { imgCounts, docCounts, audioCounts, videoCounts };
  }

  protected async handleFreeMsgQuota(
    ws: WebSocket,
    userId: string,
    conversationIdInitial: string,
    userMsgId: string,
    provider?: Provider,
    model?: string,
    systemPrompt?: string,
    temperature?: number,
    topP?: number
  ) {
    try {
      const MAX_FREE_MSGS_PER_24H = 25;
      const used = await this.wsServer.prisma.countFallbackUserMessages(
        userId,
        24 * 60 * 60 * 1000
      );
      if (used >= MAX_FREE_MSGS_PER_24H) {
        const friendly =
          `Free tier limit reached: You have sent ${used} messages in the last 24 hours using default API keys. ` +
          `To continue without limits, add your own API key in Settings.`;
        const errEvt = {
          type: "ai_chat_error" as const,
          provider,
          conversationId: conversationIdInitial,
          model,
          systemPrompt,
          temperature,
          topP,
          title: this.wsServer.prisma.formatProvider(provider),
          userId,
          userMsgId,
          done: true,
          message: friendly
        } satisfies EventTypeMap["ai_chat_error"];

        // Notify the requesting client immediately
        ws.send(JSON.stringify(errEvt));

        // Best-effort notify via Redis on the user channel
        void this.wsServer.redis.publishTypedEvent(
          this.redisChannels.user(userId),
          "ai_chat_error",
          errEvt
        );

        return; // stop processing
      }
    } catch (e) {
      // If the guardrail check fails for any reason, fall through to normal handling
      console.warn(
        "rate-limit check failed",
        this.wsServer.prisma.safeErrMsg(e)
      );
    }
  }
}
