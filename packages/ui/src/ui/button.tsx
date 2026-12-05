"use client";

import type { VariantProps } from "class-variance-authority";
import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";

const buttonVariants = cva(
  "aic:inline-flex aic:items-center aic:justify-center aic:gap-2 aic:whitespace-nowrap aic:rounded-md aic:text-sm aic:font-medium aic:ring-offset-background aic:transition-colors aic:focus-visible:outline-none aic:focus-visible:ring-2 aic:focus-visible:ring-ring aic:focus-visible:ring-offset-2 aic:disabled:pointer-events-none aic:disabled:opacity-50 aic:svg:pointer-events-none aic:svg:size-4 aic:svg:shrink-0",
  {
    variants: {
      variant: {
        default: "aic:bg-primary aic:text-primary-foreground aic:hover:bg-primary/90",
        destructive:
          "aic:bg-destructive aic:text-destructive-foreground aic:hover:bg-destructive/90",
        outline:
          "aic:border aic:border-input aic:bg-background aic:hover:bg-accent aic:hover:text-accent-foreground",
        secondary:
          "aic:bg-secondary aic:text-secondary-foreground aic:hover:bg-secondary/80",
        ghost: "aic:hover:bg-accent aic:hover:text-accent-foreground",
        link: "aic:text-primary aic:underline-offset-4 aic:hover:underline"
      },
      size: {
        default: "aic:h-10 aic:px-4 aic:py-2",
        sm: "aic:h-9 aic:rounded-md aic:px-3",
        lg: "aic:h-11 aic:rounded-md aic:px-8",
        icon: "aic:h-10 aic:w-10"
      }
    },
    defaultVariants: {
      variant: "default",
      size: "default"
    }
  }
);

interface ButtonProps
  extends ComponentPropsWithRef<"button">, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

function Button({
  className,
  variant,
  size,
  asChild = false,
  ref,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      ref={ref}
      {...props}
    />
  );
}

interface IconButtonProps extends ButtonProps {
  label: string;
}

function IconButton({ label, children, className, ...props }: IconButtonProps) {
  return (
    <Button
      variant="ghost"
      aria-label={label}
      title={label}
      className={cn("aic:size-10 aic:min-h-10 aic:shrink-0 aic:rounded-lg", className)}
      {...props}>
      {children}
    </Button>
  );
}

export {
  Button,
  IconButton,
  buttonVariants,
  type ButtonProps,
  type IconButtonProps
};
