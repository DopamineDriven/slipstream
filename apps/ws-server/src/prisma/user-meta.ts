import type { PrismaDbService } from "@slipstream/db/factory";
import type { $Enums, UserKey } from "@slipstream/db/node/generated/client";
import type {
  ClientContextWorkupProps,
  ProviderRosters,
  RecordCountsProps
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import { EncryptionService } from "@slipstream/encryption";
import * as dotenv from "dotenv";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { UserData } from "@/types/index.ts";
import { PrismaDtoService } from "@/prisma/dto.ts";

dotenv.config({ quiet: true });

export class PrismaUserMetaService extends PrismaDtoService {
  protected encryption: EncryptionService;
  constructor(
    prisma: PrismaDbService,
    extractor: ExtractService,
    logger: LoggerService,
    videoGen: VideoGenValidation,
    roster: ProviderRosters,
    isProd: boolean
  ) {
    super(prisma, extractor, logger, videoGen, roster, isProd);
    this.encryption = new EncryptionService(process.env.ENCRYPTION_KEY);
  }

  /**
   * Count user messages sent in the past window that used fallback (no user api key for targeted provider).
   * Default window is last 24 hours and only counts USER-sent messages.
   */
  public async countFallbackUserMessages(
    userId: string,
    windowMs = 24 * 60 * 60 * 1000
  ) {
    const since = new Date(Date.now() - windowMs);
    return this.prismaClient.message.count({
      where: {
        userId,
        senderType: "USER",
        userKeyId: null,
        createdAt: { gte: since }
      }
    });
  }

  public async resolveApiKey(
    userId: string,
    fallbackApiKey: string,
    provider: Lowercase<$Enums.Provider>
  ) {
    let key: string;

    const tryApiKey = await this.handleApiKeyLookup(provider, userId);

    if (tryApiKey.apiKey) {
      key = tryApiKey.apiKey;
    } else {
      key = fallbackApiKey;
    }

    this.logger.info(
      `${tryApiKey.apiKey === null ? "no " + provider + " key on file" : provider + " api key on file"}`
    );

    return key;
  }
  protected formatClientContextProps(props: RecordCountsProps) {
    const isDefault = Object.fromEntries(
      Array.from(
        Object.entries(props.isDefault).map(([t, o]) => {
          return [t, o === 0 ? false : true] as const;
        })
      )
    ) as Record<Lowercase<$Enums.Provider>, boolean>;
    const isSet = Object.fromEntries(
      Array.from(
        Object.entries(props.isSet).map(([t, o]) => {
          return [
            t as Lowercase<$Enums.Provider>,
            o === 0 ? false : true
          ] as const;
        })
      )
    ) as Record<Lowercase<$Enums.Provider>, boolean>;
    return { isSet, isDefault } as const satisfies ClientContextWorkupProps;
  }

  protected handleExistingKeysForClient(props: UserKey[]) {
    const initialProps = {
      isSet: {
        openai: 0,
        grok: 0,
        gemini: 0,
        anthropic: 0,
        vercel: 0,
        meta: 0,
        mistral: 0,
        cohere: 0,
        moonshotai: 0,
        deepseek: 0,
        zai: 0,
        alibaba: 0,
        minimax: 0,
        sakana: 0
      },
      isDefault: {
        vercel: 0,
        meta: 0,
        openai: 0,
        grok: 0,
        gemini: 0,
        anthropic: 0,
        mistral: 0,
        cohere: 0,
        moonshotai: 0,
        deepseek: 0,
        zai: 0,
        alibaba: 0,
        minimax: 0,
        sakana: 0
      }
    };
    props.forEach(function (res) {
      const provider = res.provider.toLowerCase() as Lowercase<$Enums.Provider>;
      const isDefault = res.isDefault;
      initialProps.isSet[provider] += 1;
      initialProps.isDefault[provider] += isDefault ? 1 : 0;
    });
    return this.formatClientContextProps(
      initialProps
    ) satisfies ClientContextWorkupProps;
  }
  public async injectClientApiKeyProps(userId: string) {
    const data = await this.prismaClient.userKey.findMany({
      where: { userId }
    });
    return this.handleExistingKeysForClient(data);
  }

  public async getAndValidateUserSessionById(id: string) {
    const res = await this.prismaClient.user.findUniqueOrThrow({
      where: { id },
      include: { sessions: true }
    });

    const sesh = res?.sessions.sort(
      (a, b) => b?.expires?.getTime() - a.expires.getTime()
    );
    let isValid = false;
    if (sesh?.[0]) {
      isValid = sesh[0].expires.getTime() > new Date(Date.now()).getTime();
    }
    return {
      userId: id,
      email: res.email,
      isValid
    };
  }

  public async updateProfile({
    city,
    country,
    latlng,
    region,
    "client-tz": clientTz,
    tz,
    postalCode,
    userId
  }: { [P in keyof UserData]-?: UserData[P] } & { userId: string }) {
    const [lat, lng] = this.handleLatLng(decodeURIComponent(latlng)); // formatted `${lat},${lng}` in the cookie value for the key latlng
    await this.prismaClient.profile.upsert({
      where: { userId },
      create: {
        city,
        country,
        userId: userId,
        timezone:
          typeof clientTz === "string" && clientTz.length > 1 ? clientTz : tz,
        region,
        postalCode,
        lat,
        lng
      },
      update: {
        city,
        country,
        region,
        userId,
        postalCode,
        timezone:
          typeof clientTz === "string" && clientTz.length > 1 ? clientTz : tz,
        lat,
        lng
      }
    });
  }

  /**
   * ```ts
   * (property) userProviderKeyMap: Map<`${string}_openai` | `${string}_vercel` | `${string}_meta`  |  `${string}_grok` | `${string}_gemini` | `${string}_anthropic`, string | undefined>
   * ```
   */

  public async handleApiKeyLookup(
    provider: Lowercase<$Enums.Provider>,
    userId?: string
  ) {
    if (!userId) {
      throw new Error("unauthorized");
    }
    const rec = await this.prismaClient.userKey.findUnique({
      where: {
        userId_provider: {
          userId,
          provider: this.providerToPrismaFormat(provider)
        }
      }
    });
    if (!rec) {
      this.logger.info(`No API key configured for ${provider}!`);
      return { apiKey: null, keyId: null };
    }
    try {
      const decrypted = await this.encryption.decryptText({
        authTag: rec.authTag,
        data: rec.apiKey,
        iv: rec.iv
      });
      return { apiKey: decrypted, keyId: rec.id };
    } catch (err) {
      if (err instanceof Error) {
        this.logger.error(
          { err },
          `Decryption failed for: ${provider}, ` + err.message
        );
        return { apiKey: null, keyId: null };
      } else {
        this.logger.error(this.safeErrMsg(err));
        return { apiKey: null, keyId: null };
      }
    }
  }
}
