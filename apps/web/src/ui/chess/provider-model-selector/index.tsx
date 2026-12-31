"use client";

import { getModelDisplayName, providerMetadata } from "@/lib/models";
import { cn } from "@/lib/utils";
import { chessEfforts } from "@/ui/chess/seat";
import type { ChessSeatDraft, ChessSeatSide } from "@/ui/chess/seat";
import {
  Button,
  ChevronDown,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Slider,
  Switch
} from "@slipstream/ui";

interface ChessProviderModelSelectorProps {
  side: ChessSeatSide;
  value: ChessSeatDraft;
  onChange: (next: ChessSeatDraft) => void;
  onOpenDrawer: () => void;
  className?: string;
}

export function ChessProviderModelSelector({
  side,
  value,
  onChange,
  onOpenDrawer,
  className
}: ChessProviderModelSelectorProps) {
  const currentMeta = providerMetadata[value.provider];
  const { hint, hintDepth, hintMaxDepth } = value.capabilities;

  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      <Button
        type="button"
        variant="ghost"
        onClick={onOpenDrawer}
        className="text-brand-text hover:bg-brand-component max-w-full min-w-0 px-3 text-sm sm:text-base">
        <span
          aria-hidden
          className={cn(
            "border-brand-border mr-2 size-3 shrink-0 rounded-full border",
            side === "white" ? "bg-chess-light" : "bg-chess-dark"
          )}
        />
        <currentMeta.icon className="mr-2 size-4 shrink-0" />
        <div className="flex min-w-0 flex-1 overflow-x-hidden">
          <span className="max-w-[10ch] truncate sm:max-w-[16ch] lg:max-w-[20ch]">
            {getModelDisplayName(value.provider, value.model)}
          </span>
        </div>
        <ChevronDown className="ml-1 size-4" />
      </Button>

      <div className="flex items-center gap-3 px-3">
        <Label
          htmlFor={`chess-${side}-effort`}
          className="text-brand-text-muted text-xs">
          Effort
        </Label>
        <Select
          value={value.effortOrReasoning}
          onValueChange={picked => {
            const effortOrReasoning = chessEfforts.find(
              effort => effort === picked
            );
            if (typeof effortOrReasoning === "undefined") return;
            onChange({ ...value, effortOrReasoning });
          }}>
          <SelectTrigger
            id={`chess-${side}-effort`}
            className="bg-brand-component border-brand-border w-24">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="bg-brand-component border-brand-border">
            {chessEfforts.map(effort => (
              <SelectItem key={effort} value={effort}>
                {effort}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Label
          htmlFor={`chess-${side}-hints`}
          className="text-brand-text-muted ml-auto text-xs">
          Hints
        </Label>
        <Switch
          id={`chess-${side}-hints`}
          checked={hint}
          onCheckedChange={next =>
            onChange({
              ...value,
              capabilities: { ...value.capabilities, hint: next }
            })
          }
        />
      </div>

      {hint && (
        <div className="flex items-center gap-3 px-3">
          <Slider
            aria-label="Hint depth and its ceiling"
            min={1}
            max={20}
            step={1}
            value={[hintDepth, hintMaxDepth]}
            onValueChange={([depth, ceiling]) => {
              if (
                typeof depth === "undefined" ||
                typeof ceiling === "undefined"
              )
                return;
              onChange({
                ...value,
                capabilities: {
                  ...value.capabilities,
                  hintDepth: depth,
                  hintMaxDepth: ceiling
                }
              });
            }}
          />
          <span className="text-brand-text-muted shrink-0 text-xs tabular-nums">
            depth {hintDepth}, up to {hintMaxDepth}
          </span>
        </div>
      )}
    </div>
  );
}
