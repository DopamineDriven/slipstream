"use client";

import type { ComponentPropsWithRef } from "react";
import { Check } from "@/icons/check";
import { ChevronRight } from "@/icons/chevron-right";
import { Circle } from "@/icons/circle";
import { cn } from "@/lib/utils";
import * as DropdownMenuPrimitive from "@radix-ui/react-dropdown-menu";

type DropdownMenuProps<
  T extends
    | "CheckboxItem"
    | "Content"
    | "Group"
    | "Item"
    | "Label"
    | "Portal"
    | "RadioGroup"
    | "RadioItem"
    | "Root"
    | "Separator"
    | "Sub"
    | "SubContent"
    | "SubTrigger"
    | "Trigger"
> = T extends "Label" | "SubTrigger"
  ? ComponentPropsWithRef<(typeof DropdownMenuPrimitive)[T]> & {
      inset?: boolean;
    }
  : T extends "Item"
    ? ComponentPropsWithRef<(typeof DropdownMenuPrimitive)[T]> & {
        inset?: boolean;
        variant?: "default" | "destructive";
      }
    : ComponentPropsWithRef<(typeof DropdownMenuPrimitive)[T]>;

function DropdownMenu({ ...props }: DropdownMenuProps<"Root">) {
  return <DropdownMenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function DropdownMenuPortal({ ...props }: DropdownMenuProps<"Portal">) {
  return (
    <DropdownMenuPrimitive.Portal data-slot="dropdown-menu-portal" {...props} />
  );
}

function DropdownMenuTrigger({ ...props }: DropdownMenuProps<"Trigger">) {
  return (
    <DropdownMenuPrimitive.Trigger
      data-slot="dropdown-menu-trigger"
      {...props}
    />
  );
}

function DropdownMenuGroup({ ...props }: DropdownMenuProps<"Group">) {
  return (
    <DropdownMenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />
  );
}

function DropdownMenuSub({ ...props }: DropdownMenuProps<"Sub">) {
  return <DropdownMenuPrimitive.Sub data-slot="dropdown-menu-sub" {...props} />;
}

function DropdownMenuRadioGroup({ ...props }: DropdownMenuProps<"RadioGroup">) {
  return (
    <DropdownMenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      {...props}
    />
  );
}

function DropdownMenuSubTrigger({
  className,
  inset,
  children,
  ...props
}: DropdownMenuProps<"SubTrigger">) {
  return (
    <DropdownMenuPrimitive.SubTrigger
      data-slot="dropdown-menu-sub-trigger"
      data-inset={inset}
      className={cn(
        "aic:focus:bg-accent aic:focus:text-accent-foreground aic:data-[state=open]:bg-accent aic:data-[state=open]:text-accent-foreground aic:flex aic:cursor-default aic:items-center aic:rounded-sm aic:px-2 aic:py-1.5 aic:text-sm aic:outline-hidden aic:select-none aic:data-inset:pl-8",
        className
      )}
      {...props}>
      {children}
      <ChevronRight className="aic:ml-auto aic:size-4" />
    </DropdownMenuPrimitive.SubTrigger>
  );
}

function DropdownMenuSubContent({
  className,
  ...props
}: DropdownMenuProps<"SubContent">) {
  return (
    <DropdownMenuPrimitive.SubContent
      data-slot="dropdown-menu-sub-content"
      className={cn(
        "aic:bg-popover aic:text-popover-foreground aic:data-[state=open]:animate-in aic:data-[state=closed]:animate-out aic:data-[state=closed]:fade-out-0 aic:data-[state=open]:fade-in-0 aic:data-[state=closed]:zoom-out-95 aic:data-[state=open]:zoom-in-95 aic:data-[side=bottom]:slide-in-from-top-2 aic:data-[side=left]:slide-in-from-right-2 aic:data-[side=right]:slide-in-from-left-2 aic:data-[side=top]:slide-in-from-bottom-2 aic:z-50 aic:min-w-32 aic:origin-(--radix-dropdown-menu-content-transform-origin) aic:overflow-hidden aic:rounded-md aic:border aic:p-1 aic:shadow-lg",
        className
      )}
      {...props}
    />
  );
}

function DropdownMenuContent({
  className,
  sideOffset = 4,
  ...props
}: DropdownMenuProps<"Content">) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        className={cn(
          "aic:bg-popover aic:text-popover-foreground aic:data-[state=open]:animate-in aic:data-[state=closed]:animate-out aic:data-[state=closed]:fade-out-0 aic:data-[state=open]:fade-in-0 aic:data-[state=closed]:zoom-out-95 aic:data-[state=open]:zoom-in-95 aic:data-[side=bottom]:slide-in-from-top-2 aic:data-[side=left]:slide-in-from-right-2 aic:data-[side=right]:slide-in-from-left-2 aic:data-[side=top]:slide-in-from-bottom-2 aic:z-50 aic:max-h-(--radix-dropdown-menu-content-available-height) aic:min-w-32 aic:origin-(--radix-dropdown-menu-content-transform-origin) aic:overflow-x-hidden aic:overflow-y-auto aic:rounded-md aic:border aic:p-1 aic:shadow-md",
          className
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

function DropdownMenuItem({
  className,
  inset,
  variant = "default",
  ...props
}: DropdownMenuProps<"Item">) {
  return (
    <DropdownMenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      className={cn(
        "aic:focus:bg-accent aic:focus:text-accent-foreground aic:data-[variant=destructive]:text-destructive aic:data-[variant=destructive]:focus:bg-destructive/10 aic:dark:data-[variant=destructive]:focus:bg-destructive/20 aic:data-[variant=destructive]:focus:text-destructive aic:data-[variant=destructive]:*:[svg]:text-destructive! aic:[&_svg:not([class*='text-'])]:text-muted-foreground aic:relative aic:flex aic:cursor-default aic:items-center aic:gap-2 aic:rounded-sm aic:px-2 aic:py-1.5 aic:text-sm aic:outline-hidden aic:select-none aic:data-disabled:pointer-events-none aic:data-disabled:opacity-50 aic:data-inset:pl-8 aic:[&_svg]:pointer-events-none aic:[&_svg]:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  );
}

function DropdownMenuCheckboxItem({
  className,
  children,
  checked,
  ...props
}: DropdownMenuProps<"CheckboxItem">) {
  return (
    <DropdownMenuPrimitive.CheckboxItem
      data-slot="dropdown-menu-checkbox-item"
      className={cn(
        "aic:focus:bg-accent aic:focus:text-accent-foreground aic:relative aic:flex aic:cursor-default aic:items-center aic:gap-2 aic:rounded-sm aic:py-1.5 aic:pr-2 aic:pl-8 aic:text-sm aic:outline-hidden aic:select-none aic:data-disabled:pointer-events-none aic:data-disabled:opacity-50 aic:[&_svg]:pointer-events-none aic:[&_svg]:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      checked={checked}
      {...props}>
      <span className="aic:pointer-events-none aic:absolute aic:left-2 aic:flex aic:size-3.5 aic:items-center aic:justify-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <Check className="aic:size-4" />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.CheckboxItem>
  );
}

function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: DropdownMenuProps<"RadioItem">) {
  return (
    <DropdownMenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      className={cn(
        "aic:focus:bg-accent aic:focus:text-accent-foreground aic:relative aic:flex aic:cursor-default aic:items-center aic:gap-2 aic:rounded-sm aic:py-1.5 aic:pr-2 aic:pl-8 aic:text-sm aic:outline-hidden aic:select-none aic:data-disabled:pointer-events-none aic:data-disabled:opacity-50 aic:[&_svg]:pointer-events-none aic:[&_svg]:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}>
      <span className="aic:pointer-events-none aic:absolute aic:left-2 aic:flex aic:size-3.5 aic:items-center aic:justify-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <Circle className="aic:size-2 aic:fill-current" />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.RadioItem>
  );
}

function DropdownMenuLabel({
  className,
  inset,
  ...props
}: DropdownMenuProps<"Label">) {
  return (
    <DropdownMenuPrimitive.Label
      data-slot="dropdown-menu-label"
      data-inset={inset}
      className={cn(
        "aic:px-2 aic:py-1.5 aic:text-sm aic:font-medium aic:data-inset:pl-8",
        className
      )}
      {...props}
    />
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: DropdownMenuProps<"Separator">) {
  return (
    <DropdownMenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("aic:bg-border aic:-mx-1 aic:my-1 aic:h-px", className)}
      {...props}
    />
  );
}

function DropdownMenuShortcut({
  className,
  ...props
}: ComponentPropsWithRef<"span">) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(
        "aic:text-muted-foreground aic:ml-auto aic:text-xs aic:tracking-widest",
        className
      )}
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuGroup,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuRadioGroup,
  type DropdownMenuProps
};
