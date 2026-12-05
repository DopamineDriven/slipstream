"use client";

import type { ComponentPropsWithRef } from "react";
import { Check } from "@/icons/check";
import { ChevronDown } from "@/icons/chevron-down";
import { ChevronUp } from "@/icons/chevron-up";
import { cn } from "@/lib/utils";
import { Select as SelectPrimitive } from "@base-ui/react/select";

const BaseSelect = SelectPrimitive.Root;

function BaseSelectGroup({ className, ...props }: SelectPrimitive.Group.Props) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={cn("aic:scroll-my-1 aic:p-1", className)}
      {...props}
    />
  );
}

function BaseSelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      className={cn("aic:flex aic:flex-1 aic:text-left", className)}
      {...props}
    />
  );
}

function BaseSelectTrigger({
  className,
  size = "default",
  children,
  ...props
}: SelectPrimitive.Trigger.Props & {
  size?: "sm" | "default";
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(
        "aic:border-input aic:focus-visible:border-ring aic:focus-visible:ring-ring/50 aic:aria-invalid:border-destructive aic:aria-invalid:ring-destructive/20 aic:data-placeholder:text-muted-foreground aic:dark:bg-input/30 aic:dark:hover:bg-input/50 aic:dark:aria-invalid:border-destructive/50 aic:dark:aria-invalid:ring-destructive/40 aic:flex aic:w-fit aic:items-center aic:justify-between aic:gap-1.5 aic:rounded-lg aic:border aic:bg-transparent aic:py-2 aic:pr-2 aic:pl-2.5 aic:text-sm aic:whitespace-nowrap aic:transition-colors aic:outline-none aic:select-none aic:focus-visible:ring-3 aic:disabled:cursor-not-allowed aic:disabled:opacity-50 aic:aria-invalid:ring-3 aic:data-[size=default]:h-8 aic:data-[size=sm]:h-7 aic:data-[size=sm]:rounded-[min(var(--aic-radius-md),10px)] aic:*:data-[slot=select-value]:line-clamp-1 aic:*:data-[slot=select-value]:flex aic:*:data-[slot=select-value]:items-center aic:*:data-[slot=select-value]:gap-1.5 aic:svg:pointer-events-none aic:svg:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}>
      {children}
      <SelectPrimitive.Icon
        render={
          <ChevronDown className="aic:text-muted-foreground aic:pointer-events-none aic:size-4" />
        }
      />
    </SelectPrimitive.Trigger>
  );
}

function BaseSelectContent({
  className,
  children,
  side = "bottom",
  sideOffset = 4,
  align = "center",
  alignOffset = 0,
  alignItemWithTrigger = true,
  ...props
}: SelectPrimitive.Popup.Props &
  Pick<
    SelectPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "alignItemWithTrigger"
  >) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        alignItemWithTrigger={alignItemWithTrigger}
        className="aic:isolate aic:z-50">
        <SelectPrimitive.Popup
          data-slot="select-content"
          data-align-trigger={alignItemWithTrigger}
          className={cn(
            "aic:bg-popover aic:text-popover-foreground aic:ring-foreground/10 aic:data-[side=bottom]:slide-in-from-top-2 aic:data-[side=inline-end]:slide-in-from-left-2 aic:data-[side=inline-start]:slide-in-from-right-2 aic:data-[side=left]:slide-in-from-right-2 aic:data-[side=right]:slide-in-from-left-2 aic:data-[side=top]:slide-in-from-bottom-2 aic:data-open:animate-in aic:data-open:fade-in-0 aic:data-open:zoom-in-95 aic:data-closed:animate-out aic:data-closed:fade-out-0 aic:data-closed:zoom-out-95 aic:relative aic:isolate aic:z-50 aic:max-h-(--available-height) aic:w-(--anchor-width) aic:min-w-36 aic:origin-(--transform-origin) aic:overflow-x-hidden aic:overflow-y-auto aic:rounded-lg aic:shadow-md aic:ring-1 aic:duration-100 aic:data-[align-trigger=true]:animate-none",
            className
          )}
          {...props}>
          <BaseSelectScrollUpButton />
          <SelectPrimitive.List>{children}</SelectPrimitive.List>
          <BaseSelectScrollDownButton />
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

function BaseSelectLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      className={cn("aic:text-muted-foreground aic:px-1.5 aic:py-1 aic:text-xs", className)}
      {...props}
    />
  );
}

function BaseSelectItem({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "aic:focus:bg-accent aic:focus:text-accent-foreground aic:not-data-[variant=destructive]:focus:**:text-accent-foreground aic:relative aic:flex aic:w-full aic:cursor-default aic:items-center aic:gap-1.5 aic:rounded-md aic:py-1 aic:pr-8 aic:pl-1.5 aic:text-sm aic:outline-hidden aic:select-none aic:data-disabled:pointer-events-none aic:data-disabled:opacity-50 aic:svg:pointer-events-none aic:svg:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4 aic:*:[span]:last:flex aic:*:[span]:last:items-center aic:*:[span]:last:gap-2",
        className
      )}
      {...props}>
      <SelectPrimitive.ItemText className="aic:flex aic:flex-1 aic:shrink-0 aic:gap-2 aic:whitespace-nowrap">
        {children}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator
        render={
          <span className="aic:pointer-events-none aic:absolute aic:right-2 aic:flex aic:size-4 aic:items-center aic:justify-center" />
        }>
        <Check className="aic:pointer-events-none" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

function BaseSelectSeparator({
  className,
  ...props
}: SelectPrimitive.Separator.Props) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("aic:bg-border aic:pointer-events-none aic:-mx-1 aic:my-1 aic:h-px", className)}
      {...props}
    />
  );
}

function BaseSelectScrollUpButton({
  className,
  ...props
}: ComponentPropsWithRef<typeof SelectPrimitive.ScrollUpArrow>) {
  return (
    <SelectPrimitive.ScrollUpArrow
      data-slot="select-scroll-up-button"
      className={cn(
        "aic:bg-popover aic:top-0 aic:z-10 aic:flex aic:w-full aic:cursor-default aic:items-center aic:justify-center aic:py-1 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}>
      <ChevronUp />
    </SelectPrimitive.ScrollUpArrow>
  );
}

function BaseSelectScrollDownButton({
  className,
  ...props
}: ComponentPropsWithRef<typeof SelectPrimitive.ScrollDownArrow>) {
  return (
    <SelectPrimitive.ScrollDownArrow
      data-slot="select-scroll-down-button"
      className={cn(
        "aic:bg-popover aic:bottom-0 aic:z-10 aic:flex aic:w-full aic:cursor-default aic:items-center aic:justify-center aic:py-1 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}>
      <ChevronDown />
    </SelectPrimitive.ScrollDownArrow>
  );
}

export {
  BaseSelect,
  BaseSelectContent,
  BaseSelectGroup,
  BaseSelectItem,
  BaseSelectLabel,
  BaseSelectScrollDownButton,
  BaseSelectScrollUpButton,
  BaseSelectSeparator,
  BaseSelectTrigger,
  BaseSelectValue
};
