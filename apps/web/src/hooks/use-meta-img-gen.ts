"use client";

import { useCallback, useEffect, useState } from "react";
import { imgCtx } from "@/lib/img-ctx";
import type { MetaImgGenOpts } from "@slipstream/types";

// two models, one contract — every type here comes off MetaImgGenOpts
export type MetaImgModelId = MetaImgGenOpts["model"];

// the contract's size union already carries "auto" (Meta's default shape)
export type MetaAspectRatio = Exclude<MetaImgGenOpts["size"], undefined>;

export interface MetaImageSettings {
  aspectRatio: MetaAspectRatio;
}

export interface MetaAspectRatioOption {
  value: MetaAspectRatio;
  label: string;
  pixelSize?: string;
}

export interface MetaImageSettingsUpdates {
  aspectRatio?: string;
}

export function isMetaImgGenCapable(modelId: string) {
  return imgCtx.metaImgGenCapable(modelId);
}

export const META_ASPECT_RATIOS = [
  { value: "auto", label: "Auto" },

  // 1:1
  { value: "1024x1024", label: "1:1", pixelSize: "1024×1024" },
  { value: "1536x1536", label: "1:1 (1536)", pixelSize: "1536×1536" },
  { value: "2048x2048", label: "1:1 2K", pixelSize: "2048×2048" },

  // 2:3
  { value: "1024x1536", label: "2:3", pixelSize: "1024×1536" },
  { value: "1536x2304", label: "2:3 (1536)", pixelSize: "1536×2304" },

  // 3:2
  { value: "1536x1024", label: "3:2", pixelSize: "1536×1024" },
  { value: "2304x1536", label: "3:2 (1536)", pixelSize: "2304×1536" },

  // 3:4
  { value: "1152x1536", label: "3:4", pixelSize: "1152×1536" },
  { value: "1536x2048", label: "3:4 (1536)", pixelSize: "1536×2048" },

  // 4:3
  { value: "1536x1152", label: "4:3", pixelSize: "1536×1152" },
  { value: "2048x1536", label: "4:3 (2048)", pixelSize: "2048×1536" },

  // 4:5
  { value: "1024x1280", label: "4:5", pixelSize: "1024×1280" },
  { value: "1536x1920", label: "4:5 (1536)", pixelSize: "1536×1920" },

  // 5:4
  { value: "1280x1024", label: "5:4", pixelSize: "1280×1024" },
  { value: "1920x1536", label: "5:4 (1920)", pixelSize: "1920×1536" },

  // 9:16
  { value: "1152x2048", label: "9:16", pixelSize: "1152×2048" },
  { value: "1440x2560", label: "9:16 (1440)", pixelSize: "1440×2560" },

  // 16:9
  { value: "2048x1152", label: "16:9", pixelSize: "2048×1152" },
  { value: "2560x1440", label: "16:9 (2560)", pixelSize: "2560×1440" },

  // 10:16
  { value: "960x1536", label: "10:16", pixelSize: "960×1536" },
  { value: "1280x2048", label: "10:16 (1280)", pixelSize: "1280×2048" },
  { value: "1600x2560", label: "10:16 2.5K", pixelSize: "1600×2560" },

  // 16:10
  { value: "1536x960", label: "16:10", pixelSize: "1536×960" },
  { value: "2048x1280", label: "16:10 (2048)", pixelSize: "2048×1280" },
  { value: "2560x1600", label: "16:10 2.5K", pixelSize: "2560×1600" },

  // 1:2
  { value: "1024x2048", label: "1:2", pixelSize: "1024×2048" },
  { value: "1280x2560", label: "1:2 (1280)", pixelSize: "1280×2560" },

  // 2:1
  { value: "2048x1024", label: "2:1", pixelSize: "2048×1024" },
  { value: "2560x1280", label: "2:1 (2560)", pixelSize: "2560×1280" },

  // 9:21
  { value: "864x2016", label: "9:21", pixelSize: "864×2016" },
  { value: "1152x2688", label: "9:21 (1152)", pixelSize: "1152×2688" },

  // 21:9
  { value: "2016x864", label: "21:9", pixelSize: "2016×864" },
  { value: "2688x1152", label: "21:9 (2688)", pixelSize: "2688×1152" },

  // 1:3
  { value: "512x1536", label: "1:3", pixelSize: "512×1536" },
  { value: "768x2304", label: "1:3 (768)", pixelSize: "768×2304" },
  { value: "1024x3072", label: "1:3 3K", pixelSize: "1024×3072" },

  // 3:1
  { value: "1536x512", label: "3:1", pixelSize: "1536×512" },
  { value: "2304x768", label: "3:1 (2304)", pixelSize: "2304×768" },
  { value: "3072x1024", label: "3:1 3K", pixelSize: "3072×1024" },

  // 1:4
  { value: "512x2048", label: "1:4", pixelSize: "512×2048" },
  { value: "768x3072", label: "1:4 (768)", pixelSize: "768×3072" },
  { value: "1024x4096", label: "1:4 4K", pixelSize: "1024×4096" },

  // 4:1
  { value: "2048x512", label: "4:1", pixelSize: "2048×512" },
  { value: "3072x768", label: "4:1 (3072)", pixelSize: "3072×768" },
  { value: "4096x1024", label: "4:1 4K", pixelSize: "4096×1024" }
] satisfies MetaAspectRatioOption[];

const META_DEFAULTS = {
  aspectRatio: "auto"
} satisfies MetaImageSettings;

const STORAGE_KEY_PREFIX = "meta-image-settings";

function getStorageKey(modelId: string) {
  return `${STORAGE_KEY_PREFIX}:${modelId}`;
}

export function useMetaImageSettings(modelId: string) {
  const isCapable = isMetaImgGenCapable(modelId);

  const [settings, setSettings] = useState<MetaImageSettings>(META_DEFAULTS);

  useEffect(() => {
    if (!isCapable) return;

    try {
      const stored = localStorage.getItem(getStorageKey(modelId));
      if (stored) {
        const parsed = JSON.parse<{ aspectRatio?: string }>(stored);
        const aspectRatio =
          META_ASPECT_RATIOS.find(option => option.value === parsed.aspectRatio)
            ?.value ?? META_DEFAULTS.aspectRatio;
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSettings({ aspectRatio });
      } else {
        setSettings(META_DEFAULTS);
      }
    } catch {
      setSettings(META_DEFAULTS);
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

  const updateSettings = useCallback((updates: MetaImageSettingsUpdates) => {
    setSettings(prev => {
      const aspectRatio =
        typeof updates.aspectRatio === "string"
          ? META_ASPECT_RATIOS.find(
              option => option.value === updates.aspectRatio
            )?.value
          : undefined;

      return { aspectRatio: aspectRatio ?? prev.aspectRatio };
    });
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(META_DEFAULTS);
  }, []);

  return {
    settings,
    updateSettings,
    resetSettings,
    isCapable,
    aspectRatios: META_ASPECT_RATIOS,
    supportsOutputFormat: false,
    supportsBackground: false
  };
}
