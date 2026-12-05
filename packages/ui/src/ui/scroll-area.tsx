"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area";

type ScrollAreaProps<T extends "Root" | "ScrollAreaScrollbar"> = {
  [P in T]: ComponentPropsWithRef<(typeof ScrollAreaPrimitive)[T]>;
}[T];

function ScrollArea({
  className,
  children,
  ...props
}: ScrollAreaProps<"Root">) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      className={cn("aic:relative", className)}
      {...props}>
      <ScrollAreaPrimitive.Viewport
        data-slot="scroll-area-viewport"
        className="aic:focus-visible:ring-ring/50 aic:size-full aic:rounded-[inherit] aic:transition-[color,box-shadow] aic:outline-none aic:focus-visible:ring-[3px] aic:focus-visible:outline-1">
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  );
}

function ScrollBar({
  className,
  orientation = "vertical",
  ...props
}: ScrollAreaProps<"ScrollAreaScrollbar">) {
  return (
    <ScrollAreaPrimitive.ScrollAreaScrollbar
      data-slot="scroll-area-scrollbar"
      orientation={orientation}
      className={cn(
        "aic:flex aic:touch-none aic:p-px aic:transition-colors aic:select-none",
        orientation === "vertical" &&
          "aic:h-full aic:w-2.5 aic:border-l aic:border-l-transparent",
        orientation === "horizontal" &&
          "aic:h-2.5 aic:flex-col aic:border-t aic:border-t-transparent",
        className
      )}
      {...props}>
      <ScrollAreaPrimitive.ScrollAreaThumb
        data-slot="scroll-area-thumb"
        className="aic:bg-border aic:relative aic:flex-1 aic:rounded-full"
      />
    </ScrollAreaPrimitive.ScrollAreaScrollbar>
  );
}

export { ScrollArea, ScrollBar, type ScrollAreaProps };
