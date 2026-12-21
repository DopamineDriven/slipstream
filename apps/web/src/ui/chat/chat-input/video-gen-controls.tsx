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
              <AspectRatioShape
                ratio={item}
                isSelected={isSelected}
                size="md"
              />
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

      {/* whole seconds, scoped by what the active model supports */}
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
  return (
    <Drawer
      open={open}
      onOpenChange={onOpenChangeAction}
      direction={isMobile ? "bottom" : "right"}>
      <DrawerContent className="data-[vaul-drawer-direction=bottom]:max-h-[80vh] data-[vaul-drawer-direction=bottom]:rounded-t-[1.75rem] data-[vaul-drawer-direction=bottom]:px-4 data-[vaul-drawer-direction=bottom]:pb-6 data-[vaul-drawer-direction=right]:w-full data-[vaul-drawer-direction=right]:max-w-md data-[vaul-drawer-direction=right]:px-4 data-[vaul-drawer-direction=right]:pb-6">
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
