# Video generation on the web: the video-gen context (plan, 2026-12-20)

**Status, 2026-12-20: built, not yet seen in a browser.** Andrew approved the plan and the files
in section 1 are written (uncommitted). The web app type-checks and lints clean and its 49 tests
pass. `lib/video-ctx.ts` already existed, written by Andrew, and is used as it is. Not yet done: a
look at the composer and the drawer in a running app, and a real send.

This was the plan as agreed before the build.

Revised on 2026-12-20 with Andrew's decisions: video gen is handled at the context level the same
way image gen is, wrapping the authenticated layout; a toggle icon sits beside the image one under
the composer; a settings drawer like the image one sets aspect ratio, resolution and duration; 360p
is offered; Grok stays out for now, but adding it must be simple.

It does not cover the card, the player or the lightbox.

Paths are under `apps/web/src/` unless they start with `packages/` or `apps/ws-server/`.

## Where things stand

- **Server:** the omni lane is built and rehearsed, not yet run against Google.
- **Validation package:** `gemini-omni-1.2-flash` is in `isGeminiVideoGenModel` and the package is
  rebuilt (Andrew, 2026-12-19). The server's gate now treats a 1.2 request with the flag as a video
  request.
- **Web:** nothing sets or sends `videoGenEnabled`. That is what this plan adds.

## 1. What changes

| File | Change | Size |
|---|---|---|
| `lib/video-ctx.ts` | New. The web's instance of the validation package, as `lib/img-ctx.ts` is for images | 3 lines |
| `hooks/use-omni-video-gen.ts` | New. Omni's settings, options, defaults and local storage, shaped like `hooks/use-grok-img-gen.ts` | about 130 lines |
| `context/video-gen-context.tsx` | New. `VideoGenProvider` and `useVideoGen`, shaped like `context/image-gen-context.tsx` | about 170 lines |
| `app/(chat)/layout.tsx` | Mount the provider beside `ImageGenProvider` | 2 lines |
| `ui/chat/chat-input/video-gen-controls.tsx` | New. The settings drawer, shaped like `image-gen-controls.tsx` | about 90 lines |
| `ui/chat/chat-input/index.tsx` | The toggle button, the drawer, and two fields on the payload | about 45 lines |
| `hooks/use-send-chat.ts` | Two fields on the payload type and on the request | about 8 lines |
| `apps/ws-server/src/gemini/interactions-video.ts` | The two CDN URLs on the `persisted to s3` log line | 2 lines |

No contract change: `AIChatRequest` already has `videoGenEnabled` and `videoGenFields`.

## 2. The web's instance of the package

```ts
// lib/video-ctx.ts
import { VideoGenValidation } from "@slipstream/video-gen";

export const videoCtx = new VideoGenValidation();
```

The package is already a dependency of the web app and imports types only. Its predicates are
called inline where they are needed, the way `imgCtx`'s are.

## 3. Omni's settings hook

One hook per provider, as image gen has. This is omni's. Grok's will sit beside it as
`hooks/use-grok-video-gen.ts` with the same return shape.

```ts
// hooks/use-omni-video-gen.ts
"use client";

import { useCallback, useEffect, useState } from "react";
import { videoCtx } from "@/lib/video-ctx";
import type { VideoGen } from "@slipstream/types";

export interface OmniVideoSettings {
  aspectRatio: VideoGen.Google.Params.AspectRatio;
  resolution: VideoGen.Google.Params.Resolution;
  /** seconds */
  durationSeconds: number;
}

export interface OmniVideoSettingsUpdates {
  aspectRatio?: string;
  resolution?: string;
  durationSeconds?: number;
}

export const OMNI_ASPECT_RATIOS = [
  "16:9",
  "9:16"
] as const satisfies VideoGen.Google.Params.AspectRatio[];

export const OMNI_RESOLUTIONS = [
  "360p",
  "720p",
  "1080p",
  "4k"
] as const satisfies VideoGen.Google.Params.Resolution[];

// whole seconds. Omni takes 3 to 10
export const OMNI_DURATION_RANGE = { min: 3, max: 10 } as const;

// Google's own defaults for omni
const OMNI_DEFAULTS = {
  aspectRatio: "16:9",
  resolution: "720p",
  durationSeconds: 10
} satisfies OmniVideoSettings;

const STORAGE_KEY_PREFIX = "omni-video-settings";

function getStorageKey(modelId: string) {
  return `${STORAGE_KEY_PREFIX}:${modelId}`;
}

export function useOmniVideoSettings(modelId: string) {
  const isCapable = videoCtx.isGeminiVideoGenModel(modelId);

  const [settings, setSettings] = useState<OmniVideoSettings>(OMNI_DEFAULTS);

  // restore this model's saved settings; a value that no longer validates
  // falls back to the default
  useEffect(() => {
    if (!isCapable) return;
    try {
      const stored = localStorage.getItem(getStorageKey(modelId));
      if (stored) {
        const parsed = JSON.parse<OmniVideoSettingsUpdates>(stored);
        // oxlint-disable-next-line
        setSettings({
          aspectRatio:
            parsed.aspectRatio &&
            videoCtx.geminiValidAspectRatio(parsed.aspectRatio)
              ? parsed.aspectRatio
              : OMNI_DEFAULTS.aspectRatio,
          resolution:
            parsed.resolution && videoCtx.geminiOmniResolution(parsed.resolution)
              ? parsed.resolution
              : OMNI_DEFAULTS.resolution,
          durationSeconds:
            typeof parsed.durationSeconds === "number" &&
            videoCtx.geminiDuration(parsed.durationSeconds)
              ? parsed.durationSeconds
              : OMNI_DEFAULTS.durationSeconds
        });
      } else {
        setSettings(OMNI_DEFAULTS);
      }
    } catch {
      setSettings(OMNI_DEFAULTS);
    }
  }, [isCapable, modelId]);

  useEffect(() => {
    if (!isCapable) return;
    try {
      localStorage.setItem(getStorageKey(modelId), JSON.stringify(settings));
    } catch {
      /* ignore quota errors */
    }
  }, [isCapable, modelId, settings]);

  const updateSettings = useCallback((updates: OmniVideoSettingsUpdates) => {
    setSettings(prev => ({
      aspectRatio:
        updates.aspectRatio &&
        videoCtx.geminiValidAspectRatio(updates.aspectRatio)
          ? updates.aspectRatio
          : prev.aspectRatio,
      resolution:
        updates.resolution && videoCtx.geminiOmniResolution(updates.resolution)
          ? updates.resolution
          : prev.resolution,
      durationSeconds:
        typeof updates.durationSeconds === "number" &&
        videoCtx.geminiDuration(updates.durationSeconds)
          ? updates.durationSeconds
          : prev.durationSeconds
    }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(OMNI_DEFAULTS);
  }, []);

  return {
    settings,
    updateSettings,
    resetSettings,
    isCapable,
    aspectRatios: OMNI_ASPECT_RATIOS,
    resolutions: OMNI_RESOLUTIONS,
    durationRange: OMNI_DURATION_RANGE
  };
}
```

The three predicates are plain equality chains in the package, so TypeScript infers them as type
guards: `parsed.aspectRatio` narrows to `"16:9" | "9:16"` with no cast.

Duration is a whole number of seconds, scoped by what the model supports: 3 to 10 on omni,
defaulting to 10. `videoCtx.geminiDuration` is the check, so a stored or dragged value outside the
range is never kept.

## 4. The context

The same shape as `ImageGenProvider`: `supported`, `enabled`, `setEnabled`, `fields`, `settings`,
the option lists, `updateSettings`, `resetSettings`, and a switch on the provider.

```tsx
// context/video-gen-context.tsx
"use client";

import type { ReactNode } from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState
} from "react";
import { useModelSelection } from "@/context/model-selection-context";
import { useOmniVideoSettings } from "@/hooks/use-omni-video-gen";
import { videoCtx } from "@/lib/video-ctx";
import type {
  AIChatRequestVideoGenFields,
  Provider,
  RTC
} from "@slipstream/types";

export interface VideoGenOption {
  value: string;
  label: string;
}

export interface UnifiedVideoGenSettings {
  aspectRatio: string;
  resolution: string;
  durationSeconds: number;
}

interface VideoGenContextType {
  selectedModel: string;
  selectedProvider: Provider;
  supported: boolean;
  enabled: boolean;
  fields: AIChatRequestVideoGenFields;
  settings: UnifiedVideoGenSettings | null;
  aspectRatios: readonly VideoGenOption[];
  resolutions: readonly VideoGenOption[];
  /** whole seconds, scoped by the model */
  durationRange: { readonly min: number; readonly max: number } | null;
  setEnabled: (v: boolean) => void;
  updateSettings: (updates: RTC<UnifiedVideoGenSettings>) => void;
  resetSettings: () => void;
}

const VideoGenContext = createContext<VideoGenContextType | undefined>(
  undefined
);

// module-level, so an unsupported model gets a stable reference
const NO_OPTIONS = Array.of<VideoGenOption>();

export function VideoGenProvider({ children }: { children: ReactNode }) {
  const { selectedModel } = useModelSelection();
  const currentModelId = selectedModel.modelId;
  const currentProvider = selectedModel.provider;

  const [enabled, setEnabled] = useState(false);

  // GROK: this becomes videoCtx.isVideoGenModel(currentModelId)
  const supported = videoCtx.isGeminiVideoGenModel(currentModelId);

  // a video-only model auto-enables: targeting it IS the intent, no toggle
  // required, and it cannot be turned off (the rule ImageGenProvider applies
  // to pure image models). Every video model is video-only today. The stored
  // toggle serves a model that can make video and also do something else
  const effectiveEnabled =
    videoCtx.isGeminiVideoGenModel(currentModelId) || enabled;

  const omni = useOmniVideoSettings(currentModelId);
  // GROK: const grok = useGrokVideoSettings(currentModelId);

  useEffect(() => {
    if (!supported) {
      // oxlint-disable-next-line
      setEnabled(false);
    }
  }, [supported]);

  const settings = useMemo(() => {
    if (!supported) return null;
    switch (currentProvider) {
      case "gemini": {
        return {
          aspectRatio: omni.settings.aspectRatio,
          resolution: omni.settings.resolution,
          durationSeconds: omni.settings.durationSeconds
        } satisfies UnifiedVideoGenSettings;
      }
      // GROK: case "grok": the same three from grok.settings
      default: {
        return null;
      }
    }
  }, [
    currentProvider,
    omni.settings.aspectRatio,
    omni.settings.durationSeconds,
    omni.settings.resolution,
    supported
  ]);

  const aspectRatios = useMemo(() => {
    switch (currentProvider) {
      case "gemini": {
        return omni.aspectRatios.map(option => ({
          value: option,
          label: option
        })) satisfies VideoGenOption[];
      }
      default: {
        return NO_OPTIONS;
      }
    }
  }, [currentProvider, omni.aspectRatios]);

  const resolutions = useMemo(() => {
    switch (currentProvider) {
      case "gemini": {
        return omni.resolutions.map(option => ({
          value: option,
          label: option
        })) satisfies VideoGenOption[];
      }
      default: {
        return NO_OPTIONS;
      }
    }
  }, [currentProvider, omni.resolutions]);

  const durationRange = useMemo(() => {
    if (!supported) return null;
    switch (currentProvider) {
      case "gemini": {
        return omni.durationRange;
      }
      // GROK: case "grok": grok.durationRange, 3 up to that model's ceiling
      default: {
        return null;
      }
    }
  }, [currentProvider, omni.durationRange, supported]);

  const updateSettings = useCallback(
    (updates: RTC<UnifiedVideoGenSettings>) => {
      switch (currentProvider) {
        case "gemini": {
          omni.updateSettings(updates);
          return;
        }
        default: {
          return;
        }
      }
    },
    [currentProvider, omni]
  );

  const resetSettings = useCallback(() => {
    switch (currentProvider) {
      case "gemini": {
        omni.resetSettings();
        return;
      }
      default: {
        return;
      }
    }
  }, [currentProvider, omni]);

  // what rides the request. The task is not pinned: omni infers text-to-video,
  // image-to-video or extension from its inputs and the prompt
  const fields = useMemo(() => {
    switch (currentProvider) {
      case "gemini": {
        return {
          intent: "text_to_video",
          setIntent: false,
          aspectRatio: omni.settings.aspectRatio,
          resolution: omni.settings.resolution,
          durationSeconds: omni.settings.durationSeconds
        } satisfies AIChatRequestVideoGenFields;
      }
      default: {
        return {
          intent: "text_to_video",
          setIntent: false
        } satisfies AIChatRequestVideoGenFields;
      }
    }
  }, [
    currentProvider,
    omni.settings.aspectRatio,
    omni.settings.durationSeconds,
    omni.settings.resolution
  ]);

  const value = useMemo(
    () => ({
      selectedModel: currentModelId,
      selectedProvider: currentProvider,
      supported,
      enabled: effectiveEnabled,
      fields,
      settings,
      aspectRatios,
      resolutions,
      durationRange,
      setEnabled,
      updateSettings,
      resetSettings
    }),
    [
      aspectRatios,
      currentModelId,
      currentProvider,
      durationRange,
      effectiveEnabled,
      fields,
      resetSettings,
      resolutions,
      settings,
      supported,
      updateSettings
    ]
  );

  return (
    <VideoGenContext.Provider value={value}>
      {children}
    </VideoGenContext.Provider>
  );
}

export function useVideoGen() {
  const ctx = useContext(VideoGenContext);
  if (!ctx) {
    throw new Error("useVideoGen must be inside a provider");
  }
  return ctx;
}
```

### What adding Grok takes

The lines marked `GROK` above are the whole list:

1. `hooks/use-grok-video-gen.ts`, with Grok's own lists per model (nine aspect ratios; 480p and
   720p, plus 1080p on 1.5 and lite; 3 seconds up to that model's ceiling, 15 at most).
2. `supported` widens to `videoCtx.isVideoGenModel`.
3. A `case "grok"` arm in each switch.

Nothing else in the context, the drawer or the composer changes: they read strings and option
lists, not omni's types.

## 5. Mounting

```tsx
// app/(chat)/layout.tsx
<AudioGenProvider>
  <ImageGenProvider>
    <VideoGenProvider>
      <TTSProvider>
        {/* unchanged */}
      </TTSProvider>
    </VideoGenProvider>
  </ImageGenProvider>
</AudioGenProvider>
```

Inside `ModelSelectionProvider`, its data source, and above `AIChatProvider`, where sends happen.

## 6. The settings drawer

```tsx
// ui/chat/chat-input/video-gen-controls.tsx
"use client";

import { useVideoGen } from "@/context/video-gen-context";
import { AnimatedSelect } from "@/ui/atoms/animated-select";
import { AspectRatioShape } from "@/ui/atoms/aspect-ratio-shape";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle
} from "@/ui/atoms/drawer";
import { Slider } from "@slipstream/ui";

function VideoGenSettingsForm() {
  const videoGen = useVideoGen();

  if (!videoGen.settings) return null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <span className="text-muted-foreground text-sm font-medium">
          Aspect Ratio
        </span>
        <AnimatedSelect
          ariaLabel="Select video aspect ratio"
          items={videoGen.aspectRatios}
          value={videoGen.settings.aspectRatio}
          onValueChangeAction={value =>
            videoGen.updateSettings({ aspectRatio: value })
          }
          triggerClassName="w-full"
          contentClassName="w-full"
          renderItemAction={(item, isSelected) => (
            <div className="flex items-center gap-3">
              <AspectRatioShape ratio={item} isSelected={isSelected} size="md" />
              <span>{item.label}</span>
            </div>
          )}
        />
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-muted-foreground text-sm font-medium">
          Resolution
        </span>
        <AnimatedSelect
          ariaLabel="Select video resolution"
          items={videoGen.resolutions}
          value={videoGen.settings.resolution}
          onValueChangeAction={value =>
            videoGen.updateSettings({ resolution: value })
          }
          triggerClassName="w-full"
          contentClassName="w-full"
        />
      </div>

      {videoGen.durationRange ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground text-sm font-medium">
              Duration
            </span>
            <span className="text-sm tabular-nums">
              {videoGen.settings.durationSeconds} s
            </span>
          </div>
          <Slider
            aria-label="Video duration in seconds"
            min={videoGen.durationRange.min}
            max={videoGen.durationRange.max}
            step={1}
            value={[videoGen.settings.durationSeconds]}
            onValueChange={([next]) => {
              if (typeof next === "number") {
                videoGen.updateSettings({ durationSeconds: next });
              }
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

export function ChatInputVideoGenSettingsDrawer({
  open,
  onOpenChangeAction,
  isMobile
}: {
  open: boolean;
  onOpenChangeAction: (open: boolean) => void;
  isMobile: boolean;
}) {
  // the same Drawer and DrawerContent classes as ChatInputImageGenSettingsDrawer
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChangeAction}
      direction={isMobile ? "bottom" : "right"}>
      <DrawerContent>
        <DrawerHeader className="px-1 pt-5 text-left">
          <DrawerTitle className="text-lg">Video Settings</DrawerTitle>
          <DrawerDescription>
            Tune video generation for the active model.
          </DrawerDescription>
        </DrawerHeader>
        <div className="px-1">
          <VideoGenSettingsForm />
        </div>
      </DrawerContent>
    </Drawer>
  );
}
```

## 7. The composer

All in `ui/chat/chat-input/index.tsx`, mirroring what is there for image. This is the file the
update-depth notice comes from. None of this runs per keystroke: it adds one context read, one
piece of drawer state and one effect keyed on the toggle.

```tsx
// imports
import { useVideoGen } from "@/context/video-gen-context";
import { videoCtx } from "@/lib/video-ctx";
import { ChatInputVideoGenSettingsDrawer } from "@/ui/chat/chat-input/video-gen-controls";
// and Play joins the @slipstream/ui import (packages/ui/src/icons/play.tsx)

// state, beside isImageSettingsOpen
const [isVideoSettingsOpen, setIsVideoSettingsOpen] = useState(false);
const videoGen = useVideoGen();

// beside the image effect at :189
useEffect(() => {
  if (!videoGen.supported || !videoGen.enabled) {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsVideoSettingsOpen(false);
  }
}, [videoGen.enabled, videoGen.supported]);

// the existing Tools button opens the settings of whichever mode is on
const handleImageSettingsClick = useCallback(() => {
  if (videoGen.enabled) {
    setIsVideoSettingsOpen(prev => !prev);
    return;
  }
  // unchanged below
  if (!imgGen.supported) return;
  if (!imgGen.enabled) {
    imgGen.setEnabled(true);
    setIsImageSettingsOpen(true);
    return;
  }
  setIsImageSettingsOpen(prev => !prev);
}, [imgGen, videoGen.enabled]);

// video-only models are auto-enabled and cannot be toggled off, as pure image
// models are
const pureVideoModel = videoCtx.isGeminiVideoGenModel(selectedModel.modelId);

const handleToggleVideoMode = useCallback(() => {
  if (!videoGen.supported || pureVideoModel) return;
  if (videoGen.enabled) {
    videoGen.setEnabled(false);
    setIsVideoSettingsOpen(false);
    return;
  }
  videoGen.setEnabled(true);
}, [videoGen, pureVideoModel]);
```

The button, right after the image toggle at `:746`:

```tsx
<Button
  type="button"
  variant={videoGen.enabled ? "default" : "ghost"}
  size="icon"
  title={
    !videoGen.supported
      ? "Selected model does not support video generation"
      : pureVideoModel
        ? "Video model, auto-enabled"
        : videoGen.enabled
          ? "Disable video generation"
          : "Enable video generation"
  }
  // not the `disabled` attr for video-only models, for the same reason as
  // the image toggle: it would suppress the hover title
  disabled={!videoGen.supported}
  aria-disabled={!videoGen.supported || pureVideoModel}
  aria-pressed={videoGen.enabled}
  className={cn(
    videoGen.enabled
      ? "hover:bg-accent text-foreground h-8"
      : "hover:bg-accent text-muted-foreground hover:text-foreground h-8",
    pureVideoModel && "cursor-default"
  )}
  onClick={handleToggleVideoMode}>
  <Play className="size-4" />
  <span className="sr-only">Toggle Video Generation</span>
</Button>
```

The payload, at `:405`, and the drawer, beside the image one at `:858`:

```tsx
onUserMessage?.({
  content: composed,
  attachments: optimistic,
  batchId,
  imgGenEnabled: imgGen.enabled || undefined,
  imgGenFields: imgGen.enabled ? imgGen.fields : undefined,
  videoGenEnabled: videoGen.enabled || undefined,
  videoGenFields: videoGen.enabled ? videoGen.fields : undefined
});

<ChatInputVideoGenSettingsDrawer
  open={isVideoSettingsOpen}
  onOpenChangeAction={setIsVideoSettingsOpen}
  isMobile={isMobile}
/>
```

`videoGen.enabled` and `videoGen.fields` join the submit callback's dependency list, beside
`imgGen.enabled` and `imgGen.fields`.

## 8. The send

The same path image takes: the composer's payload, then the request.

```ts
// hooks/use-send-chat.ts
export interface SendChatPayload {
  readonly content: string;
  readonly attachments?: AttachmentPreview[];
  readonly batchId?: string;
  readonly imgGenEnabled?: boolean;
  readonly imgGenFields?: AIChatRequestImgGenFields;
  readonly videoGenEnabled?: boolean;
  readonly videoGenFields?: AIChatRequestVideoGenFields;
}

// the optimistic bubble
messageType: payload.imgGenEnabled
  ? "IMAGE_GEN"
  : payload.videoGenEnabled
    ? "VIDEO_GEN"
    : "TEXT",

// the request
imgGenEnabled: payload.imgGenEnabled,
videoGenEnabled: payload.videoGenEnabled,
audioGenEnabled: isAudioGenEnabled,
imgGenFields:
  payload.imgGenEnabled === true ? payload.imgGenFields : undefined,
videoGenFields:
  payload.videoGenEnabled === true ? payload.videoGenFields : undefined
```

The composer's `onUserMessage` prop type (`chat-input/index.tsx:60`) gains the same two fields.

## 9. What you would see after this

- **The composer:** a play icon beside the image icon. With an omni model selected it is lit, and
  the tools icon opens Video Settings.
- **A send:** saved as a video job, the lane runs, the clip and poster are saved. The first real
  run of the server path.
- **The feed:** `*Generating Video...*`, the reasoning summaries, `*Rendering Video...*`, then a
  text block. No clip yet: `lib/asset-view.ts:206` returns nothing for a video row, and there is no
  player.
- **Your terminal:** `gemini omni video request dispatched`, then
  `gemini omni clip and poster persisted to s3` with both CDN URLs, once that log line carries
  them.

## 10. Settled (Andrew, 2026-12-20)

1. **The toggle can never be turned off for a pure video model,** exactly as the image toggle can
   never be turned off for a pure image model. It can only be turned off for a model that
   facilitates generation through a tool, and no such model exists for video today. So: lit and
   locked while an omni model is selected, greyed out for any other model.
2. **Defaults:** 16:9, 720p, 10 seconds.
3. **Duration:** whole seconds on a slider, scoped by the model. 3 to 10 on omni. When Grok is
   wired up its ceiling is that model's, 15 at most.
4. **360p is offered.**
5. **Grok is left out for now.** Section 4 lists the three additions it takes.
6. **The task stays unpinned:** `intent: "text_to_video"`, `setIntent: false`, so omni infers.

Still as I proposed it, and not commented on: the existing tools icon opens the settings of
whichever mode is on (section 7), so there is one new icon and not two.
