import type { PrismaDbService } from "@slipstream/db/factory";
import type { ProviderRosters } from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import type {
  MessageBlockCreateNestedManyWithoutMessageInput,
  MessageUpdateManyWithoutConversationNestedInput
} from "@slipstream/db/node/generated/models";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type {
  CreateSansAttachmentsWithVideoGenProps,
  CreateWithAttachmentsWithVideoGenProps,
  UpdateSansAttachmentsWithVideoGenProps,
  UpdateWithAttachmentsWithVideoGenProps
} from "@/types/index.ts";
import { PrismaAttachmentService } from "@/prisma/attachment.ts";

export class PrismaChatRequestWorkupVideoService extends PrismaAttachmentService {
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

  protected async createWithAttachmentsWithVideoGen({
    apiKey,
    batchId,
    create,
    keyId,
    messageData,
    userId
  }: CreateWithAttachmentsWithVideoGenProps) {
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
      requestType: "video_gen_request",
      apiKey,
      withAssetInfo
    });
  }

  protected async createSansAttachmentsWithVideoGen({
    apiKey,
    create,
    keyId,
    messageData,
    userId
  }: CreateSansAttachmentsWithVideoGenProps) {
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
            } satisfies MessageBlockCreateNestedManyWithoutMessageInput,
            ...messageData
          }
        } satisfies MessageUpdateManyWithoutConversationNestedInput
      }
    });

    return this.handleChatReqNestedConvoRT({
      convo: createConvo,
      requestType: "video_gen_request",
      apiKey
    });
  }

  protected async updateSansAttachmentsWithVideoGen({
    apiKey,
    conversationId,
    update,
    keyId,
    messageData,
    userId
  }: UpdateSansAttachmentsWithVideoGenProps) {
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
      requestType: "video_gen_request",
      apiKey
    });
  }
  protected async updateWithAttachmentsWithVideoGen({
    apiKey,
    batchId,
    conversationId,
    keyId,
    messageData,
    update,
    userId
  }: UpdateWithAttachmentsWithVideoGenProps) {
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
      requestType: "video_gen_request",
      apiKey,
      withAssetInfo
    });
  }
}
