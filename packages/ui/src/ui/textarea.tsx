"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

interface TextareaProps extends ComponentPropsWithRef<"textarea"> {}

function Textarea({ className, ...props }: TextareaProps) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "aic:border-input aic:placeholder:text-muted-foreground aic:focus-visible:border-ring aic:focus-visible:ring-ring/50 aic:aria-invalid:ring-destructive/20 aic:dark:aria-invalid:ring-destructive/40 aic:aria-invalid:border-destructive aic:dark:bg-input/30 aic:flex aic:field-sizing-content aic:min-h-16 aic:w-full aic:rounded-md aic:border aic:bg-transparent aic:px-3 aic:py-2 aic:text-base aic:shadow-xs aic:transition-[color,box-shadow] aic:outline-none aic:focus-visible:ring-[3px] aic:disabled:cursor-not-allowed aic:disabled:opacity-50 aic:md:text-sm",
        className
      )}
      {...props}
    />
  );
}

export { Textarea, type TextareaProps };
