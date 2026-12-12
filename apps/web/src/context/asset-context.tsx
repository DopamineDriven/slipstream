"use client";

import type { AttachmentPreview } from "@/hooks/use-asset-metadata";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import { useChatWebSocketContext } from "@/context/chat-ws-context";
import { usePathnameContext } from "@/context/pathname-context";
import type {
  AssetOrigin,
  EventTypeMap,
  MetadataUnion
} from "@slipstream/types";
import { createDraftId } from "@slipstream/types";

type UploadTaskTrimmed = Pick<
    UploadTask,
    | "draftId"
    | "batchId"
    | "attachmentId"
    | "ordinal"
    | "status"
    | "progress"
    | "cdnUrl"
    | "publicUrl"
    | "filename"
    | "mime"
    | "size"
    | "previewId"
  >;

interface AssetContextValue {
  activeConversationId: string | null;
  currentBatchId: string | null;
  uploadProgress: number; // avg percent across all tasks
  isUploading: boolean;
  error: string | null;
  isConnected: boolean;

  getBatchId: () => string;
  startNewBatch: () => string;
  finalizeCurrentBatch: () => void;
  // Lookup helpers for optimistic UI
  getUploadsByBatchId: (
    batchId: string
  ) => UploadTaskTrimmed[];
  getByPreviewId: (
    previewId: string
  ) =>
    | UploadTaskTrimmed
    | undefined;
  registerAssets: (
    attachments: AttachmentPreview[],
    conversationId?: string,
    origin?: Extract<AssetOrigin, "UPLOAD" | "PASTED" | "SCREENSHOT">,
    batchId?: string
  ) => void;

  /**
   * removes an attachment from the composer on the server; settles once the
   * server has answered. "KEPT" means it is still attached
   */
  removeAsset: (previewId: string) => Promise<"REMOVED" | "KEPT">;

  /**
   * the composer's own reading of a file, kept by preview id and sent with
   * its completion frame when it has arrived by then
   */
  setAssetMetadata: (
    previewId: string,
    metadata: MetadataUnion<"C->S">
  ) => void;

  clearError: () => void;
  resetUploads: () => void;
}

/** Internal, minimal task */
type UploadTask = {
  draftId: string;
  batchId: string;
  ordinal: number;
  previewId?: string;
  attachmentId?: string;
  /** the in-flight PUT, kept so a removal can abort it */
  xhr?: XMLHttpRequest;
  /** HELD: waiting for the attachment id before the frame is sent */
  removal?: "HELD" | "SENT";

  // object info
  file: File;
  filename: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;

  // presign/instructions
  bucket?: string;
  key?: string;
  uploadUrl?: string;
  requiredHeaders?: Record<string, string>;

  // status
  progress: number; // 0..100
  status: "REQUESTED" | "UPLOADING" | "READY" | "FAILED" | "REMOVING";
  versionId?: string;
  etag?: string;
  error?: string;
  // resolved urls
  cdnUrl?: string | null;
  publicUrl?: string | null;
  uploadStartedAt?: number;
};

const AssetContext = createContext<AssetContextValue | undefined>(undefined);

export function AssetProvider({
  children,
  userId
}: {
  children: React.ReactNode;
  userId: string;
}) {
  const { conversationId: pathConvId } = usePathnameContext();
  const { client, sendEvent, isConnected } = useChatWebSocketContext();

  // core state (same style as AIChat)
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(pathConvId ?? "new-chat");
  const [currentBatchId, setCurrentBatchId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const batchOrdinalRef = useRef<Map<string, number>>(
    new Map<string, number>()
  );

  const seedBatch = (bId: string) => {
    if (!batchOrdinalRef.current.has(bId)) batchOrdinalRef.current.set(bId, 0);
  };

  const nextOrdinal = (bId: string) => {
    const n = batchOrdinalRef.current.get(bId) ?? 0;
    batchOrdinalRef.current.set(bId, n + 1);
    return n;
  };

  // keep conv id in sync with PathnameContext (passive read mirroring AIChat context workup)
  useEffect(() => {
    if (pathConvId && pathConvId !== activeConversationId) {
      // eslint-disable-next-line
      setActiveConversationId(pathConvId);
    }
  }, [pathConvId, activeConversationId]);

  // task store: super simple
  const tasksByDraftIdRef = useRef<Map<string, UploadTask>>(new Map());
  const previewIdToDraftIdRef = useRef<Map<string, string>>(new Map());
  /** draftId → the promise a pending removeAsset call is waiting on */
  const removalsRef = useRef(
    new Map<string, PromiseWithResolvers<"REMOVED" | "KEPT">>()
  );
  /** previewId → what the composer's worker read from the file */
  const metadataByPreviewIdRef = useRef(
    new Map<string, MetadataUnion<"C->S">>()
  );

  const setAssetMetadata = useCallback(
    (previewId: string, metadata: MetadataUnion<"C->S">) => {
      metadataByPreviewIdRef.current.set(previewId, metadata);
    },
    []
  );

  const clearError = useCallback(() => setError(null), []);
  const resetUploads = useCallback(() => {
    tasksByDraftIdRef.current.clear();
    metadataByPreviewIdRef.current.clear();
    setUploadProgress(0);
    setIsUploading(false);
    setError(null);
  }, []);

  // recompute overall progress + flags
  const recompute = useCallback(() => {
    const tasks = Array.from(tasksByDraftIdRef.current.values());
    if (tasks.length === 0) {
      setUploadProgress(0);
      setIsUploading(false);
      return;
    }
    const avg = Math.round(
      tasks.reduce((s, t) => s + (t.progress ?? 0), 0) / tasks.length
    );
    setUploadProgress(avg);
    setIsUploading(
      tasks.some(t => t.status === "REQUESTED" || t.status === "UPLOADING")
    );
  }, []);

  const getBatchId = useCallback((): string => {
    if (currentBatchId) return currentBatchId;
    const b = `batch_${Date.now().toString(36)}`;
    setCurrentBatchId(b);
    seedBatch(b);
    return b;
  }, [currentBatchId]);

  const startNewBatch = useCallback((): string => {
    const b = `batch_${Date.now().toString(36)}`;
    setCurrentBatchId(b);
    return b;
  }, []);

  const finalizeCurrentBatch = useCallback(() => {
    if (currentBatchId) batchOrdinalRef.current.delete(currentBatchId);
    setCurrentBatchId(null);
  }, [batchOrdinalRef, currentBatchId]);

  /** XHR uploader (progress + header parity) */
  const uploadToS3 = useCallback(
    async (opts: {
      url: string;
      file: File;
      headers?: Record<string, string>;
      onProgress?: (pct: number) => void;
      onStart: (xhr: XMLHttpRequest) => void;
    }): Promise<{ versionId: string; etag?: string }> => {
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        opts.onStart(xhr);
        xhr.onabort = () =>
          reject(new DOMException("upload aborted", "AbortError"));
        xhr.upload.onprogress = e => {
          if (e.lengthComputable) {
            opts.onProgress?.(Math.round((e.loaded / e.total) * 100));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            const v = xhr.getResponseHeader("x-amz-version-id");
            if (!v) return reject(new Error("Missing x-amz-version-id"));
            const etag = xhr.getResponseHeader("ETag")?.replace(/"/g, "");
            resolve({ versionId: v, etag });
          } else {
            reject(new Error(`Upload failed: ${xhr.status}`));
          }
        };
        xhr.onerror = () => reject(new Error("Network error during upload"));
        xhr.open("PUT", opts.url);
        if (opts.headers)
          for (const [k, v] of Object.entries(opts.headers))
            xhr.setRequestHeader(k, v);
        xhr.send(opts.file);
      });
    },
    []
  );

  /** Public action: register assets (C→S step 1) */
  const registerAssets = useCallback(
    (
      attachments: AttachmentPreview[],
      conversationId?: string,
      origin: Extract<
        AssetOrigin,
        "UPLOAD" | "PASTED" | "SCREENSHOT"
      > = "UPLOAD",
      batchId?: string
    ) => {
      if (!userId) {
        console.warn("[AssetContext] Cannot register without userId");
        return;
      }
      const convId = conversationId ?? activeConversationId ?? "new-chat";

      const bId = batchId ?? getBatchId();

      seedBatch(bId);

      attachments.forEach(a => {
        if (a.id && previewIdToDraftIdRef.current.has(a.id)) return;

        const ordinal = nextOrdinal(bId);

        const draftId = createDraftId(userId, convId, bId, ordinal);

        if (a.id) previewIdToDraftIdRef.current.set(a.id, draftId);

        tasksByDraftIdRef.current.set(draftId, {
          draftId,
          batchId: bId,
          ordinal,
          previewId: a.id,
          file: a.file,
          filename: a.filename,
          mime: a.mime,
          size: a.size,
          width: a.width,
          height: a.height,
          progress: 0,
          status: "REQUESTED"
        });

        // fire initial event (C→S) with your canonical names
        if (origin === "PASTED" || origin === "SCREENSHOT") {
          sendEvent("asset_paste", {
            type: "asset_paste",
            conversationId: convId,
            draftId,
            batchId: bId,
            ordinal,
            filename: a.filename,
            mime: a.mime,
            size: a.size,
            width: a.width,
            height: a.height
          } satisfies EventTypeMap["asset_paste"]);
        } else {
          sendEvent("asset_attached", {
            type: "asset_attached",
            conversationId: convId,
            draftId,
            batchId: bId,
            ordinal,
            filename: a.filename,
            mime: a.mime,
            size: a.size,
            width: a.width,
            height: a.height
          } satisfies EventTypeMap["asset_attached"]);
        }
      });

      setIsUploading(true);
      recompute();
    },
    [userId, activeConversationId, getBatchId, sendEvent, recompute]
  );

  /** C→S: the removal frame for a task, by what the task has reached */
  const sendRemoval = useCallback(
    (task: UploadTask) => {
      if (task.attachmentId && task.cdnUrl != null) {
        sendEvent("asset_removed_post_completion", {
          type: "asset_removed_post_completion",
          batchId: task.batchId,
          draftId: task.draftId,
          ordinal: task.ordinal,
          attachmentId: task.attachmentId
        } satisfies EventTypeMap["asset_removed_post_completion"]);
      } else {
        sendEvent("asset_removed_in_flight", {
          type: "asset_removed_in_flight",
          batchId: task.batchId,
          draftId: task.draftId,
          ordinal: task.ordinal,
          attachmentId: task.attachmentId
        } satisfies EventTypeMap["asset_removed_in_flight"]);
      }
      task.removal = "SENT";
    },
    [sendEvent]
  );

  /** a removal ended: drop the task, or put it back as it was */
  const settleRemoval = useCallback(
    (task: UploadTask, outcome: "REMOVED" | "KEPT") => {
      const removal = removalsRef.current.get(task.draftId);
      removalsRef.current.delete(task.draftId);
      if (outcome === "REMOVED") {
        tasksByDraftIdRef.current.delete(task.draftId);
        if (task.previewId) {
          previewIdToDraftIdRef.current.delete(task.previewId);
          metadataByPreviewIdRef.current.delete(task.previewId);
        }
      } else {
        task.removal = undefined;
        // an upload that was aborted for the removal is not coming back
        task.status = task.cdnUrl != null ? "READY" : "FAILED";
        setError("Could not remove attachment");
      }
      recompute();
      removal?.resolve(outcome);
    },
    [recompute]
  );

  /** Public action: remove an attachment from the composer (C→S) */
  const removeAsset = useCallback(
    (previewId: string) => {
      const draftId = previewIdToDraftIdRef.current.get(previewId);
      const task = draftId ? tasksByDraftIdRef.current.get(draftId) : undefined;
      if (!task) return Promise.resolve("REMOVED" as const);

      const pending = removalsRef.current.get(task.draftId);
      if (pending) return pending.promise;

      const removal = Promise.withResolvers<"REMOVED" | "KEPT">();
      removalsRef.current.set(task.draftId, removal);

      if (!task.attachmentId && task.status === "FAILED") {
        // INIT failed for this draft: the server holds nothing to remove
        settleRemoval(task, "REMOVED");
        return removal.promise;
      }

      task.status = "REMOVING";
      if (task.attachmentId) {
        task.xhr?.abort();
        sendRemoval(task);
      } else {
        // no attachment id yet: the frame goes out when the instructions (or
        // their error) arrive for this draft
        task.removal = "HELD";
      }
      recompute();
      return removal.promise;
    },
    [recompute, sendRemoval, settleRemoval]
  );

  // after a reconnect, a removal the server may not have heard is sent again;
  // the frames are safe to repeat. Only the offline → online edge counts, so
  // a held removal is never sent early by an unrelated re-render
  const wasConnectedRef = useRef(isConnected);
  useEffect(() => {
    const wasConnected = wasConnectedRef.current;
    wasConnectedRef.current = isConnected;
    if (!isConnected || wasConnected) return;
    for (const task of tasksByDraftIdRef.current.values()) {
      if (task.removal) sendRemoval(task);
    }
  }, [isConnected, sendRemoval]);

  /** WS subscriptions — single effect, like AIChat */
  useEffect(() => {
    // S→C: presigned upload instructions
    const handleUploadInstructions = (
      evt: EventTypeMap["asset_upload_instructions"]
    ) => {
      const task = tasksByDraftIdRef.current.get(evt.draftId ?? "");
      if (!task) {
        // nothing here will upload this draft (it was removed, or its task is
        // gone), so the row the server just created is removed too
        console.warn("[AssetContext] Missing task for draftId:", evt.draftId);
        sendEvent("asset_removed_in_flight", {
          type: "asset_removed_in_flight",
          batchId: evt.batchId,
          draftId: evt.draftId,
          ordinal: Number.parseInt(
            evt.draftId.slice(evt.draftId.lastIndexOf("~") + 1),
            10
          ),
          attachmentId: evt.attachmentId
        } satisfies EventTypeMap["asset_removed_in_flight"]);
        return;
      }

      if (task.removal === "HELD") {
        // removed before its id was known: now it is, so the frame goes out
        // and the upload never starts
        task.attachmentId = evt.attachmentId;
        sendRemoval(task);
        return;
      }

      task.attachmentId = evt.attachmentId;
      task.uploadUrl = evt.uploadUrl;
      task.requiredHeaders = evt.requiredHeaders;
      task.bucket = evt.bucket;
      task.key = evt.key;
      task.status = "UPLOADING";
      task.uploadStartedAt =
        typeof performance !== "undefined" && performance.now
          ? performance.now()
          : Date.now();
      task.progress = 0;
      recompute();

      // optional transitional event (C→S)
      sendEvent("asset_upload_prepare", {
        type: "asset_upload_prepare",
        conversationId: evt.conversationId,
        filename: task.filename,
        mime: task.mime,
        size: task.size,
        origin: "UPLOAD",
        draftId: task.draftId,
        batchId: task.batchId
      } as EventTypeMap["asset_upload_prepare"]);

      // start the PUT (C→S3)
      const headers = {
        ...(evt.requiredHeaders ?? {}),
        "Content-Type": task.mime || evt.mimeType || "application/octet-stream"
      };

      uploadToS3({
        url: evt.uploadUrl,
        file: task.file,
        headers,
        onStart: xhr => {
          task.xhr = xhr;
        },
        onProgress: pct => {
          task.progress = pct;
          recompute();
        }
      })
        .then(({ versionId, etag }) => {
          // removed while the last bytes went out: the server deletes the
          // object, and no completion is reported
          if (task.removal) return;
          task.versionId = versionId;
          task.etag = etag;
          const end =
            typeof performance !== "undefined" && performance.now
              ? performance.now()
              : Date.now();
          const duration = Math.max(
            0,
            Math.round(end - (task.uploadStartedAt ?? end))
          );

          // C→S: completion (server will finalize + emit asset_ready)
          sendEvent("asset_upload_complete", {
            type: "asset_upload_complete",
            conversationId: evt.conversationId,
            userId,
            bucket: evt.bucket,
            key: evt.key,
            attachmentId: task.attachmentId,
            draftId: task.draftId,
            batchId: task.batchId,
            versionId,
            publicUrl: `https://${evt.bucket}.s3.amazonaws.com/${encodeURIComponent(evt.key)}?versionId=${encodeURIComponent(versionId)}`,
            etag,
            success: true,
            duration,
            bytesUploaded: task.size,
            width: task.width,
            height: task.height,
            metadata: task.previewId
              ? metadataByPreviewIdRef.current.get(task.previewId)
              : undefined
          } as EventTypeMap["asset_upload_complete"]);
        })
        .catch(err => {
          // an abort for a removal is not a failed upload
          if (task.removal) return;
          task.status = "FAILED";
          task.error =
            typeof err !== "string" ? JSON.stringify(err, null, 2) : err;
          setError(task.error);
          recompute();

          sendEvent("asset_upload_complete_error", {
            type: "asset_upload_complete_error",
            conversationId: evt.conversationId,
            bucket: evt.bucket,
            key: evt.key,
            metadata: task.previewId
              ? metadataByPreviewIdRef.current.get(task.previewId)
              : undefined,
            versionId: task.versionId,
            userId,
            attachmentId: task.attachmentId,
            draftId: task.draftId,
            width: task.width,
            height: task.height,

            batchId: task.batchId,
            error: String(err),
            success: false
          } as EventTypeMap["asset_upload_complete_error"]);
        });
    };

    // S→C: server finalized (authoritative)
    const handleAssetReady = (evt: EventTypeMap["asset_ready"]) => {
      const task = tasksByDraftIdRef.current.get(evt.draftId ?? "");
      if (task) {
        task.status = "READY";
        task.progress = 100;
        task.versionId = evt.versionId ?? task.versionId;
        task.etag = evt.etag ?? task.etag;
        // capture resolved urls (prefer cdn)
        task.cdnUrl = evt.cdnUrl ?? evt.downloadUrl ?? task.cdnUrl ?? null;
        task.publicUrl = evt.publicUrl ?? task.publicUrl ?? null;
      }
      recompute();
    };

    const handleUploadError = (
      evt: EventTypeMap["asset_upload_complete_error"]
    ) => {
      const task = tasksByDraftIdRef.current.get(evt.draftId ?? "");
      if (task) {
        task.status = "FAILED";
        task.error = evt.error ?? "unknown";
      }
      setError(evt.error ?? "Upload failed");
      recompute();
    };

    // S→C: INIT failed, so no instructions are coming for this draft
    const handleInstructionsError = (
      evt: EventTypeMap["asset_upload_instructions_error"]
    ) => {
      const task = tasksByDraftIdRef.current.get(evt.draftId);
      if (!task) return;
      if (task.removal) {
        // the server holds nothing for this draft: the removal is done
        settleRemoval(task, "REMOVED");
        return;
      }
      task.status = "FAILED";
      task.error = evt.error;
      setError(evt.error);
      recompute();
    };

    // S→C: the server's verdict on a removal. The row decides: gone (deleted,
    // never there, or already sent with its message) or still attached
    const handleRemovalAck = (
      evt:
        | EventTypeMap["asset_removed_in_flight_ack"]
        | EventTypeMap["asset_removed_post_completion_ack"]
    ) => {
      const task = tasksByDraftIdRef.current.get(evt.draftId);
      if (!task) return;
      const gone =
        evt.databaseDeletion === "SUCCESS" ||
        evt.databaseDeletion === "REFUSED" ||
        (evt.databaseDeletion === "FAILED" &&
          evt.databaseReason === "NOT_FOUND");
      settleRemoval(task, gone ? "REMOVED" : "KEPT");
    };

    client.on("asset_upload_instructions", handleUploadInstructions);
    client.on("asset_upload_instructions_error", handleInstructionsError);
    client.on("asset_ready", handleAssetReady);
    client.on("asset_upload_complete_error", handleUploadError);
    client.on("asset_removed_in_flight_ack", handleRemovalAck);
    client.on("asset_removed_post_completion_ack", handleRemovalAck);

    // When a user message is dispatched, proactively rotate to a NEW batch
    // so the next compose session cannot reuse the prior batchId.
    client.on("ai_chat_request", () => {
      setCurrentBatchId(() => `batch_${Date.now().toString(36)}`);
    });

    return () => {
      client.off("asset_upload_instructions");
      client.off("asset_upload_instructions_error");
      client.off("asset_ready");
      client.off("asset_upload_complete_error");
      client.off("asset_removed_in_flight_ack");
      client.off("asset_removed_post_completion_ack");
      client.off("ai_chat_request");
    };
  }, [
    client,
    sendEvent,
    uploadToS3,
    userId,
    recompute,
    sendRemoval,
    settleRemoval
  ]);

  // Lookup helpers exposed to UI
  const getUploadsByBatchId = useCallback((batchId: string) => {
    return Array.from(tasksByDraftIdRef.current.values())
      .filter(t => t.batchId === batchId)
      .map(t => ({
        draftId: t.draftId,
        ordinal: t.ordinal,
        batchId: t.batchId,
        attachmentId: t.attachmentId,
        status: t.status,
        progress: t.progress,
        cdnUrl: t.cdnUrl ?? null,
        publicUrl: t.publicUrl ?? null,
        filename: t.filename,
        mime: t.mime,
        size: t.size,
        previewId: t.previewId
      }));
  }, []);

  const getByPreviewId = useCallback((previewId: string) => {
    const draft = previewIdToDraftIdRef.current.get(previewId);
    if (!draft) return undefined;
    const t = tasksByDraftIdRef.current.get(draft);
    if (!t) return;
    return {
      ordinal: t.ordinal,
      draftId: t.draftId,
      batchId: t.batchId,
      attachmentId: t.attachmentId,
      status: t.status,
      progress: t.progress,
      cdnUrl: t.cdnUrl ?? null,
      publicUrl: t.publicUrl ?? null,
      filename: t.filename,
      mime: t.mime,
      size: t.size,
      previewId: t.previewId
    } as const;
  }, []);

  const value = useMemo<AssetContextValue>(
    () => ({
      activeConversationId,
      currentBatchId,
      uploadProgress,
      isUploading,
      error,
      isConnected,
      getBatchId,
      startNewBatch,
      finalizeCurrentBatch,
      getUploadsByBatchId,
      getByPreviewId,
      registerAssets,
      removeAsset,
      setAssetMetadata,
      clearError,
      resetUploads
    }),
    [
      activeConversationId,
      currentBatchId,
      uploadProgress,
      isUploading,
      error,
      isConnected,
      getBatchId,
      startNewBatch,
      finalizeCurrentBatch,
      getUploadsByBatchId,
      getByPreviewId,
      registerAssets,
      removeAsset,
      setAssetMetadata,
      clearError,
      resetUploads
    ]
  );

  return (
    <AssetContext.Provider value={value}>{children}</AssetContext.Provider>
  );
}

export function useAssetUpload() {
  const ctx = useContext(AssetContext);
  if (!ctx) throw new Error("useAssetUpload must be used within AssetProvider");
  return ctx;
}
