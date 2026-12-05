"use client";

import type { ComponentPropsWithRef } from "react";
import { BaseButton } from "@/base/button";
import { X } from "@/icons/x";
import { cn } from "@/lib/utils";
import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";

function BaseSheet<const T = unknown>({
  ...props
}: SheetPrimitive.Root.Props<T>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function BaseSheetTrigger<const T = unknown>({
  ...props
}: SheetPrimitive.Trigger.Props<T>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function BaseSheetClose({ ...props }: SheetPrimitive.Close.Props) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function BaseSheetPortal({ ...props }: SheetPrimitive.Portal.Props) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function BaseSheetOverlay({
  className,
  ...props
}: SheetPrimitive.Backdrop.Props) {
  return (
    <SheetPrimitive.Backdrop
      data-slot="sheet-overlay"
      className={cn(
        "aic:fixed aic:inset-0 aic:z-50 aic:bg-black/10 aic:transition-opacity aic:duration-150 aic:data-ending-style:opacity-0 aic:data-starting-style:opacity-0 aic:supports-backdrop-filter:backdrop-blur-xs",
        className
      )}
      {...props}
    />
  );
}

function BaseSheetContent({
  className,
  children,
  side = "right",
  showCloseButton = true,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: "top" | "right" | "bottom" | "left";
  showCloseButton?: boolean;
}) {
  return (
    <BaseSheetPortal>
      <BaseSheetOverlay />
      <SheetPrimitive.Popup
        data-slot="sheet-content"
        data-side={side}
        className={cn(
          "aic:bg-popover aic:text-popover-foreground aic:fixed aic:z-50 aic:flex aic:flex-col aic:gap-4 aic:bg-clip-padding aic:text-sm aic:shadow-lg aic:transition aic:duration-200 aic:ease-in-out aic:data-ending-style:opacity-0 aic:data-starting-style:opacity-0 aic:data-[side=bottom]:inset-x-0 aic:data-[side=bottom]:bottom-0 aic:data-[side=bottom]:h-auto aic:data-[side=bottom]:border-t aic:data-[side=bottom]:data-ending-style:translate-y-10 aic:data-[side=bottom]:data-starting-style:translate-y-10 aic:data-[side=left]:inset-y-0 aic:data-[side=left]:left-0 aic:data-[side=left]:h-full aic:data-[side=left]:w-3/4 aic:data-[side=left]:border-r aic:data-[side=left]:data-ending-style:-translate-x-10 aic:data-[side=left]:data-starting-style:-translate-x-10 aic:data-[side=right]:inset-y-0 aic:data-[side=right]:right-0 aic:data-[side=right]:h-full aic:data-[side=right]:w-3/4 aic:data-[side=right]:border-l aic:data-[side=right]:data-ending-style:translate-x-10 aic:data-[side=right]:data-starting-style:translate-x-10 aic:data-[side=top]:inset-x-0 aic:data-[side=top]:top-0 aic:data-[side=top]:h-auto aic:data-[side=top]:border-b aic:data-[side=top]:data-ending-style:-translate-y-10 aic:data-[side=top]:data-starting-style:-translate-y-10 aic:data-[side=left]:sm:max-w-sm aic:data-[side=right]:sm:max-w-sm",
          className
        )}
        {...props}>
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close
            data-slot="sheet-close"
            render={
              <BaseButton
                variant="ghost"
                className="aic:absolute aic:top-3 aic:right-3"
                size="icon-sm">
                <X />
                <span className="aic:sr-only">Close</span>
              </BaseButton>
            }
          />
        )}
      </SheetPrimitive.Popup>
    </BaseSheetPortal>
  );
}

function BaseSheetHeader({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("aic:flex aic:flex-col aic:gap-0.5 aic:p-4", className)}
      {...props}
    />
  );
}

function BaseSheetFooter({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("aic:mt-auto aic:flex aic:flex-col aic:gap-2 aic:p-4", className)}
      {...props}
    />
  );
}

function BaseSheetTitle({ className, ...props }: SheetPrimitive.Title.Props) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn(
        "aic:cn-font-heading aic:text-foreground aic:text-base aic:font-medium",
        className
      )}
      {...props}
    />
  );
}

function BaseSheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("aic:text-muted-foreground aic:text-sm", className)}
      {...props}
    />
  );
}

export {
  BaseSheet,
  BaseSheetTrigger,
  BaseSheetClose,
  BaseSheetContent,
  BaseSheetHeader,
  BaseSheetFooter,
  BaseSheetTitle,
  BaseSheetDescription
};
