import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import { Input as InputPrimitive } from "@base-ui/react/input";

function BaseInput({
  className,
  type,
  ...props
}: ComponentPropsWithRef<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        "aic:border-input aic:file:text-foreground aic:placeholder:text-muted-foreground aic:focus-visible:border-ring aic:focus-visible:ring-ring/50 aic:disabled:bg-input/50 aic:aria-invalid:border-destructive aic:aria-invalid:ring-destructive/20 aic:dark:bg-input/30 aic:dark:disabled:bg-input/80 aic:dark:aria-invalid:border-destructive/50 aic:dark:aria-invalid:ring-destructive/40 aic:h-8 aic:w-full aic:min-w-0 aic:rounded-lg aic:border aic:bg-transparent aic:px-2.5 aic:py-1 aic:text-base aic:transition-colors aic:outline-none aic:file:inline-flex aic:file:h-6 aic:file:border-0 aic:file:bg-transparent aic:file:text-sm aic:file:font-medium aic:focus-visible:ring-3 aic:disabled:pointer-events-none aic:disabled:cursor-not-allowed aic:disabled:opacity-50 aic:aria-invalid:ring-3 aic:md:text-sm",
        className
      )}
      {...props}
    />
  );
}

export { BaseInput };
