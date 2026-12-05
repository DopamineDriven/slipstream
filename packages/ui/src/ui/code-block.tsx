"use client";

import type { ComponentPropsWithRef, ReactNode } from "react";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { CopyButton } from "@/ui/copy-button";

export interface CodeBlockProps extends Omit<
  ComponentPropsWithRef<"pre">,
  "children"
> {
  children: ReactNode;
}

export function CodeBlock({ children, className, ...rest }: CodeBlockProps) {
  const codeRef = useRef<HTMLPreElement | null>(null);

  const getCode = () => {
    if (!codeRef.current) return "";
    const codeElement = codeRef.current.querySelector("code");
    return codeElement?.innerText ?? "";
  };

  return (
    <div className="aic:relative aic:m-0 aic:w-full aic:p-0">
      <pre
        ref={codeRef}
        className={cn(
          className,
          `aic:scrollbar-none aic:overflow-x-auto aic:overscroll-x-contain aic:p-0 aic:pt-8 aic:pr-12 aic:[-webkit-overflow-scrolling:touch] aic:[&::-webkit-scrollbar]:hidden`,
          `aic:mask-[linear-gradient(to_right,transparent,black_14px,black_calc(100%-52px),transparent)] aic:mask-size-[100%_100%] aic:mask-no-repeat aic:sm:mask-none`
        )}
        {...rest}>
        {children}
      </pre>
      <div className="aic:absolute aic:top-1.5 aic:right-1.5 aic:z-10 aic:cursor-pointer aic:sm:top-3 aic:sm:right-3">
        <CopyButton getCodeAction={getCode} />
      </div>
    </div>
  );
}
