"use client";

import type { VariantProps } from "class-variance-authority";
import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import { cva } from "class-variance-authority";
import { Slot } from "@radix-ui/react-slot";

const badgeVariants = cva(
  "aic:inline-flex aic:items-center aic:justify-center aic:rounded-md aic:border aic:px-2 aic:py-0.5 aic:text-xs aic:font-medium aic:w-fit aic:whitespace-nowrap aic:shrink-0 aic:[&>svg]:size-3 aic:gap-1 aic:[&>svg]:pointer-events-none aic:focus-visible:border-ring aic:focus-visible:ring-ring/50 aic:focus-visible:ring-[3px] aic:aria-invalid:ring-destructive/20 aic:dark:aria-invalid:ring-destructive/40 aic:aria-invalid:border-destructive aic:transition-[color,box-shadow] aic:overflow-hidden",
  {
    variants: {
      variant: {
        default:
          "aic:border-transparent aic:bg-primary aic:text-primary-foreground aic:[a&]:hover:bg-primary/90",
        secondary:
          "aic:border-transparent aic:bg-secondary aic:text-secondary-foreground aic:[a&]:hover:bg-secondary/90",
        destructive:
          "aic:border-transparent aic:bg-destructive aic:text-white aic:[a&]:hover:bg-destructive/90 aic:focus-visible:ring-destructive/20 aic:dark:focus-visible:ring-destructive/40 aic:dark:bg-destructive/60",
        outline:
          "aic:text-foreground aic:[a&]:hover:bg-accent aic:[a&]:hover:text-accent-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)
interface BadgeProps
  extends ComponentPropsWithRef<"span">,
    VariantProps<typeof badgeVariants> {
  asChild?: boolean;
}

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: BadgeProps) {
  const Comp = asChild ? Slot : "span"

  return (
    <Comp
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { Badge, badgeVariants, type BadgeProps };
