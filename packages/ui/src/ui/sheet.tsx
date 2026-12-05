"use client";

import * as React from "react";
import { X as XIcon } from "@/icons/x";
import { cn } from "@/lib/utils";
import * as SheetPrimitive from "@radix-ui/react-dialog";

function Sheet({
  ...props
}: React.ComponentPropsWithoutRef<typeof SheetPrimitive.Root>) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger({
  ...props
}: React.ComponentPropsWithRef<typeof SheetPrimitive.Trigger>) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetClose({
  ...props
}: React.ComponentPropsWithRef<typeof SheetPrimitive.Close>) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />;
}

function SheetPortal({
  ...props
}: React.ComponentPropsWithoutRef<typeof SheetPrimitive.Portal>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

function SheetOverlay({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        "aic:data-[state=open]:animate-in aic:data-[state=closed]:animate-out aic:data-[state=closed]:fade-out-0 aic:data-[state=open]:fade-in-0 aic:fixed aic:inset-0 aic:z-50 aic:bg-black/50",
        className
      )}
      {...props}
    />
  );
}

function SheetContent({
  className,
  children,
  side = "right",
  ...props
}: React.ComponentPropsWithRef<typeof SheetPrimitive.Content> & {
  side?: "top" | "right" | "bottom" | "left";
}) {
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          "aic:bg-background aic:data-[state=open]:animate-in aic:data-[state=closed]:animate-out aic:fixed aic:z-50 aic:flex aic:flex-col aic:gap-4 aic:shadow-lg aic:transition aic:ease-in-out aic:data-[state=closed]:duration-300 aic:data-[state=open]:duration-500",
          side === "right" &&
            "aic:data-[state=closed]:slide-out-to-right aic:data-[state=open]:slide-in-from-right aic:inset-y-0 aic:right-0 aic:h-full aic:w-3/4 aic:border-l aic:sm:max-w-sm",
          side === "left" &&
            "aic:data-[state=closed]:slide-out-to-left aic:data-[state=open]:slide-in-from-left aic:inset-y-0 aic:left-0 aic:h-full aic:w-3/4 aic:border-r aic:sm:max-w-sm",
          side === "top" &&
            "aic:data-[state=closed]:slide-out-to-top aic:data-[state=open]:slide-in-from-top aic:inset-x-0 aic:top-0 aic:h-auto aic:border-b",
          side === "bottom" &&
            "aic:data-[state=closed]:slide-out-to-bottom aic:data-[state=open]:slide-in-from-bottom aic:inset-x-0 aic:bottom-0 aic:h-auto aic:border-t",
          className
        )}
        {...props}>
        {children}
        <SheetPrimitive.Close className="aic:ring-offset-background aic:focus:ring-ring aic:data-[state=open]:bg-secondary aic:absolute aic:top-4 aic:right-4 aic:rounded-xs aic:opacity-70 aic:transition-opacity aic:hover:opacity-100 aic:focus:ring-2 aic:focus:ring-offset-2 aic:focus:outline-hidden aic:disabled:pointer-events-none">
          <XIcon className="aic:size-4" />
          <span className="aic:sr-only">Close</span>
        </SheetPrimitive.Close>
      </SheetPrimitive.Content>
    </SheetPortal>
  );
}

function SheetHeader({
  className,
  ...props
}: React.ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("aic:flex aic:flex-col aic:gap-1.5 aic:p-4", className)}
      {...props}
    />
  );
}

function SheetFooter({
  className,
  ...props
}: React.ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("aic:mt-auto aic:flex aic:flex-col aic:gap-2 aic:p-4", className)}
      {...props}
    />
  );
}

function SheetTitle({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof SheetPrimitive.Title>) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("aic:text-foreground aic:font-semibold", className)}
      {...props}
    />
  );
}

function SheetDescription({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("aic:text-muted-foreground aic:text-sm", className)}
      {...props}
    />
  );
}

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription
};
