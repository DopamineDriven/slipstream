"use client";

import type { ReactNode } from "react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useChatWebSocketContext } from "@/context/chat-ws-context";
import { useChess } from "@/context/chess-context";
import {
  useChessBoard,
  useChessMatch,
  useChessReady
} from "@/hooks/use-chess-store-selector";
import { cn } from "@/lib/utils";
import {
  chessAction,
  chessActionPrimary,
  chessIconButton
} from "@/ui/chess/class-names";
import {
  ChessMatchBoard,
  ChessPauseButton,
  ChessTurn,
  isChessMatchOngoing
} from "@/ui/chess/players";
import { ChessReasoning } from "@/ui/chess/reasoning";
import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Cross2,
  SkipBack,
  SkipForward,
  Stop
} from "@d0paminedriven/icons";
import { motion } from "motion/react";

/** the panel both the lightbox and the page draw: wide, or the whole screen when the screen is narrow or short */
const chessPanel =
  "border-border w-[min(1060px,96vw,calc(96dvh+226px))] max-h-[96dvh] max-w-none flex-col overflow-hidden rounded-2xl border chess-compact:h-dvh chess-compact:max-h-none chess-compact:w-screen chess-compact:rounded-none chess-compact:border-0";

/** The moves in two columns. Choosing one shows the board as it stood then; the live position is `undefined`. */
function ChessScoresheet({
  review,
  onReview
}: {
  review: number | undefined;
  onReview: (ply: number | undefined) => void;
}) {
  const { store } = useChess();
  const snapshot = useChessBoard(store);
  const scroll = useRef<HTMLDivElement>(null);
  const count = snapshot?.moves.length ?? 0;
  const ply = review ?? count;

  const jump = (to: number) => onReview(to >= count ? undefined : Math.max(0, to));

  useLayoutEffect(() => {
    const box = scroll.current;
    if (box === null) return;
    if (typeof review === "undefined") {
      box.scrollTop = box.scrollHeight;
      return;
    }
    const current = box.querySelector('button[aria-current="step"]');
    if (current === null) {
      box.scrollTop = 0;
      return;
    }
    const item = current.getBoundingClientRect();
    const bounds = box.getBoundingClientRect();
    if (item.bottom > bounds.bottom) box.scrollTop += item.bottom - bounds.bottom;
    if (item.top < bounds.top) box.scrollTop -= bounds.top - item.top;
  }, [ply, review]);

  return (
    <aside className="border-border bg-background/60 chess-compact:min-h-46 flex min-h-0 flex-1 flex-col rounded-xl border p-3">
      <div className="mb-2 flex items-center justify-between text-sm font-medium">
        <h3>Moves</h3>
        <button
          type="button"
          onClick={() => jump(0)}
          className={cn(
            "hover:bg-muted hover:text-foreground rounded-md px-2 py-1 text-xs",
            ply === 0 ? "text-brand-primary" : "text-muted-foreground"
          )}>
          Start
        </button>
      </div>
      <div className="border-border text-muted-foreground flex items-center border-b pb-2 text-xs">
        <span className="w-9">#</span>
        <span className="flex-1 pl-2">White</span>
        <span className="flex-1 pl-2">Black</span>
      </div>
      <div
        ref={scroll}
        className="min-h-14 flex-1 overflow-y-auto overscroll-contain py-1 font-mono text-sm tabular-nums">
        {count === 0 && (
          <p className="text-muted-foreground pt-3 font-sans">No moves yet</p>
        )}
        {Array.from({ length: Math.ceil(count / 2) }, (_, row) => (
          <div key={row} className="flex h-8 items-center">
            <span className="text-muted-foreground w-9 text-xs">
              {row + 1}.
            </span>
            {[row * 2, row * 2 + 1].map(index => {
              const move = snapshot?.moves[index];
              if (typeof move === "undefined")
                return <span key={index} className="flex-1 px-2" />;
              return (
                <button
                  key={index}
                  type="button"
                  aria-current={ply === index + 1 ? "step" : undefined}
                  onClick={() => jump(index + 1)}
                  className="hover:bg-muted flex-1 aria-[current=step]:bg-brand-primary/20 aria-[current=step]:text-brand-primary rounded-md px-2 py-1 text-left focus-visible:-outline-offset-2">
                  {move.san}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      {typeof review !== "undefined" && (
        <button
          type="button"
          onClick={() => onReview(undefined)}
          className={cn(chessActionPrimary, "my-1")}>
          Back to live · {count - review} newer
        </button>
      )}
      <div className="border-border flex justify-around border-t pt-2">
        <button
          type="button"
          aria-label="Starting position"
          title="Starting position"
          disabled={ply === 0}
          onClick={() => jump(0)}
          className={chessIconButton}>
          <SkipBack aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Previous move"
          title="Previous move"
          disabled={ply === 0}
          onClick={() => jump(ply - 1)}
          className={chessIconButton}>
          <ChevronLeft aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Next move"
          title="Next move"
          disabled={typeof review === "undefined"}
          onClick={() => jump(ply + 1)}
          className={chessIconButton}>
          <ChevronRight aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Live position"
          title="Live position"
          disabled={typeof review === "undefined"}
          onClick={() => jump(count)}
          className={chessIconButton}>
          <SkipForward aria-hidden />
        </button>
      </div>
    </aside>
  );
}

/** The match at full size: the board, who is to move, the controls, and the scoresheet. */
function ChessMatchContent({
  matchId,
  exit
}: {
  matchId: string;
  exit: ReactNode;
}) {
  const { store, cancel, rehydrate } = useChess();
  const { isConnected } = useChatWebSocketContext();
  const held = useChessMatch(store);
  const ready = useChessReady(store);
  const [review, setReview] = useState<number>();
  const [flipped, setFlipped] = useState(false);
  const [stopping, setStopping] = useState(false);

  const match = held?.id === matchId ? held : undefined;
  const heldId = held?.id;

  // opened by its URL while the store holds another match, or none: ask for this one, once
  const askedRef = useRef<string>(undefined);
  useEffect(() => {
    if (!isConnected || !ready || heldId === matchId) return;
    if (askedRef.current === matchId) return;
    askedRef.current = matchId;
    rehydrate(matchId);
  }, [isConnected, ready, heldId, matchId, rehydrate]);

  return (
    <motion.div
      className="flex max-h-full min-h-0 flex-1 flex-col"
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.18 }}>
      <header className="border-border flex min-h-14 shrink-0 items-center justify-between border-b px-4 sm:px-5">
        <h2
          id="chess-match-title"
          className="text-base font-semibold tracking-tight">
          Chess960
          {typeof match !== "undefined" && (
            <span className="text-muted-foreground font-mono text-sm font-normal">
              {" "}
              · #{match.startId}
            </span>
          )}
        </h2>
        {exit}
      </header>
      {typeof match === "undefined" ? (
        <output className="text-muted-foreground block p-5 text-center text-sm">
          {ready ? "This match is not available." : "Loading match…"}
        </output>
      ) : (
        <div className="chess-compact:flex chess-compact:min-h-0 chess-compact:flex-1 chess-compact:flex-col chess-compact:overflow-auto grid grid-cols-[minmax(0,1fr)_356px] gap-3 px-4 pb-4 sm:gap-5 sm:px-5 sm:pb-5">
          <div className="chess-compact:mx-auto chess-compact:w-[min(100%,max(264px,calc(100dvh-390px)))] chess-compact:flex-none self-center">
            <ChessMatchBoard
              match={match}
              large
              review={review}
              flipped={flipped}
            />
          </div>
          <div className="chess-compact:mt-0 chess-compact:h-auto chess-compact:min-h-56 chess-compact:flex-auto mt-4 flex h-0 min-h-[calc(100%-16px)] flex-col">
            <div className="mb-3 flex items-center justify-between text-sm">
              <ChessTurn match={match} />
              <span className="flex items-center">
                <button
                  type="button"
                  aria-label="Flip board"
                  title="Flip board"
                  aria-pressed={flipped}
                  onClick={() => setFlipped(old => !old)}
                  className={chessIconButton}>
                  <ArrowLeftRight aria-hidden className="rotate-90" />
                </button>
                <ChessPauseButton match={match} />
                {isChessMatchOngoing(match) && (
                  <button
                    type="button"
                    aria-label="Stop match"
                    title="Stop match"
                    aria-expanded={stopping}
                    onClick={() => setStopping(true)}
                    className={chessIconButton}>
                    <Stop aria-hidden />
                  </button>
                )}
              </span>
            </div>
            {stopping && isChessMatchOngoing(match) && (
              <div className="border-border bg-muted/40 mb-3 rounded-xl border p-3 text-sm">
                <p className="font-medium">Stop this match?</p>
                <p className="text-muted-foreground mt-1">
                  You can still review the moves, but play cannot resume.
                </p>
                <div className="mt-3 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setStopping(false)}
                    className={chessAction}>
                    Keep playing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      cancel(match.id);
                      setStopping(false);
                    }}
                    className={chessActionPrimary}>
                    Stop match
                  </button>
                </div>
              </div>
            )}
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              <ChessReasoning review={review} />
              <ChessScoresheet review={review} onReview={setReview} />
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
}

/** The intercepted `/chess/[matchId]`: the match over the thread. Closing is a history pop, as the attachment lightbox's is. */
export function ChessLightbox() {
  const { matchId } = useParams<{ matchId: string }>();
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);

  const close = () => dialogRef.current?.close();

  // `close` fires the instant `[open]` drops; the route is held until the exit transition has finished
  const handleClosed = () => {
    const dialog = dialogRef.current;
    if (dialog === null) {
      router.back();
      return;
    }
    // oxlint-disable-next-line
    void getComputedStyle(dialog).opacity;
    void Promise.allSettled(
      dialog.getAnimations({ subtree: true }).map(animation => animation.finished)
    ).then(() => router.back());
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="chess-match-title"
      onClose={handleClosed}
      className={cn(
        chessPanel,
        "bg-card text-card-foreground m-auto p-0 shadow-2xl outline-none open:flex",
        "opacity-0 transition-[opacity,display,overlay] transition-discrete duration-200 ease-out open:opacity-100 starting:open:opacity-0",
        "backdrop:bg-background/85 backdrop:opacity-0 backdrop:backdrop-blur-md backdrop:transition-[opacity,display,overlay] backdrop:transition-discrete backdrop:duration-200 open:backdrop:opacity-100 starting:open:backdrop:opacity-0"
      )}>
      <ChessMatchContent
        matchId={matchId}
        exit={
          <button
            type="button"
            aria-label="Close match"
            title="Close match"
            onClick={close}
            className={chessIconButton}>
            <Cross2 aria-hidden />
          </button>
        }
      />
    </dialog>
  );
}

/** `/chess/[matchId]` loaded directly, or shared as a link: the same content as a page. */
export function ChessPageView() {
  const { matchId } = useParams<{ matchId: string }>();
  const { store } = useChess();
  const held = useChessMatch(store);
  const conversationId = held?.id === matchId ? held.conversationId : null;

  return (
    <main className="bg-background text-foreground grid h-dvh place-items-center">
      <section className={cn(chessPanel, "bg-card text-card-foreground flex")}>
        <ChessMatchContent
          matchId={matchId}
          exit={
            <Link
              replace
              href={conversationId === null ? "/" : `/chat/${conversationId}`}
              className={chessAction}>
              <ArrowLeft aria-hidden className="mr-1.5 size-4" />
              Back to chat
            </Link>
          }
        />
      </section>
    </main>
  );
}
