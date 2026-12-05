"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import * as SeparatorPrimitive from "@radix-ui/react-separator";

interface SeparatorProps
  extends React.ComponentPropsWithRef<typeof SeparatorPrimitive.Root> {}

function Separator({
  className,
  orientation = "horizontal",
  decorative = true,
  ...props
}: SeparatorProps) {
  return (
    <SeparatorPrimitive.Root
      data-slot="separator"
      decorative={decorative}
      orientation={orientation}
      className={cn(
        "aic:bg-border aic:shrink-0 aic:data-[orientation=horizontal]:h-px aic:data-[orientation=horizontal]:w-full aic:data-[orientation=vertical]:h-full aic:data-[orientation=vertical]:w-px",
        className
      )}
      {...props}
    />
  );
}

export { Separator, type SeparatorProps };
