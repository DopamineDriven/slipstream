"use client";

import type { VariantProps } from "class-variance-authority";
import type { ComponentPropsWithRef } from "react";
import { buttonVariants } from "@/ui/button";
import { cn } from "@/lib/utils";
import * as AlertDialogPrimitive from "@radix-ui/react-alert-dialog";

type AlertDialogProps<
  T extends
    | "Action"
    | "Description"
    | "Content"
    | "Overlay"
    | "Title"
    | "Cancel"
    | "Trigger"
    | "Portal"
    | "Root"
> = T extends "Action" | "Cancel"
  ? {
      [P in T]: ComponentPropsWithRef<(typeof AlertDialogPrimitive)[P]>;
    }[T] &
      VariantProps<typeof buttonVariants>
  : {
      [P in T]: ComponentPropsWithRef<(typeof AlertDialogPrimitive)[P]>;
    }[T];

function AlertDialog({ ...props }: AlertDialogProps<"Root">) {
  return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />;
}

function AlertDialogTrigger({ ...props }: AlertDialogProps<"Trigger">) {
  return (
    <AlertDialogPrimitive.Trigger data-slot="alert-dialog-trigger" {...props} />
  );
}

function AlertDialogPortal({ ...props }: AlertDialogProps<"Portal">) {
  return (
    <AlertDialogPrimitive.Portal data-slot="alert-dialog-portal" {...props} />
  );
}

function AlertDialogOverlay({
  className,
  ...props
}: AlertDialogProps<"Overlay">) {
  return (
    <AlertDialogPrimitive.Overlay
      data-slot="alert-dialog-overlay"
      className={cn(
        "aic:data-[state=open]:animate-in aic:data-[state=closed]:animate-out aic:data-[state=closed]:fade-out-0 aic:data-[state=open]:fade-in-0 aic:fixed aic:inset-0 aic:z-50 aic:bg-black/50",
        className
      )}
      {...props}
    />
  );
}

function AlertDialogContent({
  className,
  ...props
}: AlertDialogProps<"Content">) {
  return (
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogPrimitive.Content
        data-slot="alert-dialog-content"
        className={cn(
          "aic:bg-background aic:data-[state=open]:animate-in aic:data-[state=closed]:animate-out aic:data-[state=closed]:fade-out-0 aic:data-[state=open]:fade-in-0 aic:data-[state=closed]:zoom-out-95 aic:data-[state=open]:zoom-in-95 aic:fixed aic:top-[50%] aic:left-[50%] aic:z-50 aic:grid aic:w-full aic:max-w-[calc(100%-2rem)] aic:translate-x-[-50%] aic:translate-y-[-50%] aic:gap-4 aic:rounded-lg aic:border aic:p-6 aic:shadow-lg aic:duration-200 aic:sm:max-w-lg",
          className
        )}
        {...props}
      />
    </AlertDialogPortal>
  );
}

function AlertDialogHeader({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn("aic:flex aic:flex-col aic:gap-2 aic:text-center aic:sm:text-left", className)}
      {...props}
    />
  );
}

function AlertDialogFooter({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn(
        "aic:flex aic:flex-col-reverse aic:gap-2 aic:sm:flex-row aic:sm:justify-end",
        className
      )}
      {...props}
    />
  );
}

function AlertDialogTitle({ className, ...props }: AlertDialogProps<"Title">) {
  return (
    <AlertDialogPrimitive.Title
      data-slot="alert-dialog-title"
      className={cn("aic:text-lg aic:font-semibold", className)}
      {...props}
    />
  );
}

function AlertDialogDescription({
  className,
  ...props
}: AlertDialogProps<"Description">) {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      className={cn("aic:text-muted-foreground aic:text-sm", className)}
      {...props}
    />
  );
}

function AlertDialogAction({
  className,
  variant = "default",
  size = "default",
  ref,
  ...props
}: AlertDialogProps<"Action">) {
  return (
    <AlertDialogPrimitive.Action
      ref={ref}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

function AlertDialogCancel({
  className,
  variant = "outline",
  size = "default",
  ...props
}: AlertDialogProps<"Cancel">) {
  return (
    <AlertDialogPrimitive.Cancel
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}

export {
  AlertDialog,
  AlertDialogPortal,
  AlertDialogOverlay,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
  type AlertDialogProps
};
