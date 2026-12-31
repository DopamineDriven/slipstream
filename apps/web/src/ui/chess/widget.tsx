"use client";

import type { ChessMatchRow } from "@/state/chess/store-types";
import type { RefObject } from "react";
import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useChess } from "@/context/chess-context";
import { useChessMatch } from "@/hooks/use-chess-store-selector";
import { cn } from "@/lib/utils";
import { chessIconButton } from "@/ui/chess/class-names";
import {
  CHESS_CORNER_LABEL,
  CHESS_CORNERS,
  ChessDropTargets,
  useChessPlacement
} from "@/ui/chess/placement";
import {
  ChessLatest,
  ChessMatchBoard,
  ChessPauseButton,
  ChessTurn,
  isChessMatchOngoing
} from "@/ui/chess/players";
import { ChessReasoningLine } from "@/ui/chess/reasoning";
import {
  Check,
  ChevronDown,
  Cross2,
  Expand,
  GripVertical,
  Minus,
  PanelRightClose
} from "@d0paminedriven/icons";
import { DragDropProvider, useDraggable } from "@dnd-kit/react";
import {
  BaseDropdown,
  BaseDropdownContent,
  BaseDropdownItem,
  BaseDropdownTrigger
} from "@slipstream/ui";
import { motion, useReducedMotion } from "motion/react";

/** The window's title, and the menu that places the window without dragging it. */
function ChessPositions({ match }: { match: ChessMatchRow }) {
  const { place, preference, docked, canDock, dock } = useChessPlacement();
  return (
    <div className="min-w-0 flex-1">
      <BaseDropdown>
        <BaseDropdownTrigger
          title="Window placement"
          className="hover:text-brand-primary rounded-md text-left text-[13px] font-semibold tracking-tight whitespace-nowrap">
          Chess960{" "}
          <span className="text-muted-foreground">
            · <span className="font-mono font-normal">#{match.startId}</span>
          </span>
        </BaseDropdownTrigger>
        <BaseDropdownContent className="w-44">
          {CHESS_CORNERS.map(corner => (
            <BaseDropdownItem
              key={corner}
              onClick={() => place(corner)}
              className="justify-between">
              {CHESS_CORNER_LABEL[corner]}
              {!docked && preference.floating === corner && (
                <Check aria-hidden className="text-brand-primary" />
              )}
            </BaseDropdownItem>
          ))}
          {canDock && (
            <BaseDropdownItem onClick={() => dock(!docked)}>
              {docked ? "Undock" : "Dock right"}
            </BaseDropdownItem>
          )}
        </BaseDropdownContent>
      </BaseDropdown>
    </div>
  );
}

function ChessWidget({
  match,
  expandRef
}: {
  match: ChessMatchRow;
  expandRef: RefObject<HTMLAnchorElement | null>;
}) {
  const { store } = useChess();
  const {
    docked,
    dock,
    canDock,
    minimized,
    minimize,
    canRestore,
    width,
    dragging
  } = useChessPlacement();
  const { ref, handleRef } = useDraggable({
    id: "chess-widget",
    disabled: docked
  });

  const expand = (
    <Link
      ref={expandRef}
      aria-label="Expand match"
      title="Expand match"
      scroll={false}
      href={`/chess/${match.id}`}
      className={chessIconButton}>
      <Expand aria-hidden />
    </Link>
  );
  const grip = !docked && (
    <button
      type="button"
      ref={handleRef}
      aria-label="Drag chess window"
      title="Drag window"
      className={cn(
        chessIconButton,
        "h-9 w-7 cursor-grab touch-none active:cursor-grabbing"
      )}>
      <GripVertical aria-hidden />
    </button>
  );
  // an ended match stays on screen until its owner closes it
  const close = !isChessMatchOngoing(match) && (
    <button
      type="button"
      aria-label="Close match"
      title="Close match"
      onClick={() => store.clear()}
      className={chessIconButton}>
      <Cross2 aria-hidden />
    </button>
  );

  return (
    <div
      ref={ref}
      data-widget={docked ? "docked" : minimized ? "minimized" : "floating"}>
      <motion.section
        aria-label={`Chess960 · #${match.startId}`}
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.16 }}
        className={cn(
          "bg-card text-card-foreground rounded-2xl border",
          dragging ? "border-brand-primary" : "border-border",
          !docked && "shadow-2xl"
        )}>
        {minimized ? (
          <div className="flex h-12.5 items-center px-1 text-xs">
            {grip}
            <div className="flex min-w-0 flex-1 items-center justify-between gap-2 pr-1">
              <div className="flex min-w-0 flex-col gap-0.5">
                <ChessPositions match={match} />
                <ChessTurn match={match} />
              </div>
              <ChessLatest />
            </div>
            {canRestore && (
              <button
                type="button"
                aria-label="Restore board"
                title="Restore board"
                onClick={() => minimize(false)}
                className={chessIconButton}>
                <ChevronDown aria-hidden />
              </button>
            )}
            {expand}
            {close}
          </div>
        ) : (
          <>
            <div
              className={cn(
                "border-border flex h-10.5 items-center border-b pr-1.5 pl-1",
                docked && "pl-3.5",
                width < 280 && "a:w-6 button:w-6"
              )}>
              {grip}
              <ChessPositions match={match} />
              <ChessPauseButton match={match} />
              {canDock && (
                <button
                  type="button"
                  aria-label={docked ? "Undock board" : "Dock board"}
                  title={docked ? "Undock board" : "Dock board"}
                  onClick={() => dock(!docked)}
                  className={chessIconButton}>
                  <PanelRightClose
                    aria-hidden
                    className={cn(docked && "rotate-180")}
                  />
                </button>
              )}
              <button
                type="button"
                aria-label="Minimize board"
                title="Minimize board"
                onClick={() => minimize(true)}
                className={chessIconButton}>
                <Minus aria-hidden />
              </button>
              {expand}
              {close}
            </div>
            <div className="px-2.5">
              <ChessMatchBoard match={match} />
            </div>
            <div className="border-border flex h-9.5 items-center justify-between gap-2 border-t px-3 text-xs">
              <ChessTurn match={match} />
              <ChessLatest />
            </div>
            <ChessReasoningLine />
          </>
        )}
      </motion.section>
    </div>
  );
}

/**
 * The match window, mounted once in the authed layout so it follows its owner from thread to thread. Docked, it is
 * drawn into the slot the chat shell registers; floating, it is fixed and draggable. It steps aside while the match
 * is open in the expanded view.
 */
export function ChessWidgetHost() {
  const { store } = useChess();
  const match = useChessMatch(store);
  const placement = useChessPlacement();
  const { point, width, slot, docked, dragging, small } = placement;
  const reduced = useReducedMotion();
  const expanded = usePathname().startsWith("/chess/");

  // closing the expanded view hands focus back to the control that opened it
  const expandRef = useRef<HTMLAnchorElement>(null);
  const returning = useRef(false);
  useLayoutEffect(() => {
    if (expanded) {
      returning.current = true;
      return;
    }
    if (!returning.current || expandRef.current === null) return;
    const control = expandRef.current;
    const frame = requestAnimationFrame(() => {
      if (!control.isConnected) return;
      control.focus({ preventScroll: true });
      returning.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [expanded, docked, slot]);

  if (typeof match === "undefined" || expanded || width <= 0) return null;

  const widget = <ChessWidget match={match} expandRef={expandRef} />;
  return (
    <DragDropProvider
      onDragStart={() => placement.setDragging(true)}
      onDragEnd={placement.drop}>
      {docked && slot !== null ? (
        createPortal(widget, slot)
      ) : (
        // the destination is committed before the drop animates: dnd-kit measures its placeholder on release
        <motion.div
          className="fixed z-30"
          style={{ width, left: point.x, top: point.y }}
          layout={dragging || reduced === true || small ? false : "position"}
          transition={{ duration: 0.16, ease: "easeOut" }}>
          {widget}
        </motion.div>
      )}
      {dragging && <ChessDropTargets />}
    </DragDropProvider>
  );
}
