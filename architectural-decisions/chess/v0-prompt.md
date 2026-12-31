# Build Slipstream’s persistent Chess960 widget

Build a working, high-fidelity Next.js prototype of **picture-in-picture chess inside Slipstream**, a multi-model AI chat app. Open straight into a conversation in progress. Two models are playing chess in a small movable window while I chat with a third. Let me type, send, switch threads, start a fresh chat, dock the board, and expand it without losing a single move.

**Chess960 (Fischer Random) is the only variant.** Use it for every match, including the demo. Show the starting position number in the widget and expanded view, for example `Chess960 · #198`. Omit the variant selector.

The test that matters most is whether I can forget about the board for a minute, work in another conversation, then glance over and see how the game has progressed.

## Build the UI from scratch

Write custom React components using semantic HTML, Tailwind and native browser APIs. Do not install or import Base UI, Radix UI, shadcn/ui or other component kits, including prebuilt wrappers from a starter template. Use dnd-kit for drag and drop, Motion for animation, ChessDown for rules and `@d0paminedriven/icons` as the sole icon library.

- Build the sidebar, composer, selectors, controls, tooltips, confirmations and lightbox locally. Prefer native buttons, labeled selects and form controls. Give every interactive element a visible keyboard focus state.
- Use named imports from `@d0paminedriven/icons` throughout. Pair model names with their marks in the chat selector, seat pickers and player strips. Use `OpenAiIcon` for GPT, `ClaudeIcon` for Claude and `GeminiIcon` for Gemini. Update the mark when the selection changes.
- Use the same package for controls, including `GripVertical`, `Pause`, `Play`, `PanelRightClose`, `Minus`, `Expand`, `Cross2` and `SendMessage`. Hide decorative SVGs from assistive technology. Use a short text label if a suitable icon is missing.
- Show custom tooltips on hover and keyboard focus. Make them dismissible with Escape. Give each icon button its own accessible name so touch and screen reader users can identify the action without a tooltip.

## Design the first screen

- At 1440 × 900, show a restrained dark chat workspace. Use a collapsible 232px conversation sidebar, a 56px header with the current model selector and Chess button, a readable thread capped around 680px, and a multiline composer near the bottom. Leave a clear right margin for the floating match. Make the chat useful on its own.
- Start in a thread called “Planning a night shoot” with Gemini 3.1 Pro. Write a short, believable exchange about photographing a meteor shower. Include a compact assistant checklist and a follow-up in the composer. Seed two other threads with different content. New chat leads to a fresh empty conversation with a working composer. Keep drafts and streamed replies per thread.
- Float a **320px-wide chess window** in the upper right beneath the header, roughly 20px from the edge. The board should dominate the window. Give the frame a fine border, a soft shadow, modest corner radii and a grip that looks draggable. Use compact player strips with Black above and White below, the active player's elapsed time, a small turn indicator and the latest move in SAN. A subtle “Demo” label makes the simulation clear. Keep the persistent controls to pause/resume, dock/undock, minimize and expand. Label icon buttons accessibly and provide tooltips.
- Use Geist Sans and Geist Mono, deep ink surfaces with a faint blue undertone, near-white text, muted gray secondary text and precise blue accents. Give the board warm ivory and desaturated blue-slate squares, crisp SVG pieces, quiet coordinates inside edge squares, and a translucent amber highlight on the last move. Keep text and pieces upright when flipping. Avoid promotional copy, decorative gradients, dashboard tiles and excessive chrome.
- Animate moves and captures. During castling, animate the king and rook to their actual destinations, including swaps and cases where one piece stays put. Use Motion for short settles and transitions between views. Respect reduced motion. A move arriving while I type must never steal focus, change the conversation scroll position or interrupt a reply.

## Make the widget feel like part of the app

1. **Float.** Use [`@dnd-kit/react`](https://dndkit.com/react/quickstart/) with `DragDropProvider`, `useDraggable`, its `ref` and `handleRef`, and `useDroppable`. Only the title bar grip moves the window. Give controls, piece interactions and chat scrolling independent hit areas. On drag, reveal a right-hand dock target and subtle corner targets. Preview the pending placement. On release, use `event.operation.target?.id` for a deliberate drop, otherwise keep the free position. Restore the previous placement on cancellation. Keep the widget in bounds after resize, zoom or orientation changes. Let dnd-kit own the drag transform and Motion animate a separate wrapper.
2. **Dock.** A conversation registers an empty dock element outside its scrolling message list. Render the widget into it with `createPortal` from `react-dom`. Docking opens a right column and reflows the thread and composer. Undocking restores the last floating position. If the slot disappears, float until a suitable slot returns. Save the preferred placement separately from that fallback. Provide buttons for docking and corner placement without dragging.
3. **Minimize.** Collapse to a small movable strip showing whose move it is, the latest move and a restore button. Minimize keeps the match running. Highlight the result if the game ends while collapsed.
4. **Expand.** Open the same match over the current thread in a focused, accessible lightbox. Use a large square board, player strips, a compact two-column move list with move numbers, flip, pause/resume and a confirmed stop action. Selecting a past move reviews that position locally while play continues. Show “Back to live” with the number of newer moves. Escape, close and browser Back restore the exact prior presentation, scroll and focus. Forward reopens it. A direct match URL renders a standalone view. Show one interactive board at a time.
5. **Small screens.** At 390px wide, use a compact floating board or minimized strip and a full-screen expanded view. Hide docking when it would squeeze the conversation. Keep the composer, send button and drag handle reachable above the software keyboard and safe areas. Never force horizontal scrolling.

## One match across every view

Build this as a self-contained prototype with one simulated signed-in owner and at most one live match. Mock chat streaming and model decisions locally. Use real chess rules. No credentials, backend, database, external engine or paid calls.

- Use Next.js App Router. Put a client `ChessProvider` and a single widget host in the persistent `app/(chat)/layout.tsx` around `children` and `modal`. Keep the drag provider above both the draggable and its targets. Put match state, worker lifetime, scheduling, placement, orientation and review position above the pages. The portal only controls placement. Never key the provider by pathname or conversation ID.
- Route `/` into the seeded thread. Use `/chat/[conversationId]` for existing and fresh conversations. Follow Next's [intercepting routes](https://nextjs.org/docs/app/api-reference/file-conventions/intercepting-routes) and [parallel routes](https://nextjs.org/docs/app/api-reference/file-conventions/parallel-routes) patterns with `app/(chat)/@modal/(.)chess/[matchId]/page.tsx` and `app/(chat)/chess/[matchId]/page.tsx`. Supply a null `@modal/default.tsx` and null catch-all slot. Expand via a Next Link with `scroll={false}`. Keep the mini board hidden while expanded. A direct link should have a working return-to-chat action.
- Build a custom `ChessLightbox` around a native `<dialog>` for the intercepted route. Open it with `showModal()` after mount, label it with the match title, focus the close button and keep focus inside while open. Style the backdrop with `::backdrop`. Route the close button and the dialog's cancel event through one `router.back()` action. Prevent default cancellation and let route cleanup close the dialog without triggering another navigation. Restore focus to the expand control when the widget returns. Reuse the match content directly on the standalone page.
- Keep one typed local match adapter that can eventually be replaced by Slipstream’s shared WebSocket. Route events by `matchId`. The optional `conversationId` records where play began and never changes when switching threads. Keep commands for start, pause, resume, cancel, and rehydrate separate from incoming snapshots. Use `chess_match_started`, `chess_turn_response`, `chess_match_paused`, `chess_match_resumed`, `chess_match_finished`, `chess_match_canceled` and `chess_match_rehydrated` as the event names. Ignore stale match events.
- Persist the demo owner's active match ID, start number, accepted UCI history, players, clocks, status and widget placement locally. Restore after hydration by replaying moves through the worker. Preserve paused and finished matches. Opening an existing ID should never create a replacement match. Show an honest unavailable state for an unknown ID. No double starts or duplicate timers under React Strict Mode.

## Make the board genuinely playable

Use the browser worker from `@d0paminedriven/chessdown-wasm/worker` as the prototype's local rules authority. Production will receive server snapshots. Keep this distinction behind the adapter.

- Add a small Node script that resolves `@d0paminedriven/chessdown-wasm/package.json` then copies **both** `dist/worker.js` and `dist/worker.wasm` to `public/workers/chessdown/` before dev and build. Start `new ChessWorker("/workers/chessdown/worker.js")` on the client and await readiness. Terminate it when its owner unmounts. Handle startup failure with a visible retry. No mocked board fallback.
- Call `await chess.start(startId)` for all 960 positions, including #518 under the same Chess960 rules. Derive pieces from `snapshot.live.fen`, active color from `live.turn`, check from `live.check`, and legal choices from `live.legalMoves`. Map the twelve FEN piece letters to the named SVG components in `@d0paminedriven/icons`, from `WhitePawn` and `BlackPawn` through `WhiteKing` and `BlackKing`. Reuse that mapping in the promotion picker. No Unicode pieces.
- For the first visit, start Chess960 #198 (White back rank `QNBRKBNR`) with GPT-6.2 Sol as White and Claude Opus 5.6 as Black. Replay the first eight plies before showing the board. Continue this verified line one move every 4–6 seconds, starting with White castling.

  ```text
  e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6
  e1h1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8h8 h2h3 c6b8 d2d4 b8d7
  ```

- After the line, or after a deviation, let the simulated player choose deterministically from legal moves. Stop on a terminal `snapshot.status`. ChessDown supplies rules, the local simulation chooses moves. Guard every delayed move with the current match ID and running state. Call `await chess.play(move.uci, snapshot)` against the snapshot used to choose it. Commit only a `played` result. Cancel pending work on pause, stop or replacement. Ignore stale replies.
- Let me start a new match from the Chess button with two selectable seats, including “You”. Default to a random Chess960 start or let me enter a specific integer from 0 through 959. Save the selected number once per match so reloading never rerolls it. Confirm replacement of a live game.
- In a human seat support click/tap to select, legal destination indicators, keyboard play, promotion choice, en passant and Chess960 castling. When the king is selected, highlight each eligible rook as a castling target. Check for a legal castle before treating a tap on that rook as a change of selection. Submit the move's supplied king-to-rook UCI and use `kind.kingTo`, `kind.rookFrom` and `kind.rookTo` for its visual movement. Reject illegal moves without changing the position. Use `snapshot.moves` for SAN history and each move's FEN for review, with `snapshot.startFen` at ply zero.

## Match my workspace

Use Node 24+ and pnpm. Pin these versions in the standalone project's package.json. They match Slipstream's catalog baselines. Use the current React dnd-kit API and import Motion from `motion/react`. Skip legacy `@dnd-kit/core`, Motion drag, native video PiP and substitute chess packages.

```json
{
  "dependencies": {
    "@d0paminedriven/chessdown-wasm": "0.2.0",
    "@d0paminedriven/icons": "1.3.0",
    "@dnd-kit/react": "0.5.4",
    "clsx": "2.1.1",
    "geist": "1.10.0",
    "motion": "15.0.3",
    "next": "16.5.3",
    "react": "19.3.1",
    "react-dom": "19.3.1",
    "tailwind-merge": "3.7.3"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "4.3.5",
    "@types/node": "26.6.12",
    "@types/react": "19.3.4",
    "@types/react-dom": "19.3.0",
    "postcss": "8.5.35",
    "tailwindcss": "4.3.5",
    "tsx": "4.23.18",
    "typescript": "7.1.2"
  }
}
```

Configure Tailwind through `@tailwindcss/postcss` and `@import "tailwindcss"`. Use strict TypeScript with `noUncheckedIndexedAccess`, discriminated unions and `satisfies`. Avoid `any`, unchecked casts, TypeScript enums and suppressed type errors. If the environment blocks a package or version, report the exact issue before substituting anything.

## Verify before handing it back

Check the manifest and imports for unwanted UI dependencies. Using only the keyboard, open the lightbox, tab through its controls, dismiss it with Escape and confirm focus returns to the widget without skipping a history entry.

Run type checking, a production build and a small `tsx` rules test with `ChessDown` from `@d0paminedriven/chessdown-wasm/threadless`. Check that #198 rejects `e2e5` at the start, accepts the 20-ply line and records both castles as `O-O`. For a Chess960-specific UI test, start #123 as White and select f1 then g1. This legal first-move castle swaps the king and rook. Verify the king lands on g1, the rook on f1 and the move list shows `O-O`.

Also test the actual browser worker, drag, dock, chat switching during a streamed reply, minimize, expand, Back, direct URL reload, pause/resume and a human move on desktop and mobile. Report what you actually exercised. Prioritize the uninterrupted chat-and-chess experience over extra features.
