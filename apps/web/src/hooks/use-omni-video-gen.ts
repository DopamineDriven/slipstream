"use client";

import { useCallback, useEffect, useState } from "react";
import { videoCtx } from "@/lib/video-ctx";
import type { VideoGen } from "@slipstream/types";

export interface OmniVideoSettings {
  aspectRatio: VideoGen.Google.Params.AspectRatio;
  resolution: VideoGen.Google.Params.Resolution;
  /** whole seconds */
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
  // falls back to the default. videoCtx's predicates are the single authority
  // for what is restored and what updateSettings accepts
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

  // Persist to localStorage on change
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
