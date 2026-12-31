"use client";

import { useChess } from "@/context/chess-context";
import { useChessBoard } from "@/hooks/use-chess-store-selector";
import { cn } from "@/lib/utils";
import { chessPositionAt, chessSquares } from "@/ui/chess/position";
import {
  BlackBishop,
  BlackKing,
  BlackKnight,
  BlackPawn,
  BlackQueen,
  BlackRook,
  WhiteBishop,
  WhiteKing,
  WhiteKnight,
  WhitePawn,
  WhiteQueen,
  WhiteRook
} from "@d0paminedriven/icons";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

const CHESS_PIECES = {
  P: WhitePawn,
  R: WhiteRook,
  N: WhiteKnight,
  B: WhiteBishop,
  Q: WhiteQueen,
  K: WhiteKing,
  p: BlackPawn,
  r: BlackRook,
  n: BlackKnight,
  b: BlackBishop,
  q: BlackQueen,
  k: BlackKing
} as const;

function isChessPieceLetter(letter: string) {
  return (
    letter === "P" ||
    letter === "R" ||
    letter === "N" ||
    letter === "B" ||
    letter === "Q" ||
    letter === "K" ||
    letter === "p" ||
    letter === "r" ||
    letter === "n" ||
    letter === "b" ||
    letter === "q" ||
    letter === "k"
  );
}

function ChessPiece({ letter }: { letter: string }) {
  if (!isChessPieceLetter(letter)) return null;
  const Icon = CHESS_PIECES[letter];
  return <Icon aria-hidden className="size-[86%]" />;
}

const chessSquaresFlipped = [...chessSquares].reverse();

interface ChessBoardProps {
  /** the board as it stood after this many moves; unset is the live position */
  review?: number;
  /** Black at the bottom */
  flipped?: boolean;
}

/** View-only: a model's move arrives from the server. */
export function ChessBoard({ review, flipped = false }: ChessBoardProps) {
  const { store } = useChess();
  const snapshot = useChessBoard(store);
  const reduced = useReducedMotion();
  if (typeof snapshot === "undefined") return null;

  const reviewing = typeof review !== "undefined";
  const ply = review ?? snapshot.moves.length;
  const { letters, ids, highlights } = chessPositionAt(snapshot, ply);
  const { check, turn } = snapshot.live;
  const checkedKing =
    reviewing || !check ? undefined : turn === "white" ? "K" : "k";
  const order = flipped ? chessSquaresFlipped : chessSquares;

  return (
    <figure
      aria-label={
        reviewing
          ? `Chess960 board after move ${ply}`
          : `Chess960 board, ${turn === "white" ? "White" : "Black"} to move`
      }
      className="@container relative isolate aspect-square w-full overflow-hidden rounded-md select-none">
      <div className="grid size-full grid-cols-8 grid-rows-8">
        {order.map((square, index) => {
          const light = (Math.floor(index / 8) + index) % 2 === 0;
          return (
            <div
              key={square}
              data-square={square}
              className={cn(
                "relative",
                light
                  ? "bg-chess-light text-chess-dark"
                  : "bg-chess-dark text-chess-light"
              )}>
              {highlights.includes(square) && (
                <span className="bg-chess-last-move/55 absolute inset-0" />
              )}
              {typeof checkedKing !== "undefined" &&
                letters.get(square) === checkedKing && (
                  <span className="bg-chess-check/85 absolute inset-0" />
                )}
              {index % 8 === 0 && (
                <span
                  aria-hidden
                  className="absolute top-[4%] left-[4%] text-[clamp(7px,3cqi,14px)] leading-none font-semibold">
                  {square[1]}
                </span>
              )}
              {index >= 56 && (
                <span
                  aria-hidden
                  className="absolute right-[5%] bottom-[2%] text-[clamp(7px,3cqi,14px)] leading-none font-semibold">
                  {square[0]}
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <AnimatePresence initial={false}>
          {order.map((square, index) => {
            const letter = letters.get(square);
            if (typeof letter === "undefined") return null;
            return (
              <motion.div
                key={ids.get(square) ?? square}
                data-on={square}
                initial={false}
                className="absolute top-0 left-0 grid size-[12.5%] place-items-center"
                animate={{
                  x: `${(index % 8) * 100}%`,
                  y: `${Math.floor(index / 8) * 100}%`,
                  opacity: 1,
                  scale: 1
                }}
                exit={{
                  opacity: 0,
                  scale: 0.4,
                  transition: { duration: reduced === true ? 0 : 0.15 }
                }}
                transition={{
                  type: "tween",
                  duration: reduced === true ? 0 : 0.23,
                  ease: "easeOut"
                }}>
                <ChessPiece letter={letter} />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </figure>
  );
}
