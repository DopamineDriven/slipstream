"use client";

/**
 * The send path — extracted from `ai-chat-context.tsx`'s `sendChat`. Assembles the `AIChatRequest` + the optimistic
 * user message, drives `store.beginSend`, emits via the WS client, and rotates the asset batch. It sits DOWNSTREAM
 * of `chat-input`'s `asset_ready` gate, so attachments are already real (real CDN URLs) — this hook never re-checks
 * readiness, it just fires. Per-conversation: it skips if the store is already streaming, plus a 500ms duplicate-
 * send guard keyed by prompt. Reads (never mutates) the outer contexts (model / api-keys / asset / cookies / WS).
 */
import type { AttachmentPreview } from "@/hooks/use-asset-metadata";
import type { ChatStore } from "@/state/chat/store";
import { useCallback, useMemo, useRef } from "react";
import { useApiKeys } from "@/context/api-keys-context";
import { useAssetUpload } from "@/context/asset-context";
import { useAudioGenCtx } from "@/context/audio-gen-context";
import { useChatWebSocketContext } from "@/context/chat-ws-context";
import { useConversationIdStore } from "@/context/conversation-id-context";
import { useCookiesCtx } from "@/context/cookie-context";
import { useModelSelection } from "@/context/model-selection-context";
import { useSTTCtx } from "@/context/stt-context";
import { buildOptimisticAttachment } from "@/lib/attachment-mapper";
import { loadCuid2 } from "@/lib/cuid";
import { getModel } from "@/lib/models";
import { createUserMessage } from "@/lib/ui-message-helpers";
import { chatStoreRegistry } from "@/state/chat/store-registry";
import type {
  AIChatRequest,
  AIChatRequestImgGenFields,
  AIChatRequestVideoGenFields,
  AllModelsUnion,
  ClientContextWorkupProps,
  UserMetadata
} from "@slipstream/types";
import { toPrismaFormat } from "@slipstream/types";

/** The payload `ChatInput` emits via `onUserMessage` — assets are already real (gated upstream on `asset_ready`). */
export interface SendChatPayload {
  readonly content: string;
  readonly attachments?: AttachmentPreview[];
  readonly batchId?: string;
  readonly imgGenEnabled?: boolean;
  readonly imgGenFields?: AIChatRequestImgGenFields;
  readonly videoGenEnabled?: boolean;
  readonly videoGenFields?: AIChatRequestVideoGenFields;
}

/** Provider-key fallback when the WS provider-context hasn't arrived yet (ported from ai-chat-context.tsx). */
const fallbackApiKeys = {
  isDefault: {
    anthropic: false,
    cohere: false,
    gemini: false,
    grok: false,
    mistral: false,
    meta: false,
    openai: false,
    vercel: false,
    deepseek: false,
    moonshotai: false,
    zai: false,
    alibaba: false,
    minimax: false,
    sakana: false
  },
  isSet: {
    anthropic: false,
    cohere: false,
    gemini: false,
    grok: false,
    mistral: false,
    meta: false,
    openai: false,
    vercel: false,
    deepseek: false,
    moonshotai: false,
    zai: false,
    alibaba: false,
    minimax: false,
    sakana: false
  }
} satisfies ClientContextWorkupProps;

export function useSendChat(
  store: ChatStore,
  userId: string | undefined,
  /** the façade's conversation; `null` on "/", where a send starts a new one */
  activeConversationId: string | null,
  /** switch the façade to the conversation a send just started */
  adoptConversation: (conversationId: string, store: ChatStore) => void
) {
  const conversationIds = useConversationIdStore();
  const { selectedModel } = useModelSelection();
  const { isAudioGenEnabled, setHasLyrics, setHasAudio } = useAudioGenCtx();
  const { providerContext } = useApiKeys();
  const { startNewBatch, currentBatchId, getUploadsByBatchId, getByPreviewId } =
    useAssetUpload();
  const {
    currentBatchId: currentSttBatchId,
    hasDictations,
    rotateBatch: rotateSttBatch
  } = useSTTCtx();
  const { getAll } = useCookiesCtx();
  const { sendEvent } = useChatWebSocketContext();

  const { city, country, latlng, postalCode, region, tz, locale, ip, ua, via } =
    getAll();
  const metadata = useMemo(() => {
    const useragent = ua ? decodeURIComponent(ua) : undefined;
    const timezone = tz ? decodeURIComponent(tz) : undefined;
    const ipAddress = ip ? decodeURIComponent(ip) : undefined;
    const [lat, lng] = latlng
      ? decodeURIComponent(latlng)
          .split(",")
          .map(p => Number.parseFloat(p))
      : [undefined, undefined];
    return {
      city,
      country,
      postalCode,
      region,
      tz: timezone,
      ip: ipAddress,
      ua: useragent,
      latlng: `${lat},${lng}`,
      locale,
      via: via === "cli" ? "cli" : "web"
    } satisfies UserMetadata;
  }, [city, ip, ua, country, latlng, postalCode, region, tz, locale,via]);

  // Dedupe identical sends within 500ms (a stray double-submit), cleared after 2s.
  const recentSendsRef = useRef<Map<string, number>>(new Map());

  /**
   * Build the request and the optimistic bubble, start the send, and put it on the wire. `mintedId` is set when
   * this send starts a conversation: the id was minted in this tab, so the URL, the store key and the bubble are
   * final from this moment and nothing is re-keyed when the first chunk arrives.
   */
  const dispatch = useCallback(
    (
      payload: SendChatPayload,
      content: string,
      mintedId: string | undefined
    ) => {
      if (!userId) return;
      const conversationId =
        mintedId ?? store.getStatusSnapshot().conversationId;
      const target =
        mintedId === undefined
          ? store
          : chatStoreRegistry.getOrCreate(mintedId);

      // Optimistic attachments: already real (the gate guarantees real cdnUrls); we just shape them for the bubble.
      const optimisticAttachments = (payload.attachments ?? []).map(preview => {
        const info = getByPreviewId(preview.id);
        return buildOptimisticAttachment(preview, conversationId, {
          draftId: info?.draftId ?? undefined,
          attachmentId: info?.attachmentId ?? undefined,
          cdnUrl: info?.cdnUrl ?? undefined,
          publicUrl: info?.publicUrl ?? undefined,
          filename: info?.filename ?? undefined,
          mime: info?.mime ?? undefined,
          size: info?.size ?? undefined
        });
      });

      const optimisticUser = createUserMessage({
        id: `user-${Date.now()}-${Math.random()}`,
        ordinal: 0,
        content,
        isImageGen: payload.imgGenEnabled ?? false,
        userId,
        provider: toPrismaFormat(selectedModel.provider),
        model: selectedModel.modelId,
        conversationId,
        createdAt: new Date(),
        responseOutput: null,
        messageType: payload.imgGenEnabled
          ? "IMAGE_GEN"
          : payload.videoGenEnabled
            ? "VIDEO_GEN"
            : "TEXT",
        disliked: null,
        liked: null,
        senderType: "USER",
        thinkingDuration: null,
        conversationMemoryChunkId: null,
        thinkingText: null,
        tryAgain: null,
        attachments: optimisticAttachments,
        updatedAt: new Date(),
        userKeyId: null,
        imageGenJob: null
      });

      // batchId: explicit (ChatInput had attachments) else the current batch only if it actually has uploads.
      let batchId = payload.batchId ?? undefined;
      if (!batchId) {
        const current = currentBatchId ?? undefined;
        const hasUploads = current
          ? (getUploadsByBatchId(current)?.length ?? 0) > 0
          : false;
        batchId = hasUploads ? current : undefined;
      }

      // sttBatchId: the current dictation batch only if it holds DECOUPLED
      // dictations — same shape as the asset batch derivation above
      const sttBatchId = hasDictations
        ? (currentSttBatchId ?? undefined)
        : undefined;

      const keys = providerContext ?? fallbackApiKeys;
      const request = {
        metadata,
        type: "ai_chat_request",
        conversationId,
        // a conversation this send starts, or one minted here whose create never landed (a retry)
        isNewChat:
          mintedId !== undefined ||
          conversationIds.isUnpersisted(conversationId),
        prompt: content,
        provider: selectedModel.provider,
        model: getModel(
          selectedModel.provider,
          selectedModel.modelId as AllModelsUnion
        ),
        hasProviderConfigured: keys.isSet[selectedModel.provider],
        isDefaultProvider: keys.isDefault[selectedModel.provider],
        maxTokens: undefined,
        systemPrompt: undefined,
        temperature: undefined,
        topP: undefined,
        batchId,
        sttBatchId,
        imgGenEnabled: payload.imgGenEnabled,
        // set by VideoGenProvider (on for a pure video model, no user
        // toggle) and carried here on the composer's payload, as image is
        videoGenEnabled: payload.videoGenEnabled,
        // auto-set from the targeted model (lyria = audio gen, no user
        // toggle) — the derivation lives in AudioGenProvider
        audioGenEnabled: isAudioGenEnabled,
        imgGenFields:
          payload.imgGenEnabled === true ? payload.imgGenFields : undefined,
        videoGenFields:
          payload.videoGenEnabled === true ? payload.videoGenFields : undefined
      } satisfies AIChatRequest;

      // re-arm the per-turn audioGen milestones (lyrics → audio) for this send
      setHasLyrics(false);
      setHasAudio(false);

      if (mintedId !== undefined) {
        // the shallow move: the address bar and usePathname() go to the real URL, Next's router is not told, so
        // nothing suspends or remounts
        window.history.pushState(null, "", `/chat/${mintedId}`);
        conversationIds.markMinted(mintedId);
        chatStoreRegistry.markBornHere(mintedId);
        adoptConversation(mintedId, target);
      }

      target.beginSend(request, optimisticUser);
      sendEvent("ai_chat_request", request);
      startNewBatch();
      rotateSttBatch();
    },
    [
      store,
      userId,
      selectedModel,
      isAudioGenEnabled,
      setHasLyrics,
      setHasAudio,
      providerContext,
      metadata,
      currentBatchId,
      getUploadsByBatchId,
      getByPreviewId,
      startNewBatch,
      currentSttBatchId,
      hasDictations,
      rotateSttBatch,
      sendEvent,
      conversationIds,
      adoptConversation
    ]
  );

  return useCallback(
    (payload: SendChatPayload) => {
      if (!userId) return;
      const content = payload.content.trim();
      if (!content) return;

      // Already streaming this conversation — ignore the double-fire.
      if (store.getStatusSnapshot().isStreaming) return;

      const dedupeKey = `${userId}-${content}`;
      const now = Date.now();
      const lastSentAt = recentSendsRef.current.get(dedupeKey);
      if (lastSentAt && now - lastSentAt < 500) return;
      recentSendsRef.current.set(dedupeKey, now);
      setTimeout(() => recentSendsRef.current.delete(dedupeKey), 2000);

      // "/" (and the legacy /chat/new-chat URL) has no conversation yet, so this send starts one
      const startsConversation =
        activeConversationId === null || activeConversationId === "new-chat";
      if (!startsConversation) {
        dispatch(payload, content, undefined);
        return;
      }
      // minted ahead by ConversationIdProvider, so the usual path awaits nothing
      const ready = conversationIds.take();
      if (ready !== undefined) {
        dispatch(payload, content, ready);
        return;
      }
      // the cuid chunk had not loaded when the user sent: load it, then send
      void loadCuid2().then(
        createId => dispatch(payload, content, createId()),
        (err: unknown) =>
          console.error("[send] could not mint a conversation id", err)
      );
    },
    [store, userId, activeConversationId, conversationIds, dispatch]
  );
}
