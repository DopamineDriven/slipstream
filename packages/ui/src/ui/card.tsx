"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";

function Card({ className, ...props }: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="card"
      className={cn(
        "aic:bg-card aic:text-card-foreground aic:flex aic:flex-col aic:gap-6 aic:rounded-xl aic:border aic:py-3 aic:shadow-sm",
        className
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "aic:@container/card-header aic:grid aic:auto-rows-min aic:grid-rows-[auto_auto] aic:items-start aic:gap-1.5 aic:px-6 aic:has-data-[slot=card-action]:grid-cols-[1fr_auto] aic:[.border-b,[class~='aic:border-b']]:pb-6",
        className
      )}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="card-title"
      className={cn("aic:leading-none aic:font-semibold", className)}
      {...props}
    />
  );
}

function CardDescription({
  className,
  ...props
}: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="card-description"
      className={cn("aic:text-muted-foreground aic:text-sm", className)}
      {...props}
    />
  );
}

function CardAction({ className, ...props }: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "aic:col-start-2 aic:row-span-2 aic:row-start-1 aic:self-start aic:justify-self-end",
        className
      )}
      {...props}
    />
  );
}

function CardContent({ className, ...props }: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="card-content"
      className={cn("aic:px-6", className)}
      {...props}
    />
  );
}

function CardFooter({ className, ...props }: ComponentPropsWithRef<"div">) {
  return (
    <div
      data-slot="card-footer"
      className={cn("aic:flex aic:items-center aic:px-6 aic:[.border-t,[class~='aic:border-t']]:pt-6", className)}
      {...props}
    />
  );
}

export {
  Card,
  CardAction,
  CardHeader,
  CardFooter,
  CardTitle,
  CardDescription,
  CardContent
};
