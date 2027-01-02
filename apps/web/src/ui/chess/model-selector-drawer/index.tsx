"use client";

import { useState } from "react";
import { imgCtx } from "@/lib/img-ctx";
import { providerMetadata } from "@/lib/models";
import { cn } from "@/lib/utils";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle
} from "@/ui/atoms/drawer";
import { ModelUI } from "@/ui/chat/mobile-model-selector-drawer/model-badges";
import { chessLaneProviders } from "@/ui/chess/seat";
import type {
  ChessLaneProvider,
  ChessSeatDraft,
  ChessSeatSide
} from "@/ui/chess/seat";
import {
  displayNameToModelId,
  getDisplayNamesForProvider
} from "@slipstream/types";
import {
  Button,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from "@slipstream/ui";

const cxStyles = {
  default: `focus:ring-brand-primary/50 h-auto w-full justify-between p-4 text-left transition-all focus:ring-2 focus:ring-offset-0 active:scale-[0.98]`,
  isSelected: "bg-brand-primary text-brand-primary-foreground shadow-md",
  isNotSelected:
    "bg-brand-sidebar border-brand-border hover:bg-brand-primary/10 hover:border-brand-primary/30 text-brand-text active:bg-brand-primary/20"
} as const;

interface ChessModelSelectorDrawerProps {
  side?: ChessSeatSide; // the seat being chosen; unset means closed
  seats: Record<ChessSeatSide, ChessSeatDraft>;
  onSelect: (side: ChessSeatSide, next: ChessSeatDraft) => void;
  onClose: () => void;
}

export function ChessModelSelectorDrawer({
  side,
  seats,
  onSelect,
  onClose
}: ChessModelSelectorDrawerProps) {
  const [draftProvider, setDraftProvider] = useState<ChessLaneProvider>();

  const value = typeof side === "undefined" ? undefined : seats[side];
  const activeDraftProvider =
    draftProvider ?? value?.provider ?? chessLaneProviders[0];

  return (
    <Drawer
      open={typeof side !== "undefined"}
      onOpenChange={open => {
        if (!open) {
          setDraftProvider(undefined);
          onClose();
        }
      }}>
      <DrawerContent className="bg-brand-component border-brand-border text-brand-text flex h-[85vh] flex-col">
        <div className="mx-auto flex h-full w-full max-w-2xl flex-col overflow-hidden">
          <DrawerHeader className="sr-only">
            <DrawerTitle className="text-brand-text-emphasis text-xl">
              Select a model for {side === "black" ? "Black" : "White"}
            </DrawerTitle>
            <DrawerDescription className="text-brand-text-muted text-sm">
              Choose the provider and model that plays this side.
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex-1 overflow-hidden px-4">
            <Tabs
              value={activeDraftProvider}
              onValueChange={picked => {
                const provider = chessLaneProviders.find(
                  lane => lane === picked
                );
                if (typeof provider === "undefined") return;
                setDraftProvider(provider);
              }}
              className="flex h-full flex-col">
              <TabsList className="bg-brand-sidebar border-brand-border mb-3 flex h-auto w-full shrink-0 border">
                {chessLaneProviders.map(provider => {
                  const Icon = providerMetadata[provider].icon;
                  return (
                    <TabsTrigger
                      key={provider}
                      value={provider}
                      className="data-[state=active]:bg-brand-primary data-[state=active]:text-brand-primary-foreground flex h-10 flex-1 items-center justify-center gap-2 text-xs sm:text-sm">
                      <Icon className="size-4 shrink-0" />
                      <span className="sr-only sm:not-sr-only sm:inline">
                        {providerMetadata[provider].name.split(" ")[0]}
                      </span>
                    </TabsTrigger>
                  );
                })}
              </TabsList>
              {chessLaneProviders.map(provider => {
                const {
                  description,
                  icon: Icon,
                  name
                } = providerMetadata[provider];
                return (
                  <TabsContent
                    key={name}
                    value={provider}
                    className="flex-1 overflow-x-hidden">
                    <div className="bg-brand-sidebar/50 border-brand-border/50 mb-6 rounded-lg border p-4">
                      <div className="mb-2 flex items-center gap-3">
                        <Icon className="size-6 shrink-0" />
                        <h3 className="text-brand-text-emphasis text-base font-semibold sm:text-lg">
                          {name}
                        </h3>
                      </div>
                      <p className="text-brand-text-muted text-sm leading-relaxed">
                        {description}
                      </p>
                    </div>
                    <div className="-mr-2 flex-1 overflow-y-auto pr-2">
                      <div className="space-y-3 pb-6">
                        {provider === "openai" ? (
                          getDisplayNamesForProvider(provider)
                            .filter(
                              model =>
                                !imgCtx.filterForOpenAIImgModel(
                                  displayNameToModelId[provider][model]
                                )
                            )
                            .map(model => {
                              const modelId =
                                displayNameToModelId[provider][model];
                              const isSelected =
                                value?.provider === provider &&
                                value.model === modelId;
                              return (
                                <Button
                                  key={modelId}
                                  type="button"
                                  variant={isSelected ? "default" : "outline"}
                                  className={cn(
                                    cxStyles.default,
                                    isSelected
                                      ? cxStyles.isSelected
                                      : cxStyles.isNotSelected
                                  )}
                                  onClick={() => {
                                    if (
                                      typeof side === "undefined" ||
                                      typeof value === "undefined"
                                    )
                                      return;
                                    onSelect(side, {
                                      ...value,
                                      provider,
                                      model: modelId
                                    });
                                    setDraftProvider(undefined);
                                    onClose();
                                  }}>
                                  <ModelUI
                                    model={model}
                                    provider={provider}
                                    isSelected={isSelected}
                                  />
                                </Button>
                              );
                            })
                        ) : provider === "gemini" ? (
                          // the board seats gen 3 and gen 4 chat models only
                          getDisplayNamesForProvider(provider)
                            .filter(model => {
                              const id = displayNameToModelId[provider][model];
                              return (
                                imgCtx.filterForGeminiGen4Models(id) ||
                                imgCtx.filterForGeminiGen3Models(id)
                              );
                            })
                            .map(model => {
                              const modelId =
                                displayNameToModelId[provider][model];
                              const isSelected =
                                value?.provider === provider &&
                                value.model === modelId;
                              return (
                                <Button
                                  key={modelId}
                                  type="button"
                                  variant={isSelected ? "default" : "outline"}
                                  className={cn(
                                    cxStyles.default,
                                    isSelected
                                      ? cxStyles.isSelected
                                      : cxStyles.isNotSelected
                                  )}
                                  onClick={() => {
                                    if (
                                      typeof side === "undefined" ||
                                      typeof value === "undefined"
                                    )
                                      return;
                                    onSelect(side, {
                                      ...value,
                                      provider,
                                      model: modelId
                                    });
                                    setDraftProvider(undefined);
                                    onClose();
                                  }}>
                                  <ModelUI
                                    model={model}
                                    provider={provider}
                                    isSelected={isSelected}
                                  />
                                </Button>
                              );
                            })
                        ) : provider === "grok" ? (
                          // the board seats Grok's chat models: not image, video, multi-agent or build
                          getDisplayNamesForProvider(provider)
                            .filter(model => {
                              const id = displayNameToModelId[provider][model];
                              return (
                                !imgCtx.filterForGrokImgModel(id) &&
                                !imgCtx.filterForGrokVideoGenModel(id) &&
                                id !== "grok-4.20-multi-agent-0309" &&
                                id !== "grok-build-0.1"
                              );
                            })
                            .map(model => {
                              const modelId =
                                displayNameToModelId[provider][model];
                              const isSelected =
                                value?.provider === provider &&
                                value.model === modelId;
                              return (
                                <Button
                                  key={modelId}
                                  type="button"
                                  variant={isSelected ? "default" : "outline"}
                                  className={cn(
                                    cxStyles.default,
                                    isSelected
                                      ? cxStyles.isSelected
                                      : cxStyles.isNotSelected
                                  )}
                                  onClick={() => {
                                    if (
                                      typeof side === "undefined" ||
                                      typeof value === "undefined"
                                    )
                                      return;
                                    onSelect(side, {
                                      ...value,
                                      provider,
                                      model: modelId
                                    });
                                    setDraftProvider(undefined);
                                    onClose();
                                  }}>
                                  <ModelUI
                                    model={model}
                                    provider={provider}
                                    isSelected={isSelected}
                                  />
                                </Button>
                              );
                            })
                        ) : provider === "sakana" ? (
                          getDisplayNamesForProvider(provider).map(model => {
                            const modelId =
                              displayNameToModelId[provider][model];
                            const isSelected =
                              value?.provider === provider &&
                              value.model === modelId;
                            return (
                              <Button
                                key={modelId}
                                type="button"
                                variant={isSelected ? "default" : "outline"}
                                className={cn(
                                  cxStyles.default,
                                  isSelected
                                    ? cxStyles.isSelected
                                    : cxStyles.isNotSelected
                                )}
                                onClick={() => {
                                  if (
                                    typeof side === "undefined" ||
                                    typeof value === "undefined"
                                  )
                                    return;
                                  onSelect(side, {
                                    ...value,
                                    provider,
                                    model: modelId
                                  });
                                  setDraftProvider(undefined);
                                  onClose();
                                }}>
                                <ModelUI
                                  model={model}
                                  provider={provider}
                                  isSelected={isSelected}
                                />
                              </Button>
                            );
                          })
                        ) : (
                          getDisplayNamesForProvider(provider).map(model => {
                            const modelId =
                              displayNameToModelId[provider][model];
                            const isSelected =
                              value?.provider === provider &&
                              value.model === modelId;
                            return (
                              <Button
                                key={modelId}
                                type="button"
                                variant={isSelected ? "default" : "outline"}
                                className={cn(
                                  cxStyles.default,
                                  isSelected
                                    ? cxStyles.isSelected
                                    : cxStyles.isNotSelected
                                )}
                                onClick={() => {
                                  if (
                                    typeof side === "undefined" ||
                                    typeof value === "undefined"
                                  )
                                    return;
                                  onSelect(side, {
                                    ...value,
                                    provider,
                                    model: modelId
                                  });
                                  setDraftProvider(undefined);
                                  onClose();
                                }}>
                                <ModelUI
                                  model={model}
                                  provider={provider}
                                  isSelected={isSelected}
                                />
                              </Button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </TabsContent>
                );
              })}
            </Tabs>
          </div>
          <DrawerFooter className="shrink-0 pt-4">
            <DrawerClose asChild>
              <Button
                type="button"
                variant="outline"
                className="bg-brand-sidebar border-brand-border hover:bg-brand-primary/20 text-brand-text h-12">
                Cancel
              </Button>
            </DrawerClose>
          </DrawerFooter>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
