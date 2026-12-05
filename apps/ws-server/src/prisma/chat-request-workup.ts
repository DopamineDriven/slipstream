import type { PrismaDbService } from "@slipstream/db/factory";
import type { ProviderRosters } from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type {
  CreateSansAttachmentsProps,
  CreateWithAttachmentsProps,
  UpdateSansAttachmentsProps,
  UpdateWithAttachmentsProps
} from "@/types/index.ts";
import { PrismaChatRequestWorkupImgGenService } from "@/prisma/chat-request-workup-img-gen.ts";

export class PrismaChatRequestWorkupService extends PrismaChatRequestWorkupImgGenService {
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
  protected async createSansAttachments({
    apiKey,
    create,
    keyId,
    prompt,
    provider,
    userId,
    model
  }: CreateSansAttachmentsProps) {
    const convo = await this.prismaClient.conversation.create({
      data: {
        userId,
        userKeyId: keyId,
        conversationSettings: { create }
      }
    });
    const p = await this.prismaClient.conversation.update({
      where: { id: convo.id },
      include: { ...this.convoInclude },
      data: {
        messages: {
          create: {
            ordinal: 0,
            messageBlocks: {
              create: {
                content: prompt,
                conversationId: convo.id,
                ordinal: 0,
                type: "TEXT"
              }
            },
            content: prompt,
            provider: this.providerToPrismaFormat(provider),
            senderType: "USER",
            model,
            userId,
            userKeyId: keyId
          }
        }
      }
    });
    return this.handleChatReqNestedConvoRT({
      convo: p,
      requestType: "ai_chat_request",
      apiKey
    });
  }

  protected async createWithAttachments({
    batchId,
    create,
    prompt,
    userId,
    apiKey,
    keyId,
    provider,
    model
  }: CreateWithAttachmentsProps) {
    const { connectById, withAssetInfo } =
      await this.handleAiChatReqCreateConAttachments({ userId, batchId });
    const conversationSettings = { create };
    const convo = await this.prismaClient.conversation.create({
      data: {
        userId,
        userKeyId: keyId,
        conversationSettings
      }
    });
    const dat = await this.prismaClient.conversation.update({
      where: { id: convo.id },
      include: { ...this.convoInclude },
      data: {
        attachments: { connect: connectById },
        messages: {
          create: {
            ordinal: 0,
            attachments: { connect: connectById },
            messageBlocks: {
              create: {
                content: prompt,
                conversationId: convo.id,
                ordinal: 0,
                type: "TEXT"
              }
            },
            content: prompt,
            provider: this.providerToPrismaFormat(provider),
            senderType: "USER",
            model: model ?? null,
            userId,
            userKeyId: keyId
          }
        }
      }
    });
    return this.handleChatReqNestedConvoRT({
      convo: dat,
      requestType: "ai_chat_request",
      apiKey,
      withAssetInfo
    });
  }

  protected async updateWithAttachments({
    apiKey,
    batchId,
    conversationId,
    update,
    keyId,
    prompt,
    provider,
    userId,
    model
  }: UpdateWithAttachmentsProps) {
    const { connectById, ordinal, withAssetInfo } =
      await this.handleUpdateConnectWithAttachments(
        batchId,
        conversationId,
        userId
      );
    const d = await this.prismaClient.conversation.update({
      include: { ...this.convoInclude },
      where: { id: conversationId },
      data: {
        attachments: { connect: connectById },
        messages: {
          create: {
            ordinal,
            messageBlocks: {
              create: {
                content: prompt,
                conversationId,
                ordinal: 0,
                type: "TEXT"
              }
            },
            attachments: { connect: connectById },
            content: prompt,
            senderType: "USER",
            provider: this.providerToPrismaFormat(provider),
            model,
            userId,
            userKeyId: keyId
          }
        },
        conversationSettings: {
          update
        },
        userId,
        userKeyId: keyId
      }
    });
    return this.handleChatReqNestedConvoRT({
      convo: d,
      requestType: "ai_chat_request",
      apiKey,
      withAssetInfo
    });
  }

  protected async updateSansAttachments({
    apiKey,
    keyId,
    prompt,
    provider,
    update,
    userId,
    model,
    conversationId
  }: UpdateSansAttachmentsProps) {
    const ordinal = await this.convoCount(conversationId);
    const pr = await this.prismaClient.conversation.update({
      include: { ...this.convoInclude },
      where: { id: conversationId },
      data: {
        messages: {
          create: {
            ordinal,
            messageBlocks: {
              create: {
                content: prompt,
                conversationId,
                ordinal: 0,
                type: "TEXT"
              }
            },
            content: prompt,
            senderType: "USER",
            provider: this.providerToPrismaFormat(provider),
            model,
            userId,
            userKeyId: keyId
          }
        },
        conversationSettings: {
          update
        },
        userId,
        userKeyId: keyId
      }
    });
    return this.handleChatReqNestedConvoRT({
      convo: pr,
      requestType: "ai_chat_request",
      apiKey
    });
  }
}
