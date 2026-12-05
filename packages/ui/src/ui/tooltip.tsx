"use client"

import * as React from "react"
import * as TooltipPrimitive from "@radix-ui/react-tooltip"

import { cn } from "@/lib/utils"

function TooltipProvider({
  delayDuration = 0,
  ...props
}: React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Provider>) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      {...props}
    />
  )
}

function Tooltip({
  ...props
}: React.ComponentPropsWithoutRef<typeof TooltipPrimitive.Root>) {
  return (
    <TooltipProvider>
      <TooltipPrimitive.Root data-slot="tooltip" {...props} />
    </TooltipProvider>
  )
}

function TooltipTrigger({
  ...props
}: React.ComponentPropsWithRef<typeof TooltipPrimitive.Trigger>) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

function TooltipContent({
  className,
  sideOffset = 0,
  children,
  ...props
}: React.ComponentPropsWithRef<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          "aic:bg-primary aic:text-primary-foreground aic:animate-in aic:fade-in-0 aic:zoom-in-95 aic:data-[state=closed]:animate-out aic:data-[state=closed]:fade-out-0 aic:data-[state=closed]:zoom-out-95 aic:data-[side=bottom]:slide-in-from-top-2 aic:data-[side=left]:slide-in-from-right-2 aic:data-[side=right]:slide-in-from-left-2 aic:data-[side=top]:slide-in-from-bottom-2 aic:z-50 aic:w-fit aic:origin-(--radix-tooltip-content-transform-origin) aic:rounded-md aic:px-3 aic:py-1.5 aic:text-xs aic:text-balance",
          className
        )}
        {...props}
      >
        {children}
        <TooltipPrimitive.Arrow className="aic:bg-primary aic:fill-primary aic:z-50 aic:size-2.5 aic:translate-y-[calc(-50%-2px)] aic:rotate-45 aic:rounded-xs" />
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
