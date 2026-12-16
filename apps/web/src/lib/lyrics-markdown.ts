import { formatLyrics, parseLyrics } from "@/lib/lyrics";

/**
 * Lyria 4 writes its sheet as plain markdown (`# Title`, `## Verse`, `>` notes). Every earlier lyria uses the
 * `[[A0]]` / `[:]` notation `lyrics.ts` reads, so a sheet carrying either marker always stays with that formatter.
 */
const HEADING = /^#{1,2} \S/m;
const NOTATION = /\[\[[A-Z]\d+\]\]|\[:\]/;

export function isMarkdownLyrics(text: string) {
  return HEADING.test(text) && !NOTATION.test(text);
}

/** What the copy button puts on the clipboard: markdown as written, notation through its formatter. */
export function lyricsForClipboard(text: string) {
  return isMarkdownLyrics(text) ? text.trim() : formatLyrics(parseLyrics(text));
}
