import type { PrismaDbService } from "@slipstream/db/factory";
import type { AIChatRequestFlexi, ProviderRosters } from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import { PrismaChatRequestWorkupService } from "@/prisma/chat-request-workup.ts";

export class PrismaChatRequestService extends PrismaChatRequestWorkupService {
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
  public async handleAiChatRequest({
    userId,
    batchId,
    provider,
    prompt,
    conversationId,
    ...data
  }: AIChatRequestFlexi<{
    userId: string;
  }>) {
    const { keyId, apiKey } = await this.handleApiKeyLookup(provider, userId);
    const { model, topP, maxTokens, systemPrompt, temperature } = data;
    if (
      this.isAudioGenCapable(provider) &&
      data?.audioGenEnabled === true &&
      model &&
      this.isGeminiLyriaModel(model)
    ) {
      const messageData = {
        provider: this.providerToPrismaFormat(provider),
        senderType: "USER",
        userId,
        userKeyId: keyId,
        model,
        content: prompt,
        audioGenJob: {
          create: {
            model,
            prompt,
            provider: this.providerToPrismaFormat(provider),
            userId,
            stage: "QUEUED",
            systemPrompt,
            keyFingerprint: keyId ?? "server",
            progress: 0
          }
        }
      } as const;
      if (this.isNewChat(conversationId)) {
        if (typeof batchId !== "undefined") {
          /** CREATE, WITH ATTACHMENTS, WITH AUDIO GEN */
          return await this.createWithAttachmentsWithAudioGen({
            batchId,
            create: {
              maxTokens,
              topP,
              enableAssetGen: true,
              systemPrompt,
              temperature
            },
            apiKey,
            keyId,
            messageData,
            userId
          });
        } else {
          /** CREATE, SANS ATTACHMENTS, WITH AUDIO GEN */
          return await this.createSansAttachmentsWithAudioGen({
            apiKey,
            keyId,
            userId,
            messageData,
            create: {
              enableAssetGen: true,
              maxTokens,
              systemPrompt,
              temperature,
              topP
            }
          });
        }
      } else {
        if (typeof batchId !== "undefined") {
          /** UPDATE, WITH ATTACHMENTS, WITH AUDIO GEN */
          return await this.updateWithAttachmentsWithAudioGen({
            apiKey,
            batchId,
            conversationId,
            keyId,
            userId,
            update: {
              enableAssetGen: true,
              maxTokens,
              systemPrompt,
              temperature,
              topP
            },
            messageData
          });
        } else {
          /** UPDATE, SANS ATTACHMENTS, WITH AUDIO GEN */
          return await this.updateSansAttachmentsWithAudioGen({
            conversationId,
            apiKey,
            keyId,
            update: {
              enableAssetGen: true,
              maxTokens,
              systemPrompt,
              temperature,
              topP
            },
            userId,
            messageData
          });
        }
      }
    }
    if (
      this.isVideoGenCapable(provider) &&
      data.videoGenEnabled &&
      model &&
      this.videoGen.isVideoGenModel(model)
    ) {
      const { messageData } = this.handleVideoGenWorkup({
        userId,
        batchId,
        prompt,
        conversationId,
        videoGenEnabled: data.videoGenEnabled,
        provider,
        model,
        hasProviderConfigured: data.hasProviderConfigured,
        apiKey,
        keyId,
        ...data
      });
      if (this.isNewChat(conversationId)) {
        if (typeof batchId !== "undefined") {
          /** CREATE, WITH ATTACHMENTS, WITH VIDEO GEN */
          return await this.createWithAttachmentsWithVideoGen({
            batchId,
            apiKey,
            create: {
              enableAssetGen: true,
              maxTokens,
              systemPrompt,
              temperature,
              topP
            },
            keyId,
            messageData,
            userId
          });
        } else {
          /** CREATE, SANS ATTACHMENTS, WITH VIDEO GEN */
          return await this.createSansAttachmentsWithVideoGen({
            apiKey,
            create: {
              enableAssetGen: true,
              maxTokens,
              systemPrompt,
              temperature,
              topP
            },
            keyId,
            messageData,
            userId
          });
        }
      } else {
        if (typeof batchId !== "undefined") {
          /** UPDATE, WITH ATTACHMENTS, WITH VIDEO GEN */
          return await this.updateWithAttachmentsWithVideoGen({
            apiKey,
            batchId,
            conversationId,
            keyId,
            messageData,
            update: {
              enableAssetGen: true,
              maxTokens,
              systemPrompt,
              temperature,
              topP
            },
            userId
          });
        } else {
          /** UPDATE, SANS ATTACHMENTS, WITH VIDEO GEN */
          return await this.updateSansAttachmentsWithVideoGen({
            apiKey,
            conversationId,
            keyId,
            messageData,
            userId,
            update: {
              enableAssetGen: true,
              maxTokens,
              systemPrompt,
              temperature,
              topP
            }
          });
        }
      }
    }
    if (
      this.isImgGenCapable(provider) &&
      data.imgGenEnabled &&
      model &&
      this.imgGenCapableModel(model)
    ) {
      const { messageData } = this.handleImgGenWorkup({
        userId: userId,
        batchId,
        prompt,
        conversationId,
        imgGenEnabled: data.imgGenEnabled,
        provider,
        model,
        hasProviderConfigured: data.hasProviderConfigured,
        apiKey,
        keyId,
        ...data
      });
      /** CREATE */
      if (this.isNewChat(conversationId)) {
        if (typeof batchId !== "undefined") {
          /** CREATE, WITH ATTACHMENTS, WITH IMAGE GEN */
          return await this.createWithAttachmentsWithImgGen({
            batchId,
            create: {
              maxTokens,
              topP,
              enableAssetGen: true,
              systemPrompt,
              temperature
            },

            apiKey,
            keyId,
            messageData,
            userId
          });
        } else {
          /** CREATE, SANS ATTACHMENTS, WITH IMAGE GEN */
          return await this.createSansAttachmentsWithImgGen({
            create: {
              maxTokens,
              enableAssetGen: true,
              systemPrompt,
              temperature,
              topP
            },
            apiKey,
            keyId,
            messageData,
            userId
          });
        }
      } else {
        if (typeof batchId !== "undefined") {
          /** UPDATE, WITH ATTACHMENTS, WITH IMAGE GEN */
          return await this.updateWithAttachmentsWithImgGen({
            apiKey,
            batchId,
            conversationId,
            update: {
              enableAssetGen: true,
              maxTokens,
              systemPrompt,
              temperature,
              topP
            },
            keyId,
            messageData,
            userId
          });
        } else {
          /** UPDATE, SANS ATTACHMENTS, WITH IMAGE GEN */
          return await this.updateSansAttachmentsWithImgGen({
            apiKey,
            conversationId,
            keyId,
            messageData,
            update: {
              enableAssetGen: true,
              maxTokens,
              systemPrompt,
              temperature,
              topP
            },
            userId
          });
        }
      }
    }
    if (conversationId === "new-chat" && model) {
      if (typeof batchId !== "undefined") {
        /** CREATE, WITH ATTACHMENTS */
        return await this.createWithAttachments({
          apiKey,
          batchId,
          create: { maxTokens, systemPrompt, temperature, topP },
          keyId,
          prompt,
          provider,
          userId,
          model
        });
      } else {
        /** CREATE, SANS ATTACHMENTS */
        return await this.createSansAttachments({
          apiKey,
          create: { maxTokens, systemPrompt, temperature, topP },
          keyId,
          prompt,
          provider,
          userId,
          model
        });
      }
    } else {
      /** UPDATE, WITH ATTACHMENTS */
      if (typeof batchId !== "undefined") {
        return await this.updateWithAttachments({
          apiKey,
          batchId,
          conversationId,
          keyId,
          prompt,
          provider,
          update: { maxTokens, systemPrompt, temperature, topP },
          userId,
          model
        });
      } else {
        /** UPDATE, SANS ATTACHMENTS */
        return await this.updateSansAttachments({
          apiKey,
          conversationId,
          keyId,
          prompt,
          provider,
          update: { maxTokens, systemPrompt, temperature, topP },
          userId,
          model
        });
      }
    }
  }
}
