"use client";

import type { ComponentPropsWithRef } from "react";
import { Check } from "@/icons/check";
import { ChevronRight } from "@/icons/chevron-right";
import { cn } from "@/lib/utils";
import { Menu as MenuPrimitive } from "@base-ui/react/menu";

function BaseDropdown({ ...props }: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function BaseDropdownPortal({ ...props }: MenuPrimitive.Portal.Props) {
  return <MenuPrimitive.Portal data-slot="dropdown-menu-portal" {...props} />;
}

function BaseDropdownTrigger({ ...props }: MenuPrimitive.Trigger.Props) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

function BaseDropdownContent({
  align = "start",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  className,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<
    MenuPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner
        className="aic:isolate aic:z-50 aic:outline-none"
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}>
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          className={cn(
            "aic:bg-popover aic:text-popover-foreground aic:ring-foreground/10 aic:data-[side=bottom]:slide-in-from-top-2 aic:data-[side=inline-end]:slide-in-from-left-2 aic:data-[side=inline-start]:slide-in-from-right-2 aic:data-[side=left]:slide-in-from-right-2 aic:data-[side=right]:slide-in-from-left-2 aic:data-[side=top]:slide-in-from-bottom-2 aic:data-open:animate-in aic:data-open:fade-in-0 aic:data-open:zoom-in-95 aic:data-closed:animate-out aic:data-closed:fade-out-0 aic:data-closed:zoom-out-95 aic:z-50 aic:max-h-(--available-height) aic:w-(--anchor-width) aic:min-w-32 aic:origin-(--transform-origin) aic:overflow-x-hidden aic:overflow-y-auto aic:rounded-lg aic:p-1 aic:shadow-md aic:ring-1 aic:duration-100 aic:outline-none aic:data-closed:overflow-hidden",
            className
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

function BaseDropdownGroup({ ...props }: MenuPrimitive.Group.Props) {
  return <MenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />;
}

function BaseDropdownLabel({
  className,
  inset,
  ...props
}: MenuPrimitive.GroupLabel.Props & {
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.GroupLabel
      data-slot="dropdown-menu-label"
      data-inset={inset}
      className={cn(
        "aic:text-muted-foreground aic:px-1.5 aic:py-1 aic:text-xs aic:font-medium aic:data-inset:pl-7",
        className
      )}
      {...props}
    />
  );
}

function BaseDropdownItem({
  className,
  inset,
  variant = "default",
  ...props
}: MenuPrimitive.Item.Props & {
  inset?: boolean;
  variant?: "default" | "destructive";
}) {
  return (
    <MenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      className={cn(
        "aic:group/dropdown-menu-item aic:focus:bg-accent aic:focus:text-accent-foreground aic:not-data-[variant=destructive]:focus:**:text-accent-foreground aic:data-[variant=destructive]:text-destructive aic:data-[variant=destructive]:focus:bg-destructive/10 aic:data-[variant=destructive]:focus:text-destructive aic:dark:data-[variant=destructive]:focus:bg-destructive/20 aic:data-[variant=destructive]:*:[svg]:text-destructive aic:relative aic:flex aic:cursor-default aic:items-center aic:gap-1.5 aic:rounded-md aic:px-1.5 aic:py-1 aic:text-sm aic:outline-hidden aic:select-none aic:data-disabled:pointer-events-none aic:data-disabled:opacity-50 aic:data-inset:pl-7 aic:svg:pointer-events-none aic:svg:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  );
}

function BaseDropdownSub({ ...props }: MenuPrimitive.SubmenuRoot.Props) {
  return <MenuPrimitive.SubmenuRoot data-slot="dropdown-menu-sub" {...props} />;
}

function BaseDropdownSubTrigger({
  className,
  inset,
  children,
  ...props
}: MenuPrimitive.SubmenuTrigger.Props & {
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.SubmenuTrigger
      data-slot="dropdown-menu-sub-trigger"
      data-inset={inset}
      className={cn(
        "aic:focus:bg-accent aic:focus:text-accent-foreground aic:not-data-[variant=destructive]:focus:**:text-accent-foreground aic:data-popup-open:bg-accent aic:data-popup-open:text-accent-foreground aic:data-open:bg-accent aic:data-open:text-accent-foreground aic:flex aic:cursor-default aic:items-center aic:gap-1.5 aic:rounded-md aic:px-1.5 aic:py-1 aic:text-sm aic:outline-hidden aic:select-none aic:data-inset:pl-7 aic:svg:pointer-events-none aic:svg:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}>
      {children}
      <ChevronRight className="aic:ml-auto" />
    </MenuPrimitive.SubmenuTrigger>
  );
}

function BaseDropdownSubContent({
  align = "start",
  alignOffset = -3,
  side = "right",
  sideOffset = 0,
  className,
  ...props
}: ComponentPropsWithRef<typeof BaseDropdownContent>) {
  return (
    <BaseDropdownContent
      data-slot="dropdown-menu-sub-content"
      className={cn(
        "aic:bg-popover aic:text-popover-foreground aic:ring-foreground/10 aic:data-[side=bottom]:slide-in-from-top-2 aic:data-[side=left]:slide-in-from-right-2 aic:data-[side=right]:slide-in-from-left-2 aic:data-[side=top]:slide-in-from-bottom-2 aic:data-open:animate-in aic:data-open:fade-in-0 aic:data-open:zoom-in-95 aic:data-closed:animate-out aic:data-closed:fade-out-0 aic:data-closed:zoom-out-95 aic:w-auto aic:min-w-24 aic:rounded-lg aic:p-1 aic:shadow-lg aic:ring-1 aic:duration-100",
        className
      )}
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={sideOffset}
      {...props}
    />
  );
}

function BaseDropdownCheckboxItem({
  className,
  children,
  checked,
  inset,
  ...props
}: MenuPrimitive.CheckboxItem.Props & {
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.CheckboxItem
      data-slot="dropdown-menu-checkbox-item"
      data-inset={inset}
      className={cn(
        "aic:focus:bg-accent aic:focus:text-accent-foreground aic:focus:**:text-accent-foreground aic:relative aic:flex aic:cursor-default aic:items-center aic:gap-1.5 aic:rounded-md aic:py-1 aic:pr-8 aic:pl-1.5 aic:text-sm aic:outline-hidden aic:select-none aic:data-disabled:pointer-events-none aic:data-disabled:opacity-50 aic:data-inset:pl-7 aic:svg:pointer-events-none aic:svg:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      checked={checked}
      {...props}>
      <span
        className="aic:pointer-events-none aic:absolute aic:right-2 aic:flex aic:items-center aic:justify-center"
        data-slot="dropdown-menu-checkbox-item-indicator">
        <MenuPrimitive.CheckboxItemIndicator>
          <Check />
        </MenuPrimitive.CheckboxItemIndicator>
      </span>
      {children}
    </MenuPrimitive.CheckboxItem>
  );
}

function BaseDropdownRadioGroup({ ...props }: MenuPrimitive.RadioGroup.Props) {
  return (
    <MenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      {...props}
    />
  );
}

function BaseDropdownRadioItem({
  className,
  children,
  inset,
  ...props
}: MenuPrimitive.RadioItem.Props & {
  inset?: boolean;
}) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      data-inset={inset}
      className={cn(
        "aic:focus:bg-accent aic:focus:text-accent-foreground aic:focus:**:text-accent-foreground aic:relative aic:flex aic:cursor-default aic:items-center aic:gap-1.5 aic:rounded-md aic:py-1 aic:pr-8 aic:pl-1.5 aic:text-sm aic:outline-hidden aic:select-none aic:data-disabled:pointer-events-none aic:data-disabled:opacity-50 aic:data-inset:pl-7 aic:svg:pointer-events-none aic:svg:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}>
      <span
        className="aic:pointer-events-none aic:absolute aic:right-2 aic:flex aic:items-center aic:justify-center"
        data-slot="dropdown-menu-radio-item-indicator">
        <MenuPrimitive.RadioItemIndicator>
          <Check />
        </MenuPrimitive.RadioItemIndicator>
      </span>
      {children}
    </MenuPrimitive.RadioItem>
  );
}

function BaseDropdownSeparator({
  className,
  ...props
}: MenuPrimitive.Separator.Props) {
  return (
    <MenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("aic:bg-border aic:-mx-1 aic:my-1 aic:h-px", className)}
      {...props}
    />
  );
}

function BaseDropdownShortcut({
  className,
  ...props
}: ComponentPropsWithRef<"span">) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(
        "aic:text-muted-foreground aic:group-focus/dropdown-menu-item:text-accent-foreground aic:ml-auto aic:text-xs aic:tracking-widest",
        className
      )}
      {...props}
    />
  );
}

export {
  BaseDropdown,
  BaseDropdownPortal,
  BaseDropdownTrigger,
  BaseDropdownContent,
  BaseDropdownGroup,
  BaseDropdownLabel,
  BaseDropdownItem,
  BaseDropdownCheckboxItem,
  BaseDropdownRadioGroup,
  BaseDropdownRadioItem,
  BaseDropdownSeparator,
  BaseDropdownShortcut,
  BaseDropdownSub,
  BaseDropdownSubTrigger,
  BaseDropdownSubContent
};
