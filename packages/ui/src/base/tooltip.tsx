"use client";

import { cn } from "@/lib/utils";
import { Tooltip as TooltipPrimitive } from "@base-ui/react/tooltip";

function BaseTooltipProvider({
  delay = 0,
  ...props
}: TooltipPrimitive.Provider.Props) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delay={delay}
      {...props}
    />
  );
}

function BaseTooltip({ ...props }: TooltipPrimitive.Root.Props) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />;
}

function BaseTooltipTrigger({ ...props }: TooltipPrimitive.Trigger.Props) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />;
}

function BaseTooltipContent({
  className,
  side = "top",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  children,
  ...props
}: TooltipPrimitive.Popup.Props &
  Pick<
    TooltipPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        className="aic:isolate aic:z-50">
        <TooltipPrimitive.Popup
          data-slot="tooltip-content"
          className={cn(
            "aic:bg-foreground aic:text-background aic:data-[side=bottom]:slide-in-from-top-2 aic:data-[side=inline-end]:slide-in-from-left-2 aic:data-[side=inline-start]:slide-in-from-right-2 aic:data-[side=left]:slide-in-from-right-2 aic:data-[side=right]:slide-in-from-left-2 aic:data-[side=top]:slide-in-from-bottom-2 aic:data-[state=delayed-open]:animate-in aic:data-[state=delayed-open]:fade-in-0 aic:data-[state=delayed-open]:zoom-in-95 aic:data-open:animate-in aic:data-open:fade-in-0 aic:data-open:zoom-in-95 aic:data-closed:animate-out aic:data-closed:fade-out-0 aic:data-closed:zoom-out-95 aic:z-50 aic:inline-flex aic:w-fit aic:max-w-xs aic:origin-(--transform-origin) aic:items-center aic:gap-1.5 aic:rounded-md aic:px-3 aic:py-1.5 aic:text-xs aic:has-data-[slot=kbd]:pr-1.5 aic:**:data-[slot=kbd]:relative aic:**:data-[slot=kbd]:isolate aic:**:data-[slot=kbd]:z-50 aic:**:data-[slot=kbd]:rounded-sm",
            className
          )}
          {...props}>
          {children}
          <TooltipPrimitive.Arrow className="aic:bg-foreground aic:fill-foreground aic:z-50 aic:size-2.5 aic:translate-y-[calc(-50%-2px)] aic:rotate-45 aic:rounded-xs aic:data-[side=bottom]:top-1 aic:data-[side=inline-end]:top-1/2! aic:data-[side=inline-end]:-left-1 aic:data-[side=inline-end]:-translate-y-1/2 aic:data-[side=inline-start]:top-1/2! aic:data-[side=inline-start]:-right-1 aic:data-[side=inline-start]:-translate-y-1/2 aic:data-[side=left]:top-1/2! aic:data-[side=left]:-right-1 aic:data-[side=left]:-translate-y-1/2 aic:data-[side=right]:top-1/2! aic:data-[side=right]:-left-1 aic:data-[side=right]:-translate-y-1/2 aic:data-[side=top]:-bottom-2.5" />
        </TooltipPrimitive.Popup>
      </TooltipPrimitive.Positioner>
    </TooltipPrimitive.Portal>
  );
}

export {
  BaseTooltip,
  BaseTooltipTrigger,
  BaseTooltipContent,
  BaseTooltipProvider
};
