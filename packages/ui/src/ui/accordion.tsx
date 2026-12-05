"use client";

import type { ComponentPropsWithRef } from "react";
import { ChevronDown } from "@/icons/chevron-down";
import { cn } from "@/lib/utils";
import * as AccordionPrimitive from "@radix-ui/react-accordion";

type AccordionProps<T extends "Root" | "Trigger" | "Content" | "Item"> = {
  [P in T]: ComponentPropsWithRef<(typeof AccordionPrimitive)[P]>;
}[T];

function Accordion({ ...props }: AccordionProps<"Root">) {
  return <AccordionPrimitive.Root data-slot="accordion" {...props} />;
}

function AccordionItem({ className, ...props }: AccordionProps<"Item">) {
  return (
    <AccordionPrimitive.Item
      data-slot="accordion-item"
      className={cn("aic:border-b aic:first:border-b-0", className)}
      {...props}
    />
  );
}

function AccordionTrigger({
  className,
  children,
  ...props
}: AccordionProps<"Trigger">) {
  return (
    <AccordionPrimitive.Header className="aic:flex">
      <AccordionPrimitive.Trigger
        data-slot="accordion-trigger"
        className={cn(
          "aic:text-foreground aic:flex aic:flex-1 aic:items-start aic:justify-between aic:py-4 aic:text-sm aic:font-medium aic:transition-all aic:hover:underline aic:disabled:pointer-events-none aic:disabled:opacity-50 aic:[&[data-state=open]>svg]:rotate-180",
          className
        )}
        {...props}>
        {children}
        <ChevronDown className="aic:text-muted-foreground aic:pointer-events-none aic:size-4 aic:shrink-0 aic:translate-y-0.5 aic:transition-transform aic:duration-200" />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

function AccordionContent({
  className,
  children,
  ...props
}: AccordionProps<"Content">) {
  return (
    <AccordionPrimitive.Content
      data-slot="accordion-content"
      className="aic:data-[state=closed]:animate-accordion-up aic:data-[state=open]:animate-accordion-down aic:overflow-hidden aic:text-sm"
      {...props}>
      <div className={cn("aic:pt-0 aic:pb-4", className)}>{children}</div>
    </AccordionPrimitive.Content>
  );
}

export {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
  type AccordionProps
};
