"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import * as LabelPrimitive from "@radix-ui/react-label";

function Label({
  className,
  ref,
  ...props
}: ComponentPropsWithRef<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      ref={ref}
      className={cn(
        "aic:flex aic:items-center aic:gap-2 aic:text-sm aic:leading-none aic:font-medium aic:select-none aic:group-data-[disabled=true]:pointer-events-none aic:group-data-[disabled=true]:opacity-50 aic:peer-disabled:cursor-not-allowed aic:peer-disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
}
Label.displayName = LabelPrimitive.Root.displayName;

export { Label };
