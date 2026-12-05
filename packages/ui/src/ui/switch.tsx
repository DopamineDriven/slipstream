"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import * as SwitchPrimitives from "@radix-ui/react-switch";

interface SwitchProps
  extends ComponentPropsWithRef<typeof SwitchPrimitives.Root> {}

function Switch({ className, ref, ...props }: SwitchProps) {
  return (
    <SwitchPrimitives.Root
      data-slot="switch"
      className={cn(
        "aic:peer aic:data-[state=checked]:bg-primary aic:data-[state=unchecked]:bg-input aic:focus-visible:border-ring aic:focus-visible:ring-ring/50 aic:dark:data-[state=unchecked]:bg-input/80 aic:inline-flex aic:h-[1.15rem] aic:w-8 aic:shrink-0 aic:items-center aic:rounded-full aic:border aic:border-transparent aic:shadow-xs aic:transition-all aic:outline-none aic:focus-visible:ring-[0.1875rem] aic:disabled:cursor-not-allowed aic:disabled:opacity-50",
        className
      )}
      {...props}
      ref={ref}>
      <SwitchPrimitives.Thumb
        data-slot="switch-thumb"
        className={cn(
          "aic:bg-background aic:dark:data-[state=unchecked]:bg-foreground aic:dark:data-[state=checked]:bg-primary-foreground aic:pointer-events-none aic:block aic:size-4 aic:rounded-full aic:ring-0 aic:transition-transform aic:data-[state=checked]:translate-x-[calc(100%-2px)] aic:data-[state=unchecked]:translate-x-0"
        )}
      />
    </SwitchPrimitives.Root>
  );
}

Switch.displayName = SwitchPrimitives.Root.displayName;

export { Switch, type SwitchProps };
