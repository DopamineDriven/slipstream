"use client";

import type { VariantProps } from "class-variance-authority";
import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import * as TogglePrimitive from "@radix-ui/react-toggle";
import { cva } from "class-variance-authority";

const toggleVariants = cva(
  "aic:inline-flex aic:items-center aic:justify-center aic:gap-2 aic:rounded-md aic:text-sm aic:font-medium aic:hover:bg-muted aic:hover:text-muted-foreground aic:disabled:pointer-events-none aic:disabled:opacity-50 aic:data-[state=on]:bg-accent aic:data-[state=on]:text-accent-foreground aic:[&_svg]:pointer-events-none aic:[&_svg:not([class*='size-'])]:size-4 aic:[&_svg]:shrink-0 aic:focus-visible:border-ring aic:focus-visible:ring-ring/50 aic:focus-visible:ring-[3px] aic:outline-none aic:transition-[color,box-shadow] aic:aria-invalid:ring-destructive/20 aic:dark:aria-invalid:ring-destructive/40 aic:aria-invalid:border-destructive aic:whitespace-nowrap",
  {
    variants: {
      variant: {
        default: "aic:bg-transparent",
        outline:
          "aic:border aic:border-input aic:bg-transparent aic:shadow-xs aic:hover:bg-accent aic:hover:text-accent-foreground"
      },
      size: {
        default: "aic:h-9 aic:px-2 aic:min-w-9",
        sm: "aic:h-8 aic:px-1.5 aic:min-w-8",
        lg: "aic:h-10 aic:px-2.5 aic:min-w-10"
      }
    },
    defaultVariants: {
      variant: "default",
      size: "default"
    }
  }
);

interface ToggleProps
  extends ComponentPropsWithRef<typeof TogglePrimitive.Root>,
    VariantProps<typeof toggleVariants> {}

function Toggle({ className, variant, size, ...props }: ToggleProps) {
  return (
    <TogglePrimitive.Root
      data-slot="toggle"
      className={cn(toggleVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Toggle, toggleVariants, type ToggleProps };
