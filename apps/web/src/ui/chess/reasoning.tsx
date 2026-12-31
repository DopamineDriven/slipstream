"use client";

import type { ChessTurnsSnapshot } from "@/state/chess/store-types";
import { useLayoutEffect, useRef } from "react";
import { useChess } from "@/context/chess-context";
import {
  useChessDraft,
  useChessMatch,
  useChessTurns
} from "@/hooks/use-chess-store-selector";
import { cn } from "@/lib/utils";

type ChessStoredBlock = NonNullable<
  ChessTurnsSnapshot[number]["blocks"]
>[number];

/** what a stored block and a streamed one both carry, so one component draws either */
type ChessReasoningBlock = Pick<
  ChessStoredBlock,
  "type" | "content" | "ordinal" | "durationMs" | "toolUses"
>;

type ChessToolUses = NonNullable<ChessReasoningBlock["toolUses"]>;

/** the fields of a tool result this view reads: the move as a person writes it */
interface ChessToolResult {
  san?: string;
}

function readToolResult(payload: string | undefined) {
  if (typeof payload === "undefined") return undefined;
  try {
    return JSON.parse<ChessToolResult>(payload);
  } catch {
    // a program's output, or a call to something that is not a chess tool: not JSON, and not read
    return undefined;
  }
}

function seconds(durationMs: number | null) {
  if (durationMs === null || durationMs <= 0) return undefined;
  return (durationMs / 1000).toFixed(1);
}

/** One tool call in a sentence. The call's own row says which chess tool it was; its result says what came back. */
function describeToolUse(toolUses: ChessToolUses) {
  const call = toolUses.find(use => use.side === "INPUT");
  const result = toolUses.find(use => use.side === "OUTPUT");
  if (typeof call === "undefined")
    return { text: "Called a tool", refused: false, plain: true } as const;

  const refused = result?.status === "FAILED";
  const san = readToolResult(result?.payload)?.san;

  switch (call.tool?.type) {
    case "SUBMIT_ACTION":
      return {
        text: refused
          ? `Tried ${call.tool.move ?? "a move"}: ${result.errorMessage ?? result.errorCode ?? "refused"}`
          : `Played ${san ?? call.tool.move ?? "a move"}`,
        refused,
        plain: true
      } as const;
    case "HINT":
      return {
        text: `Asked the engine for a hint${
          call.tool.requestedDepth === null
            ? ""
            : ` at depth ${call.tool.requestedDepth}`
        }${typeof san === "undefined" ? "" : `: ${san}`}`,
        refused,
        plain: true
      } as const;
    case "INSPECT_POSITION":
      return {
        text: `Looked at the position after move ${call.tool.ply ?? "?"}`,
        refused,
        plain: true
      } as const;
    case "EXPLORE_LINE":
      return { text: "Tried a line", refused, plain: true } as const;
    default:
      // no typed row: a program the model ran, or a call to something that is not a chess tool
      return { text: call.name, refused, plain: false } as const;
  }
}

function ChessReasoningBlockView({
  block,
  streaming
}: {
  block: ChessReasoningBlock;
  /** the last block of a turn still in flight */
  streaming: boolean;
}) {
  const took = seconds(block.durationMs);

  switch (block.type) {
    case "THINKING":
      return (
        <div className="border-border border-l-2 pl-3">
          <p className="text-muted-foreground mb-1 text-xs">
            {streaming
              ? "Thinking"
              : `Thought${typeof took === "undefined" ? "" : ` for ${took}s`}`}
          </p>
          <p className="text-foreground/90 text-sm leading-relaxed whitespace-pre-wrap">
            {block.content}
            {streaming && (
              <span className="bg-brand-primary/70 ml-1 inline-block h-3.5 w-1.5 animate-pulse align-middle" />
            )}
          </p>
        </div>
      );
    case "ENCRYPTED_THINKING":
      // the provider keeps this reasoning to itself; its content is never drawn
      return (
        <p className="text-muted-foreground text-xs">
          {streaming
            ? "Thinking privately"
            : `Thought privately${typeof took === "undefined" ? "" : ` for ${took}s`}`}
        </p>
      );
    case "TEXT":
      return (
        <p className="text-sm leading-relaxed whitespace-pre-wrap">
          {block.content}
        </p>
      );
    case "TOOL_USE": {
      const use = describeToolUse(block.toolUses ?? []);
      return (
        <p
          className={cn(
            "text-sm",
            use.refused ? "text-destructive" : "text-muted-foreground",
            !use.plain && "font-mono text-xs"
          )}>
          {use.text}
        </p>
      );
    }
    default:
      return null;
  }
}

/** the turn on show: the one in flight, the one behind the move being reviewed, or the last to land */
function useChessTurnOnShow(review: number | undefined) {
  const { store } = useChess();
  const turns = useChessTurns(store);
  const draft = useChessDraft(store);

  if (typeof review === "undefined" && typeof draft !== "undefined")
    return {
      live: true,
      color: draft.color,
      ply: draft.ply,
      blocks: draft.blocks satisfies readonly ChessReasoningBlock[]
    } as const;

  // move N was made from the position after N - 1 moves, which is the turn's ply
  const turn =
    typeof review === "undefined"
      ? turns.findLast(row => row.settledAt !== null)
      : turns.find(row => row.ply === review - 1);
  if (typeof turn === "undefined") return undefined;
  return {
    live: false,
    color: turn.color,
    ply: turn.ply,
    blocks: (turn.blocks ?? []) satisfies readonly ChessReasoningBlock[]
  } as const;
}

/**
 * What a seat did on its turn: its thinking, its tool calls and the move it settled on. Live while a turn is in
 * flight; with a move chosen in the scoresheet, the turn that produced that move.
 */
export function ChessReasoning({ review }: { review: number | undefined }) {
  const shown = useChessTurnOnShow(review);
  const scroll = useRef<HTMLDivElement>(null);
  const following = useRef(true);

  const blocks = shown?.blocks;
  // a live turn is followed to its newest line, unless its reader has scrolled back up
  useLayoutEffect(() => {
    const box = scroll.current;
    if (box === null || shown?.live !== true || !following.current) return;
    box.scrollTop = box.scrollHeight;
  }, [blocks, shown?.live]);

  return (
    <aside className="border-border bg-background/60 chess-compact:min-h-40 flex min-h-0 flex-1 flex-col rounded-xl border p-3">
      <div className="mb-2 flex items-center justify-between text-sm font-medium">
        <h3>Reasoning</h3>
        {typeof shown !== "undefined" && (
          <span className="text-muted-foreground text-xs font-normal">
            {shown.color === "WHITE" ? "White" : "Black"} · move{" "}
            {Math.floor(shown.ply / 2) + 1}
            {shown.live ? " · live" : ""}
          </span>
        )}
      </div>
      <div
        ref={scroll}
        onScroll={event => {
          const box = event.currentTarget;
          following.current =
            box.scrollHeight - box.scrollTop - box.clientHeight < 60;
        }}
        className="flex min-h-14 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain pr-1">
        {typeof shown === "undefined" ? (
          <p className="text-muted-foreground pt-1 text-sm">
            {review === 0 ? "The starting position." : "Nothing yet."}
          </p>
        ) : shown.blocks.length === 0 ? (
          <p className="text-muted-foreground pt-1 text-sm">
            {shown.live ? "Thinking…" : "This turn left no reasoning."}
          </p>
        ) : (
          shown.blocks.map((block, index) => (
            <ChessReasoningBlockView
              key={block.ordinal}
              block={block}
              streaming={shown.live && index === shown.blocks.length - 1}
            />
          ))
        )}
      </div>
    </aside>
  );
}

/** One line for the small window: the newest thing the seat on move has thought or done. */
export function ChessReasoningLine() {
  const { store } = useChess();
  const match = useChessMatch(store);
  const draft = useChessDraft(store);

  const last = draft?.blocks.at(-1);
  const text =
    typeof last === "undefined"
      ? match?.status === "IN_PROGRESS"
        ? "Thinking…"
        : ""
      : last.type === "TOOL_USE"
        ? describeToolUse(last.toolUses ?? []).text
        : last.type === "ENCRYPTED_THINKING" || last.content.trim() === ""
          ? "Thinking…"
          : // the newest line of the thought, which is where it is being written
            (last.content.trim().split("\n").at(-1) ?? "");

  return (
    <p
      aria-live="off"
      className="text-muted-foreground border-border h-7 truncate border-t px-3 text-xs leading-7">
      {text}
    </p>
  );
}
