import type { PrismaDbService } from "@slipstream/db/factory";
import type { AIChatRequestFlexi } from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import { PrismaChatRequestWorkupService } from "@/prisma/chat-request-workup.ts";
import { isCuid } from "@paralleldrive/cuid2";

export class PrismaChatRequestService extends PrismaChatRequestWorkupService {
  constructor(
    prisma: PrismaDbService,
    extractor: ExtractService,
    logger: LoggerService,
    videoGen: VideoGenValidation,
    isProd: boolean
  ) {
    super(prisma, extractor, logger, videoGen, isProd);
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
    const isNewChat = data.isNewChat === true || this.isNewChat(conversationId);
    // the sentinel leaves the id to the schema default; an id the client
    // minted is used as sent
    const id = this.isNewChat(conversationId) ? undefined : conversationId;
    // client input headed for a primary key: shape first
    if (isNewChat && typeof id !== "undefined" && !isCuid(id)) {
      throw new Error(`malformed conversation id ${id}`);
    }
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
      if (isNewChat) {
        if (typeof batchId !== "undefined") {
          /** CREATE, WITH ATTACHMENTS, WITH AUDIO GEN */
          return await this.createWithAttachmentsWithAudioGen({
            id,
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
            id,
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
      if (isNewChat) {
        if (typeof batchId !== "undefined") {
          /** CREATE, WITH ATTACHMENTS, WITH VIDEO GEN */
          return await this.createWithAttachmentsWithVideoGen({
            id,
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
            id,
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
      if (isNewChat) {
        if (typeof batchId !== "undefined") {
          /** CREATE, WITH ATTACHMENTS, WITH IMAGE GEN */
          return await this.createWithAttachmentsWithImgGen({
            id,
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
            id,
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
    if (isNewChat && model) {
      if (typeof batchId !== "undefined") {
        /** CREATE, WITH ATTACHMENTS */
        return await this.createWithAttachments({
          id,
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
          id,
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
