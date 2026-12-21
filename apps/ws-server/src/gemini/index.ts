import type { ProviderGeminiChatRequestEntity } from "@/gemini/types.ts";
import type { LocalToolBroker } from "@/local-tools/local-tool-broker.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import { GeminiInteractionsSseService } from "@/gemini/interactions-sse.ts";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type { S3Storage } from "@slipstream/storage-s3";

export class GeminiService extends GeminiInteractionsSseService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    store: UserStoreVectorService,
    redis: EnhancedRedisPubSub,
    s3: S3Storage,
    memoryStore: ConversationMemoryVectorService,
    apiKey: string,
    localToolBroker: LocalToolBroker
  ) {
    super(
      logger,
      prisma,
      store,
      redis,
      s3,
      memoryStore,
      apiKey,
      localToolBroker
    );
  }

  protected handleModel(m: string | undefined) {
    if (!m || !this.prisma.filterForGemini(m))
      return "gemini-3.1-pro-preview" as const;
    else return m;
  }
  public async routeGemini({
    model,
    ...rest
  }: ProviderGeminiChatRequestEntity) {
    const m = this.handleModel(model);
    // the omni ids are video models and nothing else: the model picks the lane
    if (this.prisma.filterForGeminiVideoGenModels(m)) {
      return this.handleGeminiVideoGenRequest({ model: m, ...rest });
    }
    return this.handleGeminiInteractionsRequest({ model: m, ...rest });
  }
}
