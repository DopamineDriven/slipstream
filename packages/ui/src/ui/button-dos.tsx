"use client";

import type { VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";

const buttonDosVariants = cva(
  `aic:inline-flex aic:items-center aic:justify-center aic:gap-2 aic:whitespace-nowrap aic:rounded-md aic:text-sm aic:font-medium aic:ring-offset-background aic:transition-all aic:outline-none aic:focus-visible:outline-none aic:focus-visible:ring-[0.75rem] aic:focus-visible:ring-primary/40 aic:focus-visible:ring-offset-2 aic:shrink-0 aic:disabled:pointer-events-none aic:disabled:opacity-50 aic:svg:pointer-events-none aic:svg:shrink-0 aic:aria-invalid:ring-destructive/20 aic:dark:aria-invalid:ring-destructive/40 aic:aria-invalid:border-destructive aic:[&_svg]:not-[[class*='size-']]:size-4`,
  {
    variants: {
      variant: {
        default: "aic:bg-primary aic:text-primary-foreground aic:hover:bg-primary/90",
        destructive:
          "aic:bg-destructive aic:text-white aic:hover:bg-destructive/90 aic:focus-visible:ring-destructive/20 aic:dark:focus-visible:ring-destructive/40 aic:dark:bg-destructive/60",
        outline:
          "aic:border aic:bg-background aic:shadow-xs aic:hover:bg-accent aic:hover:text-accent-foreground aic:dark:bg-input/30 aic:dark:border-input aic:dark:hover:bg-input/50",
        secondary:
          "aic:bg-secondary aic:text-secondary-foreground aic:hover:bg-secondary/80",
        ghost:
          "aic:hover:bg-accent aic:hover:text-accent-foreground aic:dark:hover:bg-accent/50",
        link: "aic:text-primary aic:underline-offset-4 aic:hover:underline"
      },
      size: {
        default: "aic:h-9 aic:px-4 aic:py-2 aic:has-[>svg]:px-3",
        sm: "aic:h-8 aic:rounded-md aic:gap-1.5 aic:px-3 aic:has-[>svg]:px-2.5",
        lg: "aic:h-10 aic:rounded-md aic:px-6 aic:has-[>svg]:px-4",
        icon: "aic:size-9",
        "icon-sm": "aic:size-8",
        "icon-lg": "aic:size-10"
      }
    },
    defaultVariants: { variant: "default", size: "default" }
  }
);


export interface ButtonDosProps
  extends
    React.ComponentPropsWithRef<"button">,
    VariantProps<typeof buttonDosVariants> {
  asChild?: boolean;
}

function ButtonDos({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: ButtonDosProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonDosVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { ButtonDos, buttonDosVariants };
