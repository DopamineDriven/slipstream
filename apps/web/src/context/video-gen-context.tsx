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
  /** whole seconds */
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
  /** whole seconds, scoped by what the model supports */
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

  // omni has a lane on the server.
  // GROK: this becomes videoCtx.isVideoGenModel(currentModelId)
  const supported = videoCtx.isGeminiVideoGenModel(currentModelId);

  // pure video models auto-enable — targeting them IS the intent, no user
  // toggle required, and they can never be toggled off (the rule
  // ImageGenProvider applies to pure image models). Every video model is a
  // pure one today. The stored toggle is for a facilitator model, one that
  // makes video through a tool and can also do something else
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

  // what rides the request. The task is not pinned (setIntent false): omni
  // infers text-to-video, image-to-video or extension from its inputs and
  // the prompt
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
