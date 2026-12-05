import type { PrismaDbService } from "@slipstream/db/factory";
import type { ProviderRosters } from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type {
  CreateSansAttachmentsWithAudioGenProps,
  CreateWithAttachmentsWithAudioGenProps,
  UpdateSansAttachmentsWithAudioGenProps,
  UpdateWithAttachmentsWithAudioGenProps
} from "@/types/index.ts";
import { PrismaChatRequestWorkupVideoService } from "@/prisma/chat-request-workup-video.ts";

export class PrismaChatRequestWorkupAudioService extends PrismaChatRequestWorkupVideoService {
  constructor(
    prisma: PrismaDbService,
    extractor: ExtractService,
    logger: LoggerService,
    videoGen: VideoGenValidation,
    roster: ProviderRosters,
    isProd: boolean
  ) {
    super(prisma, extractor, logger, videoGen, roster, isProd);
  }
  protected async createSansAttachmentsWithAudioGen({
    create,
    messageData,
    userId,
    apiKey,
    keyId
  }: CreateSansAttachmentsWithAudioGenProps) {
    const conversationSettings = { create };

    const convo = await this.prismaClient.conversation.create({
      data: {
        userId,
        userKeyId: keyId,
        conversationSettings
      }
    });
    const p = await this.prismaClient.conversation.update({
      where: { id: convo.id },
      include: { ...this.convoInclude },
      data: {
        messages: {
          create: {
            ...messageData,
            ordinal: 0,
            messageBlocks: {
              create: {
                content: messageData.content,
                conversationId: convo.id,
                ordinal: 0,
                type: "TEXT"
              }
            }
          }
        }
      }
    });

    return this.handleChatReqNestedConvoRT({
      convo: p,
      requestType: "audio_gen_request",
      apiKey
    });
  }

  protected async createWithAttachmentsWithAudioGen({
    batchId,
    create,
    messageData,
    userId,
    apiKey,
    keyId
  }: CreateWithAttachmentsWithAudioGenProps) {
    const { connectById, withAssetInfo } =
      await this.handleAiChatReqCreateConAttachments({ userId, batchId });
    const convo = await this.prismaClient.conversation.create({
      data: {
        userId,
        userKeyId: keyId,
        conversationSettings: { create }
      }
    });

    const createConvo = await this.prismaClient.conversation.update({
      where: { id: convo.id },
      include: { ...this.convoInclude },
      data: {
        attachments: { connect: connectById },
        messages: {
          create: {
            ordinal: 0,
            messageBlocks: {
              create: {
                content: messageData.content,
                conversationId: convo.id,
                ordinal: 0,
                type: "TEXT"
              }
            },
            attachments: { connect: connectById },
            ...messageData
          }
        }
      }
    });

    return this.handleChatReqNestedConvoRT({
      convo: createConvo,
      requestType: "audio_gen_request",
      apiKey,
      withAssetInfo
    });
  }

  protected async updateWithAttachmentsWithAudioGen({
    apiKey,
    batchId,
    conversationId,
    update,
    keyId,
    messageData,
    userId
  }: UpdateWithAttachmentsWithAudioGenProps) {
    const conversationSettings = {
      update
    } as const;
    const { connectById, ordinal, withAssetInfo } =
      await this.handleUpdateConnectWithAttachments(
        batchId,
        conversationId,
        userId
      );
    const updateConvo = await this.prismaClient.conversation.update({
      include: { ...this.convoInclude },
      where: { id: conversationId },
      data: {
        attachments: { connect: connectById },
        messages: {
          create: {
            ...messageData,
            ordinal,
            messageBlocks: {
              create: {
                content: messageData.content,
                conversationId,
                ordinal: 0,
                type: "TEXT"
              }
            },
            attachments: { connect: connectById }
          }
        },
        conversationSettings,
        userId,
        userKeyId: keyId
      }
    });

    return this.handleChatReqNestedConvoRT({
      convo: updateConvo,
      requestType: "audio_gen_request",
      apiKey,
      withAssetInfo
    });
  }

  protected async updateSansAttachmentsWithAudioGen({
    apiKey,
    conversationId,
    keyId,
    messageData,
    update,
    userId
  }: UpdateSansAttachmentsWithAudioGenProps) {
    const conversationSettings = {
      update
    } as const;

    const ordinal = await this.convoCount(conversationId);
    const pr = await this.prismaClient.conversation.update({
      include: { ...this.convoInclude },
      where: { id: conversationId },
      data: {
        messages: {
          create: {
            ...messageData,
            ordinal,
            messageBlocks: {
              create: {
                content: messageData.content,
                conversationId,
                ordinal: 0,
                type: "TEXT"
              }
            }
          }
        },
        conversationSettings,
        userId,
        userKeyId: keyId
      }
    });

    return this.handleChatReqNestedConvoRT({
      convo: pr,
      requestType: "audio_gen_request",
      apiKey
    });
  }
}
