"use client";

import { cn } from "@/lib/utils";
import { Progress as ProgressPrimitive } from "@base-ui/react/progress";

function BaseProgress({
  className,
  children,
  value,
  ...props
}: ProgressPrimitive.Root.Props) {
  return (
    <ProgressPrimitive.Root
      value={value}
      data-slot="progress"
      className={cn("aic:flex aic:flex-wrap aic:gap-3", className)}
      {...props}>
      {children}
      <BaseProgressTrack>
        <BaseProgressIndicator />
      </BaseProgressTrack>
    </ProgressPrimitive.Root>
  );
}

function BaseProgressTrack({
  className,
  ...props
}: ProgressPrimitive.Track.Props) {
  return (
    <ProgressPrimitive.Track
      className={cn(
        "aic:bg-muted aic:relative aic:flex aic:h-1 aic:w-full aic:items-center aic:overflow-x-hidden aic:rounded-full",
        className
      )}
      data-slot="progress-track"
      {...props}
    />
  );
}

function BaseProgressIndicator({
  className,
  ...props
}: ProgressPrimitive.Indicator.Props) {
  return (
    <ProgressPrimitive.Indicator
      data-slot="progress-indicator"
      className={cn("aic:bg-primary aic:h-full aic:transition-all", className)}
      {...props}
    />
  );
}

function BaseProgressLabel({
  className,
  ...props
}: ProgressPrimitive.Label.Props) {
  return (
    <ProgressPrimitive.Label
      className={cn("aic:text-sm aic:font-medium", className)}
      data-slot="progress-label"
      {...props}
    />
  );
}

function BaseProgressValue({
  className,
  ...props
}: ProgressPrimitive.Value.Props) {
  return (
    <ProgressPrimitive.Value
      className={cn(
        "aic:text-muted-foreground aic:ml-auto aic:text-sm aic:tabular-nums",
        className
      )}
      data-slot="progress-value"
      {...props}
    />
  );
}

export {
  BaseProgress,
  BaseProgressTrack,
  BaseProgressIndicator,
  BaseProgressLabel,
  BaseProgressValue
};
