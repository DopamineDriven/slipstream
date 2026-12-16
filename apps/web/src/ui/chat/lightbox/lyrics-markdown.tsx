"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * A markdown lyric sheet (Lyria 4), run through the chat's own markdown processor and sized like `LyricsPanel`:
 * section headings in the small mono caps, lyric lines at body size. The processor's headings are in-page links,
 * which have nowhere to go inside a drawer or a dialog, so they are inert here.
 */
export function LyricsMarkdown({
  lyrics,
  className
}: {
  lyrics: string;
  className?: string | undefined;
}) {
  const [sheet, setSheet] = useState<
    { lyrics: string; body: ReactNode } | undefined
  >(undefined);

  useEffect(() => {
    let stale = false;
    void (async () => {
      let body: ReactNode = lyrics;
      try {
        const { processMarkdownToReact } = await import("@/lib/processor");
        body = await processMarkdownToReact(lyrics);
      } catch (error) {
        console.error("Lyrics markdown processing error:", error);
      }
      if (!stale) setSheet({ lyrics, body });
    })();
    return () => {
      stale = true;
    };
  }, [lyrics]);

  const ready = sheet?.lyrics === lyrics;

  return (
    <section aria-label="Lyrics" className={cn("flex flex-col", className)}>
      <div
        className={cn(
          "flex flex-col gap-2 pr-3 text-sm leading-relaxed text-pretty",
          "[&_p]:mb-0 [&_p]:leading-relaxed [&_p]:whitespace-pre-wrap",
          "[&_h1]:text-base! [&_h1]:font-semibold",
          "[&_h2]:text-muted-foreground [&_h2]:mt-4 [&_h2]:font-mono [&_h2]:text-[11px]! [&_h2]:tracking-wide [&_h2]:uppercase",
          "[&_blockquote]:text-muted-foreground [&_blockquote]:mb-0 [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-xs [&_blockquote]:break-normal [&_blockquote]:hyphens-none [&_blockquote]:whitespace-normal",
          "[&_a.anchor]:pointer-events-none",
          // holds the sheet's height while it is processed, without flashing raw markdown
          ready ? "" : "invisible whitespace-pre-wrap"
        )}>
        {ready ? sheet.body : lyrics}
      </div>
    </section>
  );
}
