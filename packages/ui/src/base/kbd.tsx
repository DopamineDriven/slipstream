import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

function BaseKbd({ className, ...props }: ComponentPropsWithRef<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "aic:bg-muted aic:text-muted-foreground aic:in-data-[slot=tooltip-content]:bg-background/20 aic:in-data-[slot=tooltip-content]:text-background aic:dark:in-data-[slot=tooltip-content]:bg-background/10 aic:pointer-events-none aic:inline-flex aic:h-5 aic:w-fit aic:min-w-5 aic:items-center aic:justify-center aic:gap-1 aic:rounded-sm aic:px-1 aic:font-[inherit] aic:text-xs aic:font-medium aic:select-none aic:[&_svg:not([class*='size-'])]:size-3",
        className
      )}
      {...props}
    />
  );
}

function BaseKbdGroup({ className, ...props }: ComponentPropsWithRef<"div">) {
  return (
    <kbd
      data-slot="kbd-group"
      className={cn("aic:inline-flex aic:items-center aic:gap-1", className)}
      {...props}
    />
  );
}

export { BaseKbd, BaseKbdGroup };
