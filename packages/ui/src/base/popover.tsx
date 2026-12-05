"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";

function BasePopover<const T = unknown>({
  ...props
}: PopoverPrimitive.Root.Props<T>) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function BasePopoverTrigger<const T = unknown>({
  ...props
}: PopoverPrimitive.Trigger.Props<T>) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

function BasePopoverContent({
  className,
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  ...props
}: PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        className="aic:isolate aic:z-50">
        <PopoverPrimitive.Popup
          data-slot="popover-content"
          className={cn(
            "aic:bg-popover aic:text-popover-foreground aic:ring-foreground/10 aic:data-[side=bottom]:slide-in-from-top-2 aic:data-[side=inline-end]:slide-in-from-left-2 aic:data-[side=inline-start]:slide-in-from-right-2 aic:data-[side=left]:slide-in-from-right-2 aic:data-[side=right]:slide-in-from-left-2 aic:data-[side=top]:slide-in-from-bottom-2 aic:data-open:animate-in aic:data-open:fade-in-0 aic:data-open:zoom-in-95 aic:data-closed:animate-out aic:data-closed:fade-out-0 aic:data-closed:zoom-out-95 aic:z-50 aic:flex aic:w-72 aic:origin-(--transform-origin) aic:flex-col aic:gap-2.5 aic:rounded-lg aic:p-2.5 aic:text-sm aic:shadow-md aic:ring-1 aic:outline-hidden aic:duration-100",
            className
          )}
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

function BasePopoverHeader({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="popover-header"
      className={cn("aic:flex aic:flex-col aic:gap-0.5 aic:text-sm", className)}
      {...props}
    />
  );
}

function BasePopoverTitle({
  className,
  ...props
}: PopoverPrimitive.Title.Props) {
  return (
    <PopoverPrimitive.Title
      data-slot="popover-title"
      className={cn("aic:font-medium", className)}
      {...props}
    />
  );
}

function BasePopoverDescription({
  className,
  ...props
}: PopoverPrimitive.Description.Props) {
  return (
    <PopoverPrimitive.Description
      data-slot="popover-description"
      className={cn("aic:text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  BasePopover,
  BasePopoverContent,
  BasePopoverDescription,
  BasePopoverHeader,
  BasePopoverTitle,
  BasePopoverTrigger
};
