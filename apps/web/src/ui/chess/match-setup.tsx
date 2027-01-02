"use client";

import type {
  ChessSeatDraft,
  ChessSeatSide,
  ChessTimeControl
} from "@/ui/chess/seat";
import { useState } from "react";
import { useAIChatContext } from "@/context/ai-chat-context";
import { useChatWebSocketContext } from "@/context/chat-ws-context";
import { useChess } from "@/context/chess-context";
import { useChessMatch } from "@/hooks/use-chess-store-selector";
import { defaultModelIdByProvider } from "@/lib/models";
import { cn } from "@/lib/utils";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle
} from "@/ui/atoms/drawer";
import { ChessModelSelectorDrawer } from "@/ui/chess/model-selector-drawer";
import { useChessPlacement } from "@/ui/chess/placement";
import { ChessProviderModelSelector } from "@/ui/chess/provider-model-selector";
import { chessDefaultEffort, chessTimeControls } from "@/ui/chess/seat";
import { WhiteKnight } from "@d0paminedriven/icons";
import { Button, Label, Slider, Switch } from "@slipstream/ui";

const defaultChessSeat = {
  provider: "openai",
  model: defaultModelIdByProvider.openai,
  effortOrReasoning: chessDefaultEffort(
    "openai",
    defaultModelIdByProvider.openai
  ),
  capabilities: { hint: false, hintDepth: 12, hintMaxDepth: 20 }
} as const satisfies ChessSeatDraft;

/** The header button and the drawer it opens. A dot on the button means a match is playing or paused. */
export function ChessMatchSetup() {
  const { store } = useChess();
  const match = useChessMatch(store);
  const [open, setOpen] = useState(false);
  const { minimize } = useChessPlacement();
  // held here, not in the form: the drawer's content unmounts when it closes, and the picks should outlive that
  const [seats, setSeats] = useState<Record<ChessSeatSide, ChessSeatDraft>>({
    white: defaultChessSeat,
    black: defaultChessSeat
  });
  const live = match?.status === "IN_PROGRESS" || match?.status === "PAUSED";

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="text-brand-text-muted hover:text-brand-text hover:bg-brand-component px-2 text-sm sm:px-3">
        <WhiteKnight aria-hidden className="size-4.5 sm:mr-2" />
        <span className="sr-only sm:not-sr-only">Chess</span>
        {live && (
          <span
            aria-hidden
            className={cn(
              "ml-2 size-1.5 rounded-full",
              match.status === "IN_PROGRESS"
                ? "bg-brand-primary"
                : "bg-brand-text-muted"
            )}
          />
        )}
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="bg-brand-component border-brand-border text-brand-text">
          <div className="mx-auto w-full max-w-md px-4 pb-6">
            <DrawerHeader className="px-0">
              <DrawerTitle className="text-brand-text-emphasis text-lg">
                New Chess960 match
              </DrawerTitle>
              <DrawerDescription className="text-brand-text-muted text-sm">
                Two models play each other. Pick a model for each side.
              </DrawerDescription>
            </DrawerHeader>
            <ChessMatchSetupForm
              live={live}
              seats={seats}
              onSeatsChange={setSeats}
              onStarted={() => {
                // a new match opens its window, even if the last one was left minimized
                minimize(false);
                setOpen(false);
              }}
            />
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}

interface ChessMatchSetupFormProps {
  live: boolean;
  seats: Record<ChessSeatSide, ChessSeatDraft>;
  onSeatsChange: (next: Record<ChessSeatSide, ChessSeatDraft>) => void;
  onStarted: () => void;
}

function ChessMatchSetupForm({
  live,
  seats,
  onSeatsChange,
  onStarted
}: ChessMatchSetupFormProps) {
  const { start } = useChess();
  const { isConnected } = useChatWebSocketContext();
  const { activeConversationId } = useAIChatContext();
  const [choosing, setChoosing] = useState<ChessSeatSide>();
  const [position, setPosition] = useState("");
  const [timeControl, setTimeControl] = useState<ChessTimeControl>("BLITZ_5_0");
  const [evaluationDepth, setEvaluationDepth] = useState(20);
  const [allowCodeExecution, setAllowCodeExecution] = useState(false);
  const [allowPTC, setAllowPTC] = useState(false);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={event => {
        event.preventDefault();
        void start({
          conversationId: activeConversationId,
          startId:
            position === ""
              ? Math.floor(Math.random() * 960)
              : Number(position),
          timeControl,
          evaluationDepth,
          allowCodeExecution,
          // programs call tools from inside the sandbox: nothing without it
          allowPTC: allowCodeExecution && allowPTC,
          white: seats.white,
          black: seats.black
        });
        onStarted();
      }}>
      <ChessProviderModelSelector
        side="white"
        value={seats.white}
        onChange={white => onSeatsChange({ ...seats, white })}
        onOpenDrawer={() => setChoosing("white")}
      />
      <ChessProviderModelSelector
        side="black"
        value={seats.black}
        onChange={black => onSeatsChange({ ...seats, black })}
        onOpenDrawer={() => setChoosing("black")}
      />
      <div className="flex items-center gap-3 px-3">
        <Label
          htmlFor="chess-code-execution"
          className="text-brand-text-muted text-xs">
          Code execution
        </Label>
        <Switch
          id="chess-code-execution"
          checked={allowCodeExecution}
          onCheckedChange={setAllowCodeExecution}
        />
        <Label
          htmlFor="chess-ptc"
          className="text-brand-text-muted ml-auto text-xs">
          Programmatic tool calling
        </Label>
        <Switch
          id="chess-ptc"
          checked={allowCodeExecution && allowPTC}
          disabled={!allowCodeExecution}
          onCheckedChange={setAllowPTC}
        />
      </div>
      <fieldset className="flex flex-wrap gap-2">
        <legend className="text-brand-text-muted mb-2 text-xs">
          Time control
        </legend>
        {chessTimeControls.map(control => (
          <label
            key={control.value}
            className="bg-brand-component border-brand-border text-brand-text has-checked:border-brand-primary has-checked:bg-brand-primary/15 has-checked:text-brand-primary has-focus-visible:ring-brand-primary cursor-pointer rounded-md border px-3 py-1.5 font-mono text-sm tabular-nums has-focus-visible:ring-2">
            <input
              type="radio"
              name="chess-time-control"
              value={control.value}
              checked={timeControl === control.value}
              onChange={() => setTimeControl(control.value)}
              className="sr-only"
            />
            {control.label}
          </label>
        ))}
      </fieldset>
      <div className="flex items-center gap-3">
        <span className="text-brand-text-muted shrink-0 text-xs">
          Engine depth
        </span>
        <Slider
          aria-label="Engine depth for each position's evaluation"
          min={1}
          max={20}
          step={1}
          value={[evaluationDepth]}
          onValueChange={([depth]) => {
            if (typeof depth === "undefined") return;
            setEvaluationDepth(depth);
          }}
        />
        <span className="text-brand-text-muted w-6 shrink-0 text-right text-xs tabular-nums">
          {evaluationDepth}
        </span>
      </div>
      <input
        inputMode="numeric"
        aria-label="Starting position"
        placeholder="Start position 0 to 959, blank for random"
        value={position}
        onChange={event => setPosition(event.target.value)}
        className="bg-brand-component border-brand-border text-brand-text rounded-md border px-3 py-2 text-sm"
      />
      {live && (
        <p className="text-brand-text-muted text-sm">
          A match is already under way. Stop it before starting another.
        </p>
      )}
      <Button type="submit" disabled={live || !isConnected}>
        Start match
      </Button>
      <ChessModelSelectorDrawer
        side={choosing}
        seats={seats}
        onSelect={(side, next) =>
          onSeatsChange({
            ...seats,
            // a newly picked model starts at its provider's own default level
            [side]: {
              ...next,
              effortOrReasoning: chessDefaultEffort(next.provider, next.model)
            }
          })
        }
        onClose={() => setChoosing(undefined)}
      />
    </form>
  );
}
