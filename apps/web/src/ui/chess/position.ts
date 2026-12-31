import type { ChessBoardSnapshot } from "@/state/chess/store-types";

type ChessSnapshot = NonNullable<ChessBoardSnapshot>;

/** a8 first, h1 last: the order the board is drawn in with White at the bottom */
// oxlint-disable
export const chessSquares = [..."87654321"].flatMap(rank =>
  [..."abcdefgh"].map(file => file + rank)
);

/**
 * The board after `ply` moves: the piece letter on each square, an identity for each piece that follows it
 * from square to square (so a move animates as one piece travelling), and the squares of the last move.
 */
export function chessPositionAt(snapshot: ChessSnapshot, ply: number) {
  const last = snapshot.moves[ply - 1];
  const fen =
    ply === snapshot.moves.length
      ? snapshot.live.fen
      : (last?.fen ?? snapshot.startFen);

  const letters = new Map<string, string>();
  let index = 0;
  for (const letter of fen.split(" ")[0] ?? "") {
    if (letter === "/") continue;
    if (/\d/.test(letter)) {
      index += Number(letter);
      continue;
    }
    const square = chessSquares[index++];
    if (typeof square !== "undefined") letters.set(square, letter);
  }

  // both origins are read before either destination is written: in Chess960 a castle can swap them
  const ids = new Map<string, string>();
  for (const { from, to, kind } of snapshot.moves.slice(0, ply)) {
    const id = ids.get(from) ?? from;
    ids.delete(from);
    if (kind.type === "castle") {
      const rook = ids.get(kind.rookFrom) ?? kind.rookFrom;
      ids.delete(kind.rookFrom);
      ids.set(kind.kingTo, id);
      ids.set(kind.rookTo, rook);
    } else {
      if (kind.type === "enPassant") ids.delete(kind.pawn);
      ids.set(to, id);
    }
  }

  const highlights =
    typeof last === "undefined"
      ? Array.of<string>()
      : last.kind.type === "castle"
        ? [last.from, last.kind.kingTo, last.kind.rookFrom, last.kind.rookTo]
        : [last.from, last.to];

  return { letters, ids, highlights };
}
