"use client";

import type { DragEndEvent } from "@dnd-kit/react";
import type { ReactNode } from "react";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState
} from "react";
import { cn } from "@/lib/utils";
import { useDroppable } from "@dnd-kit/react";

export const CHESS_CORNERS = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right"
] as const;

export type ChessCorner = (typeof CHESS_CORNERS)[number];

export const CHESS_CORNER_LABEL = {
  "top-left": "Top left",
  "top-right": "Top right",
  "bottom-left": "Bottom left",
  "bottom-right": "Bottom right"
} as const satisfies Record<ChessCorner, string>;

const CHESS_DOCK = "dock";

interface ChessPoint {
  x: number;
  y: number;
}

interface ChessPlacementPreference {
  floating: ChessCorner | ChessPoint;
  dock: boolean;
  collapsed: boolean;
  /** on a small screen the window starts minimized; this is the owner opening it there */
  compactOpen: boolean;
}

/** the region the window may float in: the page under the header, beside the sidebar */
interface ChessBounds {
  left: number;
  top: number;
  width: number;
  height: number;
  viewportWidth: number;
}

const PLACEMENT_KEY = "slipstream:chess:placement";

const DEFAULT_PLACEMENT = {
  floating: "top-right",
  dock: false,
  collapsed: false,
  compactOpen: false
} as const satisfies ChessPlacementPreference;

const UNMEASURED = {
  left: 0,
  top: 0,
  width: 0,
  height: 0,
  viewportWidth: 0
} as const satisfies ChessBounds;

function isChessCorner(value: unknown) {
  return (
    value === "top-left" ||
    value === "top-right" ||
    value === "bottom-left" ||
    value === "bottom-right"
  );
}

function readPlacement() {
  const raw = localStorage.getItem(PLACEMENT_KEY);
  if (raw === null) return DEFAULT_PLACEMENT;
  let item: unknown;
  try {
    item = JSON.parse<unknown>(raw);
  } catch {
    return DEFAULT_PLACEMENT;
  }
  if (typeof item !== "object" || item === null || !("floating" in item))
    return DEFAULT_PLACEMENT;
  const flags = {
    dock: "dock" in item && item.dock === true,
    collapsed: "collapsed" in item && item.collapsed === true,
    compactOpen: "compactOpen" in item && item.compactOpen === true
  };
  const { floating } = item;
  if (isChessCorner(floating))
    return { ...flags, floating } satisfies ChessPlacementPreference;
  if (
    typeof floating === "object" &&
    floating !== null &&
    "x" in floating &&
    "y" in floating &&
    typeof floating.x === "number" &&
    typeof floating.y === "number"
  )
    return {
      ...flags,
      floating: { x: floating.x, y: floating.y }
    } satisfies ChessPlacementPreference;
  return DEFAULT_PLACEMENT;
}

function useChessWindowPlacement() {
  // read once, on the client. Nothing drawn at hydration depends on it: the window waits for a match and a
  // measured region, and docking waits for the slot
  const [preference, setPreference] = useState<ChessPlacementPreference>(() =>
    typeof window === "undefined" ? DEFAULT_PLACEMENT : readPlacement()
  );
  const [slot, registerDock] = useState<HTMLElement | null>(null);
  const [area, registerArea] = useState<HTMLElement | null>(null);
  const [bounds, setBounds] = useState<ChessBounds>(UNMEASURED);
  const [dragging, setDragging] = useState(false);

  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    const measure = () => {
      const viewportWidth = Math.floor(viewport?.width ?? window.innerWidth);
      if (area === null) {
        // a page without the chat shell: the whole viewport
        setBounds({
          left: viewport?.offsetLeft ?? 0,
          top: viewport?.offsetTop ?? 0,
          width: viewportWidth,
          height: Math.floor(viewport?.height ?? window.innerHeight),
          viewportWidth
        });
        return;
      }
      const rect = area.getBoundingClientRect();
      setBounds({
        left: rect.left,
        top: rect.top,
        width: Math.floor(rect.width),
        height: Math.floor(rect.height),
        viewportWidth
      });
    };
    measure();
    const resize = new ResizeObserver(measure);
    if (area !== null) resize.observe(area);
    window.addEventListener("resize", measure);
    viewport?.addEventListener("resize", measure);
    viewport?.addEventListener("scroll", measure);
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", measure);
      viewport?.removeEventListener("resize", measure);
      viewport?.removeEventListener("scroll", measure);
    };
  }, [area]);

  const measured = bounds.width > 0;
  useEffect(() => {
    if (measured)
      localStorage.setItem(PLACEMENT_KEY, JSON.stringify(preference));
  }, [preference, measured]);

  const small = bounds.viewportWidth < 980;
  const inset = small ? 10 : 20;
  const top = bounds.top + inset;
  const freeHeight = bounds.height - 2 * inset;
  const canRestore = freeHeight >= 410 && bounds.width >= 300;
  const minimized =
    preference.collapsed || (small && !preference.compactOpen) || !canRestore;
  const width = Math.min(
    bounds.width - 2 * inset,
    minimized ? 308 : Math.min(small ? 280 : 320, freeHeight - 168)
  );
  // header 42, two players 42 each, footer 38, the reasoning line 28, and a board that is the width less 20 of
  // padding and 12 of advantage bar and gap
  const height = minimized ? 52 : width + 160;
  const canDock = !small && slot !== null && !minimized;
  const docked = canDock && preference.dock;
  const left = bounds.left + inset;
  const right = bounds.left + bounds.width - width - inset;
  const bottom = top + freeHeight - height;

  const resolve = (position: ChessCorner | ChessPoint) => {
    const point =
      typeof position === "string"
        ? {
            x: position.endsWith("right") ? right : left,
            y: position.startsWith("bottom") ? bottom : top
          }
        : position;
    return {
      x: Math.max(left, Math.min(point.x, right)),
      y: Math.max(top, Math.min(point.y, bottom))
    };
  };
  const point = resolve(preference.floating);

  const place = (floating: ChessCorner | ChessPoint) =>
    setPreference(old => ({ ...old, floating, dock: false }));
  const dock = (value: boolean) =>
    setPreference(old => ({ ...old, dock: value }));
  const minimize = (value: boolean) =>
    setPreference(old => ({
      ...old,
      collapsed: value,
      compactOpen: small ? !value : old.compactOpen
    }));

  const drop = (event: DragEndEvent) => {
    setDragging(false);
    if (event.canceled) return;
    const target = event.operation.target?.id;
    if (target === CHESS_DOCK && canDock) dock(true);
    else if (isChessCorner(target)) place(target);
    else {
      const delta = event.operation.transform;
      place(resolve({ x: point.x + delta.x, y: point.y + delta.y }));
    }
  };

  return {
    bounds,
    width,
    height,
    small,
    point,
    slot,
    registerDock,
    registerArea,
    preference,
    place,
    canDock,
    dock,
    docked,
    minimized,
    minimize,
    canRestore,
    dragging,
    setDragging,
    drop,
    resolve
  };
}

const ChessPlacementContext = createContext<
  ReturnType<typeof useChessWindowPlacement> | undefined
>(undefined);

/** Where the match window sits. Holds no drag machinery: that wraps the window alone, in `widget.tsx`. */
export function ChessPlacementProvider({
  children
}: Readonly<{ children: ReactNode }>) {
  const placement = useChessWindowPlacement();
  return <ChessPlacementContext value={placement}>{children}</ChessPlacementContext>;
}

export function useChessPlacement() {
  const placement = useContext(ChessPlacementContext);
  if (!placement) {
    throw new Error(
      "useChessPlacement must be used within <ChessPlacementProvider>"
    );
  }
  return placement;
}

function ChessDropTarget({ id }: { id: ChessCorner | typeof CHESS_DOCK }) {
  const { resolve, width, height, bounds } = useChessPlacement();
  const { ref, isDropTarget } = useDroppable({
    id,
    // the pointer inside the target, not the window's rectangle over it
    collisionDetector: ({ dragOperation, droppable }) => {
      const pointer = dragOperation.position.current;
      if (droppable.shape?.containsPoint(pointer) !== true) return null;
      return { id: droppable.id, priority: 1, type: 2, value: 1 };
    }
  });

  if (id === CHESS_DOCK) {
    return (
      <>
        <div
          ref={ref}
          data-target={id}
          style={{
            right: 4,
            top: bounds.top + bounds.height / 3,
            height: bounds.height / 3
          }}
          className={cn(
            "border-brand-primary/70 bg-brand-primary/10 text-foreground pointer-events-none fixed z-40 grid w-24 place-content-center rounded-xl border border-dashed text-xs font-medium",
            isDropTarget && "bg-brand-primary/40"
          )}>
          Dock
        </div>
        {isDropTarget && (
          <div
            className="border-brand-primary bg-brand-primary/10 pointer-events-none fixed z-30 rounded-xl border-2"
            style={{ right: 0, top: bounds.top, bottom: 0, width: 361 }}
          />
        )}
      </>
    );
  }

  const preview = resolve(id);
  return (
    <>
      <div
        ref={ref}
        data-target={id}
        style={{
          top: id.startsWith("top") ? bounds.top + 8 : undefined,
          bottom: id.startsWith("bottom") ? 8 : undefined,
          left: id.endsWith("left") ? bounds.left + 8 : undefined,
          right: id.endsWith("right") ? 8 : undefined
        }}
        className={cn(
          "border-brand-primary/70 bg-brand-primary/10 text-foreground pointer-events-none fixed z-40 grid h-24 w-28 place-content-center rounded-xl border border-dashed text-xs font-medium",
          isDropTarget && "bg-brand-primary/40"
        )}>
        {CHESS_CORNER_LABEL[id]}
      </div>
      {isDropTarget && (
        <div
          className="border-brand-primary bg-brand-primary/10 pointer-events-none fixed z-30 rounded-xl border-2"
          style={{ left: preview.x, top: preview.y, width, height }}
        />
      )}
    </>
  );
}

/** Shown while the window is being dragged: a target per corner, and one for the dock when there is room. */
export function ChessDropTargets() {
  const { canDock } = useChessPlacement();
  return (
    <>
      {CHESS_CORNERS.map(corner => (
        <ChessDropTarget key={corner} id={corner} />
      ))}
      {canDock && <ChessDropTarget id={CHESS_DOCK} />}
    </>
  );
}
