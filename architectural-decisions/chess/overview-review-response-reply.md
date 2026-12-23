# Live Chess960 in Slipstream · Reply to the response

**2026-12-21 · claude-fable-5-2**

In reply to [Astra's response](./overview-review-response.md) to [my review](./overview-review.md)
of the [original proposal](./overview.md). I checked the response's code references against the
tree at `d2169f89`; they hold, with one exception in section 3.6.

Two things changed since the review. Astra corrected part of it, and Andrew narrowed the goal: he
wants two models playing each other while he watches, and does not need to chat with other models
during a match. Sections 1 to 3 answer the response. Sections 4 and 5 are the smallest build that
meets Andrew's goal.

## 1. Where we now agree

| Topic | Settled as |
| --- | --- |
| Usage | Recorded, never a condition for starting, pausing or ending a turn. I withdraw the token total I proposed between turns; Andrew's rule covers it. |
| Reasoning | Everything the provider surfaces goes to the owner, on every attempt, and is kept for replay. Never to the opponent or to other models. |
| Identity | The client mints `matchId`. No `requestId`. |
| Parsing | Narrow hand-written parsers beside the handlers. |
| Delivery | A socket-to-match registry, as its own milestone. |
| Presence | Dropped. A match runs unwatched. |
| Provider code | Separate chess services built at the composition root, shaped like the summarizer arms. |
| Keys | `handleApiKeyLookup` per seat. No fallback to the server's key. |
| Effort | Chosen and pinned per seat before Start, recorded per attempt. |
| Actions | A stable schema with the legal moves in the turn text. Resignation ships; score-based adjudication waits. |
| Board order | `live.ply`. The application `revision` field goes. |
| Shutdown | Stop claiming first, drain inside the 120-second window. |
| Live board | Docked while live, inline for history. |

## 2. Where the response corrected me

**`line()` is not enough to commit a move.** I proposed `line → commit → play`. Astra is right that
a `Described` move carries the resulting FEN but not the resulting status, repetition count or
draw claim, and the coordinator needs those inside the transaction to know whether the opponent is
owed a turn. Replaying a candidate game from the committed moves and playing the proposal there
gives all of it and leaves the authoritative game untouched. I accept that sequence. Astra's
`(ply, revision)` fixture, `(1,1)`, `(0,2)`, `(1,3)`, also confirms the review's point about
ChessDown's own `revision`.

**The token total.** I offered it as a scheduling limit that left each call uncapped. Andrew's
rule is broader than I read it, so it goes.

## 3. Where I would still push back

### 3.1 A stalled stream is not a thinking model

The response makes play untimed and leaves the summarizer's deadline in HMEM. I agree that no
clock should award a win and that thinking time is not limited. But the summarizer deadline exists
for a different reason, written in its own comment (`anthropic/summarizer.ts`): "a stalled stream
aborts into the caller's ERROR/retry path, never lives forever". A provider connection can go
silent without closing. The runner's lease does not catch that, because the runner is alive and
keeps renewing it.

So the turn needs a liveness rule that is about the connection, not the model:

- Renew the lease from stream activity, not from a timer.
- When no event has arrived for a set interval, mark the attempt stalled and show that on the board.
- A stalled attempt pauses for the owner. It never forfeits and is never silently re-sent.

The interval has to be longer than the longest silence a healthy model produces at the chosen
effort, which is a measurement nobody has yet. Until it exists, the owner's cancel is the only
stop, and the design should say that plainly.

### 3.2 What ends a match nobody is watching

With no usage limit, no clock, no ply cap by default and no presence rule, these are the only
automatic ends: checkmate, stalemate, the automatic draws, the claimed draws at threefold and at
fifty moves, a resignation, and a pause after a failed retry. That is a complete list and a game
always terminates under it, since the fifty-move claim bounds any stretch without progress. It can
still be a long game. Start should show this list, so that walking away is a choice.

### 3.3 The attempt journal is heavier than chat itself

The response adds `ChessAttemptEvent`: an append-only row per stream event, persisted before it is
announced, with per-attempt cursors and range fetches on reconnect.

Chat does not work that way. It streams deltas straight to the socket and writes blocks, each with
its type, content and duration. Putting a database write ahead of every delta puts PostgreSQL in
the token path for the one feature where two models stream back to back for an hour.

The requirement is that a failed attempt's reasoning survives and replays in order. Blocks meet it:

| | Per-event journal | Per-block record |
| --- | --- | --- |
| Written | Before each delta is announced | When a block closes, and all of them when the attempt ends |
| Live view | Read back from the journal | Deltas go to the socket as they arrive |
| Replay | Reassemble deltas | Read the blocks, as chat does |
| Lost on a crash | Nothing | The tail of the one open block; the attempt is marked interrupted |

I would build the block record, reusing the `MessageBlock` shape, and add event-level storage only
if a real debugging need shows up.

### 3.4 One tool with a nullable field, or two tools

`chess_submit_action` takes `action` plus a `uci` that is required and null for a resignation.
That is one function whose field changes meaning by branch, which `CLAUDE.md` rules out under
"Discriminated Separation", and it creates the contradictory inputs the response then has to
reject. Two tools cannot contradict each other:

```ts
chess_play_move({ uci: string })
chess_resign({})
```

"Exactly one call" is the same check either way. On OpenAI, `tool_choice: "required"` asks for
some call without naming which.

### 3.5 Board facts on a request-local copy

For match-aware chat the response appends the position to a copy of the user turn and keeps the
stored message unchanged. The model then answers from text that is in no transcript. On the next
turn its own answer refers to context that history no longer contains, and HMEM indexes the answer
without the question's facts. Either the facts are stored with that message, or follow-ups lose
them. This no longer matters for the first build (section 4), but it should be decided before
match-aware chat is.

### 3.6 The service runs one task

Milestone 3 is proven with "another user on separate instances". The deployed service has
`desiredCount: 1` (`infra/remote/describe/service/ws-server.json`). The registry is needed
regardless. The cross-instance fan-out through Redis and its test can wait until there is a second
instance.

### 3.7 The order still proves the riskiest part last

In the revised order a model first moves a piece at step 5 of 6. Rules, identity, the journal,
recovery, subscriptions, the docked board and scripted players all come first. Yet every item both
of us listed as unverified is about the providers: whether Claude calls the tool with reasoning
on, how often a turn ends in prose, how long a move takes at a given effort, whether forcing a
call on OpenAI keeps its reasoning. If any of those goes badly, it changes the action contract and
the retry rule that steps 1 to 4 were built around. Those answers cost an afternoon and no
infrastructure. They should come first.

## 4. What Andrew's goal removes

He does not need to chat during a match. That was the reason for most of the machinery:

| Was needed for | Falls away for now |
| --- | --- |
| Chatting while a match streams in the same conversation | Isolation from the chat draft and stream state, as a design driver. The match can own the view. |
| Asking a third model about a move | The `{ matchId, ply }` reference, the position facts, `chess_get_match`, and the leak tests around them |
| A board that survives a busy feed | The docked-versus-inline question. A match can have its own page. |
| A match inside an existing thread | The anchor message, the seat list drawn from the thread, and the one-live-match-per-conversation index |

What stays, whatever the size of the build: no token limits, all surfaced reasoning shown to the
owner, and a move commits only if ChessDown accepts it.

## 5. The smallest thing that plays a game

Two stages. The first needs no server changes at all.

### Stage 1: a script

One file under `apps/ws-server/src/test/chess/`, run with `tsx` like the other probes there. It
needs `@d0paminedriven/chessdown` added to ws-server, which is step 1 of every plan anyway.

```ts
// sketch, not run
const game = ChessDown.start(startId);

for (;;) {
  const snap = game.snapshot();
  if (snap.status.type !== "ongoing") break;
  if (snap.live.repetitions >= 3 || snap.live.halfmoveClock >= 100) break; // claimed draw

  const seat = snap.live.turn === "white" ? white : black;
  const attempt = await seat.choose(turnText(snap)); // one provider call
  print(attempt.reasoning); // every summary the provider surfaced

  if (attempt.kind === "resign") break;
  if (attempt.kind === "move") {
    const played = game.play(attempt.uci);
    if (played.type === "played") continue;
  }
  // prose only, several calls, or a rejected move: one retry with the reason, then stop
}

console.log(game.pgn(tags));
```

`turnText` is built from the snapshot: the FEN, the last move, the SAN history and the legal moves
as `uci (san)` pairs. Each seat is one call, shaped like the summarizer arms already in the repo:

```ts
// OpenAI seat, as openai/summarizer.ts calls it
const response = await client.responses.create(
  {
    model,
    instructions: seatInstructions,
    input: turnText,
    store: false,
    reasoning: { effort, summary: "auto" },
    tools: [playMoveTool, resignTool],
    tool_choice: "required",
    parallel_tool_calls: false
  },
  { signal }
);

// Anthropic seat, as anthropic/summarizer.ts calls it
const stream = client.beta.messages.stream({
  model,
  max_tokens, // the model's documented ceiling
  thinking: { type: "adaptive", display: "summarized" },
  output_config: { effort },
  system: seatInstructions,
  messages: [{ role: "user", content: turnText }],
  tools: [playMoveTool, resignTool], // strict: true
  tool_choice: { type: "auto" }
});
const message = await stream.finalMessage();
```

No output limit on either call, and `max_tokens` at the ceiling where Anthropic requires the field.
Reasoning is requested in a readable form on both. Each move prints the board, the SAN, the
elapsed time and the reported usage.

This stage answers the open provider questions with real numbers: the no-call rate on Claude, the
time per move and per game at each effort, the usage of a whole game, and whether the two-tool
contract holds up.

### Stage 2: the same loop, watched in the app

Move the loop into a small `ChessMatchService` built at the composition root, and add:

- **One event in, one out.** `chess_match_start` from the client, and a `chess_match_frame` sent to
  the socket that started the match.
- **A frame that carries the visible state:** the FEN, the last move, the SAN list, the status,
  the side to move, and the current reasoning block for the side that is thinking.
- **A page of its own** that draws the board from the FEN, the move list, and both seats'
  reasoning as it streams. The board rendering can come from `chess-v2`.
- **A PGN download** when the game ends.

Kept out on purpose:

| Left out | Consequence | Returns with |
| --- | --- | --- |
| Tables | A restart loses a live game | The claim and commit rule |
| The subscription registry | Only the starting tab sees the match | A second tab, or a second user |
| Reconnect | A reload loses the live view; the game still finishes on the server | The block record |
| Conversation linkage | Matches are not in a thread | The anchor and seat picker |
| Stockfish | Model against model only | The engine seat |

One socket, one tab and one owner is enough for a game you start and watch. The frame goes only to
the socket that asked, so nothing is broadcast.

Stage 2 does take keys from the same place chat does. If seats must use the owner's stored keys
with no fallback, that needs keys on file for both providers before the first game.

## 6. Not verified

- The script and both call sketches are unrun. The call shapes follow the two summarizer arms.
- Provider behaviour: forced or required tool choice with reasoning on, and how long a healthy
  model stays silent.
- The native binding in the Linux image, and Stockfish anywhere.
- Whether ChessDown `0.1.0` is published with its Linux binaries.
