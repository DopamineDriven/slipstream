"use client";

import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils";
import * as AvatarPrimitive from "@radix-ui/react-avatar";

type AvatarProps<T extends "Root" | "Image" | "Fallback"> =
  ComponentPropsWithRef<(typeof AvatarPrimitive)[T]>;

function Avatar({ className, ...props }: AvatarProps<"Root">) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      className={cn(
        "aic:relative aic:flex aic:size-8 aic:shrink-0 aic:overflow-hidden aic:rounded-full",
        className
      )}
      {...props}
    />
  );
}

function AvatarImage({ className, src, ...props }: AvatarProps<"Image">) {
  return (
    <AvatarPrimitive.Image
      src={src}
      data-slot="avatar-image"
      className={cn("aic:aspect-square aic:size-full", className)}
      {...props}
    />
  );
}

function AvatarFallback({ className, ...props }: AvatarProps<"Fallback">) {
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(
        "aic:bg-muted aic:flex aic:size-full aic:items-center aic:justify-center aic:rounded-full",
        className
      )}
      {...props}
    />
  );
}

export { Avatar, AvatarImage, AvatarFallback, type AvatarProps };
