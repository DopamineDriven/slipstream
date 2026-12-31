"use client";

import type { ChessMatchRow } from "@/state/chess/store-types";
import { useEffect, useState } from "react";
import { useChess } from "@/context/chess-context";
import { useCookiesCtx } from "@/context/cookie-context";
import {
  useChessBoard,
  useChessClocks,
  useChessEvaluations,
  useChessPause,
  useChessTurns
} from "@/hooks/use-chess-store-selector";
import { getModelDisplayName, providerMetadata } from "@/lib/models";
import { cn } from "@/lib/utils";
import { EvalBar } from "@/ui/chess/advantage-bar";
import { ChessBoard } from "@/ui/chess/board";
import { chessIconButton } from "@/ui/chess/class-names";
import { Pause, Play } from "@d0paminedriven/icons";
import { getAllProviders } from "@slipstream/types";
import { AnimateNumber } from "motion-plus/react";

type ChessRowColor = NonNullable<ChessMatchRow["winner"]>;

const CHESS_SIDE_LABEL = {
  WHITE: "White",
  BLACK: "Black"
} as const satisfies Record<ChessRowColor, string>;

const CHESS_ENDING_LABEL = {
  CHECKMATE: "Checkmate",
  STALEMATE: "Stalemate",
  INSUFFICIENT_MATERIAL: "Insufficient material",
  FIVEFOLD_REPETITION: "Fivefold repetition",
  SEVENTY_FIVE_MOVES: "Seventy-five moves",
  RESIGNATION: "Resignation",
  TIMEOUT: "On time"
} as const satisfies Record<NonNullable<ChessMatchRow["ending"]>, string>;

/** a match the owner can still pause, resume or stop */
export function isChessMatchOngoing(match: ChessMatchRow) {
  return match.status === "IN_PROGRESS" || match.status === "PAUSED";
}

/**
 * A player's clock: the time their landed moves took, plus the move they are on. It starts ticking the moment the
 * move is theirs, the way the thinking timer in chat does, and settles to the server's own figure when the move lands.
 */
function ChessClock({
  match,
  color
}: {
  match: ChessMatchRow;
  color: ChessRowColor;
}) {
  const { store } = useChess();
  const snapshot = useChessBoard(store);
  const turns = useChessTurns(store);
  const clocks = useChessClocks(store);
  const { get } = useCookiesCtx();
  const locale = get("locale") ?? "en-US";
  const [liveMs, setLiveMs] = useState(0);

  const active =
    match.status === "IN_PROGRESS" &&
    snapshot?.status.type === "ongoing" &&
    snapshot.live.turn === (color === "WHITE" ? "white" : "black");

  const settledMs = turns.reduce(
    (total, turn) =>
      turn.color === color && turn.settledAt !== null
        ? total + (turn.activeMs ?? turn.elapsedMs ?? 0)
        : total,
    0
  );
  // a move already under way when the page loaded: its row says when it began
  const underWay = turns.find(
    turn => turn.color === color && turn.settledAt === null
  );
  // on a clock the server says when the turn in flight was claimed; a retried turn's row began earlier
  const beganAt =
    typeof clocks !== "undefined"
      ? clocks.claimedAt
      : typeof underWay === "undefined"
        ? undefined
        : new Date(underWay.startedAt).getTime();
  // the server's figure for this side, untouched while the other side moves
  const clockMs =
    typeof clocks === "undefined"
      ? undefined
      : color === "WHITE"
        ? clocks.white
        : clocks.black;

  useEffect(() => {
    if (!active) return;
    const origin =
      performance.now() -
      (typeof beganAt === "undefined" ? 0 : Math.max(0, Date.now() - beganAt));
    let frame = 0;
    let shownAt = 0;
    const tick = (time: number) => {
      // about ten times a second, the rate the thinking timer updates at
      if (time - shownAt >= 100) {
        shownAt = time;
        setLiveMs(Math.max(0, time - origin));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      setLiveMs(0);
    };
    // `clocks` is replaced whenever the server says them again: the live part starts over from that figure
  }, [active, beganAt, clocks]);

  // the live part counts only while the move is theirs, so a landed move is never counted twice.
  // On a clock it runs down from the server's figure and stops at zero; with none it counts up
  const tenths = Math.floor(
    (typeof clockMs === "undefined"
      ? settledMs + (active ? liveMs : 0)
      : Math.max(0, clockMs - (active ? liveMs : 0))) / 100
  );
  const transition = {
    type: "spring",
    bounce: 0.1,
    duration: 0.3,
    visualDuration: active ? 0.2 : 0.4
  } as const;

  return (
    <span
      role="timer"
      aria-label={`${CHESS_SIDE_LABEL[color]} clock`}
      className={cn(
        "flex items-center rounded-md px-2 py-0.5 font-mono font-medium tabular-nums",
        active
          ? "bg-brand-primary/15 text-brand-primary"
          : "text-muted-foreground"
      )}>
      <AnimateNumber locales={locale} transition={transition}>
        {Math.floor(tenths / 600)}
      </AnimateNumber>
      <span>:</span>
      <AnimateNumber
        locales={locale}
        format={{
          minimumIntegerDigits: 2,
          minimumFractionDigits: 1,
          maximumFractionDigits: 1
        }}
        transition={transition}>
        {(tenths % 600) / 10}
      </AnimateNumber>
    </span>
  );
}

function ChessPlayer({
  match,
  color,
  large
}: {
  match: ChessMatchRow;
  color: ChessRowColor;
  large: boolean;
}) {
  const player = match.players?.find(seat => seat.color === color);
  const provider = getAllProviders().find(
    name => name === player?.provider?.toLowerCase()
  );

  const Icon =
    typeof provider === "undefined"
      ? undefined
      : providerMetadata[provider].icon;

  return (
    <div
      className={cn(
        "flex items-center justify-between px-0.5 font-medium",
        large ? "h-12 text-sm sm:h-14 sm:text-base" : "h-10.5 text-[13px]"
      )}>
      <span className="flex min-w-0 items-center gap-2">
        {typeof Icon !== "undefined" && (
          <Icon className={cn("shrink-0", large ? "size-5.5" : "size-4.5")} />
        )}
        <span className="truncate">
          <span className="sr-only">{CHESS_SIDE_LABEL[color]}: </span>
          {typeof provider === "undefined" || typeof player === "undefined"
            ? CHESS_SIDE_LABEL[color]
            : getModelDisplayName(provider, player.model)}
        </span>
      </span>
      <ChessClock match={match} color={color} />
    </div>
  );
}

/**
 * The advantage bar, on the board's left edge and exactly as tall as the board. It shows the server's evaluation of
 * the position on the board as White's expected score, and moves each time a new evaluation arrives.
 */
function ChessAdvantageBar({
  review,
  flipped,
  className
}: {
  review: number | undefined;
  flipped: boolean;
  className: string;
}) {
  const { store } = useChess();
  const evaluations = useChessEvaluations(store);
  const snapshot = useChessBoard(store);

  const ply = review ?? snapshot?.moves.length ?? 0;
  // the evaluation of this position, or until it arrives the one before it, so the bar never drops to even between
  const row = evaluations.findLast(analysis => analysis.ply <= ply);
  const ended =
    typeof review === "undefined" && typeof snapshot !== "undefined"
      ? snapshot.status
      : undefined;

  // White's expected score in parts per thousand, from the engine's own win, draw and loss odds: a win counts
  // whole and a draw half. 1000 is a certain White win, 500 is even, 0 is a certain Black win.
  const score =
    ended?.type === "checkmate"
      ? ended.winner === "white"
        ? 1000
        : 0
      : ended?.type === "draw" || typeof row === "undefined"
        ? 500
        : row.wdlWin !== null && row.wdlDraw !== null
          ? row.wdlWin + row.wdlDraw / 2
          : row.scoreMate !== null && row.scoreMate !== 0
            ? row.scoreMate > 0
              ? 1000
              : 0
            : row.scoreCp === null
              ? 500
              : // a row stored without odds: its centipawn score on a logistic curve
                1000 / (1 + Math.exp(-0.00368208 * row.scoreCp));

  return (
    <EvalBar
      className={className}
      playerColor={flipped ? "BLACK" : "WHITE"}
      evalScore={score}
      evaluation={row}
    />
  );
}

/** The board between its two players. `large` is the expanded view; the window passes neither review nor flip. */
export function ChessMatchBoard({
  match,
  large = false,
  review,
  flipped = false
}: {
  match: ChessMatchRow;
  large?: boolean;
  review?: number;
  flipped?: boolean;
}) {
  return (
    <div className="w-full">
      <ChessPlayer
        match={match}
        color={flipped ? "WHITE" : "BLACK"}
        large={large}
      />
      {/* a row as tall as the board, so the bar stretches to exactly the board's height */}
      <div className="flex items-stretch gap-1">
        <ChessAdvantageBar
          review={review}
          flipped={flipped}
          className={cn(
            "shrink-0 overflow-hidden rounded-sm",
            large ? "chess-compact:w-3 w-10" : "w-2"
          )}
        />
        <div className="min-w-0 flex-1">
          <ChessBoard review={review} flipped={flipped} />
        </div>
      </div>
      <ChessPlayer
        match={match}
        color={flipped ? "BLACK" : "WHITE"}
        large={large}
      />
    </div>
  );
}

/** Pause, or Resume. While a pause is on its way the button withdraws it, which is what Resume does on the server. */
export function ChessPauseButton({ match }: { match: ChessMatchRow }) {
  const { store, pause, resume } = useChess();
  const { pending } = useChessPause(store);
  if (!isChessMatchOngoing(match)) return null;

  const halted = match.status === "PAUSED" || pending;
  const label =
    match.status === "PAUSED"
      ? "Resume match"
      : pending
        ? "Keep playing"
        : "Pause match";
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => (halted ? resume(match.id) : pause(match.id))}
      className={chessIconButton}>
      {halted ? <Play aria-hidden /> : <Pause aria-hidden />}
    </button>
  );
}

/** Whose move it is, or how the match stands. */
export function ChessTurn({ match }: { match: ChessMatchRow }) {
  const { store } = useChess();
  const snapshot = useChessBoard(store);
  const { pending } = useChessPause(store);

  const label =
    match.status === "FINISHED"
      ? match.winner === null
        ? `Draw${match.ending === null ? "" : ` · ${CHESS_ENDING_LABEL[match.ending]}`}`
        : `${CHESS_SIDE_LABEL[match.winner]} wins${match.ending === null ? "" : ` · ${CHESS_ENDING_LABEL[match.ending]}`}`
      : match.status === "STOPPED"
        ? "Stopped"
        : match.status === "PAUSED"
          ? match.pausedReason === "ERROR"
            ? "Interrupted"
            : "Paused"
          : pending
            ? "Pausing after this move"
            : typeof snapshot === "undefined"
              ? "Starting"
              : `${snapshot.live.turn === "white" ? "White" : "Black"} to move${snapshot.live.check ? " · Check" : ""}`;

  const ongoing = isChessMatchOngoing(match);
  return (
    <span
      className={cn(
        "flex min-w-0 items-center gap-2",
        ongoing ? "text-muted-foreground" : "text-chess-last-move font-medium"
      )}>
      <span
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          match.status === "IN_PROGRESS"
            ? "bg-brand-primary"
            : match.status === "PAUSED"
              ? "bg-muted-foreground"
              : "bg-chess-last-move"
        )}
      />
      <span className="truncate">{label}</span>
    </span>
  );
}

/** The last move played, numbered as a scoresheet numbers it. */
export function ChessLatest() {
  const { store } = useChess();
  const snapshot = useChessBoard(store);
  const san = snapshot?.moves.at(-1)?.san;
  if (typeof snapshot === "undefined" || typeof san === "undefined")
    return null;
  const count = snapshot.moves.length;
  return (
    <span
      aria-label={`Latest move ${san}`}
      className="text-muted-foreground shrink-0 font-mono tabular-nums">
      {Math.ceil(count / 2)}
      {count % 2 === 1 ? ". " : "... "}
      {san}
    </span>
  );
}
