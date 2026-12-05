"use client";

import type { ComponentPropsWithRef } from "react";
import { Check, ChevronDown, ChevronUp } from "@/icons";
import { cn } from "@/lib/utils";
import * as SelectPrimitive from "@radix-ui/react-select";

type SelectProps<
  T extends
    | "Root"
    | "Group"
    | "Value"
    | "Content"
    | "Item"
    | "Label"
    | "Trigger"
    | "ScrollUpButton"
    | "ScrollDownButton"
    | "Separator"
> = T extends "Trigger"
  ? {
      [P in T]: ComponentPropsWithRef<(typeof SelectPrimitive)[T]>;
    }[T] & { size?: "sm" | "default" }
  : {
      [P in T]: ComponentPropsWithRef<(typeof SelectPrimitive)[T]>;
    }[T];

function Select({ ...props }: SelectProps<"Root">) {
  return <SelectPrimitive.Root data-slot="select" {...props} />;
}

function SelectGroup({ ...props }: SelectProps<"Group">) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />;
}

function SelectValue({ ...props }: SelectProps<"Value">) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

function SelectTrigger({
  className,
  children,
  size = "default",
  ...props
}: SelectProps<"Trigger">) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(
        "aic:border-input aic:data-placeholder:text-muted-foreground aic:[&_svg:not([class*='text-'])]:text-muted-foreground aic:focus-visible:border-ring aic:focus-visible:ring-ring/50 aic:aria-invalid:ring-destructive/20 aic:dark:aria-invalid:ring-destructive/40 aic:aria-invalid:border-destructive aic:dark:bg-input/30 aic:dark:hover:bg-input/50 aic:flex aic:w-fit aic:items-center aic:justify-between aic:gap-2 aic:rounded-md aic:border aic:bg-transparent aic:px-3 aic:py-2 aic:text-sm aic:whitespace-nowrap aic:shadow-xs aic:transition-[color,box-shadow] aic:outline-none aic:focus-visible:ring-[3px] aic:disabled:cursor-not-allowed aic:disabled:opacity-50 aic:data-[size=default]:h-9 aic:data-[size=sm]:h-8 aic:*:data-[slot=select-value]:line-clamp-1 aic:*:data-[slot=select-value]:flex aic:*:data-[slot=select-value]:items-center aic:*:data-[slot=select-value]:gap-2 aic:[&_svg]:pointer-events-none aic:[&_svg]:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}>
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDown className="aic:size-4 aic:opacity-50" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectScrollUpButton({
  className,
  ...props
}: SelectProps<"ScrollUpButton">) {
  return (
    <SelectPrimitive.ScrollUpButton
      data-slot="select-scroll-up-button"
      className={cn(
        "aic:flex aic:cursor-default aic:items-center aic:justify-center aic:py-1",
        className
      )}
      {...props}>
      <ChevronUp className="aic:size-4" />
    </SelectPrimitive.ScrollUpButton>
  );
}

function SelectScrollDownButton({
  className,
  ...props
}: SelectProps<"ScrollDownButton">) {
  return (
    <SelectPrimitive.ScrollDownButton
      data-slot="select-scroll-down-button"
      className={cn(
        "aic:flex aic:cursor-default aic:items-center aic:justify-center aic:py-1",
        className
      )}
      {...props}>
      <ChevronDown className="aic:size-4" />
    </SelectPrimitive.ScrollDownButton>
  );
}

function SelectContent({
  className,
  children,
  position = "popper",
  ...props
}: SelectProps<"Content">) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        className={cn(
          "aic:bg-popover aic:text-popover-foreground aic:data-[state=open]:animate-in aic:data-[state=closed]:animate-out aic:data-[state=closed]:fade-out-0 aic:data-[state=open]:fade-in-0 aic:data-[state=closed]:zoom-out-95 aic:data-[state=open]:zoom-in-95 aic:data-[side=bottom]:slide-in-from-top-2 aic:data-[side=left]:slide-in-from-right-2 aic:data-[side=right]:slide-in-from-left-2 aic:data-[side=top]:slide-in-from-bottom-2 aic:relative aic:z-50 aic:max-h-(--radix-select-content-available-height) aic:min-w-32 aic:origin-(--radix-select-content-transform-origin) aic:overflow-x-hidden aic:overflow-y-auto aic:rounded-md aic:border aic:shadow-md",
          position === "popper" &&
            "aic:data-[side=bottom]:translate-y-1 aic:data-[side=left]:-translate-x-1 aic:data-[side=right]:translate-x-1 aic:data-[side=top]:-translate-y-1",
          className
        )}
        position={position}
        {...props}>
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          className={cn(
            "aic:p-1",
            position === "popper" &&
              "aic:h-(--radix-select-trigger-height) aic:w-full aic:min-w-(--radix-select-trigger-width) aic:scroll-my-1"
          )}>
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({ className, ...props }: SelectProps<"Label">) {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={cn("aic:text-muted-foreground aic:px-2 aic:py-1.5 aic:text-xs", className)}
      {...props}
    />
  );
}

function SelectItem({ className, children, ...props }: SelectProps<"Item">) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "aic:focus:bg-accent aic:focus:text-accent-foreground aic:[&_svg:not([class*='text-'])]:text-muted-foreground aic:relative aic:flex aic:w-full aic:cursor-default aic:items-center aic:gap-2 aic:rounded-sm aic:py-1.5 aic:pr-8 aic:pl-2 aic:text-sm aic:outline-hidden aic:select-none aic:data-disabled:pointer-events-none aic:data-disabled:opacity-50 aic:[&_svg]:pointer-events-none aic:[&_svg]:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4 aic:*:[span]:last:flex aic:*:[span]:last:items-center aic:*:[span]:last:gap-2",
        className
      )}
      {...props}>
      <span className="aic:absolute aic:right-2 aic:flex aic:size-3.5 aic:items-center aic:justify-center">
        <SelectPrimitive.ItemIndicator>
          <Check className="aic:size-4" />
        </SelectPrimitive.ItemIndicator>
      </span>
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({ className, ...props }: SelectProps<"Separator">) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("aic:bg-border aic:pointer-events-none aic:-mx-1 aic:my-1 aic:h-px", className)}
      {...props}
    />
  );
}

export {
  Select,
  SelectGroup,
  SelectValue,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
  type SelectProps
};

// type Include<T,U> = T extends U ? T : never;
// type AlternativeUnionWorkup = Include<keyof typeof SelectPrimitive,  "Content" | "Item" | "Label" | "ScrollDownButton" | "ScrollUpButon" |  "Separator" | "Trigger">
