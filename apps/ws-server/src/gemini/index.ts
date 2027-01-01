import type { ChessTurnParams } from "@/chess-engine/types.ts";
import type {
  GeminiRouted,
  ProviderGeminiChatRequestEntity
} from "@/gemini/types.ts";
import type { LocalToolBroker } from "@/local-tools/local-tool-broker.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import { GeminiChessService } from "@/gemini/chess.ts";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type { S3Storage } from "@slipstream/storage-s3";

export class GeminiService extends GeminiChessService {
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
  public async routeGemini(
    target: "CHESS",
    props: ChessTurnParams<"gemini">
  ): Promise<void>;
  public async routeGemini(
    target: "CHAT",
    props: ProviderGeminiChatRequestEntity
  ): Promise<void>;
  public async routeGemini(
    target: "CHESS" | "CHAT",
    props: GeminiRouted<typeof target>
  ) {
    if (target === "CHESS") {
      const { model, ...rest } = props;
      const m = this.handleModelChess(model);
      if (target === "CHESS" && "ply" in rest) {
        return this.handleGeminiChessTurn({ model: m, ...rest });
      }
    } else {
      const { model, ...rest } = props;
      const m = this.handleModel(model);
      if (target === "CHAT" && "msgs" in rest) {
        // the omni ids are video models and nothing else: the model picks the lane
        if (this.prisma.filterForGeminiVideoGenModels(m)) {
          return this.handleGeminiVideoGenRequest({ model: m, ...rest });
        }
        return this.handleGeminiInteractionsRequest({ model: m, ...rest });
      }
    }
  }
}
