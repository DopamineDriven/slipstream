"use client";

import type { CSSProperties } from "react";
import { useRef } from "react";
import Link from "next/link";
import { downloadAsset, fileDownloadName } from "@/lib/helpers";
import { cn } from "@/lib/utils";
import { baseButtonVariants, Button, Download, Eye } from "@slipstream/ui";

export interface InlineVideoGenProps {
  /** Undefined while the clip is rendering. */
  src?: string | undefined;
  poster?: string | undefined;
  /** The clip's display size; unknown while it renders. */
  width?: number | undefined;
  height?: number | undefined;
  /** The committed row's id; absent during the live window, so the Eye waits for commit. */
  attachmentId?: string | undefined;
  className?: string;
}

const cornerButton =
  "bg-foreground/90 text-background hover:bg-foreground hover:text-background backdrop-blur-sm";

/**
 * The frame takes the clip's ratio, so nothing is cropped: width is the
 * intrinsic pixel width capped by the column, height follows from
 * `aspect-ratio`. 16:9 only while no dimensions are known. Same rule as the
 * image canvas.
 */
function frameStyle(w: number | undefined, h: number | undefined) {
  if (!w || !h) {
    return { aspectRatio: "16 / 9", width: "100%" } satisfies CSSProperties;
  }
  return {
    aspectRatio: `${w} / ${h}`,
    width: `min(100%, ${w}px)`
  } satisfies CSSProperties;
}

/**
 * A video generation inline in the response. One mount for the whole turn:
 * the generating frame first, then the poster and the player in the same box.
 * The clip never starts on its own here; the lightbox is where it autoplays.
 */
export function InlineVideoGen({
  src,
  poster,
  width,
  height,
  attachmentId,
  className
}: InlineVideoGenProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  return (
    <div
      id={attachmentId ? `attachment-${attachmentId}` : undefined}
      data-attachment-id={attachmentId}
      className={cn(
        "bg-muted group relative mx-auto max-w-3xl overflow-hidden rounded-2xl",
        className
      )}
      style={frameStyle(width, height)}>
      <div
        className={cn(
          "absolute inset-0 transition-opacity duration-500",
          src ? "opacity-0" : "opacity-100"
        )}>
        <div className="ripple-container" />
      </div>

      {src ? (
        <>
          <video
            ref={videoRef}
            src={src}
            poster={poster}
            controls
            playsInline
            preload="metadata"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute top-4 right-4 flex gap-2 opacity-30 transition-opacity duration-300 group-hover:opacity-100 focus-within:opacity-100">
            {attachmentId ? (
              <Link
                href={`/attachment/${attachmentId}`}
                scroll={false}
                aria-label="Open video in lightbox"
                // the lightbox plays its own element; this one stops so the
                // two never sound at once
                onClick={() => videoRef.current?.pause()}
                className={cn(
                  baseButtonVariants({ variant: "ghost", size: "icon" }),
                  cornerButton
                )}>
                <Eye className="size-4" />
              </Link>
            ) : null}
            <Button
              size="icon"
              variant="ghost"
              aria-label="Download video"
              className={cornerButton}
              onClick={() => void downloadAsset(src, fileDownloadName(src))}>
              <Download className="size-4" />
            </Button>
          </div>
        </>
      ) : (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="animate-fade-in bg-background/80 border-border inline-flex items-center gap-2 rounded-full border px-4 py-2 backdrop-blur-sm">
            <div className="bg-primary h-2 w-2 animate-pulse rounded-full" />
            <span className="text-sm font-medium">Generating video...</span>
          </div>
        </div>
      )}
    </div>
  );
}
