"use client";

import type { ComponentPropsWithRef } from "react";
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import * as SliderPrimitive from "@radix-ui/react-slider";

function Slider({
  className,
  defaultValue,
  value,
  min = 0,
  max = 100,
  ...props
}: ComponentPropsWithRef<typeof SliderPrimitive.Root>) {
  const _values = useMemo(
    () =>
      Array.isArray(value)
        ? value
        : Array.isArray(defaultValue)
          ? defaultValue
          : [min, max],
    [value, defaultValue, min, max]
  );

  return (
    <SliderPrimitive.Root
      data-slot="slider"
      defaultValue={defaultValue}
      value={value}
      min={min}
      max={max}
      className={cn(
        "aic:relative aic:flex aic:w-full aic:touch-none aic:items-center aic:select-none aic:data-disabled:opacity-50 aic:data-[orientation=vertical]:h-full aic:data-[orientation=vertical]:min-h-44 aic:data-[orientation=vertical]:w-auto aic:data-[orientation=vertical]:flex-col",
        className
      )}
      {...props}>
      <SliderPrimitive.Track
        data-slot="slider-track"
        className={cn(
          "aic:bg-muted aic:relative aic:grow aic:overflow-hidden aic:rounded-full aic:data-[orientation=horizontal]:h-1.5 aic:data-[orientation=horizontal]:w-full aic:data-[orientation=vertical]:h-full aic:data-[orientation=vertical]:w-1.5"
        )}>
        <SliderPrimitive.Range
          data-slot="slider-range"
          className={cn(
            "aic:bg-primary aic:absolute aic:data-[orientation=horizontal]:h-full aic:data-[orientation=vertical]:w-full"
          )}
        />
      </SliderPrimitive.Track>
      {Array.from({ length: _values.length }, (_, index) => (
        <SliderPrimitive.Thumb
          data-slot="slider-thumb"
          key={index}
          className="aic:border-primary aic:bg-background aic:ring-ring/50 aic:block aic:size-4 aic:shrink-0 aic:rounded-full aic:border aic:shadow-sm aic:transition-[color,box-shadow] aic:hover:ring-4 aic:focus-visible:ring-4 aic:focus-visible:outline-hidden aic:disabled:pointer-events-none aic:disabled:opacity-50"
        />
      ))}
    </SliderPrimitive.Root>
  );
}

export { Slider };
