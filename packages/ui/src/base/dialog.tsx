"use client";

import type { ComponentPropsWithRef } from "react";
import { BaseButton } from "@/base/button";
import { X } from "@/icons/x";
import { cn } from "@/lib/utils";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";

function BaseDialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function BaseDialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function BaseDialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function BaseDialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function BaseDialogOverlay({
  className,
  ...props
}: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "aic:data-open:animate-in aic:data-open:fade-in-0 aic:data-closed:animate-out aic:data-closed:fade-out-0 aic:fixed aic:inset-0 aic:isolate aic:z-50 aic:bg-black/10 aic:duration-100 aic:supports-backdrop-filter:backdrop-blur-xs",
        className
      )}
      {...props}
    />
  );
}

function BaseDialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean;
}) {
  return (
    <BaseDialogPortal>
      <BaseDialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          "aic:bg-popover aic:text-popover-foreground aic:ring-foreground/10 aic:data-open:animate-in aic:data-open:fade-in-0 aic:data-open:zoom-in-95 aic:data-closed:animate-out aic:data-closed:fade-out-0 aic:data-closed:zoom-out-95 aic:fixed aic:top-1/2 aic:left-1/2 aic:z-50 aic:grid aic:w-full aic:max-w-[calc(100%-2rem)] aic:-translate-x-1/2 aic:-translate-y-1/2 aic:gap-4 aic:rounded-xl aic:p-4 aic:text-sm aic:ring-1 aic:duration-100 aic:outline-none aic:sm:max-w-sm",
          className
        )}
        {...props}>
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <BaseButton
                variant="ghost"
                className="aic:absolute aic:top-2 aic:right-2"
                size="icon-sm"
              />
            }>
            <X />
            <span className="aic:sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </BaseDialogPortal>
  );
}

function BaseDialogHeader({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("aic:flex aic:flex-col aic:gap-2", className)}
      {...props}
    />
  );
}

function BaseDialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: ComponentPropsWithRef<"div"> & {
  showCloseButton?: boolean;
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "aic:bg-muted/50 aic:-mx-4 aic:-mb-4 aic:flex aic:flex-col-reverse aic:gap-2 aic:rounded-b-xl aic:border-t aic:p-4 aic:sm:flex-row aic:sm:justify-end",
        className
      )}
      {...props}>
      {children}
      {showCloseButton && (
        <DialogPrimitive.Close render={<BaseButton variant="outline" />}>
          Close
        </DialogPrimitive.Close>
      )}
    </div>
  );
}

function BaseDialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "aic:font-heading aic:text-base aic:leading-none aic:font-medium",
        className
      )}
      {...props}
    />
  );
}

function BaseDialogDescription({
  className,
  ...props
}: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn(
        "aic:text-muted-foreground aic:*:[a]:hover:text-foreground aic:text-sm aic:*:[a]:underline aic:*:[a]:underline-offset-3",
        className
      )}
      {...props}
    />
  );
}

export {
  BaseDialog,
  BaseDialogClose,
  BaseDialogContent,
  BaseDialogDescription,
  BaseDialogFooter,
  BaseDialogHeader,
  BaseDialogOverlay,
  BaseDialogPortal,
  BaseDialogTitle,
  BaseDialogTrigger
};
