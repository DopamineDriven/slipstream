# Chess960 time controls

Built 2026-12-30 on the schema of migration `20261231052235_enhanced_chess_tables`. The sections below are the draft as agreed; where the build differs,
this list is right and the draft is not.

## As built

- **Control.** `chess_match_start.timeControl` (`BULLET_1_0`, `BLITZ_3_0`, `BLITZ_5_0`,
  `RAPID_10_0`, `UNLIMITED`; omitted = `UNLIMITED`). The server reads the figures from
  `timeControls` in `chess-engine/workup.ts`. An unknown value is refused, `invalid_time_control`.
- **Clock.** `ChessLiveTurn` holds `clockMs`, `deadline` (`AbortSignal.timeout`) and `claimedAt`.
  The provider's method gets `AbortSignal.any([stop, deadline])`. `settleTurn` rules a flag on
  `deadline.aborted || elapsed >= clockMs`; a stop wins over it.
- **Flag.** `FINISHED`, `TIMEOUT`, the side not on move wins, always (no draw for a side that
  cannot mate). The mover's clock is written 0, the cut request's row becomes `TIMED_OUT`, a move
  that came late is kept as a failed call with `errorCode: "TIMED_OUT"`. PGN gains `TimeControl`
  on every match and `Termination "time forfeit"` on a flag.
- **Writes.** `settleChessTurnProposal` takes `clock`: `ChessMatchPlayer.clockMs` on every try,
  `ChessTurn.clockMs` when the turn lands or the match ends.
- **Frames.** `chess_turn_ready.clocks` from start, resume, rehydrate and both provider methods;
  `chess_match_rehydrated.data.turnClaimedAt`.
- **Tool.** `chess_check_clock`, no arguments, offered when `timed`; `runClock` in `workup.ts`,
  row type `CLOCK` with `clockMs`. Hint and inspect results carry `your_clock_seconds`.
- **Prompt, timed or not.** The turn text names the seat and its opponent, gives the opponent's
  last move, both sides' castling (`snapshot.live.castling`, chessdown 0.3.0), and the start as a
  FEN with no position number. Timed: the control and both clocks in seconds, the unit the tool
  answers in; the system text drops "for as long as you like". `clockText` in the draft below
  became `clockSeconds`.
- **Web client.** Five radio buttons in the setup drawer, default `5 | 0`. A `clocks` surface in
  the store (`useChessClocks`); `ChessClock` counts down from it and stops at zero; `TIMEOUT`
  reads "On time".
- **Wording.** New matches are stored under `v1_3` (`currentWording` in `workup.ts`) from
  2026-12-31. `v1_1` is the one timed match played before the urgency wording, the scoresheet
  table and the Claude code tool; `v1_2` covers those; `v1_3` drops the engine's evaluation from
  what a seat is told.
- **What a seat knows of the position, 2026-12-31 (his call: as a player on chess.com, who sees
  captures and material and gets evaluations only in review).** The turn text has
  `Captured by White: P, N, Q. Captured by Black: P, P.` and `Material: White +11.` in place of
  the evaluation line, from `snapshot.moves[].captured` and `materialBalance`. The inspect tool
  returns `material`, not an evaluation. Hints are unchanged. `relativeAdvantage` is now unused.
- **Evaluation alongside the next turn, 2026-12-31.** `settleTurn` and `startModelMatch` no longer
  wait for the search: `beginEvaluation` starts it and hands back `first` (the row written at
  depth 12) and `last` (the same row written over when the search ends). The provider methods
  and the resolver send `chess_turn_response`, then the next-step frame, then `chess_evaluation`
  once or twice. `evaluationRegistry` (`matchId~ply`) lets a hint wait for a search in flight
  and not search the position twice. Neither result rejects. A timed
  turn's last line is "Tick tock.", and the timed system text opens its clock paragraph with
  "Tick tock: your timer is running". "For as long as you like" is gone from every match, timed
  or not (his call, 2026-12-31). The one `v1_1` match on dev predates these last two edits and the
  Claude code tool.
- **Evaluation depth, 2026-12-31.** Chosen per match in the setup drawer (slider, 1 to 20, default
  20; `chess_match_start.evaluationDepth`), held on the live match and, after a restart, read
  back from the depth of the match's first stored evaluation. No column. Up from a fixed 12; a
  hint keeps its own depth. Measured on a 28-ply game: 29.9 s in all
  against 0.4 s, median 0.7 s a position, slowest 3.9 s. The search runs inside `settleTurn`, after
  the clock has stopped and before the move is sent, so the board and the next turn wait for it.
- **Time lines, 2026-12-31.** His brief: urgency, in figures, as ranges, no "low on time". A timed
  turn says: seconds until 0 and percent consumed; the opponent's seconds; the seat's average
  seconds a move and its last move, with the moves that pace still buys; and a per-move range
  from a game of 30 to 50 moves a side (`clockLines` in `workup.ts`). Every chess tool result
  carries the same figures as they stand at that moment (`clockReading().report`), so a later
  request in the turn is not reading the turn's opening numbers.
- **Code at the board.** Both lanes give a seat the provider's code container and keep the
  board's tools as direct calls: OpenAI `code_interpreter`, Anthropic `code_execution_20260521`
  (added 2026-12-31, his call, for a level field). One container per turn. A program is kept as a
  use with no typed row: its code, its output, its container. Anthropic: `codeRuns` and
  `chessContainerRegistry` in `anthropic/chess.ts`; a `pause_turn` reply is sent back as it is.
- **Left out on purpose.** The environment section from the pasted write-up, including its "no
  code execution" line: his call, 2026-12-30.
- **Aborted Anthropic stream.** The SDK ends it without throwing, so the method reads
  `signal.aborted` to call it `CANCELLED`; before 2026-12-31 a flagged turn's row said
  `INTERRUPTED`.

Checked by script: engine service 98, Anthropic method 65, OpenAI method 14, web store 11. First
timed match on dev, 2026-12-31: `BLITZ_5_0`, GPT-5.6 Sol beat Opus 4.6 on time at ply 15; the cut
turn kept 97.7 s and 4,772 characters of reasoning. Both
apps typecheck against the new contract.

## 1. What the untimed match did

Latest dev match: Claude Opus 4.6 (`max`, Black) against GPT-5.6 Sol (`xhigh`, White), no hints.
Seconds per move, from `ChessTurn.activeMs`:

| Move | White (GPT-5.6 Sol) | Black (Opus 4.6) |
| ---- | ------------------- | ---------------- |
| 1    | 77.6                | 37.3             |
| 2    | 33.4                | 45.2             |
| 3    | 63.6                | 81.5             |
| 4    | 7.4                 | 127.5            |
| 5    | 118.4               | 934.5            |
| 6    | 559.7               |                  |

Black's 934.5 s move was one request that wrote 44,789 output tokens, nearly all of it thinking.

The same pace under each control you named:

| Control | White flags on | Black flags on |
| ------- | -------------- | -------------- |
| 1 \| 0  | move 1         | move 2         |
| 3 \| 0  | move 4         | move 4         |
| 5 \| 0  | move 5         | move 5         |

So a clock by itself makes these two seats lose on time early; it only makes them play faster if
they act on being told the clock. Whether they do is not known and is what the first timed match
will show. For scale, the earlier GPT against GPT match with hints averaged 5.5 s a move: it would
have finished inside 3 | 0 and flagged around move 11 at 1 | 0.

## 2. The rules

1. A match has a `ChessTimeControl`: `BULLET_1_0`, `BLITZ_3_0`, `BLITZ_5_0`, `RAPID_10_0` or
   `UNLIMITED`. Each timed one is a base time per side and an increment; `2 | 1` later is one more
   enum value and one more line in the server's table.
2. A side's clock runs while its turn is claimed: from `prepareTurn` to `settleTurn`. It is the
   server's own `performance.now()` difference, the figure already taken as `turnElapsedMs`.
3. Everything inside the turn spends the clock: waiting on the provider, thinking, tool calls,
   and a try whose move was refused.
4. Nothing outside the turn spends it: the gap between turns, a pause, the socket being closed,
   the engine's evaluation after the move.
5. When the clock runs out mid-turn the provider call is ended by a wall-clock deadline and the
   match finishes: `FINISHED`, ending `TIMEOUT`, the other side wins. A move that arrives after
   the clock has run out is not played.
6. A landed move adds the match's `incrementMs` to the mover's clock. Every control offered now
   is `x | 0`, so that is 0 for the time being.
7. The seat is told the time control and both clocks at the start of every turn.
8. Everything a turn produced before its flag fell is saved: its requests, its reasoning, its
   tool calls, and the move that came too late (section 5a).
9. A timed seat can read the clocks mid-turn with a tool, and every other tool result carries
   its clock (section 5b).

A stop still wins over a flag; a pause asked for mid-turn still waits for the turn to settle.

## 3. Schema (draft)

```prisma
enum ChessEnding {
  CHECKMATE
  STALEMATE
  INSUFFICIENT_MATERIAL
  FIVEFOLD_REPETITION
  SEVENTY_FIVE_MOVES
  RESIGNATION
  TIMEOUT
}

enum ChessRoundEnding {
  COMPLETED
  NO_ACTION
  REFUSED
  INTERRUPTED
  CANCELLED
  /// Ended by the mover's clock running out.
  TIMED_OUT
}

enum ChessTimeControl {
  BULLET_1_0
  BLITZ_3_0
  BLITZ_5_0
  RAPID_10_0
  UNLIMITED
}

model ChessMatch {
  // ...
  timeControl ChessTimeControl @default(UNLIMITED)
  /// Time each side starts with. Null = untimed.
  baseMs      Float?
  /// Added to the mover's clock after each landed move. Null = untimed.
  incrementMs Float?
}

model ChessMatchPlayer {
  // ...
  /// Time left on this side's clock, written each time one of its turns settles. Null = untimed.
  clockMs Float?
}

model ChessTurn {
  // ...
  /// The mover's clock once this turn settled: what PGN writes as %clk. Null = untimed.
  clockMs Float?
}

enum ChessToolType {
  SUBMIT_ACTION
  INSPECT_POSITION
  EXPLORE_LINE
  HINT
  CLOCK
}

model ChessTool {
  // ...
  /// CLOCK: the caller's time left when it asked.
  clockMs Float?
}
```

`ChessTurn.clockMs` is what lets the client show the mover's clock from the landed turn it is
already sent, and gives the scoresheet and the PGN a clock per move later.

## 4. Contract (`packages/types/src/contract/chess.ts`)

```ts
/** ms left per side */
export type ChessClocks = {
  white: number;
  black: number;
};

/** C→S */
export type ChessMatchStart<
  T extends Lowercase<$Enums.Provider> = Lowercase<$Enums.Provider>,
  P extends Lowercase<$Enums.Provider> = Lowercase<$Enums.Provider>
> = {
  type: "chess_match_start";
  matchId: string;
  /** null = started outside a thread */
  conversationId?: string | null;
  startId: number;
  /** omitted = UNLIMITED */
  timeControl?: $Enums.ChessTimeControl;
  white: ChessSeat<T>;
  black: ChessSeat<P>;
};

export type ChessMatchRehydratedData = {
  match: ChessMatchSingleton<true>;
  snapshot: GameSnapshot;
  /** true = a pause was asked for and takes effect once the move in flight lands */
  pausePending?: boolean;
  /** epoch ms the turn in flight was claimed; omitted = none in flight */
  turnClaimedAt?: number;
};

/** S→C */
export type ChessTurnReady = {
  type: "chess_turn_ready";
  matchId: string;
  color: $Enums.ChessColor;
  ply: number;
  /** omitted = untimed */
  clocks?: ChessClocks;
};
```

No new event. A flag fall is `chess_match_finished` with `ending: "TIMEOUT"`.

## 5. Server

### `chess-engine/types.ts`

```ts
/** a provider request that did not end normally */
export interface ChessRoundFailure {
  ending: Include<
    $Enums.ChessRoundEnding,
    "REFUSED" | "INTERRUPTED" | "CANCELLED" | "TIMED_OUT"
  >;
  reason?: string;
}

/** a turn in flight */
export interface ChessLiveTurn {
  controller: AbortController;
  startedAt: number;
  /** epoch ms of the claim, for a rehydrate while the turn runs */
  claimedAt: number;
  /** a pause asked for while the turn ran; it takes effect when the turn settles */
  pausing: boolean;
  /** a stop asked for while the turn ran; nothing the turn submits is played */
  stopping: boolean;
  /** what the mover had left when the turn was claimed. Absent = untimed */
  clockMs?: number;
  /** fires when that time is spent. Absent = untimed */
  deadline?: AbortSignal;
}

/** the clocks as a seat is told them at the start of its turn */
export interface ChessTurnClock {
  baseMs: number;
  incrementMs: number;
  ownMs: number;
  opponentMs: number;
}
```

### `chess-engine/index.ts`: the claim

No timer callback and nothing to clear: the deadline is a signal of its own, joined to the stop's.
`AbortSignal.timeout` takes whole milliseconds only (it throws on `1.5`), hence the `Math.ceil`.

```ts
    const moverColor = snapshot.live.turn === "white" ? "WHITE" : "BLACK";
    const mover = live.match.players.find(p => p.color === moverColor);
    const clockMs =
      typeof mover === "undefined" || mover.clockMs === null
        ? undefined
        : mover.clockMs;
    const running: ChessLiveTurn = {
      controller: new AbortController(),
      startedAt: performance.now(),
      claimedAt: Date.now(),
      pausing: false,
      stopping: false,
      clockMs,
      deadline:
        typeof clockMs === "undefined"
          ? undefined
          : AbortSignal.timeout(Math.ceil(clockMs))
    };
    this.turnRegistry.set(key, running);
```

and in what `prepareTurn` returns:

```ts
        system: this.systemText(snapshot.live.turn, typeof clockMs !== "undefined"),
        turnText: this.turnText(
          this.turnContext(snapshot, advantage, this.turnClock(live.match, moverColor)),
          live.retryReason
        ),
        hint: player.capabilities?.hint === true,
        signal:
          typeof running.deadline === "undefined"
            ? running.controller.signal
            : AbortSignal.any([running.controller.signal, running.deadline])
```

The provider methods are handed one `signal` as before and do not change for this.

### `chess-engine/index.ts`: the settle

```ts
    const turnElapsedMs = performance.now() - running.startedAt;
    const turnActiveMs = turnElapsedMs;
    // the flag falls on the server's own measure of the turn; the deadline only ends the provider's call
    const flagged =
      typeof running.clockMs !== "undefined" &&
      (running.deadline?.aborted === true || turnElapsedMs >= running.clockMs);
    // a stop takes away the right to commit: what arrived late is not played. So does a fallen flag
    const failure = running.stopping
      ? ({ ending: "CANCELLED", reason: "the match was stopped" } as const)
      : flagged
        ? ({ ending: "TIMED_OUT", reason: "the clock ran out" } as const)
        : proposed;
```

`outcome` becomes `"TIMED_OUT"` through the existing `failure.ending` branch of
`settleOutcomeRejectionReasonEndingWinner` in `workup.ts` (its `OutcomeUnion` gains the value), and `only` is already
`undefined` whenever there is a failure, so a late move never reaches the board. The finish sits
beside resignation's and reuses its `winner` (the side not on move):

```ts
    const finish = resigning
      ? ({
          status: "FINISHED",
          ending: "RESIGNATION",
          winner,
          pgn: game.pgn([
            ...this.pgnTags(match),
            { name: "Result", value: winner === "WHITE" ? "1-0" : "0-1" }
          ])
        } as const)
      : outcome === "TIMED_OUT"
        ? ({
            status: "FINISHED",
            ending: "TIMEOUT",
            winner,
            pgn: game.pgn([
              ...this.pgnTags(match),
              { name: "Result", value: winner === "WHITE" ? "1-0" : "0-1" },
              { name: "Termination", value: "time forfeit" }
            ])
          } as const)
        : typeof ending === "undefined"
          ? undefined
          : ({
              status: "FINISHED",
              ending: ending.ending,
              winner: ending.winner,
              pgn: game.pgn(this.pgnTags(match))
            } as const);
```

The clock that is written, for a move, a failed try and a flag alike:

```ts
    const mover = match.players.find(
      p => p.color === (resigner === "white" ? "WHITE" : "BLACK")
    );
    const clock =
      typeof running.clockMs === "undefined" || typeof mover === "undefined"
        ? undefined
        : {
            playerId: mover.id,
            clockMs: flagged
              ? 0
              : running.clockMs -
                turnElapsedMs +
                (move === null ? 0 : (match.incrementMs ?? 0))
          };
```

It goes to `settleChessTurnProposal` as `clock`, which in the same transaction writes
`ChessMatchPlayer.clockMs` and `ChessTurn.clockMs` and returns the match with its players, so
`live.match` stays write-through. A request cut off by the flag has its row's ending written as
`TIMED_OUT` in place of the `CANCELLED` the provider method gave it.

What settle returns for the next turn gains the clocks:

```ts
    return {
      ...settledTurn,
      next: "turn_ready",
      color: snapshot.live.turn === "white" ? "WHITE" : "BLACK",
      ply: snapshot.live.ply,
      clocks: this.matchClocks(live.match)
    } as const;
```

```ts
  /** both clocks as the match's rows hold them; undefined for an untimed match */
  public matchClocks(match: CreateChessMatchRT) {
    const white = match.players.find(p => p.color === "WHITE")?.clockMs;
    const black = match.players.find(p => p.color === "BLACK")?.clockMs;
    if (typeof white !== "number" || typeof black !== "number") return undefined;
    return { white, black } as const;
  }
```

### `chess-engine/workup.ts`: what the seat is told

The system text's last sentence today is "You may reason and use your other tools for as long as
you like before you submit." A timed match says this in its place:

```ts
      (timed
        ? "This game is played on a clock. Your thinking and your tool calls all spend your time, " +
          "and a player whose clock reaches zero loses, so budget your time across the whole game."
        : "You may reason and use your other tools for as long as you like before you submit.")
```

and the turn text gains three lines:

```ts
    if (typeof context.clock !== "undefined") {
      const { baseMs, incrementMs, ownMs, opponentMs } = context.clock;
      lines.push(
        `Time control: ${this.clockText(baseMs)} per side, ${incrementMs > 0 ? `plus ${incrementMs / 1000}s per move` : "no time added per move"}. A player whose clock reaches zero loses on time.`,
        `Your clock: ${this.clockText(ownMs)} left. Opponent's clock: ${this.clockText(opponentMs)} left.`,
        "Your clock is running now and stops when your move is accepted."
      );
    }
```

```ts
  /** 154300 → "2:34" */
  public clockText(ms: number) {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }
```

`pgnTags` (also in `workup.ts`) gains `{ name: "TimeControl", value: "180+0" }`, or `"-"` for an
untimed match. `matchClocks` and `clockText` are building blocks and go in `workup.ts` too.

### The rest of the server

- `startModelMatch` takes `timeControl`, reads its figures from one table in `workup.ts`, and
  writes `timeControl`, `baseMs` and `incrementMs` on the match and `clockMs: baseMs` on both
  players. The client never sends the figures, so the three columns cannot disagree.

```ts
  protected get timeControls() {
    return {
      BULLET_1_0: { baseMs: 60_000, incrementMs: 0 },
      BLITZ_3_0: { baseMs: 180_000, incrementMs: 0 },
      BLITZ_5_0: { baseMs: 300_000, incrementMs: 0 },
      RAPID_10_0: { baseMs: 600_000, incrementMs: 0 },
      UNLIMITED: null
    } as const satisfies Record<
      $Enums.ChessTimeControl,
      { baseMs: number; incrementMs: number } | null
    >;
  }
```
- `resolver/chess.ts`: the three `chess_turn_ready` frames (start, resume, rehydrate) gain
  `clocks: this.chessEngine.matchClocks(match)`; rehydrate's data gains `turnClaimedAt`.
- `anthropic/chess.ts` and `openai/responses-chess.ts`: one field, `clocks: settled.clocks`, on the
  `chess_turn_ready` frame in the tail. Nothing else.

## 5a. Saved at a flag

`settleTurn` writes a turn's rows whether or not a move lands, and a flag goes through it: every
request row, every block that had closed, every hint and inspect call (written when they run),
and a submit call that arrived late (`FAILED`, "the clock ran out").

The block that is open when a stream is cut (by a flag, a stop or a provider breaking off) is
kept too, with its duration running to the cut. Built 2026-12-30, ahead of the clock itself:

| Open at the cut | Saved as |
| --------------- | -------- |
| Reasoning with text | `THINKING`, the text as far as it came |
| Reasoning the provider kept private | `ENCRYPTED_THINKING`, empty content, duration only |
| Text | `TEXT`, as far as it came |

- `anthropic/chess.ts`: `roundBlocks`, a Map of round → provider index → `AnthropicChessStreamBlock`
  declared before the `try`; what is not `closed` in the cut round is pushed after the `catch`.
- `openai/responses-chess.ts`: the flush of `activeBlock` after the `catch` gained the private
  reasoning branch.

Not kept: a tool call whose arguments were still streaming, the cut request's id and input tokens
(Anthropic has them from `message_start`), and output tokens of a cut request, which neither
provider sends before completion.

## 5b. The clock tool

A model has no sense of how long it has been thinking. Offered only in a timed match:

```ts
  public chessCheckClockToolOpenAI() {
    return {
      type: "function",
      name: "chess_check_clock",
      description:
        "Read the clocks. Returns the seconds you have left, the seconds your opponent has left " +
        "and the seconds this turn has run. Your clock keeps running while this is answered.",
      strict: false,
      parameters: {
        type: "object",
        properties: {},
        required: [],
        additionalProperties: false
      }
    } as const;
  }
```

```json
{ "your_clock_seconds": 161.3, "opponent_clock_seconds": 175.0, "turn_seconds": 18.7 }
```

- `runClock` is a building block in `workup.ts` beside `runHint` and `runInspect`; `runTool` in
  `index.ts` gains its `case`. It reads the claim: `running.clockMs - (performance.now() - running.startedAt)`.
- Its row is a `ChessTool` of type `CLOCK` with `clockMs`.
- Hint and inspect results gain `your_clock_seconds` in a timed match, so a seat that is already
  using a tool gets a reading without spending a call on it.
- `ChessTurnParams` gains `timed: boolean` beside `hint`, and the two tool-list builders take it.

## 6. Web client

- Setup drawer: one row of five buttons, `1 | 0`, `3 | 0`, `5 | 0`, `10 | 0`, `Unlimited`. Start sends
  `timeControl`.
- Store: one clocks value, set from the players' `clockMs` on started and rehydrated, from the
  landed turn's `clockMs` on `chess_turn_response`, and from `clocks` on `chess_turn_ready`.
- `ChessClock`: a timed match counts down from that value while the move is that side's and stops
  at `0:00.0`; an untimed match counts up as it does now. A client that loads mid-turn starts from
  `turnClaimedAt`.
- Result line and toast: "White wins on time".

## 7. Yours to decide

1. **A flag against a side that cannot mate.** Over the board that is a draw, not a loss. The
   board library reports insufficient material only for both sides together, so the server cannot
   ask "can Black still mate" without its own piece counting. My recommendation for a start: a
   flag is a loss, always; add the draw when chessdown can answer the question.
2. **Whether providers' waiting time counts.** As drafted it does: the clock is the whole turn.
   The alternative is to start the clock at the first streamed event, which hides queueing but
   makes two clocks of one. My recommendation: count it all.
3. **Wording version.** The timed sentences only appear in a timed match, and the row says which
   it was, so I would leave `v1_0` alone.
4. **Default in the drawer.** I would default to `5 | 0`.

## 8. Not in this change

- Effort. Chess seats offer `high`, `xhigh` and `max` only. If the first timed matches show the
  seats thinking through their clocks regardless of what they are told, the remaining lever is
  letting a seat be set lower, which is your call.
- `ChessTurn.activeMs` holds only the last try of a turn that was retried, though its comment says
  retries are included. The timed clock does not depend on it; the untimed count-up clock does.
- `[%clk]` comments in the PGN, a low-time colour on the clock, `2 | 1`.
