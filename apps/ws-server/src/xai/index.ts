import type { ChessTurnParams } from "@/chess-engine/types.ts";
import type { LocalToolBroker } from "@/local-tools/local-tool-broker.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { ProviderChatRequestEntity } from "@/types/index.ts";
import type { GrokRouted } from "@/xai/types.ts";
import { GrokResponsesChessService } from "@/xai/chess.ts";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type { S3Storage } from "@slipstream/storage-s3";

export class xAIService extends GrokResponsesChessService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    redis: EnhancedRedisPubSub,
    s3: S3Storage,
    userStore: UserStoreVectorService,
    memoryService: ConversationMemoryVectorService,
    apiKey: string,
    managementKey: string,
    localToolBroker: LocalToolBroker
  ) {
    super(
      redis,
      s3,
      logger,
      prisma,
      userStore,
      memoryService,
      apiKey,
      managementKey,
      localToolBroker
    );
  }
  public async routeXai(
    target: "CHESS",
    props: ChessTurnParams<"grok">
  ): Promise<void>;
  public async routeXai(
    target: "CHAT",
    props: ProviderChatRequestEntity
  ): Promise<void>;
  public async routeXai(
    target: "CHESS" | "CHAT",
    props: GrokRouted<typeof target>
  ) {
    if (target === "CHESS") {
      const { model, ...rest } = props;
      const m = this.handleModelChess(model);
      // seatLane lets only chat models through: anything else here is a wiring fault
      if (typeof m === "undefined")
        throw new Error(`${model} cannot sit at the board`);
      if (target === "CHESS" && "ply" in rest) {
        return this.handleGrokChessTurn({ model: m, ...rest });
      }
    } else {
      const { model, ...rest } = props;
      if (!model || !this.prisma.isGrokModel(model)) {
        throw new Error(
          typeof model === "undefined"
            ? `no model passed to routeXai`
            : `non-grok model passed to routeXai ${model}`
        );
      }
      if (target === "CHAT" && "msgs" in rest) {
        if (this.prisma.isGrokImgModel(model)) {
          return this.handleGrokImageGenRequest({ model, ...rest });
        } else {
          return this.handleGrokResponsesApiRequest({
            management_api_key: this.xaiManagementKey,
            model,
            ...rest
          });
        }
      }
    }
  }
}
