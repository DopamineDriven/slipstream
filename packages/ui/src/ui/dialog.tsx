"use client";

import type { ComponentPropsWithRef } from "react";
import { X } from "@/icons/x";
import { cn } from "@/lib/utils";
import * as DialogPrimitive from "@radix-ui/react-dialog";

type DialogProps<
  T extends
    | "Overlay"
    | "Content"
    | "Root"
    | "Trigger"
    | "Portal"
    | "Close"
    | "Title"
    | "Description"
> = T extends "Content"
  ? { [P in T]: ComponentPropsWithRef<(typeof DialogPrimitive)[P]> }[T] & {
      showCloseButton?: boolean;
      closeButtonClassName?: string;
    }
  : {
      [P in T]: ComponentPropsWithRef<(typeof DialogPrimitive)[P]>;
    }[T];

function Dialog({ ...props }: DialogProps<"Root">) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

function DialogTrigger({ ...props }: DialogProps<"Trigger">) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />;
}

function DialogPortal({ ...props }: DialogProps<"Portal">) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

function DialogClose({ ...props }: DialogProps<"Close">) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />;
}

function DialogOverlay({ className, ...props }: DialogProps<"Overlay">) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "aic:data-[state=open]:animate-in aic:data-[state=closed]:animate-out aic:data-[state=closed]:fade-out-0 aic:data-[state=open]:fade-in-0 aic:fixed aic:inset-0 aic:z-50 aic:bg-black/50",
        className
      )}
      {...props}
    />
  );
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  closeButtonClassName,
  ...props
}: DialogProps<"Content">) {
  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot="dialog-content"
        className={cn(
          "aic:bg-background aic:data-[state=open]:animate-in aic:data-[state=closed]:animate-out aic:data-[state=closed]:fade-out-0 aic:data-[state=open]:fade-in-0 aic:data-[state=closed]:zoom-out-95 aic:data-[state=open]:zoom-in-95 aic:fixed aic:top-[50%] aic:left-[50%] aic:z-50 aic:grid aic:w-full aic:max-w-[calc(100%-2rem)] aic:translate-x-[-50%] aic:translate-y-[-50%] aic:gap-4 aic:rounded-lg aic:border aic:p-6 aic:shadow-lg aic:duration-200 aic:sm:max-w-lg",
          className
        )}
        {...props}>
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className="aic:ring-offset-background aic:data-[state=open]:bg-accent aic:data-[state=open]:text-muted-foreground aic:absolute aic:top-4 aic:right-4 aic:rounded-xs aic:opacity-70 aic:transition-opacity aic:hover:opacity-100 aic:focus:ring-2 aic:focus:ring-offset-2 aic:focus:outline-hidden aic:focus:outline-transparent aic:disabled:pointer-events-none aic:svg:pointer-events-none aic:svg:shrink-0 aic:[&_svg:not([class*='size-'])]:size-5">
            <X className={cn(closeButtonClassName)} />
            <span className="aic:sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("aic:flex aic:flex-col aic:gap-2 aic:text-center aic:sm:text-left", className)}
      {...props}
    />
  );
}

function DialogFooter({ className, ...props }: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "aic:flex aic:flex-col-reverse aic:gap-2 aic:sm:flex-row aic:sm:justify-end",
        className
      )}
      {...props}
    />
  );
}

function DialogTitle({ className, ...props }: DialogProps<"Title">) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("aic:text-lg aic:leading-none aic:font-semibold", className)}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: DialogProps<"Description">) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("aic:text-muted-foreground aic:text-sm", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
  type DialogProps
};
