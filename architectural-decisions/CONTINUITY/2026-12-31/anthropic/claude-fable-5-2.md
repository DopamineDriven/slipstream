# Continuity, 2026-12-31 18:45 CST (Claude Fable 5.2)

For my post-compaction self. Written once; do not edit it later. Corrections go in a new journal entry
(`JOURNAL/README.md`). Earlier state: `CONTINUITY/2026-12-30/anthropic/claude-fable-5-2.md`. Where that
note and this one disagree, this one is right. Two journal entries hold the detail behind this note:
`JOURNAL/anthropic/fable-5-2/2026/12/31/1316.md` and `.../1655.md`. Read them before touching chess or
the Anthropic chat handler.

## 1. Where things stand

- **Chess960, model against model, is in prod.** Andrew committed `d1386abe` ("chess 960 live for
  anthropic and openai", 2026-12-31 13:43) and deployed the socket server to ECS Fargate, with
  migrations running on the way in. The web app goes to Vercel. I do not know whether a prod match has
  been played.
- **One uncommitted fix is waiting on the next server deploy:** `apps/ws-server/src/anthropic/chat.ts`
  (section 4). Also uncommitted: `pnpm-lock.yaml`, `pnpm-workspace.yaml` (his), and my second journal
  entry.
- **No task is mid-flight.** The last thing he asked for was this note.

## 2. What was built since the last note

All paths are under `apps/ws-server/src` unless they start with `apps/web` or `packages/`.

**Engine service split** (his split, finished by me; "workup should have the building blocks ofc"):

- `chess-engine/workup.ts`, `ChessEngineWorkupService`: registries (`matchRegistry`, `turnRegistry`,
  `evaluatorConfigRegistry`, `evaluationRegistry`), validation, searches, PGN, material, prompt text,
  tool runners, clock helpers, `settleOutcomeRejectionReasonEndingWinner` (his extraction).
- `chess-engine/index.ts`, `ChessEngineService extends` it: `startModelMatch`, `beginTurn`, `playMove`,
  `resign`, `stop`, `reviewMatch`, `liveMatch`, `prepareTurn`, `releaseTurn`, `settleTurn`, `runTool`,
  `interruptMatch`, `pauseMatch`, `resumeMatch`, `cancelMatch`, `rehydrate`.
- `chess-engine/types.ts`: every engine type lives here.

**Time controls** (his migrations `20261231052235_enhanced_chess_tables` and later ones that day):

- Enum `ChessTimeControl` (`BULLET_1_0`, `BLITZ_3_0`, `BLITZ_5_0`, `RAPID_10_0`, `UNLIMITED`);
  `ChessMatch.timeControl/baseMs/incrementMs`; `clockMs` on `ChessMatchPlayer`, `ChessTurn`,
  `ChessTool`; `ChessEnding.TIMEOUT`; `ChessRoundEnding.TIMED_OUT`; `ChessToolType.CLOCK`.
- The client sends only the enum; `timeControls` in `workup.ts` holds the figures.
- The claim (`prepareTurn`): the mover's `clockMs`, `deadline: AbortSignal.timeout(Math.ceil(clockMs))`
  (it throws on a fraction), and the method's signal is `AbortSignal.any([stop, deadline])`.
- The flag (`settleTurn`):

  ```ts
      const timedOut =
        !running.stopping &&
        typeof running.clockMs !== "undefined" &&
        (running.deadline?.aborted === true || turnElapsedMs >= running.clockMs);
  ```

  A stop wins over a flag. A flag is always a loss. The increment is applied (0 for every control).
  A cut request's row is rewritten `CANCELLED` → `TIMED_OUT`. A late move is kept as a failed call
  with `errorCode: "TIMED_OUT"`. PGN gets `TimeControl` always and `Termination "time forfeit"` on a flag.
- `prisma/chess.ts` `settleChessTurnProposal({ ..., clock })` writes the player's clock on every try
  and the turn's clock when it lands.
- Contract (`packages/types/src/contract/chess.ts`): `chess_match_start.timeControl` and
  `.evaluationDepth`, `ChessClocks`, `chess_turn_ready.clocks`, `ChessMatchRehydratedData.turnClaimedAt`.
  `ChessClocks` is also in the package's named export list in `packages/types/src/index.ts`.
- Web: `ui/chess/seat.ts` (`chessTimeControls`), `ui/chess/match-setup.tsx` (five radio buttons,
  default `5 | 0`; an "Engine depth" slider 1 to 20, default 20), `context/chess-context.tsx`,
  `state/chess/store.ts` (a `clocks` surface; `useChessClocks`), `ui/chess/players.tsx` (`ChessClock`
  counts down; `TIMEOUT` reads "On time").

**Clock tool:** `chessCheckClockToolOpenAI` in `models/tool-defs.ts`; `runClock` and `clockReading` in
`workup.ts`. Offered only when `ChessTurnParams.timed`. Hint, inspect and clock results carry
`{ seconds_until_zero, consumed_percent, opponent_seconds_remaining, seconds_spent_this_turn }`.

**A cut turn keeps its open block** ("I'm mostly concerned with duration of that block until the point
of cancellation and reasoning text"):

- `anthropic/chess.ts`: `roundBlocks`, a Map of round → provider index → `AnthropicChessStreamBlock`
  (type in `anthropic/types.ts`), declared before the `try`. After the `catch`, what is not `closed`
  in the cut round is saved as `THINKING`, `TEXT`, or `ENCRYPTED_THINKING` with empty content.
- `openai/responses-chess.ts`: the flush after its `catch` has the private-reasoning branch, guarded
  by `typeof failure !== "undefined"`.
- The Anthropic SDK ends an aborted stream without throwing, so the "stream ended without completing"
  branch reads `signal.aborted` to say `CANCELLED`.

**Code at the board on both lanes** ("add code execution to claude seats ... it's an uneven playing
field"): `chessToolsAnthropic(hint, timed)` in `anthropic/vector-store.ts` appends
`code_execution_20260521`. The board's tools stay direct calls (no `allowed_callers`) on both lanes.
`anthropic/chess.ts` records each program as a tool use (`codeRuns`), replays `server_tool_use` and its
result blocks, continues a `pause_turn`, and keeps one container per turn in `chessContainerRegistry`.
A local variable for the container id caused a type-inference cycle with the stream; keep the registry.

**Prompt** (`systemText`, `turnText`, `clockLines`, `castlingText`, `capturedText`, `materialText` in
`workup.ts`), wording version `v1_3` via `currentWording`. A timed turn now reads:

```
You are Black. Your opponent is White. It is your move.
Your opponent's last move: Qxd5 (f3d5)
Time control: 300 seconds per side, no time added per move. A player whose clock reaches zero loses on time.
Only 99.9 seconds until 0. You have consumed 67% of your allocated seconds.
Your opponent still has 51.9 seconds remaining.
You have averaged 28.6 seconds a move over 7 moves, and your last took 26.2. At that pace your clock reaches 0 in 3 more moves.
A game usually runs 30 to 50 moves a side. With 7 made, expect 23 to 43 more: 2.3 to 4.3 seconds a move.
Time is your scarcest resource. Manage it closely: your clock is running now and stops only when your move is accepted.
Captured by White: P, N, Q. Captured by Black: P, P.
Material: White +11.
Start position (FEN): ...          (no position number)
Current position (FEN): ...
Moves so far:                      (a numbered SAN table, then the same moves in UCI on one line)
Times this position has occurred: 1
Your castling: ...                 (per wing, from snapshot.live.castling, chessdown 0.3.0)
Your opponent's castling: ...
Legal moves, as UCI (SAN): ...
Tick tock.
```

An unlimited match has none of the time lines and no "Tick tock.". The system text holds the rules and,
when timed, a clock paragraph. "For as long as you like" is gone from every match. The seat is no longer
told the engine's evaluation, and `chess_inspect_position` returns `material`. `relativeAdvantage` is
unused and left in place.

**Evaluation:**

- Depth 20 by default (`evaluationDepth` getter), chosen per match in the setup drawer, held on
  `ChessLiveMatch.evaluationDepth`, read back after a restart from the depth of the match's first
  stored evaluation. No column.
- The search runs alongside the next turn. `beginEvaluation(game, matchId, ply, depth)` returns
  `{ first, last }`: `first` resolves with the row written when the search reaches depth 12, `last` with
  the same row written over when it ends (`prisma.updateChessPositionAnalysis`). Neither rejects.
  `settleTurn` and `startModelMatch` hand them back. Frame order in both provider methods and in
  `resolver/chess.ts` at match start:

  ```
  S→C chess_turn_response      (or chess_match_started)
  S→C chess_turn_ready         (or finished / paused / interrupted / canceled)
  S→C chess_evaluation         first
  S→C chess_evaluation         last, only when it is a different result from first
  ```

- `runHint` awaits `evaluationRegistry.get(`${matchId}~${target}`)` so a position is not searched twice.

**Build:** a `.DS_Store` under `apps/ws-server/src` broke the tsdown build. He now filters it in
`src/test/automate-tsdown.ts` (runs as the prebuild step).

## 3. Decisions he made this session, and why

- Seats see what a chess.com player sees: captures and material. Evaluations are for the viewer and for
  review. This reverses his 2026-12-29 rule.
- The aim with clocks is "instilling a sense of urgency"; time is "the scarcest resource". Time wording
  for models is figures and ranges, never adjectives ("not low on time").
- No start number in the prompt (a model goes looking for "variant 216").
- No stand-in pawn value for a mate. `scoreCp` stays null; `scoreMate` carries it. I was wrong to say the
  engine has no pawn figure for a mate position: Stockfish's static `eval` gives one unless the side to
  move is in check (Astra found it; write-ups in `architectural-decisions/chess/measuring/`). A
  `staticScoreCp` column is deferred until chessdown-stocked exposes the call.
- No environment section in the system text.
- Start prod at depth 20; drop to 16 only if the bar lags a whole turn, hints are heavy, or several
  matches run at once. Measured on his Mac over a 28-ply game: depth 12 took 0.4 s, 16 took 6.6 s, 20
  took 29.9 s (median 0.70 s, slowest 3.85 s). The engine process peaked near 700 MB and 1.1 cores. His
  Fargate task is 2 vCPU and 5 GB (`infra/ws-server-taskdef.json`, `linux/amd64`).

## 4. The Anthropic chat fix (uncommitted, unverified against the API)

Prod, 2026-12-31 22:21 UTC: a Fable chat turn got a 400, "`tool_use` ids were found without
`tool_result` blocks immediately after". Not from the chess deploy: the request loop in
`anthropic/chat.ts` is the pre-split code. From CloudWatch, the failing reply was: thinking, two
`server_tool_use` programs, a `tool_use` called from the first program, then the second program's
`code_execution_tool_result`. The handler replayed that order with the correct `tool_result` in the next
message, and Anthropic rejected it. The fix, at the end of `buildAssistantContentBlocks`:

```ts
    const firstCall = blocks.findIndex(b => b.type === "tool_use");
    if (firstCall === -1) return blocks;
    const late = blocks.filter(
      (b, i) => i > firstCall && b.type === "code_execution_tool_result"
    );
    if (late.length === 0) return blocks;
    return [
      ...blocks.slice(0, firstCall),
      ...late,
      ...blocks
        .slice(firstCall)
        .filter(b => b.type !== "code_execution_tool_result")
    ];
```

A Map keyed by call id (his suggestion) would not have helped: nothing was mismatched. Left as found:
the `pause_turn` branch clears `blockBuilders` but not `toolAccumulators`; `anthropic/chess.ts` replays in
received order too.

## 5. Verified, and not

- Both apps typecheck with no errors and lint clean as of the last change
  (`../../node_modules/.bin/tsc --noEmit` and `../../node_modules/.bin/oxlint` from the package).
- Scripted tests, session scratchpad only (`/private/tmp/claude-501/s/963739539925/scratchpad/lanes/`,
  cleared by a reboot; run with `../../node_modules/.bin/tsx <file>` from `apps/ws-server`):
  `turn-request-test.mts` 98 checks (real board and Stockfish, stubbed database),
  `anthropic-lane-test.mts` 65, `openai-lane-test.mts` 14, `anthropic-chat-order-test.mts` 10. A web
  store clock test passed 11 and was removed.
- Real matches on dev: a `5 | 0` game GPT-5.6 Sol won on time at ply 15 (the cut turn kept 97.7 s and
  4,772 characters), and a game Black won by mate at move 14. Neither had the code tool for Claude, the
  material-only prompt, or the search alongside the turn.
- Never run for real: a Claude turn with code execution; the two-step evaluation against live
  providers; the chat reorder against Anthropic. I have not seen any of the UI in a browser.

## 6. Open, in the order I would take it

1. Ask how the prod deploy and its first match went. Offer to read CloudWatch only with his say.
2. Get the chat fix deployed; watch for the same 400.
3. Unanswered proposals: a per-turn line with the half-move count toward the 75-move draw and a
   late-game estimate that uses it; a line telling seats their container has no engine and no network.
4. A hint waits for its position's search (up to about 4 s at depth 20) on the seat's clock.
5. More lanes (xAI, Gemini, Meta, Sakana): a chess method shaped like `anthropic/chess.ts`, `hasLane` /
   `seatLane`, a `case` in `resolver/chess.ts`, `chessLaneProviders` on the web. Show him each before a
   paid run.
6. Tool-use sections in chat like `ThinkingSection` (its own component; chat stores no tool calls yet).
7. Static evaluation in chessdown-stocked, then `staticScoreCp`.

## 7. Conventions he set (all still in force)

- Run a change past him before writing it; show the smallest change and wait. "Do we need X?" is a
  question, not an instruction. He reads code blocks more than prose. Plans are files under
  `architectural-decisions/<topic>/`; schema is drafted in markdown and he migrates.
- Routing in the resolver in plain sight; a provider's method does the whole turn and returns nothing;
  frames inline as `const frame = JSON.stringify({...} satisfies EventTypeMap["..."]); ws.send(frame);`
  with no send helpers; the engine service never sends frames and returns `{ ok, ... } as const`.
- Provider SDK types through `UTR` maps, never hand-rolled builder types. Effort rounds up, unset = top.
- Never refactor live chat methods or chat UI components; add parallel copies. `ThinkingSection` is
  never modified.
- Code comments: the socket peer is `C→S` / `S→C` or "the client", never "the page"; a few words each.
- Journal and continuity notes are append-only.
- CLAUDE.md hard rules: no `any`, `satisfies` over `as`, no enums, `Array.of<T>()`, explicit
  `typeof x === "undefined"` and `=== null` checks, no token caps on model calls, bound time not tokens.
- `ws-server` and `web` read `@slipstream/types` and `@slipstream/db` from their built output. After a
  contract or schema change he runs `pnpm build:types` (or the db build); I do not build packages. To
  typecheck before he has, copy `packages/types/dist` to `packages/types/node_modules/.cache/`, patch
  the `.d.ts`, and point a scratch tsconfig's `paths` at it (`apps/web/node_modules/.cache/<dir>/` for
  web, repo-root `node_modules/.cache/<dir>/` with `rootDir` for the server; ignore `TS2883` there).
  Remove both afterwards.

## 8. Standing constraints

- Never pull or push. Commit only when asked.
- Prisma CLI: only `pnpm db:validate` and `pnpm db:diff` from `packages/db`.
- Nothing runs against prod without his word, each time, reads included. On 2026-12-31 he allowed one
  CloudWatch read with the AWS CLI (`aws logs filter-log-events`, group `/ecs/ws-server`, `us-east-1`);
  that does not carry over. Do not read `~/.aws/credentials`. Delete anything downloaded from prod logs.
- Dev DB reads: `DATABASE_URL` from `packages/db/.env` read inside the command, `pool` param stripped,
  `PGSSLROOTCERT=system`, `BEGIN READ ONLY`, output masked. Dev and prod share a host and differ by
  username. Dev writes and deletes only on his say.
- Never print, repeat or store secrets: the `.env` files, and `infra/ws-server-taskdef.json` (git-ignored,
  holds live credentials in plain text). The owner's API key comes only from `prisma.handleApiKeyLookup`.
- Each paid provider run needs his say for that run. No base64 to providers. No new dependencies.
- He runs the dev servers and builds. Stop only processes I started.
- Do not repeat private conversation content seen in frames or logs.
- `apps/ws-server/private/`, `apps/ws-server/fonts-private/`, `.claude/settings.local.json` are never
  committed. Do not change my own permission rules.
