import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { GetConversationHydrationPagesParams } from "@/prisma/types.ts";
import { PrismaChatResponseService } from "@/prisma/chat-response.ts";
import type { PrismaDbService } from "@slipstream/db/factory";
import type {
    AttachmentBlockSingleton,
  AttachmentSingleton,
  ConversationSingleton,
  HydrateConversationPage,
  VideoGenJobSingleton
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";

export class PrismaConvoHydrationService extends PrismaChatResponseService {
  constructor(
    prisma: PrismaDbService,
    extractor: ExtractService,
    logger: LoggerService,
    videoGen: VideoGenValidation,
    isProd: boolean
  ) {
    super(prisma, extractor, logger, videoGen, isProd);
  }
  protected CONVERSATION_PAGE_SIZE = 12;
  protected MAX_CONVERSATION_HYDRATE_PAGES = 4;
  protected MAX_CONVERSATION_HYDRATE_TAKE = 50;

  public async *getConversationHydrationPages({
    userId,
    conversationId,
    lowestLoadedOrdinal,
    take = this.CONVERSATION_PAGE_SIZE,
    maxPages = this.MAX_CONVERSATION_HYDRATE_PAGES
  }: GetConversationHydrationPagesParams) {
    if (!Number.isInteger(lowestLoadedOrdinal) || lowestLoadedOrdinal <= 0) {
      return;
    }

    const requestedTake = Number.isInteger(take)
      ? take
      : this.CONVERSATION_PAGE_SIZE;
    const clampedTake = Math.max(
      1,
      Math.min(requestedTake, this.MAX_CONVERSATION_HYDRATE_TAKE)
    );
    const requestedMaxPages = Number.isInteger(maxPages)
      ? maxPages
      : this.MAX_CONVERSATION_HYDRATE_PAGES;
    const clampedMaxPages = Math.max(1, requestedMaxPages);
    const seenCursors = new Set<number>();
    let cursor = lowestLoadedOrdinal;

    for (let pageNumber = 0; pageNumber < clampedMaxPages; pageNumber += 1) {
      if (seenCursors.has(cursor)) break;
      seenCursors.add(cursor);

      const convo = await this.prismaClient.conversation.findFirstOrThrow({
        where: { id: conversationId, userId },
        include: {
          messages: {
            where: { ordinal: { lt: cursor } },
            orderBy: { ordinal: "desc" },
            take: clampedTake,
            include: {
              ttsJob: true,
              messageBlocks: { orderBy: { ordinal: "asc" } },
              imageGenJob: true,
              audioGenJob: true,
              videoGenJob: true,
              attachments: {
                orderBy: { createdAt: "asc" },
                include: {
                  attBlocks: {include: {video: {include: {poster: true}},audio: {include: {poster: true}},document: true, image: true}},
                  videoGenOutput: true,
                  imageGenOutput: true,
                  audioGenOutput: true,
                  inlineImageGenOutput: true
                }
              }
            }
          },
          conversationSettings: true
        }
      });

      const { messages, ...rest } = convo;
      const firstMessage = messages[0];
      const lastMessage = messages.at(-1);
      if (!firstMessage || !lastMessage) break;
      const s = messages.map(p => {
        const { attachments, ttsJob, videoGenJob, ...rest } = p;
        let vidGenJob: null | VideoGenJobSingleton<true>;

        if (videoGenJob) {
          const { costUsdTicks, ...rest } = videoGenJob;
          vidGenJob = {
            costUsdTicks: costUsdTicks ? Number(costUsdTicks) : null,
            ...rest
          };
        } else {
          vidGenJob = null;
        }
        const att = attachments.map(v => {
          const {attBlocks,...restAtt} = v;
          const attBlock = attBlocks.map((v) =>{
            return {
              ...v,
              size: v.size ==null  ? null : Number(v.size),
              audio: v.audio ? {...v.audio, poster: v.audio.poster ?? undefined} : undefined,
              video: v.video ? {...v.video, poster: v.video.poster ?? undefined} : undefined,
              image: v.image ?? undefined,
              document: v.document ?? undefined
            } satisfies AttachmentBlockSingleton<true>
          }) satisfies AttachmentBlockSingleton<true>[]
          const x = {...restAtt, inlineImageGenOutput: restAtt.inlineImageGenOutput ?? undefined, attBlocks: attBlock} satisfies AttachmentSingleton<true>;
          return x
        });

        const tts = ttsJob
          ? {
              ...ttsJob,
              sizeBytes: ttsJob?.sizeBytes ? Number(ttsJob.sizeBytes) : null
            }
          : undefined;
        return {
          ...rest,
          videoGenJob: vidGenJob,
          attachments: att,
          ttsJob: tts
        };
      });
      const c = { ...rest, messages: s } satisfies ConversationSingleton<true>;
      const firstOrdinal = firstMessage.ordinal;
      const lastOrdinal = lastMessage.ordinal;
      const hasMore = lastOrdinal > 0;
      const page = {
        cursor,
        firstOrdinal,
        lastOrdinal,
        convo: c,
        hasMore
      } satisfies HydrateConversationPage;

      yield page;

      if (!hasMore || lastOrdinal >= cursor) break;
      cursor = lastOrdinal;
    }
  }
}
