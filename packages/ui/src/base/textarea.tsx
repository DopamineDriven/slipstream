import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

function BaseTextarea({
  className,
  ...props
}: ComponentPropsWithRef<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "aic:border-input aic:placeholder:text-muted-foreground aic:focus-visible:border-ring aic:focus-visible:ring-ring/50 aic:disabled:bg-input/50 aic:aria-invalid:border-destructive aic:aria-invalid:ring-destructive/20 aic:dark:bg-input/30 aic:dark:disabled:bg-input/80 aic:dark:aria-invalid:border-destructive/50 aic:dark:aria-invalid:ring-destructive/40 aic:flex aic:field-sizing-content aic:min-h-16 aic:w-full aic:rounded-lg aic:border aic:bg-transparent aic:px-2.5 aic:py-2 aic:text-base aic:transition-colors aic:outline-none aic:focus-visible:ring-3 aic:disabled:cursor-not-allowed aic:disabled:opacity-50 aic:aria-invalid:ring-3 aic:md:text-sm",
        className
      )}
      {...props}
    />
  );
}

export { BaseTextarea };
