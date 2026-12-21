# Video generation on the web: the display layer (plan, 2026-12-20, lightbox added 2026-12-21)

**Status, 2026-12-21:** built and uncommitted. Not yet seen in a browser. Decisions in section 11
are settled. The parser's video arm is noted at the end of section 8.

Two real clips exist on dev. The server made them, saved them and sent them to the browser. The
browser has nothing to draw them with, so all that showed was the reasoning and the prompt echoed
back. This plan adds the player, opens the clip in the lightbox and on the attachment page, and
removes the echo.

Paths are under `apps/web/src/` unless they start with `apps/ws-server/`.

## 1. What changes

| File | Change | Size |
|---|---|---|
| `ui/chat/video-gen/index.tsx` | New. `InlineVideoGen`: the frame, the generating state, the player, the eye and download buttons | about 115 lines |
| `lib/draft-to-message.ts` | The draft carries `videoGenEnabled` and `videoGenFields`; the streaming bubble becomes `VIDEO_GEN` | about 12 lines |
| `context/ai-chat-context.tsx` | The same two fields on the context value | 5 lines |
| `ui/chat/dynamic/index.tsx` | Passes `videoGenFields` to the feed | 2 lines |
| `ui/chat/chat-feed/index.tsx` | Passes it to the streaming bubble as `liveVideoGenFields` | 5 lines |
| `ui/chat/message-bubble/index.tsx` | One prop, one memo, the width claim, the card | about 45 lines |
| `lib/asset-view.ts` | `VideoAsset` joins `AssetView`; a video row is no longer dropped | about 45 lines |
| `ui/chat/lightbox/asset-meta.tsx` | Dimensions for a video; duration, frame rate and codec rows | about 25 lines |
| `ui/chat/inline-image-gen/lightbox.tsx` | `VideoBody` | about 30 lines |
| `ui/chat/inline-image-gen/attachment-page-view.tsx` | A video arm in `Hero` | about 22 lines |
| `ui/chat/message-bubble/attachment-chips.tsx` | The play icon on a video chip | 1 line |
| `lib/helpers.ts` | The generated-url parser learns video (section 8) | about 20 lines |
| `tests/cdn-url-constituents.test.ts` | The video case | about 30 lines |
| `apps/ws-server/src/gemini/interactions-video.ts` | No echoed prompt | about 10 lines removed |

The card follows the audio path step for step. Audio is the closest existing case: one output per
turn, no partials, a card that is mounted once and fills in when the file arrives.

```
ai_chat_chunk / ai_chat_response      videoGenEnabled, videoGenFields { video, poster }
        |
lib/draft-to-message.ts deriveDraft    folds the frames: the latest videoGenFields wins
        |
context/ai-chat-context.tsx            videoGenEnabled, videoGenFields on the context value
        |
ui/chat/dynamic  ->  chat-feed         the streaming bubble alone gets liveVideoGenFields
        |
ui/chat/message-bubble                 videoGen = the live envelope while streaming,
        |                              the saved attachment (through toAssetView) after
ui/chat/video-gen InlineVideoGen       generating frame  ->  poster  ->  player
        |
        |  the eye, once the row is saved
        v
/attachment/[id]                       lightbox over the chat, or the full page on a hard load
        |
lib/asset-view.ts toAssetView          the one adapter: row -> VideoAsset
```

## 2. No echoed prompt (server)

When omni writes no text, the reply has no text block, which is what the Grok image lane does
when Grok sends an image and no words (`xai/img-gen.ts` sends `chunk: grokAgg`, empty in that
case).

```ts
// apps/ws-server/src/gemini/interactions-video.ts

// removed
if (modelText.length === 0) {
  trackedBlocks.push({
    type: "TEXT",
    content: prompt,
    ordinal: trackedBlocks.length,
    conversationId,
    durationMs: 0
  });
}

// the save and the response frame: omni's own text, or nothing
chunk: modelText,
messageBlocks: trackedBlocks,
```

The two clips already saved on dev keep their echoed text block. New turns will not have one.

## 3. The draft

```ts
// lib/draft-to-message.ts

export interface DraftDerivation {
  // ...
  readonly audioGenEnabled: boolean;
  readonly audioGenFields: AIChatResponseAudioGenFields | undefined;
  readonly videoGenEnabled: boolean;
  readonly videoGenFields: AIChatResponseVideoGenFields | undefined;
  // ...
}

// in deriveDraft, beside the audio fold
if (evt.videoGenEnabled) videoGenEnabled = true;
if (evt.videoGenFields) {
  videoGenEnabled = true;
  // n=1, no partials — the latest frame wins wholesale
  videoGenFields = evt.videoGenFields;
}

// in streamingMessageFromDerived
messageType: isAudioGenModel(ctx.model)
  ? "AUDIO_GEN"
  : derived.videoGenEnabled
    ? "VIDEO_GEN"
    : derived.imgGenEnabled
      ? "IMAGE_GEN"
      : "TEXT",
```

Every frame of a video turn carries `videoGenEnabled: true`, so the streaming bubble is
`VIDEO_GEN` from its first frame, the `*Generating Video...*` one.

## 4. The context, the feed

```tsx
// context/ai-chat-context.tsx, beside the audio pair
videoGenEnabled: boolean;
videoGenFields: AIChatResponseVideoGenFields | undefined;

videoGenEnabled: derived?.videoGenEnabled ?? false,
videoGenFields: derived?.videoGenFields,
```

```tsx
// ui/chat/dynamic/index.tsx
const { /* ... */ audioGenFields, videoGenFields } = useAIChatContext();

<ChatFeed
  /* ... */
  audioGenFields={audioGenFields}
  videoGenFields={videoGenFields}
/>
```

```tsx
// ui/chat/chat-feed/index.tsx
videoGenFields?: AIChatResponseVideoGenFields;

liveVideoGenFields={
  isStreamingMessage ? (videoGenFields ?? undefined) : undefined
}
```

Only the streaming bubble gets the live value, so the committed bubbles keep skipping per-token
renders.

## 5. The bubble

The saved clip goes through `toAssetView`, the same adapter the lightbox uses, exactly as the audio
memo does. The card and the lightbox then read one model of the clip.

```tsx
// ui/chat/message-bubble/index.tsx

// props
liveVideoGenFields?: AIChatResponseVideoGenFields;

// omni playback source — the live envelope while streaming, the committed
// attachment (videoGenOutput != null) through the one adapter thereafter
const videoGen = useMemo(() => {
  if (message.messageType !== "VIDEO_GEN" || message.senderType !== "AI") {
    return undefined;
  }
  const live = liveVideoGenFields?.video;
  const liveUrl = live?.attBlock?.cdnUrl;
  if (live && liveUrl) {
    return {
      src: liveUrl,
      poster: live.videoGenOutput?.posterCdnUrl,
      width: live.attBlock?.width ?? undefined,
      height: live.attBlock?.height ?? undefined,
      attachmentId: undefined
    };
  }
  const att = message.attachments.find(a => a.videoGenOutput != null);
  const asset = att ? toAssetView(att) : null;
  if (asset?.kind === "VIDEO") {
    return {
      src: asset.original.src,
      poster: asset.poster,
      width: asset.width,
      height: asset.height,
      attachmentId: asset.id
    };
  }
  return undefined;
}, [
  message.messageType,
  message.senderType,
  message.attachments,
  liveVideoGenFields
]);
```

The width claim, beside the audio one, so the bubble is full width from its first frame:

```tsx
(message.messageType === "AUDIO_GEN" && message.senderType === "AI") ||
(message.messageType === "VIDEO_GEN" && message.senderType === "AI")
  ? "w-[85%]"
  : "",
```

The card, after the audio card:

```tsx
{message.messageType === "VIDEO_GEN" &&
  message.senderType === "AI" &&
  (isStreaming || videoGen !== undefined) && (
    // ONE mounted card for the whole turn: it appears in its generating
    // state with the first frame and fills in when the clip's url arrives;
    // the Eye waits for the committed row's id
    <InlineVideoGen
      src={videoGen?.src}
      poster={videoGen?.poster}
      width={videoGen?.width}
      height={videoGen?.height}
      attachmentId={videoGen?.attachmentId}
      className="mt-3"
    />
  )}
```

`ThinkingSection` is not touched. The reasoning blocks render above the card as they do today.

The poster is saved as an image attachment on the same message. Nothing draws it on its own: the
image canvas only takes rows with an `imageGenOutput`, and the poster has none.

## 6. The card

The same frame as the image canvas (`ui/chat/image-gen/index.tsx`): the muted rounded box that
takes the media's ratio, the ripple while generating, the pill, the eye and download buttons in the
corner.

```tsx
// ui/chat/video-gen/index.tsx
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
```

How it differs from the image canvas, and why:

- **No full-frame hover overlay.** The image canvas lays one over the picture. Over a video it
  would cover the player's own controls, so the two buttons sit alone in the corner.
- **No latching effects.** The image canvas latches the url, size and kind through refs and effects
  because partial frames replace each other. A clip arrives once, so the props are used directly.
- **The browser's own controls** (`controls`). Play, seek, volume, fullscreen and
  picture-in-picture come for free.
- **A real download.** `downloadAsset` fetches the file and saves it under its own name
  (`<seriesId>-0.mp4`), the way the audio player and the lightbox do. A plain link with `download`
  only opens the clip in a new tab, because the CDN is another origin.

## 7. The lightbox and the attachment page

Both read one model, `AssetView`, built by `toAssetView`. Today that function returns nothing for a
video (`lib/asset-view.ts:206`), so `/attachment/<id>` of a clip is blank. The change is one new
member of the union; the compiler then points at every place that has to draw it.

### 7.1 The model

```ts
// lib/asset-view.ts

export type VideoAsset = AssetBase & {
  kind: "VIDEO";
  /** Unknown when no relation carries them; the frame then sizes itself. */
  width: number | undefined;
  height: number | undefined;
  /** Seconds, from the extractor; the element still decides once it loads. */
  duration: number | undefined;
  poster: string | undefined;
  frameRate: number | undefined;
  codec: string | undefined;
  hasAudio: boolean;
  /** The model's text beside the clip, when it wrote any. */
  content: string | undefined;
};

export type AssetView = ImageAsset | DocumentAsset | AudioAsset | VideoAsset;
```

```ts
// toAssetView

// removed
if (row.assetType === "VIDEO") return null;

// the lineage row, beside the audio one
const videoGen = row.videoGenOutput;

const generatingModel =
  inline?.generatingModel ??
  gen?.generatingModel ??
  audioGen?.generatingModel ??
  videoGen?.generatingModel;
const facilitatingModel =
  inline?.facilitatingModel ??
  gen?.facilitatingModel ??
  audioGen?.facilitatingModel ??
  videoGen?.facilitatingModel;
const provider =
  inline?.provider ?? gen?.provider ?? audioGen?.provider ?? videoGen?.provider;

// the new arm, before the document fall-through
if (row.assetType === "VIDEO") {
  const meta = originalBlock.video;
  return {
    ...base,
    kind: "VIDEO",
    title:
      sender === "AI"
        ? `${generatedBy ?? "Generated"} video`
        : (originalBlock.filename ?? parsedFilename ?? "Uploaded video"),
    // the block carries the display size (turned when the rotation says so)
    width: originalBlock.width ?? meta?.width ?? videoGen?.width,
    height: originalBlock.height ?? meta?.height ?? videoGen?.height,
    // ms on the row
    duration: meta && meta.duration > 0 ? meta.duration / 1000 : undefined,
    poster: videoGen?.posterCdnUrl ?? meta?.poster?.cdnUrl,
    frameRate: nonNull(meta?.frameRate),
    codec: nonNull(meta?.codec),
    hasAudio: meta?.hasAudio ?? false,
    content: nonNull(videoGen?.content)
  } satisfies VideoAsset;
}
```

The series needs no new code. The existing fall-back reads it from the url, and a clip's url is
`<ms>-<seriesId>-0.mp4`, so the series id, the ordinal and the download name `<seriesId>-0.mp4`
come out right.

`kindLabel` gains `"video"`.

### 7.2 The header and the spec sheet

```tsx
// ui/chat/lightbox/asset-meta.tsx

/** "1280 × 720" when both edges are known. */
export function dimensions(asset: AssetView) {
  return (asset.kind === "IMAGE" || asset.kind === "VIDEO") &&
    asset.width !== undefined &&
    asset.height !== undefined
    ? `${asset.width} × ${asset.height}`
    : undefined;
}

// in specRows: the Dimensions row for an image or a video, then after Format
asset.kind === "VIDEO" && asset.duration !== undefined
  ? {
      term: "Duration",
      value: (
        <span className="font-mono tabular-nums">{asset.duration} s</span>
      )
    }
  : null,
asset.kind === "VIDEO" && asset.frameRate !== undefined
  ? {
      term: "Frame rate",
      value: (
        <span className="font-mono tabular-nums">{asset.frameRate} fps</span>
      )
    }
  : null,
asset.kind === "VIDEO" && asset.codec
  ? {
      term: "Codec",
      value: (
        <span className="font-mono">
          {asset.codec}
          {asset.hasAudio ? " · audio" : ""}
        </span>
      )
    }
  : null,
```

The lightbox header line then reads like an image's: `1280 × 720 · MP4 · 5.6 MB`.

### 7.3 The lightbox

```tsx
// ui/chat/inline-image-gen/lightbox.tsx

/** The clip at its own size, capped by the viewport the way a fitted image is. */
function VideoBody({ asset }: { asset: VideoAsset }) {
  return (
    <video
      src={asset.src}
      poster={asset.poster}
      controls
      autoPlay
      playsInline
      preload="metadata"
      className={cn(
        "bg-muted rounded-xl shadow-2xl",
        asset.width === undefined || asset.height === undefined
          ? "max-h-[calc(100dvh-9rem)] max-w-[calc(100vw-2rem)]"
          : undefined
      )}
      style={
        asset.width !== undefined && asset.height !== undefined
          ? frameStyle(asset.width, asset.height, true)
          : undefined
      }
    />
  );
}

// in Lightbox
{asset.kind === "IMAGE" ? (
  <ImageBody /* ... */ />
) : asset.kind === "DOCUMENT" ? (
  <DocumentEmbed /* ... */ />
) : asset.kind === "VIDEO" ? (
  <VideoBody asset={asset} />
) : (
  <AudioBody asset={asset} />
)}
```

`frameStyle` is the function the image body already uses, in its fit mode. The Fit / 100% button
stays image-only. The header's download and close buttons work as they are.

### 7.4 The full page

```tsx
// ui/chat/inline-image-gen/attachment-page-view.tsx, in Hero

if (asset.kind === "VIDEO") {
  return (
    <video
      src={asset.src}
      poster={asset.poster}
      controls
      playsInline
      preload="metadata"
      className="bg-muted ring-border/60 max-h-[72dvh] max-w-full rounded-2xl shadow-2xl ring-1"
      style={
        asset.width !== undefined && asset.height !== undefined
          ? {
              aspectRatio: `${asset.width} / ${asset.height}`,
              width: `min(100%, ${asset.width}px)`
            }
          : undefined
      }
    />
  );
}
```

The page's text under the title already fits a clip without a change: "<model> output, served as
MP4 with byte-range seeking."

### 7.5 The chip

```tsx
// ui/chat/message-bubble/attachment-chips.tsx
const Icon =
  asset.kind === "AUDIO" ? AudioLines : asset.kind === "VIDEO" ? Play : FileText;
```

This only matters for a video on a user message. A generated clip is drawn by the card, not a chip.

## 8. The url parser learns video

`toCdnUrlConstituents` in `lib/helpers.ts` knows images and audio. Anything else it reports as a
pdf document, and its test states that as the contract. So today a generated clip's url parses as:

```
https://assets-dev.../generated/<userId>/<ms>-<seriesId>-0.mp4

type: "InlineImageGenOutput"   assetType: "DOCUMENT"   ext: "pdf"   sId, sOrdinal: correct
```

`fileDownloadName` builds on that, and the page's Download button and the card's download both call
it. Without a change the clip would be saved as `<seriesId>.pdf`.

```ts
// lib/helpers.ts

export function isVideo(s: string) {
  return s === "mp4" || s === "webm" || s === "mov";
}

// toCdnUrlConstituents, after sId and sOrdinal are read, before the image arm
if (isVideo(ext)) {
  return {
    type: "VideoGenOutput",
    senderType,
    sId,
    sOrdinal,
    ext,
    timestampMs,
    userId,
    assetOrigin: assetOriginToUppercase(assetOrigin),
    assetType: "VIDEO",
    compatStatus: "ALIASED"
  } as const;
}

// fileDownloadName: a clip keeps its ordinal, like an image
if (d.assetType === "IMAGE" || d.assetType === "VIDEO") {
  return `${d.sId}-${d.sOrdinal}.${d.ext}`;
}
```

Only urls that end in a video extension take the new arm. No generated url had one before
2026-12-20, so nothing that exists today parses differently.

The test gains the video case, written first so it fails before the arm exists:

```ts
// tests/cdn-url-constituents.test.ts

describe("cdnUrlHandler — generated video", () => {
  it("a clip keeps its extension, reads as VIDEO, and rebuilds", () => {
    const { host, isProd } = FIXTURES.dev;
    const u = `${host}/generated/${USER_ID}/1766275200000-${SERIES_ID}-0.mp4`;
    const c = cdnUrlHandler(u, isProd);
    assert.equal(c.senderType, "AI");
    if (c.senderType !== "AI") return;
    assert.equal(c.type, "VideoGenOutput");
    assert.equal(c.assetType, "VIDEO");
    assert.equal(c.ext, "mp4");
    assert.equal(c.sId, SERIES_ID);
    assert.equal(c.sOrdinal, 0);
  });

  it("downloads under <seriesId>-<ordinal>.mp4", () => {
    const u = `${FIXTURES.prod.host}/generated/${USER_ID}/1766275200000-${SERIES_ID}-0.mp4`;
    assert.equal(fileDownloadName(u), `${SERIES_ID}-0.mp4`);
  });
});
```

The fixture-driven test keeps passing: its `byType` tally gets a `VideoGenOutput` key, and its
"anything else is a pdf" expectation becomes "anything that is neither an image nor a video".

The user-side parser (`userCdnUrlConstituents`) is not touched. It has the same rule for uploads,
and that is outside this step.

**As built (2026-12-21).** Andrew added `isVideo` and the arm himself, shaped like the audio arm
(`sId: filename`). A clip's basename carries its ordinal, so that read the id as `<seriesId>-0`.
At his word the arm now sits below the series split and returns `sId` and `sOrdinal` like the image
arm, with his condition kept as he wrote it; `fileDownloadName` treats `VIDEO` like `IMAGE`. The
test has the video case (it failed on the id before the move and passes after) and its
fixture-driven expectations know about video. On the two saved clips the series now matches the
row: `<seriesId>`, ordinal 0, download `<seriesId>-0.mp4`.

Audio is the one generated type whose url has no ordinal (`<ms>-<id>.mp3`), which is why its arm
reads the whole stem as the id. Making audio follow `seriesId-ordinal.ext` would be a change in the
audio lanes, and is not part of this.

## 9. What you would see

- **On send:** the bubble at full width, the reasoning blocks filling in, and under them a 16:9
  frame with the ripple and "Generating video...".
- **When the clip lands:** the same frame takes the clip's own size, shows the poster, and has a
  play button. The download button is in the corner.
- **Once the turn is saved:** the eye appears beside the download button.
- **The eye:** the lightbox opens over the chat and the clip plays there at its own size, capped by
  the window. The header reads "Generated · <model>" and `1280 × 720 · MP4 · 5.6 MB`. The inline
  player pauses.
- **A hard load of `/attachment/<id>`:** the full page, with the player, the title and the spec
  sheet (model, dimensions, format, duration, frame rate, codec, size, series).
- **After a reload of the chat:** the same card, from the saved attachment.

## 10. Not in this step

- **Carrying the position between the card and the lightbox.** The lightbox starts the clip from
  the beginning. The audio player shares one element across views; a video element cannot be in two
  places, so this needs its own small design.
- **Pausing a song when a clip starts.** The shared audio player and a clip can sound together.
- **Keeping playback across the commit.** The streaming bubble and the saved one are different
  mounts, so a clip started in the second before the turn commits restarts.
- **The frame's ratio before the clip lands.** It is 16:9 until the clip's size is known. A 9:16
  request changes shape when the clip arrives, as an image does today.
- **Uploaded videos.** The adapter's video arm is not limited to generated clips, so a video row on
  a user message would get a chip and open in the lightbox. I have not confirmed the upload path
  takes video, and the user-side url parser would still name its download `.pdf`.
- **A custom player.**

## 11. Decisions (Andrew, 2026-12-21)

1. **Native controls** for the time being.
2. **Autoplay:** none in the chat. The clip plays on open in the lightbox, reached by the eye.
   "Only on focus maybe" was floated for the inline player and is not built.
3. **The url parser learns video:** yes (section 8).
4. **Duration on the spec sheet** shown as stored, `10.027 s`.
