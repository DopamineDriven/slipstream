"use client";

import type { AttachmentPreview } from "@/hooks/use-asset-metadata";
import type { FileSpecs } from "@/utils/mimedown-worker";
import { default as NextImage } from "next/image";
import { useAssetMetadata } from "@/hooks/use-asset-metadata";
import { imgSrcMapper } from "@/lib/img-helper";
import { cn } from "@/lib/utils";
import { Button, Card, CardContent, FileText, X } from "@slipstream/ui";

interface AttachmentPreviewProps {
  attachments: AttachmentPreview[];
  onRemove: (id: string) => void;
  className?: string;
  // Optional: if provided, component won't run useAssetMetadata
  thumbnails?: Record<string, string>;
  metadata?: Record<string, FileSpecs>;
  getStatusText?: (attachment: AttachmentPreview) => string;
  getStatusColor?: (status: AttachmentPreview["status"]) => string;
  formatFileSize?: (bytes: number) => string;
}

const NO_ATTACHMENTS = Array.of<AttachmentPreview>();

export function AttachmentPreviewComponent({
  attachments,
  onRemove,
  className,
  thumbnails: externalThumbnails,
  metadata: externalMetadata,
  getStatusText: externalGetStatusText,
  getStatusColor: externalGetStatusColor,
  formatFileSize: externalFormatFileSize
}: AttachmentPreviewProps) {
  // Always call hook (React rules) but only use if external props not provided;
  // with them provided it is given nothing to read, so no file is read twice
  const internalData = useAssetMetadata({
    attachments: externalMetadata ? NO_ATTACHMENTS : attachments
  });
  // Use external props if provided, otherwise fall back to hook data
  const thumbnails = externalThumbnails ?? internalData.thumbnails;
  const metadata = externalMetadata ?? internalData.metadata;
  const getStatusText = externalGetStatusText ?? internalData.getStatusText;
  const getStatusColor = externalGetStatusColor ?? internalData.getStatusColor;
  const formatFileSize = externalFormatFileSize ?? internalData.formatFileSize;

  if (attachments.length === 0) return null;
  console.log({ metadata });
  return (
    <div
      className={cn(
        "scrollbar-thin scrollbar-thumb-muted scrollbar-track-transparent max-h-32 space-y-2 overflow-y-auto",
        className
      )}>
      {attachments.map(attachment => {
        const meta = metadata[attachment.id];
        // Determine meta type robustly
        let metaType: FileSpecs["type"];
        if (meta?.type) {
          metaType = meta.type;
        } else if (attachment.mime.startsWith("image/")) {
          metaType = "IMAGE";
        } else if (attachment.mime.startsWith("audio/")) {
          metaType="AUDIO";
        }  else if (attachment.mime.startsWith("video/")) {
          metaType="VIDEO";
        } else {
          metaType = "DOCUMENT";
        }


        // Prepare doc quick facts (format/pages/words/encoding)
        let docFormat: string | null = null;
        let docPageCount: number | null = null;
        let docWordCount: number | null = null;
        let docEncoding: string | null = null;
        if (metaType === "DOCUMENT") {
          if (meta?.type === "DOCUMENT" && meta.specs.facts.type ==="document") {
            docFormat = meta.ext.toUpperCase();
            docPageCount = meta.facts.pageCount;
            docWordCount = meta.facts.wordCount;
            docEncoding =
              meta.detail.type === "text"
                ? meta.detail.detail.encoding.toUpperCase()
                : null;
                
          } else {
            const m = attachment.mime;
            if (m === "application/pdf") docFormat = "PDF";
            else if (m.includes("text/md")) docFormat === "MD";
            else if (m.includes("wordprocessingml")) docFormat = "DOCX";
            else if (m.includes("presentationml")) docFormat = "PPTX";
            else if (m.includes("spreadsheetml")) docFormat = "XLSX";
            else if (m.startsWith("text/")) docFormat = "TEXT";
          }
        }

        const thumbnail = thumbnails[attachment.id];
        return (
          <Card
            key={attachment.id}
            className={cn(
              "border-border/50 bg-muted/30",
              attachment.status === "removing" && "opacity-50"
            )}>
            <CardContent className="flex items-center gap-3 p-1.5">
              <div className="shrink-0">
                {attachment.mime.startsWith("image/") ? (
                  <div className="relative">
                    <NextImage
                      src={
                        thumbnail ??
                        "https://raw.githubusercontent.com/DopamineDriven/slipstream/refs/heads/main/turborepo/apps/web/public/aic-logo.svg"
                      }
                      alt={attachment.filename}
                      width={attachment.width ?? 40}
                      height={attachment.height ?? 40}
                      unoptimized={
                        attachment.thumbnail
                          ? imgSrcMapper.includes(attachment.thumbnail)
                            ? false
                            : true
                          : attachment.mime === "image/tiff"
                            ? false
                            : attachment?.mime === "image/heic"
                              ? false
                              : attachment.mime === "image/bmp"
                                ? false
                                : true
                      }
                      className="h-10 w-10 rounded-md object-cover md:h-12 md:w-12"
                    />
                    {meta?.type === "IMAGE" && meta.facts.animated && (
                      <div className="absolute -top-1 -right-1 rounded-full bg-blue-500 px-1 text-xs text-white">
                        {meta.ext.toUpperCase()}
                      </div>
                    )}
                    {attachment.status === "uploading" &&
                      attachment.progress !== undefined && (
                        <div className="absolute inset-0 flex items-center justify-center rounded-md bg-black/50">
                          <div className="text-xs font-medium text-white">
                            {attachment.progress}%
                          </div>
                        </div>
                      )}
                  </div>
                ) : (
                  <div className="bg-muted flex h-10 w-10 items-center justify-center rounded-md md:h-12 md:w-12">
                    <FileText className="text-muted-foreground h-5 w-5 md:h-6 md:w-6" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-foreground truncate text-sm font-medium">
                  {attachment.filename}
                </div>
                <div className="hidden items-center gap-2 text-xs md:flex">
                  <span className={getStatusColor(attachment.status)}>
                    {getStatusText(attachment)}
                  </span>
                  <span className="text-muted-foreground">•</span>
                  <span className="text-muted-foreground">
                    {formatFileSize(attachment.size)}
                  </span>
                  {attachment.mime.startsWith("image/") &&
                    metaType === "IMAGE" &&
                    meta?.type === "IMAGE" && (
                      <>
                        <span className="text-muted-foreground">•</span>
                        <span className="text-muted-foreground">
                          {meta.facts.width} × {meta.facts.height}
                        </span>
                        {meta.facts.hasAlpha && (
                          <>
                            <span className="text-muted-foreground">•</span>
                            <span className="text-muted-foreground">Alpha</span>
                          </>
                        )}
                        <span className="text-muted-foreground">•</span>
                        <span className="text-muted-foreground">
                          {meta.ext.toUpperCase()}
                        </span>
                        {meta.facts.colorSpace !== "unknown" && (
                          <>
                            <span className="text-muted-foreground">•</span>
                            <span className="text-muted-foreground">
                              {meta.facts.colorSpace.toUpperCase()}
                            </span>
                          </>
                        )}
                        {meta.facts.iccProfile && (
                          <>
                            <span className="text-muted-foreground">•</span>
                            <span className="text-muted-foreground">ICC</span>
                          </>
                        )}
                      </>
                    )}
                  {metaType === "DOCUMENT" && (
                    <>
                      {docFormat && (
                        <>
                          <span className="text-muted-foreground">•</span>
                          <span className="text-muted-foreground">
                            {docFormat}
                          </span>
                        </>
                      )}
                      {typeof docPageCount === "number" && (
                        <>
                          <span className="text-muted-foreground">•</span>
                          <span className="text-muted-foreground">
                            {docPageCount} page{docPageCount === 1 ? "" : "s"}
                          </span>
                        </>
                      )}
                      {typeof docWordCount === "number" && (
                        <>
                          <span className="text-muted-foreground">•</span>
                          <span className="text-muted-foreground">
                            {docWordCount} words
                          </span>
                        </>
                      )}
                      {docEncoding && (
                        <>
                          <span className="text-muted-foreground">•</span>
                          <span className="text-muted-foreground">
                            {docEncoding}
                          </span>
                        </>
                      )}
                    </>
                  )}
                </div>
                <div className="text-xs md:hidden">
                  <span className={getStatusColor(attachment.status)}>
                    {getStatusText(attachment)}
                  </span>
                </div>
                {attachment.status === "uploading" &&
                  attachment.progress !== undefined && (
                    <div className="bg-muted mt-1 h-1 w-full overflow-hidden rounded-full">
                      <div
                        className="h-full bg-blue-500 transition-all duration-300"
                        style={{ width: `${attachment.progress}%` }}
                      />
                    </div>
                  )}
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => onRemove(attachment.id)}
                className="text-muted-foreground hover:text-foreground h-6 w-6 md:h-8 md:w-8"
                disabled={attachment.status === "removing"}>
                <X className="h-3 w-3 md:h-4 md:w-4" />
                <span className="sr-only">Remove attachment</span>
              </Button>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
