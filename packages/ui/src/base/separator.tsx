"use client";

import { cn } from "@/lib/utils";
import { Separator as SeparatorPrimitive } from "@base-ui/react/separator";

function BaseSeparator({
  className,
  orientation = "horizontal",
  ...props
}: SeparatorPrimitive.Props) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      className={cn(
        "aic:bg-border aic:shrink-0 aic:data-horizontal:h-px aic:data-horizontal:w-full aic:data-vertical:w-px aic:data-vertical:self-stretch",
        className
      )}
      {...props}
    />
  );
}

export { BaseSeparator };
