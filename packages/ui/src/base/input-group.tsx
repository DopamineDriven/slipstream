"use client";

import type { VariantProps } from "class-variance-authority";
import type { ComponentPropsWithRef } from "react";
import { BaseButton } from "@/base/button";
import { BaseInput } from "@/base/input";
import { BaseTextarea } from "@/base/textarea";
import { cn } from "@/lib/utils";
import { cva } from "class-variance-authority";

function BaseInputGroup({ className, ...props }: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="input-group"
      className={cn(
        "aic:group/input-group aic:border-input aic:has-disabled:bg-input/50 aic:has-[[data-slot=input-group-control]:focus-visible]:border-ring aic:has-[[data-slot=input-group-control]:focus-visible]:ring-ring/50 aic:has-[[data-slot][aria-invalid=true]]:border-destructive aic:has-[[data-slot][aria-invalid=true]]:ring-destructive/20 aic:dark:bg-input/30 aic:dark:has-disabled:bg-input/80 aic:dark:has-[[data-slot][aria-invalid=true]]:ring-destructive/40 aic:relative aic:flex aic:h-8 aic:w-full aic:min-w-0 aic:items-center aic:rounded-lg aic:border aic:transition-colors aic:outline-none aic:in-data-[slot=combobox-content]:focus-within:border-inherit aic:in-data-[slot=combobox-content]:focus-within:ring-0 aic:has-disabled:opacity-50 aic:has-[[data-slot=input-group-control]:focus-visible]:ring-3 aic:has-[[data-slot][aria-invalid=true]]:ring-3 aic:has-[>[data-align=block-end]]:h-auto aic:has-[>[data-align=block-end]]:flex-col aic:has-[>[data-align=block-start]]:h-auto aic:has-[>[data-align=block-start]]:flex-col aic:has-[>textarea]:h-auto aic:has-[>[data-align=block-end]]:[&>input]:pt-3 aic:has-[>[data-align=block-start]]:[&>input]:pb-3 aic:has-[>[data-align=inline-end]]:[&>input]:pr-1.5 aic:has-[>[data-align=inline-start]]:[&>input]:pl-1.5",
        className
      )}
      {...props}
    />
  );
}

const baseInputGroupAddonVariants = cva(
  "aic:flex aic:h-auto aic:cursor-text aic:items-center aic:justify-center aic:gap-2 aic:py-1.5 aic:text-sm aic:font-medium aic:text-muted-foreground aic:select-none aic:group-data-[disabled=true]/input-group:opacity-50 aic:[&>kbd]:rounded-[calc(var(--radius)-5px)] aic:[&>svg:not([class*='size-'])]:size-4",
  {
    variants: {
      align: {
        "inline-start":
          "aic:order-first aic:pl-2 aic:has-[>button]:ml-[-0.3rem] aic:has-[>kbd]:ml-[-0.15rem]",
        "inline-end":
          "aic:order-last aic:pr-2 aic:has-[>button]:mr-[-0.3rem] aic:has-[>kbd]:mr-[-0.15rem]",
        "block-start":
          "aic:order-first aic:w-full aic:justify-start aic:px-2.5 aic:pt-2 aic:group-has-[>input]/input-group:pt-2 aic:[&:is(.border-b,[class~='aic:border-b'])]:pb-2",
        "block-end":
          "aic:order-last aic:w-full aic:justify-start aic:px-2.5 aic:pb-2 aic:group-has-[>input]/input-group:pb-2 aic:[&:is(.border-t,[class~='aic:border-t'])]:pt-2"
      }
    },
    defaultVariants: {
      align: "inline-start"
    }
  }
);

function BaseInputGroupAddon({
  className,
  align = "inline-start",
  ...props
}: ComponentPropsWithRef<"div"> &
  VariantProps<typeof baseInputGroupAddonVariants>) {
  return (
    // oxlint-disable-next-line
    <div
        // oxlint-disable-next-line
      role="group"
      data-slot="input-group-addon"
      data-align={align}
      className={cn(baseInputGroupAddonVariants({ align }), className)}
      onClick={e => {
        if ((e.target as HTMLElement).closest("button")) {
          return;
        }
        e.currentTarget.parentElement?.querySelector("input")?.focus();
      }}
      {...props}
    />
  );
}

const baseInputGroupButtonVariants = cva(
  "aic:flex aic:items-center aic:gap-2 aic:text-sm aic:shadow-none",
  {
    variants: {
      size: {
        xs: "aic:h-6 aic:gap-1 aic:rounded-[calc(var(--radius)-3px)] aic:px-1.5 aic:[&>svg:not([class*='size-'])]:size-3.5",
        sm: "",
        "icon-xs":
          "aic:size-6 aic:rounded-[calc(var(--radius)-3px)] aic:p-0 aic:has-[>svg]:p-0",
        "icon-sm": "aic:size-8 aic:p-0 aic:has-[>svg]:p-0"
      }
    },
    defaultVariants: {
      size: "xs"
    }
  }
);

function BaseInputGroupButton({
  className,
  type = "button",
  variant = "ghost",
  size = "xs",
  ...props
}: Omit<ComponentPropsWithRef<typeof BaseButton>, "size" | "type"> &
  VariantProps<typeof baseInputGroupButtonVariants> & {
    type?: "button" | "submit" | "reset";
  }) {
  return (
    <BaseButton
      type={type}
      data-size={size}
      variant={variant}
      className={cn(baseInputGroupButtonVariants({ size }), className)}
      {...props}
    />
  );
}

function BaseInputGroupText({
  className,
  ...props
}: ComponentPropsWithRef<"span">) {
  return (
    <span
      className={cn(
        "aic:text-muted-foreground aic:flex aic:items-center aic:gap-2 aic:text-sm aic:svg:pointer-events-none aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  );
}

function BaseInputGroupInput({
  className,
  ...props
}: ComponentPropsWithRef<"input">) {
  return (
    <BaseInput
      data-slot="input-group-control"
      className={cn(
        "aic:flex-1 aic:rounded-none aic:border-0 aic:bg-transparent aic:shadow-none aic:ring-0 aic:focus-visible:ring-0 aic:disabled:bg-transparent aic:aria-invalid:ring-0 aic:dark:bg-transparent aic:dark:disabled:bg-transparent",
        className
      )}
      {...props}
    />
  );
}

function BaseInputGroupTextarea({
  className,
  ...props
}: ComponentPropsWithRef<"textarea">) {
  return (
    <BaseTextarea
      data-slot="input-group-control"
      className={cn(
        "aic:flex-1 aic:resize-none aic:rounded-none aic:border-0 aic:bg-transparent aic:py-2 aic:shadow-none aic:ring-0 aic:focus-visible:ring-0 aic:disabled:bg-transparent aic:aria-invalid:ring-0 aic:dark:bg-transparent aic:dark:disabled:bg-transparent",
        className
      )}
      {...props}
    />
  );
}

export {
  BaseInputGroup,
  BaseInputGroupAddon,
  BaseInputGroupButton,
  BaseInputGroupText,
  BaseInputGroupInput,
  BaseInputGroupTextarea,
  baseInputGroupAddonVariants,
  baseInputGroupButtonVariants
};
