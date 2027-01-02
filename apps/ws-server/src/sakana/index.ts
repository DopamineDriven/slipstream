import type { ChessTurnParams } from "@/chess-engine/types.ts";
import type { LocalToolBroker } from "@/local-tools/local-tool-broker.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type {
  SakanaProviderChatRequestEntity,
  SakanaRouted,
  SakanaRouteRequestEntity
} from "@/sakana/types.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import { SakanaChessService } from "@/sakana/chess.ts";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type { S3Storage } from "@slipstream/storage-s3";

export class SakanaService extends SakanaChessService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    userStoreVector: UserStoreVectorService,
    s3: S3Storage,
    memoryService: ConversationMemoryVectorService,
    redis: EnhancedRedisPubSub,
    apiKey: string,
    localToolBroker: LocalToolBroker
  ) {
    super(
      logger,
      prisma,
      userStoreVector,
      s3,
      memoryService,
      redis,
      apiKey,
      localToolBroker
    );
  }

  public async routeSakana(
    target: "CHESS",
    props: ChessTurnParams<"sakana">
  ): Promise<void>;
  public async routeSakana(
    target: "CHAT",
    props: SakanaRouteRequestEntity
  ): Promise<void>;
  public async routeSakana(
    target: "CHESS" | "CHAT",
    props: SakanaRouted<typeof target>
  ) {
    if (target === "CHESS") {
      const { model, ...rest } = props;
      const m = this.handleModelChess(model);
      if (target === "CHESS" && "ply" in rest) {
        return this.handleSakanaChessTurn({ model: m, ...rest });
      }
    } else {
      const { model, ...rest } = props;
      if (!model || !this.prisma.isSakanaModel(model)) return;
      if (target === "CHAT" && "msgs" in rest) {
        return await this.handleSakanaAiChatRequest({
          ...rest,
          model
        } satisfies SakanaProviderChatRequestEntity);
      }
    }
  }
}
