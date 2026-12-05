"use client";

import type { ComponentPropsWithRef } from "react";
import { Check } from "@/icons/check";
import { cn } from "@/lib/utils";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";

function Checkbox({
  className,
  ...props
}: ComponentPropsWithRef<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        "aic:peer aic:border-input aic:dark:bg-input/30 aic:data-[state=checked]:bg-primary aic:data-[state=checked]:text-primary-foreground aic:dark:data-[state=checked]:bg-primary aic:data-[state=checked]:border-primary aic:focus-visible:border-ring aic:focus-visible:ring-ring/50 aic:aria-invalid:ring-destructive/20 aic:dark:aria-invalid:ring-destructive/40 aic:aria-invalid:border-destructive aic:size-4 aic:shrink-0 aic:rounded-sm aic:border aic:shadow-xs aic:transition-shadow aic:outline-none aic:focus-visible:ring-[3px] aic:disabled:cursor-not-allowed aic:disabled:opacity-50",
        className
      )}
      {...props}>
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="aic:flex aic:items-center aic:justify-center aic:text-current aic:transition-none">
        <Check className="aic:size-3.5" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
