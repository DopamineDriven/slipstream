import type { PrismaDbService } from "@slipstream/db/factory";
import type { ProviderRosters } from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import { PrismaCliConfigService } from "@/prisma/cli-config.ts";

/**
 * **Inheritance chain**
 *
 * [*parent*]
 *
 * `@/prisma/index.ts`
 *
 *  ⬆
 *
 * `@/prisma/cli-config.ts`
 *
 *  ⬆
 *
 * `@/prisma/convo-list.ts`
 *
 *  ⬆
 *
 * `@/prisma/convo-memory-service.ts`
 *
 *  ⬆
 *
 * `@/prisma/convo-hydration.ts`
 *
 *  ⬆
 *
 * `@/prisma/chat-response.ts`
 *
 *  ⬆
 *
 * `@/prisma/chat-request.ts`
 *
 *  ⬆
 *
 * `@/prisma/chat-request-workup.ts`
 *
 *  ⬆
 *
 * `@/prisma/chat-request-workup-img-gen.ts`
 *
 *  ⬆
 *
 * `@/prisma/chat-request-workup-audio.ts`
 *
 *  ⬆
 *
 * `@/prisma/chat-request-workup-video.ts`
 *
 *  ⬆
 *
 * `@/prisma/attachment.ts`
 *
 *  ⬆
 *
 * `@/prisma/user-store.ts`
 *
 *  ⬆
 *
 * `@/prisma/stt.ts`
 *
 *  ⬆
 *
 * `@/prisma/tts.ts`
 *
 *  ⬆
 *
 * `@/prisma/provider-store.ts`
 *
 *  ⬆
 *
 * `@/prisma/attachment-provider.ts`
 *
 *  ⬆
 *
 * `@/prisma/attachment-hydration.ts`
 *
 *  ⬆
 *
 * `@/prisma/user-meta.ts`
 *
 *  ⬆
 *
 * `@/prisma/dto.ts`
 *
 *  ⬆
 *
 * `@/prisma/utils.ts`
 *
 * [*child*]
 */

export class PrismaService extends PrismaCliConfigService {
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
}
