"use client";

import { useCookiesCtx } from "@/context/cookie-context";
import { cn } from "@/lib/utils";
import { CustomCursor } from "@/ui/atoms/cursor/index";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type { ChessPositionAnalysisSingleton } from "@slipstream/types";

/**
 * Translate the white fill from White's expected score in parts per thousand, the range the engine's own odds come
 * in: 1000 is a certain White win and fills the bar, 500 is even, 0 is a certain Black win and empties it.
 */
export function scoreToPercent(score: number) {
  return 100 - Math.max(0, Math.min(1000, score)) / 10;
}

/**
 * The engine's advantage with its sign, for the tooltip: "+1.36", "-0.52", "0.00", and "+M3" or "-M3" for a forced
 * mate ("M0" is mate on the board). Positive favours White.
 */
export function advantageLabel(
  evaluation?: ChessPositionAnalysisSingleton<true>
) {
  if (typeof evaluation === "undefined") return "0.00";
  const { scoreCp, scoreMate, wdlWin, wdlLoss } = evaluation;
  if (scoreMate !== null && scoreMate !== 0)
    return `${scoreMate > 0 ? "+" : "-"}M${Math.abs(scoreMate)}`;
  // mate in nought carries no sign of its own: the odds say whose it is
  if (scoreMate === 0)
    return `${wdlWin === 1000 ? "+" : wdlLoss === 1000 ? "-" : ""}M0`;
  if (scoreCp === null) return "0.00";
  const advantage = Math.round(scoreCp) / 100;
  return `${advantage > 0 ? "+" : ""}${advantage.toFixed(2)}`;
}

export function EvalBar({
  playerColor,
  evalScore,
  evaluation,
  className
}: {
  playerColor: $Enums.ChessColor;
  evalScore: number;
  evaluation?: ChessPositionAnalysisSingleton<true>;
  /** the box the bar fills: its width and height come from where it is placed */
  className?: string;
}) {
  const toPercent = scoreToPercent(evalScore);
  const { get } = useCookiesCtx();
  const isMobile = get("viewport") === "mobile";
  return (
    <CustomCursor
      consumerClassName={className}
      tooltipContent={<p>{advantageLabel(evaluation)}</p>}>
      <div
        className={cn(
          "size-full",
          !isMobile && playerColor === "BLACK"
            ? "rotate-180"
            : isMobile && playerColor === "WHITE"
              ? "rotate-180"
              : ""
        )}>
        <div className={cn("relative size-full overflow-hidden bg-black")}>
          <div
            className={cn(
              "motion-ease-in-out-quad absolute bottom-0 left-0 size-full overflow-hidden bg-white transition-transform duration-500"
            )}
            style={{
              transform: isMobile
                ? `translate3d(${toPercent}%,0,0)`
                : `translate3d(0,${toPercent}%,0)`
            }}
          />
        </div>
      </div>
    </CustomCursor>
  );
}
