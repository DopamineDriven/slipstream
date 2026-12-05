"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import * as TabsPrimitive from "@radix-ui/react-tabs";

type TabsProps<T extends "Root" | "List" | "Content" | "Trigger"> = {
  [P in T]: ComponentPropsWithRef<(typeof TabsPrimitive)[P]>;
}[T];

function Tabs({ className, children, ...props }: TabsProps<"Root">) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      className={cn("aic:flex aic:flex-col aic:gap-2", className)}
      {...props}>
      {children}
    </TabsPrimitive.Root>
  );
}

function TabsList({ className, ...props }: TabsProps<"List">) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      className={cn(
        "aic:bg-muted aic:text-muted-foreground aic:inline-flex aic:h-9 aic:w-fit aic:items-center aic:justify-center aic:rounded-lg aic:p-0.5 aic:sm:p-0.75",
        className
      )}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: TabsProps<"Trigger">) {
  return (
    <TabsPrimitive.Trigger
      data-slot="tabs-trigger"
      className={cn(
        "aic:data-[state=active]:bg-background aic:dark:data-[state=active]:text-foreground aic:focus-visible:border-ring aic:focus-visible:ring-ring/50 aic:focus-visible:outline-ring aic:dark:data-[state=active]:border-input aic:dark:data-[state=active]:bg-input/30 aic:text-foreground aic:dark:text-muted-foreground aic:inline-flex aic:h-[calc(100%-1px)] aic:flex-1 aic:items-center aic:justify-center aic:gap-1.5 aic:rounded-md aic:border aic:border-transparent aic:px-2 aic:py-1 aic:text-sm aic:font-medium aic:whitespace-nowrap aic:transition-[color,box-shadow] aic:focus-visible:ring-[3px] aic:focus-visible:outline-1 aic:disabled:pointer-events-none aic:disabled:opacity-50 aic:data-[state=active]:shadow-sm aic:[&_svg]:pointer-events-none aic:[&_svg]:shrink-0 aic:[&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: TabsProps<"Content">) {
  return (
    <TabsPrimitive.Content
      data-slot="tabs-content"
      className={cn("aic:flex-1 aic:outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent, type TabsProps };
