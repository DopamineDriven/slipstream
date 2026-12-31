"use client";

import type { MotionStyle } from "motion/react";
import type { ComponentPropsWithRef, ReactNode } from "react";
import { useCallback, useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { Cursor } from "motion-plus/react";
import { AnimatePresence, motion } from "motion/react";

export interface CustomCursorEntity extends ComponentPropsWithRef<
  typeof Cursor
> {
  tooltipContent: ReactNode;
  tooltipClassName?: string;
  consumerClassName?: string;
}

/**
 * have to use style over className for the Cursor component
 * The React DOM style prop, enhanced with support for MotionValues and separate transform values.
 * */
export function CustomCursor({
  children,
  tooltipContent,
  style,
  tooltipClassName,
  className,
  consumerClassName,
  ...cursorProps
}: CustomCursorEntity) {
  const [isHovering, setIsHovering] = useState(false);

  const handleHoverStart = useCallback(() => setIsHovering(true), []);
  const handleHoverEnd = useCallback(() => setIsHovering(false), []);
  const defaultCursorStyle = useMemo(
    () =>
      ({
        backgroundColor: "#1f2937",
        borderRadius: 10,
        borderWidth: "2px",
        borderColor: "#f5f5f5",
        borderCollapse: "collapse",
        ...style
      }) satisfies MotionStyle,
    [style]
  );
  return (
    <>
      <AnimatePresence>
        {isHovering && (
          <Cursor
            {...cursorProps}
            className={cn(className)}
            follow
            style={defaultCursorStyle}
            offset={{ x: -20, y: 20 }}
            variants={{ exit: { opacity: 0 } }}>
            <div
              className={cn(
                "font-basis m-0 p-3.75 text-lg font-medium tracking-tight text-[#f5f5f5]",
                tooltipClassName
              )}>
              {tooltipContent}
            </div>
          </Cursor>
        )}
      </AnimatePresence>
      <motion.div
        className={cn(consumerClassName)}
        onHoverEnd={handleHoverEnd}
        onHoverStart={handleHoverStart}>
        {children}
      </motion.div>
    </>
  );
}
