import type {
  AnthropicRouted,
  ProviderAnthropicChatRequestEntity
} from "@/anthropic/types.ts";
import type { ChessTurnParams } from "@/chess-engine/types.ts";
import type { LocalToolBroker } from "@/local-tools/local-tool-broker.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { ToolCatalogService } from "@/tool-catalog/index.ts";
import { AnthropicChessService } from "@/anthropic/chess.ts";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";

export class AnthropicService extends AnthropicChessService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    userStoreVector: UserStoreVectorService,
    memoryService: ConversationMemoryVectorService,
    toolCatalog: ToolCatalogService,
    redis: EnhancedRedisPubSub,
    localToolBroker: LocalToolBroker,
    apiKey: string
  ) {
    super(
      logger,
      prisma,
      userStoreVector,
      memoryService,
      toolCatalog,
      redis,
      localToolBroker,
      apiKey
    );
  }
  public async routeAnthropic(
    target: "CHESS",
    props: ChessTurnParams<"anthropic">
  ): Promise<void>;
  public async routeAnthropic(
    target: "CHAT",
    props: ProviderAnthropicChatRequestEntity
  ): Promise<void>;
  public async routeAnthropic(
    target: "CHESS" | "CHAT",
    props: AnthropicRouted<typeof target>
  ) {
    if (target === "CHESS") {
      const { model, ...rest } = props;
      const m = this.handleModelChess(model);
      if (target === "CHESS" && "ply" in rest) {
        return this.handleAnthropicChessTurn({ model: m, ...rest });
      }
    } else {
      const { model, ...rest } = props;
      const m = this.handleModel(model);
      if (target === "CHAT" && "msgs" in rest) {
        return this.handleAnthropicAiChatRequest({ model: m, ...rest });
      }
    }
  }
}
