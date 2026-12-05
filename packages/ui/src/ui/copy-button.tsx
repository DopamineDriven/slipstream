"use client";

import type { ComponentPropsWithRef } from "react";
import { useState } from "react";
import { Check } from "@/icons/check";
import { Copy } from "@/icons/copy";
import { cn } from "@/lib/utils";

export interface CopyButtonProps extends Omit<
  ComponentPropsWithRef<"button">,
  "aria-label" | "onClick"
> {
  getCodeAction: () => string;
}

export function CopyButton({
  getCodeAction,
  className,
  ...rest
}: CopyButtonProps) {
  const [isCopied, setIsCopied] = useState(false);

  const copy = async () => {
    if (!navigator?.clipboard) {
      console.warn("Clipboard not supported");
      return;
    }

    try {
      const code = getCodeAction();
      await navigator.clipboard.writeText(code);
      setIsCopied(true);

      setTimeout(() => {
        setIsCopied(false);
      }, 2000);
    } catch (error) {
      console.warn("Copy failed", error);
      setIsCopied(false);
    }
  };

  return (
    <button
      {...rest}
      onClick={copy}
      className={cn(
        "aic:border/10 aic:z-10 aic:flex aic:size-4 aic:cursor-pointer aic:items-center aic:rounded-md aic:bg-gray-700/10 aic:p-0.5 aic:text-xs aic:text-gray-200 aic:outline-none aic:hover:bg-gray-600/20 aic:focus:outline-none aic:sm:size-8 aic:sm:p-1",
        className
      )}
      aria-label={isCopied ? "Copied!" : "Copy to Clipboard"}>
      {isCopied ? (
        <Check className="aic:size-5 aic:sm:size-6" />
      ) : (
        <Copy className="aic:size-5 aic:sm:size-6" />
      )}
    </button>
  );
}
