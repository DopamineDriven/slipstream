"use client";

import type { ComponentPropsWithoutRef, ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import * as PopoverPrimitive from "@radix-ui/react-popover";

type PopoverProps<T extends "Anchor" | "Content" | "Root" | "Trigger"> =
  T extends "Root"
    ? {
        [P in T]: ComponentPropsWithoutRef<(typeof PopoverPrimitive)[T]>;
      }[T]
    : {
        [P in T]: ComponentPropsWithRef<(typeof PopoverPrimitive)[T]>;
      }[T];

function Popover({ ...props }: PopoverProps<"Root">) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />;
}

function PopoverTrigger({ ...props }: PopoverProps<"Trigger">) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />;
}

function PopoverContent({
  className,
  align = "center",
  sideOffset = 4,
  ...props
}: PopoverProps<"Content">) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "aic:bg-popover aic:text-popover-foreground aic:data-[state=open]:animate-in aic:data-[state=closed]:animate-out aic:data-[state=closed]:fade-out-0 aic:data-[state=open]:fade-in-0 aic:data-[state=closed]:zoom-out-95 aic:data-[state=open]:zoom-in-95 aic:data-[side=bottom]:slide-in-from-top-2 aic:data-[side=left]:slide-in-from-right-2 aic:data-[side=right]:slide-in-from-left-2 aic:data-[side=top]:slide-in-from-bottom-2 aic:z-50 aic:w-72 aic:origin-(--radix-popover-content-transform-origin) aic:rounded-md aic:border aic:p-4 aic:shadow-md aic:outline-hidden",
          className
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

function PopoverAnchor({ ...props }: PopoverProps<"Anchor">) {
  return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />;
}

export {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverAnchor,
  type PopoverProps
};
