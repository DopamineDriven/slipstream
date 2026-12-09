import type { ImageCompatService } from "@/image/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ProviderService } from "@/providers/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { TTSService } from "@/tts/index.ts";
import type { WSServer } from "@/ws-server/index.ts";
import type { Specs } from "@d0paminedriven/mimedown";
import { ResolverUtilsService } from "@/resolver/utils.ts";
import type { S3Storage } from "@slipstream/storage-s3";

export class ResolverAssetCompatService extends ResolverUtilsService {
  constructor(
    wsServer: WSServer,
    providers: ProviderService,
    s3Service: S3Storage,
    region: string,
    imgCompatService: ImageCompatService,
    userVectorStore: UserStoreVectorService,
    xaiManagementApikey: string,
    logger: LoggerService,
    ttsService: TTSService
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
      ttsService
    );
  }

  protected imgExtSupported(s: string | undefined | null) {
    if (!s)
      throw new Error(
        "extension should always be known, it was just promoted to cloudfront..."
      );
    return s === "jpg" || s === "png" || s === "jpeg" || s === "webp";
  }
  protected docExtSupported(s: string | undefined | null) {
    if (!s)
      throw new Error(
        "extension should always be known, it was just promoted to cloudfront..."
      );
    return s === "pdf" || s === "txt" || s === "md";
  }

  protected docMimeSupported(mimeType: string | null | undefined) {
    return (
      mimeType === "application/pdf" ||
      // cursed but used by browsers
      mimeType === "application/text" ||
      mimeType === "text/markdown" ||
      mimeType === "text/plain"
    );
  }
  protected handleCompatStat(specs: Specs | null) {
    if (!specs) return "ALIASED" as const;
    if (specs.facts.type === "document") {
      if (
        this.docExtSupported(specs.ext) &&
        this.docExtSupported(specs.ext) &&
        this.docMimeSupported(specs.mime)
      ) {
        return "ALIASED" as const;
      } else return "PENDING" as const;
    } else if (specs.facts.type === "image") {
      if (
        specs.facts.image.width < 3000 &&
        specs.facts.image.height < 3000 &&
        this.imgExtSupported(specs.ext)
      ) {
        return "ALIASED" as const;
      } else return "PENDING" as const;
    } else if (specs.facts.type === "audio") {
      if (specs.mime === "audio/wav" || specs.mime === "audio/mpeg") {
        return "ALIASED" as const;
      } else return "PENDING" as const;
    } else if (specs.facts.type === "video") {
      if (specs.mime === "video/mp4") {
        return "ALIASED" as const;
      } else {
        return "PENDING" as const;
      }
    } else {
      return "ALIASED" as const;
    }
  }
}
