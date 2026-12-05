"use client";

import { cn } from "@/lib/utils";
import { ScrollArea as ScrollAreaPrimitive } from "@base-ui/react/scroll-area";

function BaseScrollArea({
  className,
  children,
  ...props
}: ScrollAreaPrimitive.Root.Props) {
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
      <BaseScrollBar />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  );
}

function BaseScrollBar({
  className,
  orientation = "vertical",
  ...props
}: ScrollAreaPrimitive.Scrollbar.Props) {
  return (
    <ScrollAreaPrimitive.Scrollbar
      data-slot="scroll-area-scrollbar"
      data-orientation={orientation}
      orientation={orientation}
      className={cn(
        "aic:flex aic:touch-none aic:p-px aic:transition-colors aic:select-none aic:data-horizontal:h-2.5 aic:data-horizontal:flex-col aic:data-horizontal:border-t aic:data-horizontal:border-t-transparent aic:data-vertical:h-full aic:data-vertical:w-2.5 aic:data-vertical:border-l aic:data-vertical:border-l-transparent",
        className
      )}
      {...props}>
      <ScrollAreaPrimitive.Thumb
        data-slot="scroll-area-thumb"
        className="aic:bg-border aic:relative aic:flex-1 aic:rounded-full"
      />
    </ScrollAreaPrimitive.Scrollbar>
  );
}

export { BaseScrollArea, BaseScrollBar };
