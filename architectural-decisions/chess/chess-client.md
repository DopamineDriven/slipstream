# Chess: the web client

**2026-12-30 · claude-fable-5-2 · A plan, with steps 1 to 3 of §16 written into `apps/web` (see "As built" under §16). Typechecked, linted and logic-tested; not yet seen in a browser.**

Related: [implementation.md](./implementation.md) (§2 the contract, §6 pause rules, §8 the widget),
and the reference build Andrew had v0 make at `/Users/andrew/dev/examples/chess-widget`.

Which snippets are which: the store types, the store and the selector hooks in §2 to §4 were
compiled against `apps/web` in a throwaway copy on 2026-12-30 and typecheck. So was §12 (the seat
types, the chess model selector, its drawer and the setup form), with `useChess` declared as §5
has it and the four files importing each other by relative path. Everything else from §5 on is a sketch written against the real APIs it names, and has not
been compiled.

## 0. The shape

```
socket (ChatWebSocketClient)
   │  addListener: every frame, outside React
   ▼
ChessStore                      apps/web/src/state/chess/store.ts
   │  seven surfaces, each its own listeners and snapshot
   ▼
selector hooks                  apps/web/src/hooks/use-chess-store-selector.ts
   │  useSyncExternalStore, one hook per surface
   ▼
components                      apps/web/src/ui/chess/*

ChessProvider (in AuthedLayout) hands out the store and the four commands.
Its value never changes, so reading it re-renders nothing.
```

Andrew, 2026-12-30: "the store (state) is the right way to go", "that feeds a global context".

## 1. Files

| File | What it is | Modelled on |
| --- | --- | --- |
| `src/state/chess/store-types.ts` | The surfaces' types | `state/chat/store-types.ts` |
| `src/state/chess/store.ts` | `ChessStore`, React-free | `state/chat/store.ts` |
| `src/hooks/use-chess-store-selector.ts` | One hook per surface | `hooks/use-chat-store-selector.ts` |
| `src/context/chess-context.tsx` | `ChessProvider`, the commands, rehydrate on connect | `context/stt-context.tsx` |
| `src/ui/chess/placement.tsx` | Where the window sits; drag targets | the example's `placement.tsx` |
| `src/ui/chess/widget.tsx` | The floating or docked window | the example's `widget.tsx` |
| `src/ui/chess/board.tsx`, `position.ts` | The board, drawn from a snapshot | the example's `board.tsx`, `lib/position.ts` |
| `src/ui/chess/transcript.tsx` | What a seat did on its turn | new |
| `src/ui/chess/evaluation.tsx` | Eval bar, advantage chart | chess-v2's `eval-bar`, `advantage-chart` |
| `src/ui/chess/expanded.tsx` | The lightbox and the page | the example's `expanded.tsx` |
| `src/ui/chess/seat.ts` | A seat's types, the lane providers, the effort levels | the contract's `ChessSeat` |
| `src/ui/chess/provider-model-selector/index.tsx` | One seat: model button, effort, hints | `ui/chat/provider-model-selector` |
| `src/ui/chess/model-selector-drawer/index.tsx` | The drawer that picks a seat's model | `ui/chat/mobile-model-selector-drawer` |
| `src/ui/chess/match-setup.tsx` | Both seats, the start number, Start | the example's `match-setup.tsx` |
| `app/(chat)/@modal/(.)chess/[matchId]/page.tsx` | The match over the thread | `@modal/(.)attachment/[id]` |
| `app/(chat)/chess/[matchId]/page.tsx` | The match as a page | `attachment/[id]` |

## 2. The surfaces

The store is reflexive to the wire, as chat's is: it holds the contract's own types and invents
none for data it receives. Two small types have no wire analog.

```ts
// src/state/chess/store-types.ts
import type {
  ChessChunkBlock,
  ChessMatchSingleton,
  ChessPositionAnalysisSingleton,
  ChessTurnSingleton,
  EventTypeMap,
  Rm
} from "@slipstream/types";

/** the match row itself: status, seats, capabilities, ending. Its turns and evaluations are surfaces of their own */
export type ChessMatchRow = Rm<ChessMatchSingleton<true>, "turns" | "analyses">;
export type ChessMatchSnapshot = ChessMatchRow | undefined;

export type ChessBoardSnapshot =
  EventTypeMap["chess_match_started"]["snapshot"] | undefined;

export type ChessTurnsSnapshot = readonly ChessTurnSingleton<true>[];

export type ChessEvaluationsSnapshot =
  readonly ChessPositionAnalysisSingleton<true>[];

/** the turn in flight: one block per ordinal, each the latest frame received for it */
export interface ChessTurnDraft {
  turnId: string;
  ply: number;
  color: EventTypeMap["chess_turn_chunk"]["color"];
  blocks: readonly ChessChunkBlock[];
}
export type ChessDraftSnapshot = ChessTurnDraft | undefined;

/** what the row does not say: a pause that is on its way, and why the server stopped the match */
export interface ChessPauseState {
  pending: boolean;
  message: string | undefined;
}

export type ChessErrorSnapshot = string | undefined;

export const EMPTY_TURNS: ChessTurnsSnapshot = Object.freeze(
  Array.of<ChessTurnSingleton<true>>()
);
export const EMPTY_EVALUATIONS: ChessEvaluationsSnapshot = Object.freeze(
  Array.of<ChessPositionAnalysisSingleton<true>>()
);
export const EMPTY_PAUSE: ChessPauseState = Object.freeze({
  pending: false,
  message: undefined
});
```

| Surface | Written by | Read by | How often it changes |
| --- | --- | --- | --- |
| `match` | `started`, `rehydrated`, `paused`, `interrupted`, `resumed`, `canceled`, `finished` | Window chrome, controls, toasts | A few times a game |
| `board` | `started`, `turn_response`, `resumed`, `rehydrated` | The board, the move list | Once per move |
| `turns` | `turn_response`, `rehydrated` | The transcript | Once per move |
| `draft` | `turn_chunk` | The live transcript only | Every delta |
| `evaluations` | `evaluation`, `rehydrated` | Eval bar, advantage chart | Once per move |
| `pause` | `pause_pending`, `paused`, `interrupted`, `resumed`, `rehydrated` | Toasts, the Pause button | Rarely |
| `error` | `match_error` | A toast | Rarely |

The board snapshot's type is taken from the event, so the web app needs no dependency on a
chessdown package for it.

## 3. The store

Each surface is three stable arrow properties, exactly as on `ChatStore`. One is shown; the other
six (`Board`, `Turns`, `Draft`, `Evaluations`, `Pause`, `Error`) are the same three lines.

```ts
// src/state/chess/store.ts
type Listener = () => void;
type WsListenerHost = Pick<ChatWebSocketClient, "addListener" | "removeListener">;

export class ChessStore {
  private matchSnapshot: ChessMatchSnapshot = undefined;
  private boardSnapshot: ChessBoardSnapshot = undefined;
  private turnsSnapshot: ChessTurnsSnapshot = EMPTY_TURNS;
  private draftSnapshot: ChessDraftSnapshot = undefined;
  private evaluationsSnapshot: ChessEvaluationsSnapshot = EMPTY_EVALUATIONS;
  private pauseSnapshot: ChessPauseState = EMPTY_PAUSE;
  private errorSnapshot: ChessErrorSnapshot = undefined;

  private readonly matchListeners = new Set<Listener>();
  private readonly boardListeners = new Set<Listener>();
  private readonly turnsListeners = new Set<Listener>();
  private readonly draftListeners = new Set<Listener>();
  private readonly evaluationsListeners = new Set<Listener>();
  private readonly pauseListeners = new Set<Listener>();
  private readonly errorListeners = new Set<Listener>();

  private boundClient: WsListenerHost | null = null;
  private boundListener: ChatEventListener | null = null;

  public readonly subscribeMatch = (listener: Listener) => {
    this.matchListeners.add(listener);
    return () => void this.matchListeners.delete(listener);
  };
  public readonly getMatchSnapshot = () => this.matchSnapshot;
  public readonly getMatchServerSnapshot = (): ChessMatchSnapshot => undefined;

  private notify(listeners: Set<Listener>) {
    for (const listener of listeners) listener();
  }
```

Binding is the chat registry's, unchanged: one listener on the live client, so frames reach the
store without passing through React.

```ts
  public bindClient(client: WsListenerHost) {
    if (this.boundClient === client && this.boundListener !== null) {
      return () => this.unbindClient(client);
    }
    if (this.boundClient !== null && this.boundListener !== null) {
      this.boundClient.removeListener(this.boundListener);
    }
    const listener: ChatEventListener = evt => this.route(evt);
    client.addListener(listener);
    this.boundClient = client;
    this.boundListener = listener;
    return () => this.unbindClient(client);
  }

  private route(evt: ChatWsEvent) {
    switch (evt.type) {
      case "chess_match_started":
        this.applyStarted(evt);
        break;
      case "chess_match_rehydrated":
        this.applyRehydrated(evt);
        break;
      case "chess_turn_chunk":
        this.applyChunk(evt);
        break;
      case "chess_turn_response":
        this.applyTurnResponse(evt);
        break;
      case "chess_evaluation":
        this.applyEvaluation(evt);
        break;
      case "chess_match_pause_pending":
        this.applyPausePending(evt);
        break;
      case "chess_match_paused":
        this.applyPaused(evt);
        break;
      case "chess_match_interrupted":
        this.applyInterrupted(evt);
        break;
      case "chess_match_resumed":
        this.applyResumed(evt);
        break;
      case "chess_match_canceled":
        this.applyCanceled(evt);
        break;
      case "chess_match_finished":
        this.applyFinished(evt);
        break;
      case "chess_match_error":
        this.applyError(evt);
        break;
      default:
        break;
    }
  }
```

The two reducers that matter for performance. A chunk touches the draft and nothing else, so the
board does not re-render while a model thinks. A block arrives many times with its text so far;
the latest frame for an ordinal replaces the one before.

```ts
  /** the only reducer that runs per delta, and the only one that touches the draft alone */
  public applyChunk(evt: EventTypeMap["chess_turn_chunk"]) {
    if (evt.matchId !== this.matchSnapshot?.id) return;
    const seen =
      this.draftSnapshot?.turnId === evt.turnId ? this.draftSnapshot.blocks : [];
    this.draftSnapshot = {
      turnId: evt.turnId,
      ply: evt.ply,
      color: evt.color,
      blocks: [
        ...seen.filter(block => block.ordinal !== evt.block.ordinal),
        evt.block
      ].sort((left, right) => left.ordinal - right.ordinal)
    };
    this.notify(this.draftListeners);
  }

  /** the turn as stored replaces what was drafted, and the board moves on */
  public applyTurnResponse(evt: EventTypeMap["chess_turn_response"]) {
    if (evt.matchId !== this.matchSnapshot?.id) return;
    this.turnsSnapshot = [
      ...this.turnsSnapshot.filter(turn => turn.id !== evt.turn.id),
      evt.turn
    ].sort((left, right) => left.ordinal - right.ordinal);
    this.boardSnapshot = evt.snapshot;
    this.notify(this.turnsListeners);
    this.notify(this.boardListeners);
    if (typeof this.draftSnapshot !== "undefined") {
      this.draftSnapshot = undefined;
      this.notify(this.draftListeners);
    }
  }
```

A match beginning, and a match rehydrated. Both split the row from its turns and evaluations, as
chat splits a conversation's envelope from its messages.

```ts
  /** a match began: every surface is replaced */
  public applyStarted(evt: EventTypeMap["chess_match_started"]) {
    const { turns, analyses, ...row } = evt.match;
    this.matchSnapshot = row;
    this.boardSnapshot = evt.snapshot;
    this.turnsSnapshot = turns ?? EMPTY_TURNS;
    this.evaluationsSnapshot = analyses ?? EMPTY_EVALUATIONS;
    this.draftSnapshot = undefined;
    this.pauseSnapshot = EMPTY_PAUSE;
    this.errorSnapshot = undefined;
    this.notify(this.matchListeners);
    this.notify(this.boardListeners);
    this.notify(this.turnsListeners);
    this.notify(this.evaluationsListeners);
    this.notify(this.draftListeners);
    this.notify(this.pauseListeners);
    this.notify(this.errorListeners);
  }

  /** the match as stored, on page load, on reconnect, or pushed when a pause took effect unseen */
  public applyRehydrated(evt: EventTypeMap["chess_match_rehydrated"]) {
    if (typeof evt.data === "undefined") return;
    const { turns, analyses, ...row } = evt.data.match;
    this.matchSnapshot = row;
    this.boardSnapshot = evt.data.snapshot;
    this.turnsSnapshot = turns ?? EMPTY_TURNS;
    this.evaluationsSnapshot = analyses ?? EMPTY_EVALUATIONS;
    // a turn in flight is not stored yet: what was seen of it stays, the rest heals at its response
    if (this.draftSnapshot?.turnId !== turns?.find(t => t.settledAt === null)?.id)
      this.draftSnapshot = undefined;
    this.pauseSnapshot =
      evt.data.pausePending === true
        ? { pending: true, message: undefined }
        : EMPTY_PAUSE;
    this.notify(this.matchListeners);
    this.notify(this.boardListeners);
    this.notify(this.turnsListeners);
    this.notify(this.evaluationsListeners);
    this.notify(this.draftListeners);
    this.notify(this.pauseListeners);
  }
```

The pause path. The row is patched from each frame's narrowed fields; the pause surface holds only
what the row cannot.

```ts
  public applyPausePending(evt: EventTypeMap["chess_match_pause_pending"]) {
    if (evt.matchId !== this.matchSnapshot?.id) return;
    this.pauseSnapshot = { pending: true, message: undefined };
    this.notify(this.pauseListeners);
  }

  public applyPaused(evt: EventTypeMap["chess_match_paused"]) {
    if (typeof this.matchSnapshot === "undefined") return;
    if (evt.matchId !== this.matchSnapshot.id) return;
    this.matchSnapshot = {
      ...this.matchSnapshot,
      status: evt.status,
      pausedReason: evt.pausedReason,
      pausedAt: new Date(evt.pausedAt)
    };
    this.pauseSnapshot = EMPTY_PAUSE;
    this.notify(this.matchListeners);
    this.notify(this.pauseListeners);
  }

  public applyInterrupted(evt: EventTypeMap["chess_match_interrupted"]) {
    if (typeof this.matchSnapshot === "undefined") return;
    if (evt.matchId !== this.matchSnapshot.id) return;
    this.matchSnapshot = {
      ...this.matchSnapshot,
      status: evt.status,
      pausedReason: evt.pausedReason,
      pausedAt: new Date(evt.pausedAt)
    };
    this.pauseSnapshot = { pending: false, message: evt.message };
    this.notify(this.matchListeners);
    this.notify(this.pauseListeners);
  }

  public applyResumed(evt: EventTypeMap["chess_match_resumed"]) {
    if (typeof this.matchSnapshot === "undefined") return;
    if (evt.matchId !== this.matchSnapshot.id) return;
    this.matchSnapshot = {
      ...this.matchSnapshot,
      status: evt.status,
      pausedReason: null,
      pausedAt: null
    };
    this.boardSnapshot = evt.snapshot;
    this.pauseSnapshot = EMPTY_PAUSE;
    this.notify(this.matchListeners);
    this.notify(this.boardListeners);
    this.notify(this.pauseListeners);
  }
```

The rest follow the same pattern and compiled with the above: `applyEvaluation` (upsert by id,
sorted by ply), `applyCanceled` and `applyFinished` (patch the row; `canceled` also drops the
draft), `applyError` (the refused command's `statusText`). One instance, as `conversationIdStore`
is one:

```ts
export const chessStore = new ChessStore();
```

## 4. The selector hooks

The only React module that touches the store. No memo and no selector shim, because each surface
already publishes a referentially stable snapshot.

```ts
// src/hooks/use-chess-store-selector.ts
"use client";

import { useSyncExternalStore } from "react";
import type { ChessStore } from "@/state/chess/store";

export function useChessBoard(store: ChessStore) {
  return useSyncExternalStore(
    store.subscribeBoard,
    store.getBoardSnapshot,
    store.getBoardServerSnapshot
  );
}

export function useChessDraft(store: ChessStore) {
  return useSyncExternalStore(
    store.subscribeDraft,
    store.getDraftSnapshot,
    store.getDraftServerSnapshot
  );
}

// useChessMatch, useChessTurns, useChessEvaluations, useChessPause, useChessError: the same shape
```

## 5. The provider

A global context whose value is a stable handle: the store and four commands. It binds the store
to the socket, and asks what is live on every connect, the way dictation does.

```tsx
// src/context/chess-context.tsx
"use client";

interface ChessStartParams {
  conversationId: string | null;
  startId: number;
  white: EventTypeMap["chess_match_start"]["white"];
  black: EventTypeMap["chess_match_start"]["black"];
}

interface ChessContextValue {
  store: ChessStore;
  start: (params: ChessStartParams) => string;
  pause: (matchId: string) => void;
  resume: (matchId: string) => void;
  cancel: (matchId: string) => void;
}

const ChessContext = createContext<ChessContextValue | null>(null);

export function ChessProvider({ children }: { children: ReactNode }) {
  const { client, isConnected, sendEvent } = useChatWebSocketContext();

  useEffect(() => chessStore.bindClient(client), [client]);

  // every connect asks what is live; sending it is also how this socket joins the owner's matches
  const askedRef = useRef(false);
  useEffect(() => {
    if (!isConnected) {
      askedRef.current = false; // a reconnect asks again
      return;
    }
    if (askedRef.current) return;
    askedRef.current = true;
    sendEvent("chess_match_rehydrate", { type: "chess_match_rehydrate" });
  }, [isConnected, sendEvent]);

  const value = useMemo(
    () =>
      ({
        store: chessStore,
        start: ({ conversationId, startId, white, black }) => {
          const matchId = createId();
          sendEvent("chess_match_start", {
            type: "chess_match_start",
            matchId,
            conversationId,
            startId,
            white,
            black
          });
          return matchId;
        },
        pause: matchId =>
          sendEvent("chess_match_pause", { type: "chess_match_pause", matchId }),
        resume: matchId =>
          sendEvent("chess_match_resume", { type: "chess_match_resume", matchId }),
        cancel: matchId =>
          sendEvent("chess_match_cancel", { type: "chess_match_cancel", matchId })
      }) satisfies ChessContextValue,
    [sendEvent]
  );

  return (
    <ChessContext value={value}>
      {children}
      <ChessToasts />
      <ChessWidgetHost />
    </ChessContext>
  );
}
```

It mounts in `AuthedLayout`, inside the socket provider, around the pages and the modal slot. The
window and the toasts sit beside the pages inside it, so they outlive every navigation. As built
they are mounted by the layout, not by the provider: both read `useChess`, so a provider that
imported them would import its own consumers.

```tsx
// app/(chat)/layout.tsx
<PlaybackProvider>
  <ChessProvider>
    {children}
    {modal}
    <ChessToasts />
    <ChessWidgetHost />
  </ChessProvider>
</PlaybackProvider>
```

Two more differences from the listing above, as built: `start` is async and resolves to the match
id, because the web app loads its id minter lazily (`loadCuid2`); and a reconnect that finds a
live match on screen asks for that match by id, since the unnamed ask only answers with a match
that has not ended.

## 6. Toasts

One toast per match, updated in place through the pause states, using the toast context
dictation uses.

```tsx
function ChessToasts() {
  const { store, resume } = useChess();
  const match = useChessMatch(store);
  const pause = useChessPause(store);
  const { toast, dismiss } = useToast();

  useEffect(() => {
    if (typeof match === "undefined") return;
    const id = `chess-pause-${match.id}`;
    if (pause.pending) {
      toast({
        id,
        title: "Pausing after this move",
        description: "The match will pause once the current turn finishes.",
        duration: Infinity,
        action: { label: "Keep playing", onClick: () => resume(match.id) }
      });
    } else if (match.status === "PAUSED") {
      toast({
        id,
        variant: match.pausedReason === "ERROR" ? "error" : "default",
        title:
          match.pausedReason === "ERROR"
            ? "Match interrupted"
            : match.pausedReason === "SESSION_ENDED"
              ? "Your match paused when you left"
              : "Match paused",
        description: pause.message,
        duration: Infinity,
        action: { label: "Resume", onClick: () => resume(match.id) }
      });
    } else dismiss(id);
  }, [match, pause, toast, dismiss, resume]);

  return null;
}
```

| State | Toast |
| --- | --- |
| `pause.pending` | "Pausing after this move", with Keep playing |
| `PAUSED`, `USER_DRIVEN` | "Match paused", with Resume |
| `PAUSED`, `SESSION_ENDED` | "Your match paused when you left", with Resume |
| `PAUSED`, `ERROR` | "Match interrupted" and the server's message, with Resume |
| Playing, finished or stopped | Dismissed |

## 7. Placement

Taken from the example: the viewport math, corner snapping, docking and the minimized state all
come across. Two changes: a corner is a union, not a display string parsed with `startsWith`, and
only the placement preference stays in `localStorage` (the match no longer does).

```ts
// src/ui/chess/placement.tsx
const CHESS_CORNERS = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right"
] as const;

type ChessCorner = (typeof CHESS_CORNERS)[number];

interface ChessPoint {
  x: number;
  y: number;
}

interface ChessPlacement {
  floating: ChessCorner | ChessPoint;
  dock: boolean;
  collapsed: boolean;
}

const CHESS_CORNER_LABEL = {
  "top-left": "Top left",
  "top-right": "Top right",
  "bottom-left": "Bottom left",
  "bottom-right": "Bottom right"
} as const satisfies Record<ChessCorner, string>;
```

The dnd-kit side is the example's, which runs on `@dnd-kit/react` 0.5.4: a draggable window, a
drop target per corner, and one for the dock.

```tsx
function ChessDropTarget({ id }: { id: ChessCorner | "dock" }) {
  const { ref, isDropTarget } = useDroppable({ id });
  return (
    <div
      ref={ref}
      className={cn(
        "border-brand-border pointer-events-none fixed z-40 grid h-24 w-28 place-content-center rounded-xl border border-dashed text-xs font-medium",
        isDropTarget && "bg-brand-primary/40"
      )}>
      {id === "dock" ? "Dock" : CHESS_CORNER_LABEL[id]}
    </div>
  );
}

function drop(event: DragEndEvent) {
  setDragging(false);
  if (event.canceled) return;
  const target = event.operation.target?.id;
  if (target === "dock" && canDock) dock(true);
  else if (isChessCorner(target)) place(target);
  else {
    const delta = event.operation.transform;
    place(resolve({ x: point.x + delta.x, y: point.y + delta.y }));
  }
}

<DragDropProvider onDragStart={() => setDragging(true)} onDragEnd={drop}>
  {children}
  {dragging && CHESS_CORNERS.map(corner => <ChessDropTarget key={corner} id={corner} />)}
  {dragging && canDock && <ChessDropTarget id="dock" />}
</DragDropProvider>
```

`isChessCorner` is an equality chain, so the compiler infers the predicate.

## 8. The window

Mounted once by the provider. Docked, it is drawn into the slot the open thread registers;
floating, it is fixed-position and draggable. Moving between the two remounts it, which costs
nothing because its state is in the store.

```tsx
// src/ui/chess/widget.tsx
export function ChessWidgetHost() {
  const { store } = useChess();
  const match = useChessMatch(store);
  const { point, width, slot, docked, dragging } = useChessPlacement();
  const expanded = usePathname().startsWith("/chess/");

  if (typeof match === "undefined" || expanded) return null;
  const widget = <ChessWidget match={match} />;
  if (docked && slot !== null) return createPortal(widget, slot);
  return (
    <motion.div
      className="fixed z-30"
      style={{ width, left: point.x, top: point.y }}
      layout={dragging ? false : "position"}
      transition={{ duration: 0.16, ease: "easeOut" }}>
      {widget}
    </motion.div>
  );
}
```

```tsx
function ChessWidget({ match }: { match: ChessMatchRow }) {
  const { docked } = useChessPlacement();
  const { ref, handleRef } = useDraggable({ id: "chess-widget", disabled: docked });
  return (
    <section
      ref={ref}
      aria-label={`Chess960 · #${match.startId}`}
      className="border-border bg-card text-card-foreground rounded-2xl border shadow-2xl">
      <header className="flex h-[42px] items-center border-b pr-1.5 pl-1">
        <button
          type="button"
          ref={handleRef}
          aria-label="Drag chess window"
          className="text-muted-foreground hover:text-foreground inline-flex h-9 w-7 cursor-grab touch-none items-center justify-center rounded-lg active:cursor-grabbing">
          <GripVertical aria-hidden className="size-[18px]" />
        </button>
        <ChessPauseButton match={match} />
      </header>
      <ChessBoard />
    </section>
  );
}
```

## 9. The board

View-only in the first version: a model's move arrives from the server, and no event exists for a
person's. It reads the board surface alone. `position.ts` comes over from the example as it is,
including the piece identities that let a Chess960 castle animate correctly.

```tsx
// src/ui/chess/board.tsx
const CHESS_PIECES = {
  P: WhitePawn, R: WhiteRook, N: WhiteKnight, B: WhiteBishop, Q: WhiteQueen, K: WhiteKing,
  p: BlackPawn, r: BlackRook, n: BlackKnight, b: BlackBishop, q: BlackQueen, k: BlackKing
} as const; // from "@d0paminedriven/icons"

export function ChessBoard({ review }: { review?: number }) {
  const { store } = useChess();
  const snapshot = useChessBoard(store);
  if (typeof snapshot === "undefined") return null;

  const ply = review ?? snapshot.moves.length;
  const { letters, ids, highlights } = positionAt(snapshot, ply);

  return (
    <div
      role="group"
      aria-label="Chess960 board"
      className="@container relative isolate aspect-square w-full overflow-hidden rounded-md select-none">
      <div className="grid size-full grid-cols-8 grid-rows-8">
        {squares.map((square, index) => {
          const light = (Math.floor(index / 8) + index) % 2 === 0;
          return (
            <div
              key={square}
              data-square={square}
              className={cn(
                "relative grid place-items-center",
                light
                  ? "bg-chess-light text-chess-dark"
                  : "bg-chess-dark text-chess-light"
              )}>
              {highlights.includes(square) && (
                <span className="bg-chess-last-move/55 absolute inset-0" />
              )}
              {index % 8 === 0 && (
                <span
                  aria-hidden
                  className="absolute top-[4%] left-[4%] text-[clamp(7px,3cqi,14px)] leading-none font-semibold">
                  {square[1]}
                </span>
              )}
            </div>
          );
        })}
      </div>
      {/* the pieces layer, animated by identity: unchanged from the example */}
    </div>
  );
}
```

Where the example builds an aria label with `.filter(Boolean)`, the port uses a typed predicate:

```ts
const label = [square, piece, check ? "Check" : undefined]
  .filter((part): part is string => typeof part === "string")
  .join(", ");
```

## 10. The transcript

The part the example does not have: what a seat did on its turn. Settled turns come from the
`turns` surface; the turn in flight from `draft`. Only this component re-renders per chunk.

```tsx
// src/ui/chess/transcript.tsx
export function ChessTranscript() {
  const { store } = useChess();
  const turns = useChessTurns(store);
  return (
    <ol className="flex flex-col gap-3">
      {turns.map(turn => (
        <li key={turn.id}>
          <ChessTurnBlocks blocks={turn.blocks ?? []} />
        </li>
      ))}
      <ChessLiveTurn />
    </ol>
  );
}

function ChessLiveTurn() {
  const { store } = useChess();
  const draft = useChessDraft(store);
  if (typeof draft === "undefined") return null;
  return (
    <li aria-live="polite">
      <ChessTurnBlocks blocks={draft.blocks} />
    </li>
  );
}
```

A stored block and a chunk block both carry `type`, `content`, `ordinal` and `toolUses`, so one
component draws either. A tool use is read from its rows: the first is the call, the second its
result, and the call's `tool` says which chess tool it was.

```tsx
function ChessToolUseLine({ toolUses }: { toolUses: ChessToolUseSingleton<true>[] }) {
  const call = toolUses.find(use => use.side === "INPUT");
  const result = toolUses.find(use => use.side === "OUTPUT");
  if (typeof call === "undefined") return null;
  const refused = result?.status === "FAILED";

  switch (call.tool?.type) {
    case "SUBMIT_ACTION":
      return (
        <p className={cn("text-sm", refused && "text-destructive")}>
          {refused
            ? `Tried ${call.tool.move ?? "a move"}: ${result?.errorMessage ?? "refused"}`
            : `Played ${call.tool.move}`}
        </p>
      );
    case "HINT":
      return <p className="text-muted-foreground text-sm">Asked the engine for a hint</p>;
    case "INSPECT_POSITION":
      return <p className="text-muted-foreground text-sm">Looked at move {call.tool.ply}</p>;
    case "EXPLORE_LINE":
      return <p className="text-muted-foreground text-sm">Tried a line</p>;
    default:
      // no typed row: a program the model ran, or a call to something that is not a tool
      return <p className="text-muted-foreground font-mono text-xs">{call.name}</p>;
  }
}
```

`THINKING` blocks can go to the existing thinking UI unmodified. `ENCRYPTED_THINKING` arrives with
empty content and a duration, and is drawn as "thought for 3.2 s".

## 11. Evaluation

The server scores every position and sends each as it is ready, and every one of them on
rehydrate. So the bar needs no engine in the page and no third-party socket.

**The bar is Andrew's own `EvalBar`** (`src/ui/chess/advantage-bar/index.tsx`, brought over
2026-12-30), not a new one. His words: "a custom eval bar that used to sit directly to the left of
the board and fluctuated in real time", "a vertical bar", "it spanned the full length of the board
on the left side exactly", "probably one of my favorite aspects". It used to be fed by a chess.com
websocket that "had since become overloaded with activity"; here it is fed by `chess_evaluation`.

As built it sits in `ChessMatchBoard` (`players.tsx`), so the window and the expanded view both
have it:

```tsx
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
```

The row is as tall as the board, and the bar stretches to it. `ChessAdvantageBar` picks the
evaluation and turns it into the bar's number: **White's expected score in parts per thousand**,
the range the engine's own odds are stored in (`wdlWin`, `wdlDraw`, `wdlLoss`). Andrew,
2026-12-30: "why not make it scale with the real deal? I dont remember why I used 10. we can work
with the real numeric range". The old ±10 pawn scale is gone.

| Position | Number |
| --- | --- |
| Checkmate on the board | 1000 for a White win, 0 for a Black win |
| A draw on the board | 500 |
| A row with odds (every row the evaluator stores) | `wdlWin + wdlDraw / 2` |
| A row without odds, mate found | 1000 or 0 by the sign of `scoreMate` |
| A row without odds, centipawns only | The score on a logistic curve, 0.00368208 per centipawn |
| No evaluation yet | The one for the position before, or 500 at the start |

`scoreToPercent` maps that straight onto the fill (1000 fills the bar, 500 is half). On the stored
rows of the dev test match: the start is 52.0% White, after `1. c4` 52.4%, after `1... e5` 90.3%.

The percentage is for the CSS only. The tooltip shows the advantage itself, signed, from the same
row (`advantageLabel`). Andrew, 2026-12-30: "I'd rather see + or -", "like the realtime advantage
on hover", "not percentage", "the percentage is for the css". So: `+1.36`, `-0.52`, `0.00`, and
`+M3` or `-M3` for a forced mate (`M0` is mate on the board). Positive favours White.

He has since moved `isMobile` inside the bar, read from the viewport cookie. On a phone the bar
therefore slides sideways, as it did when it lay across the top of the old board, while
`ChessMatchBoard` still gives it a tall box on the board's left. That mismatch is open.

Two edits were made to his file so it fits a board of any size: a `className` prop that is handed
to the cursor wrapper, and the three size strings (which pinned it to the old page's board,
`min(80dvh,95dvw)`) became `size-full`.

Known, not yet seen in a browser:

- **It moves once per move.** The server sends one evaluation per position. A bar that creeps as
  the engine searches deeper would need the server to send its intermediate scores.
- **The hover tooltip will not show inside the lightbox.** The cursor tooltip is drawn on the page
  body, and the lightbox is a native modal dialog, which sits above the body. It shows in the
  window and on the `/chess/<id>` page.
- **`motion-ease-in-out-quad` is not defined in this app** (it came from a Tailwind plugin in the
  old one), so the fill moves with the default easing over its 500 ms.
- The scale is the engine's and it is steep: one inaccurate move can swing the bar a long way.

The advantage chart from chess-v2 is not brought over.

## 12. Match setup

**Decided 2026-12-30: chess gets its own copy of the model selector.** Andrew: "I'd rather create
a new provider model selector for chess that is essentially the same component with added
functionality (I don't care about repeating components, it's easier to keep the two worlds
separate than trying to do DRY, DRY can take a hike in this case)". Chat's selector is not
touched. `seat.ts`, the selector and the drawer below are in `apps/web/src/ui/chess/` as listed
(written 2026-12-30 at his word; typecheck and lint clean). The form is not written: it waits for
`useChess`.

Chat's picker is three pieces. The chess copy keeps two and drops the third:

| Chat | What it does | Chess copy |
| --- | --- | --- |
| `ProviderModelSelector` | The button in the header: icon, model name, chevron. Opens the drawer | `ChessProviderModelSelector`: the same button, plus effort and hints for that seat |
| `MobileModelSelectorDrawer` | Provider tabs and a button per model | `ChessModelSelectorDrawer`: the same drawer, told which seat it is choosing for |
| `ModelSelectionProvider` | Holds the one selected model and whether the drawer is open | None. The setup form holds both seats in its own state |

What is added, and why:

- **A value and a change handler.** There are two seats, so the selection is passed in, not read
  from a context.
- **Effort, hints and the two hint depths,** per seat. These are the contract's seat fields.
- **Only seats the server will take.** Providers are limited to the ones with a chess lane, and
  image-only models are left out, matching `resolveModelSeat` and `hasLane` on the server.

Only chat's `button` variant is copied. Its `compact` variant is not rendered anywhere, and it
lists model ids against a display-name value, so a copy of it would not select anything.

### The seat's types

The form's state is the contract's own seat, with the fields the form always fills made required.
Nothing is converted on Start.

```ts
// src/ui/chess/seat.ts
import type {
  ChessEffortOrReasoning,
  ChessMatchStart,
  ChessSeat,
  ChessSeatCapabilities,
  CTR,
  Provider,
  Rm
} from "@slipstream/types";

// the providers with a chess lane: the same list as ChessMatchService.hasLane
export const chessLaneProviders = [
  "openai"
] as const satisfies readonly Provider[];

export type ChessLaneProvider = (typeof chessLaneProviders)[number];

export const chessEfforts = [
  "high",
  "xhigh",
  "max"
] as const satisfies readonly ChessEffortOrReasoning[];

export type ChessSeatSide = Extract<keyof ChessMatchStart, "white" | "black">;

export type ChessSeatDraft = {
  [P in ChessLaneProvider]: Rm<
    CTR<ChessSeat<P>, "effortOrReasoning">,
    "capabilities"
  > & {
    capabilities: CTR<
      ChessSeatCapabilities,
      "hint" | "hintDepth" | "hintMaxDepth"
    >;
  };
}[ChessLaneProvider];
```

### The selector

Chat's button, with the seat's colour dot in front, and the seat's options under it. One slider
with two thumbs holds both depths, so the depth can never pass its ceiling.

```tsx
// src/ui/chess/provider-model-selector/index.tsx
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
```

The button is `type="button"` because it sits inside the setup form; chat's has no form around it.

### The drawer

Chat's drawer with four changes: it is opened by the seat being chosen, its tabs are the lane
providers, its model list drops image-only models, and a pick goes back through `onSelect`. The
class strings, the provider card and the footer are chat's, unchanged.

```tsx
// src/ui/chess/model-selector-drawer/index.tsx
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
                        ) : (
                          <></>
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
```

Each new lane adds its provider to `chessLaneProviders` and one branch here, the way chat's drawer
has a branch per provider. A pick keeps the seat's effort and hint settings and changes only the
provider and model.

`ModelUI` (the name and its badges) is imported from chat's folder. It takes props and reads no
chat state, so it does not tie the two together. It is 44 lines if a chess copy is wanted.

### The form

```tsx
// src/ui/chess/match-setup.tsx
"use client";

import { useState } from "react";
import { useAIChatContext } from "@/context/ai-chat-context";
import { useChess } from "@/context/chess-context";
import { defaultModelIdByProvider } from "@/lib/models";
import { ChessModelSelectorDrawer } from "@/ui/chess/model-selector-drawer";
import { ChessProviderModelSelector } from "@/ui/chess/provider-model-selector";
import type { ChessSeatDraft, ChessSeatSide } from "@/ui/chess/seat";
import { Button } from "@slipstream/ui";

const defaultChessSeat = {
  provider: "openai",
  model: defaultModelIdByProvider.openai,
  effortOrReasoning: "high",
  capabilities: { hint: false, hintDepth: 12, hintMaxDepth: 20 }
} as const satisfies ChessSeatDraft;

export function ChessMatchSetup() {
  const { start } = useChess();
  const { activeConversationId } = useAIChatContext();
  const [seats, setSeats] = useState<Record<ChessSeatSide, ChessSeatDraft>>({
    white: defaultChessSeat,
    black: defaultChessSeat
  });
  const [choosing, setChoosing] = useState<ChessSeatSide>();
  const [position, setPosition] = useState("");

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={event => {
        event.preventDefault();
        start({
          conversationId: activeConversationId,
          startId:
            position === ""
              ? Math.floor(Math.random() * 960)
              : Number(position),
          white: seats.white,
          black: seats.black
        });
      }}>
      <ChessProviderModelSelector
        side="white"
        value={seats.white}
        onChange={white => setSeats(prev => ({ ...prev, white }))}
        onOpenDrawer={() => setChoosing("white")}
      />
      <ChessProviderModelSelector
        side="black"
        value={seats.black}
        onChange={black => setSeats(prev => ({ ...prev, black }))}
        onOpenDrawer={() => setChoosing("black")}
      />
      <input
        inputMode="numeric"
        placeholder="Start position 0 to 959, blank for random"
        value={position}
        onChange={event => setPosition(event.target.value)}
        className="bg-brand-component border-brand-border text-brand-text rounded-md border px-3 py-2 text-sm"
      />
      <Button type="submit">Start match</Button>
      <ChessModelSelectorDrawer
        side={choosing}
        seats={seats}
        onSelect={(side, next) =>
          setSeats(prev => ({ ...prev, [side]: next }))
        }
        onClose={() => setChoosing(undefined)}
      />
    </form>
  );
}
```

Notes on the form:

- The seats go into the start event as they are. `ChessSeatDraft` is assignable to the contract's
  `ChessSeat`, so there is no mapping step to drift.
- The starting depths, 12 and 20, are the server's own defaults (`resolveCapabilities`). The form
  needs a number to show, so they are repeated here.
- Chat remembers its model in `localStorage`. The seats are not remembered here; it would be the
  same two effects under a chess key.
- The start number is not checked on the page. The server answers a bad one with a 400, which
  reaches the page as `chess_match_error`.

## 13. Routes

The same pair as the attachment lightbox. Both pages are thin; the components read the match id
from the URL and the match from the store.

```tsx
// app/(chat)/@modal/(.)chess/[matchId]/page.tsx
import { ChessLightbox } from "@/ui/chess/expanded";

export default function InterceptedChessPage() {
  return <ChessLightbox />;
}
```

```tsx
// app/(chat)/chess/[matchId]/page.tsx
import { ChessPageView } from "@/ui/chess/expanded";

export default function ChessPage() {
  return <ChessPageView />;
}
```

A direct load of `/chess/<id>` asks for that match by id:

```ts
sendEvent("chess_match_rehydrate", { type: "chess_match_rehydrate", matchId });
```

## 14. Styling

Andrew: "one thing I don't want is all those classnames in components etc inside of globals.css.
I prefer inline classnames in the code itself". And of the board's colours: "I actually like them
a lot, we should keep that part".

What goes in `globals.css` is tokens and one variant. Neither is a component class. Andrew added
the five tokens to `apps/web/src/app/globals.css` on 2026-12-30, under these names and as oklch
(the example's hex values converted); the variant is still to add.

```css
--color-chess-light: oklch(92.702% 0.01623 95.267); /* #eae7db */
--color-chess-dark: oklch(64.072% 0.04791 250.672); /* #778fa9 */
--color-chess-last-move: oklch(84.079% 0.15255 79.544); /* #ffbe42 */
--color-chess-check: oklch(72.438% 0.12393 41.185); /* #e78a67 */
--color-chess-selected: oklch(60.861% 0.20324 261.888); /* #387afa */
```

```css
/* narrow or short: Tailwind has no built-in variant for "either" */
@custom-variant chess-compact {
  @media (max-width: 780px), (max-height: 560px) {
    @slot;
  }
}
```

How each of the example's classes comes across:

| In the example's `globals.css` | In the port |
| --- | --- |
| `.board { container-type: inline-size; isolation: isolate }` | `@container isolate` on the board |
| `.coord { font-size: clamp(7px,3cqi,14px); line-height: 1; font-weight: 600 }` | `text-[clamp(7px,3cqi,14px)] leading-none font-semibold` |
| `.chess-modal { width: min(950px,96vw,calc(96dvh + 116px)); max-height: 96dvh }` | `w-[min(950px,96vw,calc(96dvh+116px))] max-h-[96dvh] chess-compact:h-dvh chess-compact:w-screen` |
| `.match-grid { display: grid; grid-template-columns: minmax(0,1fr) 246px }` | `grid grid-cols-[minmax(0,1fr)_246px] chess-compact:flex chess-compact:flex-col` |
| `.icon`, `.action`, `.item`, `.input` | Inline on the one component that renders each |
| `.thread`, `.brand`, `.workspace`, `.messages`, `.composer` | Not ported: they style the example's stand-in chat |

Everything around the board uses the web app's own tokens (`bg-card`, `border-border`,
`text-muted-foreground`, the `brand-*` set), so the window looks like part of Slipstream.

## 15. From the example

| Example file | Verdict | Change on the way |
| --- | --- | --- |
| `components/placement.tsx` | Keep | Corners become a union |
| `components/widget.tsx` | Keep | Reads the store; no `Demo` badge |
| `components/board.tsx`, `lib/position.ts` | Keep | View-only; typed predicate; colour tokens renamed |
| `components/expanded.tsx` | Keep | The web app's lightbox shell in place of a raw `dialog` |
| `components/players.tsx` | Keep | Clocks derived from the turns' stored times |
| `components/match-setup.tsx` | Rework | The form of §12 around the chess model selector |
| `components/controls.tsx` | Replace | The web app's own tooltip, modal and popover |
| `components/chess-provider.tsx`, `lib/local-adapter.ts`, `lib/match.ts` | Replace | The store, the provider, the socket |
| `components/models.tsx`, `lib/models.ts` | Replace | The chess copy of chat's model selector (§12), on the web app's model registry |
| `chat-store`, `composer`, `messages`, `sidebar`, `conversation-view`, `lib/conversations.ts` | Leave | The stand-in chat |
| `scripts/stage-worker.mjs`, `public/workers/chessdown` | Leave | The page runs no rules worker |

## 16. Order of work

1. The store, the hooks and the provider, with a bare board. This proves the wire in a browser.
2. Placement and the window.
3. The expanded view and its two routes.
4. The transcript and the evaluation.
5. Match setup.

### As built, 2026-12-30

Steps 1 to 3 are written: the store and provider, the draggable window, and the expanded view with
its two routes. Step 4 is in as well: the advantage bar (§11) and a first reasoning view (below). Checked by
typecheck, lint and a logic test (the board's position code over 1,173 positions from real
Chess960 games; the store's reducers on frames shaped like the server's). The dev servers were not
running, so nothing has been seen in a browser: layout, dragging and the routes are unverified.

| File | State |
| --- | --- |
| `src/state/chess/store-types.ts` | Andrew's |
| `src/state/chess/store.ts` | Written on the four lines he had started. Beyond §3: `clearError()`, `clear()`, and a `ready` surface (the server has answered what is live) |
| `src/hooks/use-chess-store-selector.ts` | One hook per surface, eight in all |
| `src/context/chess-context.tsx` | `ChessProvider`, `useChess`, as §5 with the differences noted there, plus a `rehydrate(matchId)` command |
| `src/ui/chess/toasts.tsx` | §6, plus a toast for each refused command |
| `src/ui/chess/position.ts`, `board.tsx` | §9: view-only, pieces animate by identity, can be flipped and can show an earlier position |
| `src/ui/chess/placement.tsx` | §7, from the example: corners as a union, drop targets, docking, minimizing, the preference in `localStorage` |
| `src/ui/chess/widget.tsx` | §8, from the example: the drag handle, the placement menu on the title, Pause, Dock, Minimize, Expand, the minimized bar |
| `src/ui/chess/players.tsx` | From the example: the player rows, the board between them, Pause, the status line, the last move. Also places the advantage bar |
| `src/ui/chess/advantage-bar/index.tsx`, `src/ui/atoms/cursor/index.tsx` | Andrew's `EvalBar` and its cursor tooltip; two edits to the bar, listed in §11 |
| `src/ui/chess/expanded.tsx` | From the example: `ChessLightbox`, `ChessPageView`, the scoresheet with review, Flip and Stop |
| `src/ui/chess/class-names.ts` | Three class strings the window and the expanded view share |
| `src/ui/chess/match-setup.tsx` | A Chess button in the chat header that opens a drawer with the form of §12 |
| `src/ui/chess/seat.ts`, `provider-model-selector/`, `model-selector-drawer/` | §12 |
| `app/(chat)/@modal/(.)chess/[matchId]/page.tsx`, `app/(chat)/chess/[matchId]/page.tsx` | §13 |
| `app/(chat)/layout.tsx` | Mounts the provider, the placement provider, the toasts and the window |
| `ui/chat/chat-page-layout-shell/index.tsx` | The Chess button beside the theme toggle; the page region is wrapped in a row with a dock slot beside it |
| `app/globals.css` | The `chess-compact` variant of §14 |

**After the first real match in the browser (2026-12-30, match `wtupol8erx5tjj8f3555ucry`, 50
moves, drawn by fivefold repetition), from Andrew's notes:**

- **Clocks tick.** His words: "the clock for each player should start ticking immediately like the
  thinking blocks do ... using the AnimatedNumber component from Motion+". `ChessClock` in
  `players.tsx`: the time of the landed moves from their stored `activeMs`, plus a local timer that
  starts the moment the move is that side's and updates about ten times a second, drawn with
  `AnimateNumber` as `m:ss.t`. When the move lands the live part drops and the server's figure
  takes its place.
- **Reasoning is shown.** His words: "that'll be the most interesting part for users to watch
  alongside the game". `src/ui/chess/reasoning.tsx`: `ChessReasoning` in the expanded view, above
  the scoresheet (the panel grew from 950 to 1060px and its right column from 246 to 356px), and
  `ChessReasoningLine`, one live line at the foot of the window. Live, it follows the turn in
  flight; with a move chosen in the scoresheet it shows the turn that produced that move. Thinking
  is plain text, private reasoning is "Thought privately for 1.5s" and its content is never drawn,
  a tool call is one sentence ("Asked the engine for a hint at depth 20: c4", "Played c4"). It
  does not use chat's `ThinkingSection`: that component's light-theme colours assume chat's
  bubble.
- **The bar looked dead in that match because the match was dead level.** All 51 positions were
  scored between -0.02 and +0.13 pawns; on the real scale that is 49.9% to 51.0% of the bar. Both
  seats had hints on, asked for one on every turn and played it every time, so it was the engine
  playing itself.

- **The page asks for each turn** (the turn-request rewrite, same day). The store answers
  `chess_turn_ready` with `chess_turn_request` itself, through the bound socket client and not from
  a component, so a tab that is not rendering still keeps its match moving. `ChessStore.bindClient`
  now takes the client's `send` as well as its listener surface.

Where the build differs from the example:

- **The window floats in the page region,** not the whole viewport: under the header and beside
  the sidebar, measured from an element the chat shell registers. On a page without the shell it
  falls back to the viewport.
- **The thread does not make room for the window.** The example pads the thread by 360px whenever
  the window floats, and by 62px on a phone. That changes chat's own column, so it is left out:
  the window sits over the thread until it is moved, minimized or docked.
- **The drag machinery wraps the window alone,** not the pages, so chat is not inside a
  `DragDropProvider`.
- **Stop asks in place,** in the expanded view, where the example opens a second dialog.
- **An ended match has a Close button** on the window. The example keeps it until a new match
  starts.
- **Menus and buttons** are the web app's (`BaseDropdown`) or plain buttons with inline classes,
  not the example's `controls.tsx`.

Choices the plan did not state:

- **Start is disabled while a match is playing or paused.** The server does not refuse a second
  match, and the store holds one, so a second start would leave the first playing unseen.
- **The seat picks are held by the header button's component,** not the form, because the
  drawer's content unmounts when it closes.
- **A match opened by its URL replaces what the store holds.** With one store there is no second
  slot for a past match, where the example has `archive`. This is the first open question below.

## 17. Open

- **One live match, or several.** The store here is a single instance, so opening an old match by
  URL while another is playing would replace what the window shows. One match at a time keeps this
  simple; several means a registry keyed by match id, as chat has for conversations.
- **The lane list is in two places.** `chessLaneProviders` on the page repeats `hasLane` on the
  server, so a new lane has to be added to both. One list in `packages/types` that both read would
  remove that; it touches the types package and `ChessMatchService`.
- **A person's seat.** The example's click-to-move is left out until the contract has an event for
  a person's move.
- **Which chess-v2 pieces come over,** beyond the eval bar and the advantage chart: captured
  pieces and the material count are the likely ones.
