"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

interface InputProps extends ComponentPropsWithRef<"input"> {}
function Input({ className, type = "search", ...props }: InputProps) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        `aic:border-input aic:bg-background aic:ring-offset-background aic:placeholder:text-muted-foreground aic:focus-visible:border-ring aic:focus-visible:ring-ring/50 aic:file:text-foreground aic:selection:bg-primary aic:selection:text-primary-foreground aic:aria-invalid:ring-destructive/20 aic:dark:aria-invalid:ring-destructive/40 aic:aria-invalid:border-destructive aic:flex aic:h-10 aic:w-full aic:rounded-md aic:border aic:py-2 aic:text-base aic:file:inline-flex aic:file:h-7 aic:file:border-0 aic:file:bg-transparent aic:file:text-sm aic:file:font-medium aic:focus-visible:ring-[0.1875rem] aic:focus-visible:ring-offset-2 aic:focus-visible:outline-none aic:disabled:pointer-events-none aic:disabled:cursor-not-allowed aic:disabled:opacity-50 aic:md:text-sm`,
        className
      )}
      {...props}
    />
  );
}

export { Input, type InputProps };
