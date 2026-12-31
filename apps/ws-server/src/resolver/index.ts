import type { ChessEngineService } from "@/chess-engine/index.ts";
import type { ImageCompatService } from "@/image/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ProviderService } from "@/providers/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { STTService } from "@/stt/index.ts";
import type { TTSService } from "@/tts/index.ts";
import type { WSServer } from "@/ws-server/index.ts";
import { ResolverDispatchService } from "@/resolver/dispatch.ts";
import type { S3Storage } from "@slipstream/storage-s3";

/**
 * **Inheritance chain**
 *
 * [*parent*]
 *
 * `@/resolver/index.ts`
 *
 *  &uarr;
 *
 * `@/resolver/dispatch.ts`
 *
 *  &uarr;
 *
 * `@/resolver/connection.ts`
 *
 *  &uarr;
 *
 * `@/resolver/cli-recent-convos.ts`
 *
 *  &uarr;
 *
 * `@/resolver/cli-config-hydrate.ts`
 *
 *  &uarr;
 *
 * `@/resolver/cli-config-update.ts`
 *
 *  &uarr;
 *
 * `@/resolver/local-tool-result.ts`
 *
 *  &uarr;
 *
 * `@/resolver/convo-list.ts`
 *
 *  &uarr;
 *
 * `@/resolver/convo-hydration.ts`
 *
 *  &uarr;
 *
 * `@/resolver/chat.ts`
 *
 *  &uarr;
 *
 * `@/resolver/tts.ts`
 *
 *  &uarr;
 *
 * `@/resolver/stt.ts`
 *
 *  &uarr;
 *
 * `@/resolver/chat-utils.ts`
 *
 *  &uarr;
 *
 * `@/resolver/asset-removed-post-completion.ts`
 *
 *  &uarr;
 *
 * `@/resolver/asset-removed-in-flight.ts`
 *
 *  &uarr;
 *
 * `@/resolver/asset-complete.ts`
 *
 *  &uarr;
 *
 * `@/resolver/asset-attach-or-paste.ts`
 *
 *  &uarr;
 *
 * `@/resolver/attachment-hydration.ts`
 *
 *  &uarr;
 *
 * `@/resolver/asset-compat.ts`
 *
 *  &uarr;
 *
 * `@/resolver/utils.ts`
 *
 * [*child*]
 */
export class Resolver extends ResolverDispatchService {
  constructor(
    wsServer: WSServer,
    providers: ProviderService,
    s3Service: S3Storage,
    region: string,
    imgCompatService: ImageCompatService,
    userVectorStore: UserStoreVectorService,
    xaiManagementApikey: string,
    logger: LoggerService,
    ttsService: TTSService,
    sttService: STTService,
    chessEngine: ChessEngineService
  ) {
    super(
      wsServer,
      providers,
      s3Service,
      region,
      imgCompatService,
      userVectorStore,
      xaiManagementApikey,
      logger,
      ttsService,
      sttService,
      chessEngine
    );
  }
}
