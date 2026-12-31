import type {
  GenerationConfig,
  InteractionConfigProps,
  InteractionConfigVideoGenProps,
  InteractionsInputProps,
  InteractionStepMap,
  ResponseFormat
} from "@/gemini/types.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { Interactions } from "@google/genai";
import { GeminiWorkupService } from "@/gemini/workup.ts";
import type {
  CTR,
  GeminiImgGenModels,
  MessageSingleton,
  VideoGen
} from "@slipstream/types";

export class GeminiInteractionsService extends GeminiWorkupService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    store: UserStoreVectorService,
    memoryService: ConversationMemoryVectorService,
    apiKey: string
  ) {
    super(logger, prisma, store, memoryService, apiKey);
  }

  protected async formatInteractionsHistory(
    msgs: MessageSingleton<true>[],
    keyFingerprint: string,
    systemPrompt?: string,
    keyId?: string,
    apiKey?: string
  ) {
    const systemInstruction = this.prisma.formatSysNote(systemPrompt);
    // HMEM substitution assembly (Part II §2)
    const memoryView = await this.memoryService.getHistoryAssemblyView(
      msgs[0]?.conversationId,
      msgs.reduce((max, msg) => (msg.ordinal >= max ? msg.ordinal + 1 : max), 0)
    );
    const formatted = Array.of<
      InteractionStepMap["user_input"] | InteractionStepMap["model_output"]
    >();
    const lastIndex = msgs.findLastIndex(
      msg => msg.provider === "GEMINI" && msg.senderType === "AI"
    );

    const isFirstGemMsg = lastIndex === -1;
    for (const [msgIndex, msg] of msgs.entries()) {
      const claim = memoryView?.claim(msg.ordinal);
      if (claim) {
        if (claim.emit != null) {
          formatted.push({
            type: "model_output",
            content: [{ type: "text", text: claim.emit }]
          } as const);
        }
        continue;
      }
      const isFreshContext = isFirstGemMsg || msgIndex > lastIndex;
      const _isCurrentUserMsg = msgIndex === msgs.length - 1;
      if (msg.senderType === "USER") {
        const contentArr = Array.of<Interactions.Content>();
        const textParts = Array.of<string>();
        if (msg.attachments.length > 0) {
          for (const attachment of msg.attachments) {
            if (attachment.messageBlock) continue;
            try {
              const { cdnUrl, assetType, name, channels, sampleRate } =
                this.prisma.attBlockGeminiHistory(attachment);
              const url = cdnUrl;

              const { fileUri, mimeType } = await this.ensureAssetUploaded(
                attachment,
                keyFingerprint,
                keyId ?? undefined,
                apiKey
              );

              if (assetType === "DOCUMENT") {
                // DocumentContent carries no resolution field, so the
                // gemini-3 mediaResolution branching from the
                // generateContent twin collapses to one push here
                if (isFreshContext) {
                  contentArr.push({
                    type: "document",
                    uri: fileUri,
                    mime_type: mimeType
                  } as const);
                } else {
                  textParts.push(`[${name}](${fileUri})`);
                }
              } else if (assetType === "IMAGE") {
                if (isFreshContext) {
                  contentArr.push({
                    type: "image",
                    uri: fileUri,
                    mime_type: mimeType,
                    resolution: "ultra_high"
                  } as const);
                } else {
                  textParts.push(`![${name}](${fileUri})`);
                }
              } else if (assetType === "AUDIO") {
                if (isFreshContext) {
                  contentArr.push({
                    type: "audio",
                    channels,
                    mime_type: mimeType,
                    uri: fileUri,
                    sample_rate: sampleRate
                  } as const);
                } else {
                  textParts.push(`[${name}](${url})`);
                }
              } else if (assetType === "VIDEO") {
                if (isFreshContext) {
                  contentArr.push({
                    type: "video",
                    resolution: "ultra_high",
                    processing: "static",
                    mime_type: mimeType,
                    name,
                    uri: fileUri
                  } as const);
                } else {
                  textParts.push(`[${name}](${url})`);
                }
              } else {
                textParts.push(`[${name}](${url})`);
              }
            } catch (err) {
              this.logger.warn(
                "error in gemini interactions attachment upload: " +
                  this.prisma.safeErrMsg(err)
              );
            }
          }
        }
        const blockAgg = Array.of<string>();
        if (msg.messageBlocks && msg.messageBlocks.length > 0) {
          for (const block of msg.messageBlocks) {
            if (block.type === "TEXT") {
              blockAgg.push(block.content);
            }
            if (
              block.type === "IMAGE_GEN" &&
              block.cdnUrl &&
              block.width &&
              block.height
            ) {
              blockAgg.push(
                `![[${msg.provider}/${msg.model}]-${block.width}x${block.height}](${block.cdnUrl})\n\n${block.content}`
              );
            }
          }
        }
        if (blockAgg.length > 0) {
          textParts.push(blockAgg.join(`\n`));
        } else {
          textParts.push(msg.content);
        }
        contentArr.push({
          type: "text",
          text: textParts.join(`\n\n`)
        } as const);
        formatted.push({ type: "user_input", content: contentArr } as const);
      } else {
        const contentArr = Array.of<Interactions.Content>();
        const textParts = Array.of<string>();
        const model = msg.model ?? "unknown";
        const modelIdentifier = `[${msg.provider.toLowerCase()}/${model}]`;

        // blocks whose image, track or clip went out as the real thing: their
        // link is not sent too
        const blocksSentAsMedia = new Set<string>();

        // Handle AI-generated attachments if they exist
        if (
          msg.attachments &&
          msg.attachments.length > 0 &&
          msg.senderType === "AI"
        ) {
          for (const attachment of msg.attachments) {
            // an attachment tied to a block goes out through its block, as a
            // link. The exception is media another model generated, while the
            // context is fresh: Gemini is given the image, track or clip itself
            const tiedBlock = attachment.messageBlock;
            if (
              tiedBlock &&
              !(isFreshContext && attachment.origin === "GENERATED")
            ) {
              continue;
            }
            try {
              // AI-generated assets should have these fields populated
              const { cdnUrl, mime, channels, sampleRate } =
                this.prisma.attBlockGeminiHistory(attachment);
              if (mime && attachment.origin === "GENERATED") {
                if (attachment.assetType === "IMAGE") {
                  const { fileUri, mimeType } = await this.ensureAssetUploaded(
                    attachment,
                    keyFingerprint,
                    keyId,
                    apiKey
                  );
                  if (isFreshContext) {
                    contentArr.push({
                      type: "image",
                      uri: fileUri,
                      resolution: "ultra_high",
                      mime_type: mimeType
                    } as const);
                    // recorded only once the upload held: a failed one leaves
                    // the block's link to go out below
                    if (tiedBlock) blocksSentAsMedia.add(tiedBlock.id);
                  } else {
                    textParts.push(`![${modelIdentifier}, ${mime}](${cdnUrl})`);
                  }
                } else if (attachment.assetType === "DOCUMENT") {
                  const { fileUri, mimeType } = await this.ensureAssetUploaded(
                    attachment,
                    keyFingerprint,
                    keyId,
                    apiKey
                  );
                  if (isFreshContext) {
                    contentArr.push({
                      type: "document",
                      uri: fileUri,
                      mime_type: mimeType
                    } as const);
                  } else {
                    textParts.push(`[${modelIdentifier}, ${mime}](${cdnUrl})`);
                  }
                } else if (attachment.assetType === "AUDIO") {
                  const { fileUri, mimeType } = await this.ensureAssetUploaded(
                    attachment,
                    keyFingerprint,
                    keyId,
                    apiKey
                  );
                  if (isFreshContext) {
                    contentArr.push({
                      type: "audio",
                      channels,
                      mime_type: mimeType,
                      uri: fileUri,
                      sample_rate: sampleRate
                    });
                    if (tiedBlock) blocksSentAsMedia.add(tiedBlock.id);
                  } else {
                    textParts.push(`[${modelIdentifier}, ${mime}](${cdnUrl})`);
                  }
                } else if (attachment.assetType === "VIDEO") {
                  const { fileUri, mimeType } = await this.ensureAssetUploaded(
                    attachment,
                    keyFingerprint,
                    keyId,
                    apiKey
                  );
                  if (isFreshContext) {
                    contentArr.push({
                      type: "video",
                      resolution: "ultra_high",
                      mime_type: mimeType,
                      uri: fileUri
                    });
                    if (tiedBlock) blocksSentAsMedia.add(tiedBlock.id);
                  } else {
                    textParts.push(`[${modelIdentifier}, ${mime}](${cdnUrl})`);
                  }
                } else {
                  textParts.push(`[${modelIdentifier}, ${mime}](${cdnUrl})`);
                }
              }
            } catch (err) {
              this.logger.warn(
                `Error uploading AI-generated attachment in interactions history: ${attachment.id} - ${this.prisma.safeErrMsg(err)}`
              );
            }
          }
        }
        const blockAgg = Array.of<string>();
        if (msg.messageBlocks && msg.messageBlocks.length > 0) {
          for (const block of msg.messageBlocks) {
            if (block.type === "TEXT") {
              blockAgg.push(block.content);
            }
            if (
              block.type === "IMAGE_GEN" &&
              block.cdnUrl &&
              block.width &&
              block.height
            ) {
              if (blocksSentAsMedia.has(block.id)) {
                // the image is already in this turn; its caption still reads
                if (block.content.length > 0) blockAgg.push(block.content);
              } else {
                blockAgg.push(
                  `![[${msg.provider}/${msg.model}]-${block.width}x${block.height}](${block.cdnUrl})\n\n${block.content}`
                );
              }
            }
            // a clip or track goes out through its block, the way an image
            // does, unless the real thing is already in this turn
            if (
              (block.type === "VIDEO_GEN" || block.type === "AUDIO_GEN") &&
              block.cdnUrl &&
              !blocksSentAsMedia.has(block.id)
            ) {
              blockAgg.push(
                `[[${msg.provider}/${msg.model}]-${block.type === "VIDEO_GEN" ? "video" : "audio"}](${block.cdnUrl})`
              );
            }
          }
        }
        if (blockAgg.length > 0) {
          textParts.push(`${modelIdentifier}\n${blockAgg.join(`\n`)}`);
        } else {
          textParts.push(`${modelIdentifier}\n${msg.content}`);
        }
        contentArr.push({
          type: "text",
          text: textParts.join("\n\n")
        } as const);
        formatted.push({
          type: "model_output",
          content: contentArr
        } as const);
      }
    }
    return {
      input: formatted satisfies InteractionsInputProps,
      systemInstruction
    };
  }

  protected getInteractionTools(
    m: string,
    via?: "web" | "cli",
    latlng?: string
  ) {
    const [_latitude, _longitude] = this.prisma.handleLatLng(latlng);
    const localTools =
      via === "cli"
        ? [
            this.repoSearchToolInteractions(),
            this.readFileToolInteractions(),
            this.listDirectoryToolInteractions()
          ]
        : [];
    if (
      this.isGemini4ChatModel(m) ||
      this.isGemini3ChatModel(m) ||
      this.isDeepResearch(m) ||
      this.isGemini2dot5Model(m)
    ) {
      return [
        { type: "google_search" },
        // { type: "google_maps", latitude, longitude },
        { type: "url_context" },
        this.memorySearchToolInteractions(),
        this.getMemoryChunkToolInteractions(),
        this.termOriginToolInteractions(),
        this.userStoreSearchToolInteractions(),
        ...localTools
      ] satisfies Interactions.Tool[];
    }
    if (
      this.isNanoBanana2(m) ||
      this.isNanoBanana2dot1(m) ||
      this.isNanoBanana3(m)
    ) {
      return [
        { type: "google_search", search_types: ["image_search", "web_search"] }
      ] satisfies Interactions.Tool[];
    } else {
      return [] satisfies Interactions.Tool[];
    }
  }
  protected get googleRedirectPattern() {
    return /^https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\/[\w-]+={0,2}$/;
  }

  /**
   * a url_citation's url is a google redirect link, never the cited page —
   * one HEAD to google's redirect service (redirect not followed) yields the
   * page in `location`. Any failure leaves `url` as the only pointer.
   */
  protected async resolveGoogleRedirect(
    url: string,
    startIndex: number,
    endIndex: number,
    title: string
  ) {
    if (!this.googleRedirectPattern.test(url))
      return { redirectUrl: false, url, startIndex, endIndex, title } as const;

    try {
      const response = await fetch(url, {
        method: "HEAD",
        redirect: "manual",
        signal: AbortSignal.timeout(3000),
        credentials: "omit"
      });
      if (![301, 302, 303, 307, 308].includes(response.status)) {
        return {
          redirectUrl: false,
          url,
          startIndex,
          endIndex,
          title
        } as const;
      }
      const location = response.headers.get("location");
      if (!location) {
        return {
          redirectUrl: false,
          url,
          startIndex,
          endIndex,
          title
        } as const;
      }
      const destination = URL.parse(location);
      if (
        !destination ||
        !["https:", "http:"].includes(destination.protocol) ||
        destination.username ||
        destination.password
      ) {
        return {
          redirectUrl: false,
          url,
          startIndex,
          endIndex,
          title
        } as const;
      }
      return {
        redirectUrl: true,
        resolved: destination.href,
        url,
        startIndex,
        endIndex,
        title
      } as const;
    } catch {
      return {
        redirectUrl: false,
        url,
        startIndex,
        endIndex,
        title
      } as const;
    }
  }

  protected async handleAnnotationUrls(
    s: CTR<
      Interactions.URLCitation,
      "end_index" | "start_index" | "title" | "url"
    >[]
  ) {
    return await Promise.all(
      s.map(async x => {
        const v = await this.resolveGoogleRedirect(
          x.url,
          x.start_index,
          x.end_index,
          x.title
        );
        if (x.image_url) {
          return {
            received: x.url,
            resolved: v.redirectUrl ? v.resolved : x.url,
            startIndex: x.start_index,
            endIndex: x.end_index,
            title: x.title,
            imageUrl: x.image_url
          };
        } else {
          return {
            received: x.url,
            resolved: v.redirectUrl ? v.resolved : x.url,
            startIndex: x.start_index,
            endIndex: x.end_index,
            title: x.title
          };
        }
      })
    );
  }

  protected get nanoBananaFamTokenMax() {
    return {
      "gemini-nano-banana-3": 131072,
      "gemini-nano-banana-2.1": 131072,
      "gemini-3.1-flash-image-preview": 131072,
      "gemini-3.1-flash-image": 131072,
      "gemini-3.1-flash-lite-image": 65536,
      "gemini-3-pro-image-preview": 65536,
      "gemini-3-pro-image": 65536,
      "gemini-2.5-flash-image": 65536
    } as const;
  }

  protected get lyriaFamTokenMax() {
    return {
      "lyria-4": 131072,
      "lyria-3.5": 131072,
      "lyria-3-pro-preview": 131072,
      "lyria-3-clip-preview": 131072
    } as const;
  }

  protected get omniFamTokenMax() {
    return {
      "gemini-omni-1.2-flash": 1048576,
      "gemini-omni-1.1-flash": 1048576,
      "gemini-omni-flash-preview": 1048576
    } as const;
  }
  private async interactionChat({
    msgs,
    apiKey,
    via,
    keyId,
    latlng,
    model,
    max_tokens,
    systemPrompt
  }: InteractionConfigProps) {
    if (!model || !this.prisma.isGeminiModel(model)) {
      throw new Error(`non-gemini model passed to gemini ${model}`);
    }
    const keyFingerprint = keyId ?? "server";
    const { input, systemInstruction } = await this.formatInteractionsHistory(
      msgs,
      keyFingerprint,
      systemPrompt,
      keyId ?? undefined,
      apiKey
    );
    const tools = this.getInteractionTools(model, via, latlng);
    return {
      input,
      model,
      store: false,
      response_format: [{ type: "text", mime_type: "text/plain" }],
      tools,
      system_instruction: systemInstruction,
      stream: true,
      generation_config: {
        tool_choice: "auto",
        max_output_tokens: max_tokens,
        thinking_summaries: "auto",
        thinking_level: this.interactionsThinkingConfig(model)
      }
    } satisfies Interactions.CreateModelInteractionParamsStreaming;
  }

  private convertPreviewModels(s: GeminiImgGenModels) {
    if (s === "gemini-3-pro-image-preview") {
      return "gemini-3-pro-image" as const;
    } else if (s === "gemini-3.1-flash-image-preview") {
      return "gemini-3.1-flash-image" as const;
    } else return s;
  }
  protected handleOmniModel(m: string | undefined) {
    if (!m || !this.prisma.filterForGeminiVideoGenModels(m))
      return "gemini-omni-1.2-flash" as const;
    else return m;
  }
  /**
   * 📹 📹 📹 📹 📹
   */

  protected async interactionOmni({
    msgs,
    apiKey = this.apiKey,
    keyId,
    model: m,
    videoCounts: _videoCounts,
    previous_interaction_id,
    imageCounts: _imgCounts,
    max_tokens,
    systemPrompt,
    videoGenFields: v
  }: InteractionConfigVideoGenProps) {
    const model = this.handleOmniModel(m);
    let aspect_ratio: VideoGen.Google.Params.AspectRatio;
    let resolution: VideoGen.Google.Params.Resolution;
    // Google takes the duration as seconds with an "s" suffix: "10s", not "10"
    let duration: `${VideoGen.Google.Params.Duration}s`;
    const { counts, intent, setIntent, provider, isConsistent } =
      this.prisma.videoGen.videoGenJobHelper("gemini", model, v);

    const _c = counts;
    const arConditional =
      this.prisma.videoGen.floatToAr[
        this.prisma.videoGen.aspectRatioValidation(provider, model, v) ?? 1
      ];
    const ar = this.prisma.videoGen.epimerizeAR(
      arConditional ? arConditional : "16:9"
    );
    const reso = this.prisma.videoGen.resolutionValidation(provider, model, v);
    const dur = this.prisma.videoGen.durationValidation(provider, model, v);

    if (
      this.prisma.videoGen.geminiValidAspectRatio(
        this.prisma.videoGen.floatToAr[ar]
      )
    ) {
      aspect_ratio = this.prisma.videoGen.floatToAr[ar];
    } else {
      aspect_ratio = "16:9";
    }
    if (reso && this.prisma.videoGen.geminiOmniResolution(reso)) {
      resolution = reso;
    } else {
      resolution = "1080p";
    }
    if (dur && this.prisma.videoGen.geminiDuration(dur)) {
      duration = `${dur}s` as const;
    } else {
      duration = "10s";
    }

    const keyFingerprint = keyId ?? "server";

    const { input } = await this.formatInteractionsHistory(
      // a stored parent already holds the earlier turns: with it, only this
      // turn goes out. Without one, the whole conversation, as for chat
      previous_interaction_id ? msgs.slice(-1) : msgs,
      keyFingerprint,
      systemPrompt,
      keyId ?? undefined,
      apiKey
    );

    // if (usrMsg) {
    //   for (const a of usrMsg.attachments) {
    //     // check cache, pull with `files/${attachmentId}`key, if ACTIVE reconcile video refs, image refs, sourceImage, sourceVideo, etc that way using intent to guide you (100% present and reliable even if unset)
    //     const f = this.fileRegistry.get(`files/${a.id}`);
    //     if (f?.uri && f.displayName) {
    //       if (a.assetType === "VIDEO") {
    //         if (
    //           (intent === "edit" || intent === "extend") &&
    //           counts.sourceVideo === 1 &&
    //           f.state === FileState.ACTIVE
    //         ) {
    //           f;
    //         }
    //       }
    //     }
    //   }
    // }
    // for (const s of input) {
    //   if (s.type === "user_input" && s.content) {
    //     for (const v of s.content) {
    //       if (v.type === "video") {
    //         v.uri;
    //       }
    //     }
    //   }
    // }
    let generation_config: GenerationConfig;
    if (isConsistent && setIntent) {
      generation_config = {
        video_config: { task: intent },
        tool_choice: "auto",
        max_output_tokens: max_tokens,
        thinking_summaries: "auto",
        thinking_level: this.interactionsThinkingConfig(model)
      } as const;
    } else {
      generation_config = {
        tool_choice: "auto",
        max_output_tokens: max_tokens,
        thinking_summaries: "auto",
        thinking_level: this.interactionsThinkingConfig(model)
      };
    }

    const response_format = [
      {
        type: "video",
        aspect_ratio,
        resolution,
        duration,
        delivery: "inline"
      },
      { type: "text", mime_type: "text/plain" }
    ] as const satisfies ResponseFormat;

    return {
      input,
      model,
      store: true,
      response_format,
      previous_interaction_id,
      stream: true,
      generation_config
    } satisfies Interactions.CreateModelInteractionParamsStreaming;
  }

  protected handleNanoBananasModel(m: string | undefined) {
    if (!m || !this.prisma.filterForGeminiImgModels(m))
      return "gemini-nano-banana-3" as const;
    else return m;
  }
  /**
   * 🍌 🍌 🍌 🍌 🍌 🍌
   */
  private async interactionNanoBananas({
    msgs,
    apiKey = this.apiKey,
    via,
    keyId,
    latlng,
    model: m,
    imgGenFields,
    max_tokens,
    systemPrompt
  }: InteractionConfigProps) {
    const model = this.handleNanoBananasModel(m);
    const keyFingerprint = keyId ?? "server";

    const maxInputTokens = this.nanoBananaFamTokenMax[model];

    const { input, systemInstruction } = await this.formatInteractionsHistory(
      msgs,
      keyFingerprint,
      systemPrompt,
      keyId ?? undefined,
      apiKey
    );

    let nanobananaInput: (
      Interactions.ModelOutputStep | Interactions.UserInputStep
    )[];

    if (maxInputTokens === 131072 && input.length < 50) {
      nanobananaInput = input;
    } else if (maxInputTokens === 65536 && input.length < 30) {
      nanobananaInput = input;
    } else {
      const toContentGen = this.interactionStepsToContents(input);
      const t = await this.getTokenCount(
        toContentGen,
        this.convertPreviewModels(model),
        apiKey
      );

      if (t.success && t.tokenCount < maxInputTokens - 4000) {
        nanobananaInput = input;
      } else {
        if (maxInputTokens === 131072) {
          nanobananaInput = input.slice(input.length - 50);
        } else {
          nanobananaInput = input.slice(input.length - 30);
        }
      }
    }

    const imageConfig = this.handleImgGen(model, imgGenFields);
    const tools = this.getInteractionTools(model, via, latlng);

    return {
      input: nanobananaInput,
      model,
      store: false,
      tools,
      system_instruction: systemInstruction,
      response_format: [
        {
          type: "image",
          aspect_ratio: imageConfig?.aspectRatio ?? "16:9",
          image_size: imageConfig?.imageSize ?? "1K"
        },
        { type: "text", mime_type: "text/plain" }
      ],
      stream: true,
      generation_config: this.handleImgGenerationConfig(
        model,
        max_tokens,
        imgGenFields?.task
      )
    } satisfies Interactions.CreateModelInteractionParamsStreaming;
  }
  protected handleLyriaModel(m: string | undefined) {
    if (!m || !this.prisma.filterForGeminiAudioGenModels(m))
      return "lyria-3-pro-preview" as const;
    else return m;
  }

  protected handleLyriaGenerationConfig(
    m: string | undefined,
    max_tokens?: number
  ) {
    const model = this.handleLyriaModel(m);

    if (model === "lyria-4") {
      return {
        max_output_tokens: max_tokens,
        thinking_summaries: "auto",
        thinking_level: this.interactionsThinkingConfig(model)
      } as const satisfies Interactions.GenerationConfig;
    } else {
      return {
        max_output_tokens: max_tokens
      } as const satisfies Interactions.GenerationConfig;
    }
  }

  /**
   * 🎵 🎵 🎵 🎵 🎵
   */
  protected async interactionLyria({
    msgs,
    apiKey = this.apiKey,
    keyId,
    model: m,
    max_tokens,
    systemPrompt
  }: InteractionConfigProps) {
    const model = this.handleLyriaModel(m);

    const keyFingerprint = keyId ?? "server";

    const maxInputTokens = this.lyriaFamTokenMax[model];

    const { input, systemInstruction } = await this.formatInteractionsHistory(
      msgs,
      keyFingerprint,
      systemPrompt,
      keyId ?? undefined,
      apiKey
    );

    let lyriaInput: (
      Interactions.ModelOutputStep | Interactions.UserInputStep
    )[];

    if (input.length < 50) {
      lyriaInput = input;
    } else {
      const toContentGen = this.interactionStepsToContents(input);
      const t = await this.getTokenCount(toContentGen, model, apiKey);
      if (t.success && t.tokenCount < maxInputTokens - 4000) {
        lyriaInput = input;
      } else {
        lyriaInput = input.slice(input.length - 50);
      }
    }

    const _generation_config = this.handleLyriaGenerationConfig(
      model,
      max_tokens
    );
    if (!this.isLyria4(model)) {
      return {
        input: lyriaInput,
        model,
        store: false,
        system_instruction: systemInstruction,
        response_format: [
          {
            type: "audio"
          },
          { type: "text", mime_type: "text/plain" }
        ],
        stream: true,
        generation_config: { max_output_tokens: max_tokens }
      } satisfies Interactions.CreateModelInteractionParamsStreaming;
    } else {
      return {
        input: lyriaInput,
        model,
        store: false,
        response_format: [
          {
            type: "audio"
          },
          { type: "text", mime_type: "text/plain" }
        ],
        stream: true,
        generation_config: {
          max_output_tokens: max_tokens,
          thinking_summaries: "auto"
        }
      } satisfies Interactions.CreateModelInteractionParamsStreaming;
    }
  }

  protected async interactionCreate({
    model = "gemini-4-argon",
    imgGenFields,
    ...rest
  }: InteractionConfigProps) {
    if (!this.prisma.isGeminiModel(model))
      throw new Error("non-gemini model passed to interactions api");
    const m = model;
    if (this.isNanoBananaFam(m) && typeof imgGenFields !== "undefined") {
      return await this.interactionNanoBananas({
        model: m,
        imgGenFields: imgGenFields,
        ...rest
      });
    } else if (this.isLyriaModel(m)) {
      return await this.interactionLyria({
        model: m,
        ...rest
      });
    } else {
      return await this.interactionChat({
        model: m,
        imgGenFields: undefined,
        ...rest
      });
    }
  }
}
