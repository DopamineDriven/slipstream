"use client";

import type { VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Toggle as BaseTogglePrimitive } from "@base-ui/react/toggle";
import { cva } from "class-variance-authority";

const baseToggleVariants = cva(
  "aic:group/toggle aic:inline-flex aic:items-center aic:justify-center aic:gap-1 aic:rounded-lg aic:text-sm aic:font-medium aic:whitespace-nowrap aic:transition-all aic:outline-none aic:hover:bg-muted aic:hover:text-foreground aic:focus-visible:border-ring aic:focus-visible:ring-[3px] aic:focus-visible:ring-ring/50 aic:disabled:pointer-events-none aic:disabled:opacity-50 aic:aria-invalid:border-destructive aic:aria-invalid:ring-destructive/20 aic:aria-pressed:bg-muted aic:data-[state=on]:bg-muted aic:dark:aria-invalid:ring-destructive/40 aic:svg:pointer-events-none aic:svg:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "aic:bg-transparent",
        outline: "aic:border aic:border-input aic:bg-transparent aic:hover:bg-muted"
      },
      size: {
        default:
          "aic:h-8 aic:min-w-8 aic:px-2.5 aic:has-data-[icon=inline-end]:pr-2 aic:has-data-[icon=inline-start]:pl-2",
        sm: "aic:h-7 aic:min-w-7 aic:rounded-[min(var(--aic-radius-md),12px)] aic:px-2.5 aic:text-[0.8rem] aic:has-data-[icon=inline-end]:pr-1.5 aic:has-data-[icon=inline-start]:pl-1.5 aic:[&_svg:not([class*='size-'])]:size-3.5",
        lg: "aic:h-9 aic:min-w-9 aic:px-2.5 aic:has-data-[icon=inline-end]:pr-2 aic:has-data-[icon=inline-start]:pl-2"
      }
    },
    defaultVariants: {
      variant: "default",
      size: "default"
    }
  }
);

function BaseToggle({
  className,
  variant = "default",
  size = "default",
  ...props
}: BaseTogglePrimitive.Props & VariantProps<typeof baseToggleVariants>) {
  return (
    <BaseTogglePrimitive
      data-slot="toggle"
      className={cn(baseToggleVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { BaseToggle, baseToggleVariants };
