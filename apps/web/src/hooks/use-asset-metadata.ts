"use client";

import type { FileSpecs } from "@/utils/mimedown-worker";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAssetUpload } from "@/context/asset-context";
import { FileMimeWorker } from "@/utils/mimedown-worker";

export interface AttachmentPreview {
  id: string;
  file: File;
  filename: string;
  mime: string;
  size: number;
  status: "pending" | "uploading" | "uploaded" | "error" | "removing";
  progress?: number;
  thumbnail?: string;
  error?: string;
  width?: number;
  height?: number;
  messageBlockId?: string;
}

export interface AttachmentPreviewProps {
  attachments: AttachmentPreview[];
}

export function useAssetMetadata({ attachments }: AttachmentPreviewProps) {
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [metadata, setMetadata] = useState<Record<string, FileSpecs>>({});
  const [size, setSize] = useState<Record<string, number>>({});
  const { setAssetMetadata } = useAssetUpload();

  /** made on the first file, so a page that attaches nothing never loads the wasm */
  const workerRef = useRef<FileMimeWorker | undefined>(undefined);
  /** attachment ids already handed to the worker */
  const startedRef = useRef(new Set<string>());

  useEffect(() => {
    const started = startedRef.current;
    return () => {
      workerRef.current?.terminate();
      workerRef.current = undefined;
      started.clear();
    };
  }, []);

  useEffect(() => {
    for (const attachment of attachments) {
      if (startedRef.current.has(attachment.id)) continue;
      startedRef.current.add(attachment.id);

      // Images → thumbnail
      if (attachment.mime.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = e => {
          const dataUrl = e.target?.result;
          if (typeof dataUrl !== "string") return;
          setThumbnails(prev => ({
            ...prev,
            [attachment.id]: dataUrl
          }));
        };
        reader.readAsDataURL(attachment.file);
      }

      if (!workerRef.current) {
        const made = new FileMimeWorker();
        workerRef.current = made;
        // a worker that could not start answers nothing: the next file makes another
        made.ready.catch(() => {
          if (workerRef.current === made) workerRef.current = undefined;
        });
      }
      const worker = workerRef.current;

      // Every kind → what the file says of itself
      void worker.specsForFile(attachment.file).then(
        got => {
          setMetadata(prev => ({
            ...prev,
            [attachment.id]: got
          }));
          setSize(prev => ({
            ...prev,
            [attachment.id]: attachment.size
          }));
          const wire = worker.metadataFromSpecs(got);
          if (wire) setAssetMetadata(attachment.id, wire);
        },
        (error: unknown) => {
          console.warn(
            `Failed to extract metadata for ${attachment.filename}: `,
            error
          );
        }
      );
    }
  }, [attachments, setAssetMetadata]);

  const formatFileSize = useCallback((bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${Number.parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
  }, []);

  const getStatusColor = useCallback((status: AttachmentPreview["status"]) => {
    switch (status) {
      case "pending":
        return "text-muted-foreground";
      case "uploading":
        return "text-blue-500";
      case "uploaded":
        return "text-green-500";
      case "error":
        return "text-red-500";
      case "removing":
        return "text-muted-foreground";
      default:
        return "text-muted-foreground";
    }
  }, []);

  const getStatusText = useCallback(
    (attachment: AttachmentPreview) => {
      const meta = metadata[attachment.id];
      let baseStatus = "";

      switch (attachment.status) {
        case "pending":
          baseStatus = "Ready to upload";
          break;
        case "uploading":
          baseStatus = `Uploading... ${attachment.progress ?? 0}%`;
          break;
        case "uploaded":
          baseStatus = "Uploaded";
          break;
        case "error":
          baseStatus = attachment.error ?? "Upload failed";
          break;
        default:
          baseStatus = "Unknown";
      }

      // Enrich preview line with image/document quick facts on pending
      if (attachment.status === "pending" && meta) {
        if (meta.type === "IMAGE") {
          if (meta.facts.animated) {
            baseStatus += ` • Animated (${meta.facts.frames} frames)`;
          }
        } else if (meta.type === "DOCUMENT") {
          const parts = Array.of<string>(meta.ext.toUpperCase());
          if (typeof meta.facts.pageCount === "number")
            parts.push(
              `${meta.facts.pageCount} page${meta.facts.pageCount === 1 ? "" : "s"}`
            );
          if (typeof meta.facts.wordCount === "number")
            parts.push(`${meta.facts.wordCount} words`);
          if (meta.detail.type === "text") {
            parts.push(`${meta.detail.detail.lineCount} lines`);
            parts.push(meta.detail.detail.encoding.toUpperCase());
          }
          baseStatus += ` • ${parts.join(" • ")}`;
        }
      }

      return baseStatus;
    },
    [metadata]
  );

  return {
    size,
    attachments,
    thumbnails,
    metadata,
    getStatusText,
    getStatusColor,
    formatFileSize
  };
}
