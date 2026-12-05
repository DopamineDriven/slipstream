"use client";

import type { ComponentPropsWithRef, ReactNode } from "react";
import { Command as CommandPrimitive } from "cmdk";
import {
  BaseDialog,
  BaseDialogContent,
  BaseDialogDescription,
  BaseDialogHeader,
  BaseDialogTitle
} from "@/base/dialog";
import { BaseInputGroup, BaseInputGroupAddon } from "@/base/input-group";
import { Check } from "@/icons/check";
import { Search } from "@/icons/search";
import { cn } from "@/lib/utils";

function BaseCommand({
  className,
  ...props
}: ComponentPropsWithRef<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      data-slot="command"
      className={cn(
        "aic:bg-popover aic:text-popover-foreground aic:flex aic:size-full aic:flex-col aic:overflow-hidden aic:rounded-xl! aic:p-1",
        className
      )}
      {...props}
    />
  );
}

function BaseCommandDialog({
  title = "Command Palette",
  description = "Search for a command to run...",
  children,
  className,
  showCloseButton = false,
  ...props
}: Omit<ComponentPropsWithRef<typeof BaseDialog>, "children"> & {
  title?: string;
  description?: string;
  className?: string;
  showCloseButton?: boolean;
  children: ReactNode;
}) {
  return (
    <BaseDialog {...props}>
      <BaseDialogHeader className="aic:sr-only">
        <BaseDialogTitle>{title}</BaseDialogTitle>
        <BaseDialogDescription>{description}</BaseDialogDescription>
      </BaseDialogHeader>
      <BaseDialogContent
        className={cn(
          "aic:top-1/3 aic:translate-y-0 aic:overflow-hidden aic:rounded-xl! aic:p-0",
          className
        )}
        showCloseButton={showCloseButton}>
        {children}
      </BaseDialogContent>
    </BaseDialog>
  );
}

function BaseCommandInput({
  className,
  ...props
}: ComponentPropsWithRef<typeof CommandPrimitive.Input>) {
  return (
    <div data-slot="command-input-wrapper" className="aic:p-1 aic:pb-0">
      <BaseInputGroup className="aic:border-input/30 aic:bg-input/30 aic:h-8! aic:rounded-lg! aic:shadow-none! aic:*:data-[slot=input-group-addon]:pl-2!">
        <CommandPrimitive.Input
          data-slot="command-input"
          className={cn(
            "aic:w-full aic:text-sm aic:outline-hidden aic:disabled:cursor-not-allowed aic:disabled:opacity-50",
            className
          )}
          {...props}
        />
        <BaseInputGroupAddon>
          <Search className="aic:size-4 aic:shrink-0 aic:opacity-50" />
        </BaseInputGroupAddon>
      </BaseInputGroup>
    </div>
  );
}

function BaseCommandList({
  className,
  ...props
}: ComponentPropsWithRef<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      className={cn(
        "aic:no-scrollbar aic:max-h-72 aic:scroll-py-1 aic:overflow-x-hidden aic:overflow-y-auto aic:outline-none",
        className
      )}
      {...props}
    />
  );
}

function BaseCommandEmpty({
  className,
  ...props
}: ComponentPropsWithRef<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className={cn("aic:py-6 aic:text-center aic:text-sm", className)}
      {...props}
    />
  );
}

function BaseCommandGroup({
  className,
  ...props
}: ComponentPropsWithRef<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        "aic:text-foreground aic:**:[[cmdk-group-heading]]:text-muted-foreground aic:overflow-hidden aic:p-1 aic:**:[[cmdk-group-heading]]:px-2 aic:**:[[cmdk-group-heading]]:py-1.5 aic:**:[[cmdk-group-heading]]:text-xs aic:**:[[cmdk-group-heading]]:font-medium",
        className
      )}
      {...props}
    />
  );
}

function BaseCommandSeparator({
  className,
  ...props
}: ComponentPropsWithRef<typeof CommandPrimitive.Separator>) {
  return (
    <CommandPrimitive.Separator
      data-slot="command-separator"
      className={cn("aic:bg-border aic:-mx-1 aic:h-px", className)}
      {...props}
    />
  );
}

function BaseCommandItem({
  className,
  children,
  ...props
}: ComponentPropsWithRef<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        "aic:group/command-item aic:data-selected:bg-muted aic:data-selected:text-foreground aic:data-selected:*:[svg]:text-foreground aic:relative aic:flex aic:cursor-default aic:items-center aic:gap-2 aic:rounded-sm aic:px-2 aic:py-1.5 aic:text-sm aic:outline-hidden aic:select-none aic:in-data-[slot=dialog-content]:rounded-lg! aic:data-[disabled=true]:pointer-events-none aic:data-[disabled=true]:opacity-50 aic:svg:pointer-events-none aic:svg:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}>
      {children}
      <Check className="aic:ml-auto aic:opacity-0 aic:group-has-data-[slot=command-shortcut]/command-item:hidden aic:group-data-[checked=true]/command-item:opacity-100" />
    </CommandPrimitive.Item>
  );
}

function BaseCommandShortcut({
  className,
  ...props
}: ComponentPropsWithRef<"span">) {
  return (
    <span
      data-slot="command-shortcut"
      className={cn(
        "aic:text-muted-foreground aic:group-data-selected/command-item:text-foreground aic:ml-auto aic:text-xs aic:tracking-widest",
        className
      )}
      {...props}
    />
  );
}

export {
  BaseCommand,
  BaseCommandDialog,
  BaseCommandInput,
  BaseCommandList,
  BaseCommandEmpty,
  BaseCommandGroup,
  BaseCommandItem,
  BaseCommandShortcut,
  BaseCommandSeparator
};
