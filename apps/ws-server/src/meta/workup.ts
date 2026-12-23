import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type { MetaImageGenerationTool, MetaUserLocation } from "@/meta/types.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { OpenAI } from "openai";
import type { ResponseInput } from "openai/resources/responses/responses.mjs";
import { MetaStoreService } from "@/meta/store.ts";
import type { S3Storage } from "@slipstream/storage-s3";
import type {
  AIChatRequestImgGenFields,
  LocalToolName,
  MessageSingleton,
  MetaImgSize
} from "@slipstream/types";
import { LOCAL_TOOL_DEFINITIONS } from "@slipstream/types";

export class MetaWorkupService extends MetaStoreService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    userStoreVector: UserStoreVectorService,
    apiKey: string,
    s3: S3Storage,
    memoryService: ConversationMemoryVectorService
  ) {
    super(logger, prisma, userStoreVector, apiKey, s3, memoryService);
  }

  protected normalizeLocation(user_location?: MetaUserLocation) {
    return (
      user_location
        ? {
            type: "approximate" as const,
            city: user_location.city ?? null,
            country: user_location.country ?? null,
            region: user_location.region ?? null,
            timezone:
              user_location.timezone ??
              (user_location.tz ? decodeURIComponent(user_location.tz) : null)
          }
        : undefined
    ) satisfies OpenAI.Responses.WebSearchTool.UserLocation | null | undefined;
  }
  protected metaImageTool(imgGenFields?: AIChatRequestImgGenFields) {
    const size = (
      imgGenFields?.output_size &&
      this.prisma.isValidMetaSize(imgGenFields.output_size)
        ? imgGenFields.output_size
        : ("auto" as const)
    ) satisfies MetaImgSize;

    const output_format = imgGenFields?.output_format
      ? this.prisma.isValidMetaOututFormat(imgGenFields.output_format)
        ? imgGenFields.output_format
        : "webp"
      : undefined;

    return {
      type: "image_generation",
      size,
      reasoning_strength: "high",
      output_format
    } as const satisfies MetaImageGenerationTool;
  }
  protected messageText(
    msg: Pick<
      MessageSingleton<true>,
      "content" | "messageBlocks" | "provider" | "model"
    >
  ) {
    const textBlocks = Array.of<string>();

    if (msg.messageBlocks && msg.messageBlocks.length > 0) {
      for (const block of msg.messageBlocks) {
        if (block.type === "TEXT") {
          textBlocks.push(block.content);
        }
        if (
          block.type === "IMAGE_GEN" &&
          block.cdnUrl &&
          block.width &&
          block.height
        ) {
          textBlocks.push(
            `![[${msg.provider}/${msg.model}]-${block.width}x${block.height}](${block.cdnUrl})\n\n${block.content}`
          );
        }
        // a clip or track goes out through its block, the way an image does
        if (
          (block.type === "VIDEO_GEN" || block.type === "AUDIO_GEN") &&
          block.cdnUrl
        ) {
          textBlocks.push(
            `[[${msg.provider}/${msg.model}]-${block.type === "VIDEO_GEN" ? "video" : "audio"}](${block.cdnUrl})`
          );
        }
      }
    }

    if (textBlocks.length > 0) {
      return textBlocks.join("\n");
    }

    return msg.content;
  }

  /**
   * image lane: the requesting user turn ONLY — muse-image-1.0 has no use for
   * history or HMEM. Up to three jpeg/png/webp images ride as `input_image`;
   * every other attachment degrades to a markdown link inside the prompt text
   */
  protected formatMetaImageInput(msg: MessageSingleton<true>) {
    const content = Array.of<OpenAI.Responses.ResponseInputContent>();
    const textParts = Array.of<string>();
    let imageCount = 0;

    for (const att of msg.attachments) {
      const { cdnUrl, assetType, mime, name } =
        this.prisma.attBlockConvoHistory(att);
      const url = cdnUrl;
      if (!mime) continue;

      const label = name.replaceAll("[", "\\[").replaceAll("]", "\\]");

      if (
        imageCount < 3 &&
        assetType === "IMAGE" &&
        (mime === "image/jpeg" || mime === "image/png" || mime === "image/webp")
      ) {
        content.push({
          type: "input_image",
          image_url: url,
          detail: "high"
        } satisfies OpenAI.Responses.ResponseInputImage);
        imageCount += 1;
        continue;
      }

      textParts.push(
        assetType === "IMAGE" ? `![${label}](${url})` : `[${label}](${url})`
      );
    }

    const text = this.messageText(msg);
    if (text.length > 0) {
      textParts.push(text);
    }

    content.push({
      type: "input_text",
      text: textParts.join("\n\n")
    } satisfies OpenAI.Responses.ResponseInputText);

    return [
      {
        role: "user",
        content
      } satisfies OpenAI.Responses.EasyInputMessage
    ] satisfies ResponseInput;
  }

  protected async formatMetaInput(msgs: MessageSingleton<true>[]) {
    if (msgs.length === 0) {
      return [{ role: "user", content: "" }] as const satisfies ResponseInput;
    }

    // HMEM substitution assembly (Part II §2) — msgs arrive ordinal-sorted
    // from resolver/chat.ts
    const memoryView = await this.memoryService.getHistoryAssemblyView(
      msgs[0]?.conversationId,
      msgs.reduce((max, m) => (m.ordinal >= max ? m.ordinal + 1 : max), 0)
    );
    const input = Array.of<OpenAI.Responses.ResponseInputItem>();
    const lastIndex = msgs.findLastIndex(
      m => m.provider === "META" && m.senderType === "AI"
    );

    // fresh context is every message after the last Meta turn. Of the user
    // attachments in it, newest first, at most one pdf is bound as input_file
    // and three images as input_image; everything else rides as a markdown
    // link inside the text
    const bound = new Map<string, "pdf" | "image">();
    let pdfCount = 0,
      imageCount = 0;

    for (
      let msgIndex = msgs.length - 1;
      msgIndex > lastIndex && (pdfCount < 1 || imageCount < 3);
      msgIndex--
    ) {
      const msg = msgs[msgIndex];
      if (msg?.senderType !== "USER") continue;

      for (
        let attIndex = msg.attachments.length - 1;
        attIndex >= 0;
        attIndex--
      ) {
        const att = msg.attachments[attIndex];
        if (!att || att.messageBlock) continue;

        const { assetType, mime } = this.prisma.attBlockConvoHistory(att);

        if (
          assetType === "DOCUMENT" &&
          mime === "application/pdf" &&
          pdfCount < 1
        ) {
          bound.set(att.id, "pdf");
          pdfCount += 1;
        } else if (
          assetType === "IMAGE" &&
          (mime === "image/jpeg" ||
            mime === "image/png" ||
            mime === "image/webp") &&
          imageCount < 3
        ) {
          bound.set(att.id, "image");
          imageCount += 1;
        }
      }
    }

    for (const msg of msgs) {
      const claim = memoryView?.claim(msg.ordinal);
      if (claim) {
        if (claim.emit != null) {
          input.push({
            role: "assistant",
            content: claim.emit
          } satisfies OpenAI.Responses.EasyInputMessage);
        }
        continue;
      }

      if (msg.senderType === "USER") {
        const content = Array.of<OpenAI.Responses.ResponseInputContent>();
        const textParts = Array.of<string>();

        for (const att of msg.attachments) {
          if (att.messageBlock) continue;

          const { cdnUrl, assetType, mime, name } =
            this.prisma.attBlockConvoHistory(att);
          const url = cdnUrl;

          if (mime) {
            const kind = bound.get(att.id);

            if (kind === "pdf") {
              content.push({
                type: "input_file",
                file_url: url,
                filename: name,
                detail: "high"
              } satisfies OpenAI.Responses.ResponseInputFile);
            } else if (kind === "image") {
              content.push({
                type: "input_image",
                image_url: url,
                detail: "high"
              } satisfies OpenAI.Responses.ResponseInputImage);
            } else {
              const label = name.replaceAll("[", "\\[").replaceAll("]", "\\]");
              textParts.push(
                assetType === "IMAGE"
                  ? `![${label}](${url})`
                  : `[${label}](${url})`
              );
            }
          }
        }

        const text = this.messageText(msg);
        if (text.length > 0) {
          textParts.push(text);
        }

        content.push({
          type: "input_text",
          text: textParts.join("\n\n")
        } satisfies OpenAI.Responses.ResponseInputText);

        input.push({
          role: "user",
          content
        } satisfies OpenAI.Responses.EasyInputMessage);
      } else {
        const textParts = Array.of<string>();
        const modelIdentifier = `[${msg.provider.toLowerCase()}/${msg.model ?? "unknown"}]`;

        textParts.push(`${modelIdentifier}\n${this.messageText(msg)}`);

        for (const att of msg.attachments) {
          // owned by an IMAGE_GEN block — messageText places it at its ordinal
          if (att.messageBlock) continue;

          const { cdnUrl, assetType, mime, name } =
            this.prisma.attBlockConvoHistory(att);

          if (mime) {
            const label = name.replaceAll("[", "\\[").replaceAll("]", "\\]");
            textParts.push(
              assetType === "IMAGE"
                ? `![${label}](${cdnUrl})`
                : `[${label}](${cdnUrl})`
            );
          }
        }

        input.push({
          role: "assistant",
          content: textParts.join("\n\n")
        } as const satisfies OpenAI.Responses.EasyInputMessage);
      }
    }

    return input satisfies ResponseInput;
  }

  /**
   * Local read-only tool bridge (Sovereign CLI) — canonical definitions
   * mapped into the OpenAI Responses function-tool dialect fugu rides
   * (near-identity: parameters === inputSchema, strict:false to allow the
   * optional fields). The `"required" in d.inputSchema` narrowing is
   * mandatory — list_directory's as-const literal genuinely lacks the key.
   * Empty when the CLI advertises nothing.
   */
  protected localToolFunctionTools(names: readonly LocalToolName[]) {
    const advertised = new Set<string>(names);
    return LOCAL_TOOL_DEFINITIONS.filter(d => advertised.has(d.name)).map(
      d =>
        ({
          type: "function",
          name: d.name,
          description: d.description,
          strict: false,
          parameters: {
            type: "object",
            properties: d.inputSchema.properties,
            required:
              "required" in d.inputSchema && d.inputSchema.required
                ? [...d.inputSchema.required]
                : [],
            additionalProperties: false
          }
        }) satisfies OpenAI.Responses.FunctionTool
    );
  }

  protected MetaTools(
    hasUserStoreDocs: boolean,
    user_location?: OpenAI.Responses.WebSearchTool.UserLocation,
    /**
     * local read-only bridge tools (repo_search/read_file/list_directory) —
     * appended last so they compose with whatever the branch selects
     */
    localToolNames: readonly LocalToolName[] = []
  ) {
    // tool_search deliberately absent: api.meta.ai 400s it unless at least
    // one tool is marked deferred ("tools.tool_search requires at least one
    // deferred tool") — re-add alongside a deferred-tool strategy
    const tools = Array.of<OpenAI.Responses.Tool>({
      type: "web_search",
      search_context_size: "high",
      user_location
    });

    if (hasUserStoreDocs) {
      tools.unshift(this.fileSearchFunctionTool());
    }

    // memory tools attach unconditionally — conversation memory exists
    // independently of uploaded documents
    tools.push(
      this.memorySearchFunctionTool(),
      this.memoryGetChunkFunctionTool(),
      this.termOriginFunctionTool(),
      ...this.localToolFunctionTools(localToolNames)
    );

    return tools;
  }
}
