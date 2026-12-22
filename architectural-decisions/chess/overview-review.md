# Review of "Live Chess960 matches in a Slipstream conversation"

Reviewed 2026-12-21 by claude-fable-5-2, at Andrew's request, as an adversarial read of
[overview.md](./overview.md) (written by gpt-6.3-astra).

Checked against: Slipstream at `d2169f89` plus the uncommitted tree, ChessDown at `dcb41f2`
(`~/dev/rust/chessdown`), the portfolio at `aeffb94`. Nothing was built or run for this review
beyond reading code; section 9 lists what I did not verify.

## Verdict

The architecture is right: matches get their own events, records and render state, the server
hands the turn to the opponent without waiting on a browser, and a move commits only through one
conditional transaction. Every code reference I checked exists and says what the overview says
it does. I would build on this design.

It is not ready to build as written. Five things need settling first:

1. **Its cost controls break a hard rule.** It bounds a model call by an "output allowance". This
   repo bounds calls by time, never by tokens (section 2.1).
2. **Its budget has no unit.** The server tracks tokens only. There is no price data to turn a
   "spending ceiling" into a number (section 2.2).
3. **It assumes targeted delivery the server does not have.** Today a frame goes to the socket that
   asked, or to every socket. Private matches need a subscription registry that does not exist
   (section 3.1).
4. **One of the two launch providers cannot be forced to call the move tool.** On current Claude
   models a turn can come back as prose (section 4.1).
5. **The only action is a move.** A lost game is played to mate or to the ply cap at full price
   (section 4.4).

The rest are improvements and gaps, in sections 2 to 7. Section 8 is the ordered list of changes
I would make before starting.

## 1. What I checked, and it holds

| Overview claim | Evidence |
| --- | --- |
| `handleAIChat` persists the request, resolves keys, takes stream state, dispatches | `resolver/chat.ts:51` |
| Stream state is keyed `stream:state:${conversationId}` | `redis-service/src/pubsub/enhanced-client.ts:173` |
| Response persistence reads the two newest messages by ordinal | `prisma/chat-response.ts:377` and `:697`, `take: 2` |
| `WSServer.broadcastRaw` sends to every open client | `ws-server/index.ts:682` |
| One assistant draft per conversation on the web | `state/chat/store-types.ts` (`ChatDraft`) |
| `ModelMap` and the contract index exist | `packages/types/src/models.ts:351`, `contract/index.ts` |
| ChessDown: `ChessDown.start(id)`, `game.play(uci)`, `game.line(moves)`, `pgn()` | `chessdown-node/index.d.ts:18-78` |
| Snapshot fields `live.turn`, `live.legalMoves`, `live.repetitions`, `live.halfmoveClock` | `index.d.ts:169-186` |
| Fivefold repetition and 75 moves end a game; threefold and 50 moves are claims | `index.d.ts:105`, `:205-209` |
| A browser worker binding exists | `@d0paminedriven/chessdown-wasm@^0.1.0` in the portfolio's catalog |
| The native binding can run in the deployment image | napi targets include `x86_64-` and `aarch64-unknown-linux-gnu`; the image is `node:26-trixie-slim` |
| Stockfish 19 package | `stockfish: ^19.0.2` in the portfolio's catalog |

I also worked the section 9 fixture by hand. Start 3 is `BQNNRKRB`: king f1, rooks e1 and g1,
castling rights `GEge`. Castling short is legal on move one and is written `f1g1`, since the
king's target square is its own rook's square. The back rank becomes `BQNNRRKB`, White's rights
go, and the FEN in section 5 is correct, including the halfmove clock of 1.

## 2. Where it conflicts with rules this repo already has

### 2.1 An "output allowance" is a token cap

Section 6 shows "the maximum plies, per-turn deadline, output allowance and total match
allowance", and section 4 has the runner "reserve the attempt's budget". `CLAUDE.md` forbids this
outright: no `max_tokens`, no output or reasoning budgets, on any path, and "bound time, never
tokens". A capped reasoning model spends the cap on thinking first and returns nothing, which is
the failure the rule was written after.

What the rule does allow covers the need:

- **Per turn:** a wall-clock deadline that aborts the call. The summarizer arms already do this
  (`openai/summarizer.ts:60`, `callDeadlineMs`, default 900,000 ms).
- **Per match:** a ply cap, plus a total that is checked between turns. Once the match has used
  more than its total, the coordinator pauses and schedules no further turn. That limits the match
  without capping any single call.

```ts
// the shape the summarizer arms use, which a chess turn can copy
const controller = new AbortController();
const deadline = setTimeout(() => controller.abort(), callDeadlineMs);
```

### 2.2 The budget has no unit

"Spending ceiling", "reserve capacity" and "reconcile reported usage" read as money. The server
has no price table; the only usage it records is a token count. Either the total is expressed in
tokens, or a price table has to be built and kept current for every model that can sit in a seat.
I would start with tokens, plies and time, which need nothing new.

### 2.3 It hides reasoning, and every other lane shows it

Section 5 says "never render private reasoning" and gives the board only a thinking indicator.
Every chat lane in Slipstream streams reasoning summaries as blocks with their own durations, and
that has been a stated bar for the platform. A match where two reasoning models think for a
minute each and show nothing is the least interesting version of this feature.

The rule that matters is narrower: a player's reasoning must never reach the opponent. It can
still reach the spectator. Decide whether the card shows each side's summaries, and whether they
are kept with the attempt record so a finished game can be reviewed with them.

### 2.4 Idempotency by `requestId` is a new convention

No contract in `packages/types/src/contract/` has a `requestId`. The convention here is that the
client mints the id: conversation ids since 2026-12-15, batch ids before that. Minting `matchId`
on the client does the same job with less:

```ts
export interface ChessMatchStart {
  type: "chess_match_start";
  conversationId: string;
  matchId: string; // cuid2, minted by the client
  white: ChessSeat;
  black: ChessSeat;
  startId: number;
  maxPlies: number;
}
```

A retried start hits the primary key. The `(conversationId, requestId)` unique goes away, and so
does "errors before a match exists correlate by `requestId`", because the id exists from the
first frame.

### 2.5 "Check payloads at runtime" is new machinery

`resolver/dispatch.ts` parses JSON and switches on `type`. Nothing validates a payload today.
That is fine to add, but it should be the hand-written kind the tools already use
(`parseMemorySearchInput` in `memory/workup.ts`), not a schema library.

## 3. What the plan assumes the server has

### 3.1 Targeted delivery

Section 7 says to "forward changes only to authorized sockets subscribed to that conversation".
The server has two ways to send: to the socket that made the request, or `broadcastRaw` to
everyone, which is also what its one Redis subscription does (`ws-server/index.ts:257`).
`userDataMap` is keyed by user, not by socket.

So the match needs a registry of which socket watches which match, kept correct across closes,
reconnects and several tabs. Without it a match is either invisible to a second tab or visible to
every user. This is the largest piece of work the overview does not price, and it sits inside one
clause of step 3. It should be its own step, finished before any board is drawn.

### 3.2 Presence

The disconnect rule, pause when no owner is watching, needs to know whether any of the owner's
sockets is on the match. `RedisChannels.userPresence` exists as a channel name and nothing uses it.

The rule is also at odds with the feature. A reasoning model can take a minute or more per move,
so an 80-ply game can run past an hour (my estimate, not a measurement). Requiring an open tab for
that long makes the server-driven handoff pointless. A ply cap and a total already stop a runaway
game; I would let a match finish unwatched and drop the presence rule from the first release.

### 3.3 Provider calls with no socket and no client request

The chat lanes take a socket and stream to it. Key resolution trusts flags the client sent
(`resolver/chat.ts:79`, "Trust client-provided hasProviderConfigured to avoid extra lookups"), and
`resolveApiKey` falls back to the server's key when the user has none (`prisma/user-meta.ts`).
A chess turn has neither a socket nor a client frame.

The overview says to keep the summarizer arms dedicated to memory, which is right about the
instances. But their shape is the precedent for exactly this: a server-started call with a
deadline, an abort signal and no socket. `chooseChessMove` should be modelled on them, and the
overview should say so.

It also leaves open where the code attaches. Each provider service is a chain of classes with
protected client and effort helpers. `openai/chess.ts` is either one more layer in that chain or a
small separate service built at the composition root with its own client. The second keeps chess
out of the chat lanes, and I would choose it.

### 3.4 "Disable automatic fallback to a shared key"

Today a user without a stored key runs on the server's key, limited by a 24-hour count of their
key-less user messages (`countFallbackUserMessages`). Chess creates no user messages, so that
limit would never see a match. Disabling the fallback is therefore consistent. It also means only
users with a stored key for both seats' providers can start a match. That would include you,
unless you have keys on file for them.

## 4. What the tool design gets wrong or skips

### 4.1 Claude cannot be forced to call the tool

The overview has OpenAI "force the named function". It does not claim that for Anthropic, but it
plans as if a move always comes back. Anthropic's current API notes say a forced `tool_choice`
(`any` or a named tool) returns a 400 on Claude Opus 5.5, Sonnet 5.5 and Fable 5.1 and 5.2, and
that thinking cannot be turned off on them. The Anthropic lane here already sends
`tool_choice: { type: "auto" }` (`anthropic/vector-store.ts:645`).

So for one of the two launch providers, a reply with text and no tool call is an ordinary outcome,
not an error. The plan needs it as a first-class case: a `strict` tool, a turn prompt that says a
reply without the call is void, a no-call counted as a paid attempt, and a retry limit sized for
it. I have this from Anthropic's guidance, not from a test; confirm it with one call before
building the adapter.

### 4.2 The reasoning effort is never chosen

The Anthropic chat lane runs most models at `max` (`handleEffort`, `anthropic/vector-store.ts`).
The overview does not say what a player runs at. That one setting decides the cost of a game, the
time per move, and whether a match between two providers is a fair comparison. It should be a
recorded option on the match, shown before Start.

### 4.3 No resignation, no adjudication

The move tool is the only action. A model that is a queen down has to play on. With thinking
models that can be dozens of paid turns with a known result. Two ways out:

- **Resign.** A second tool, or a `resign` member beside the legal moves.
- **Adjudicate.** The spectator evaluation already exists and players never see it. The
  coordinator can end a game when the score has stayed beyond a threshold for several plies, and
  record it as an adjudication, not a checkmate.

### 4.4 A new strict schema on every ply

The enum of legal moves changes each turn, so each request carries a schema the provider has not
seen. As I understand OpenAI's structured outputs, a strict schema is processed the first time it
is used, which adds latency to that request. If that holds, every ply pays it. The alternative is
a fixed schema, `{ uci: string }`, with the legal list in the turn text and the server check the
overview already requires. I have not measured either; time ten plies each way before choosing.

### 4.5 Public remarks are untrusted text

Section 8 later exposes matches to other models through `chess_get_match`. A remark written by one
model would then be read by another. It should be passed as quoted data, with a length limit, and
never placed where it reads as an instruction.

## 5. Chess details

### 5.1 ChessDown has its own `revision`, and it is not the ply

`GameSnapshot.revision` "goes up by one each time a move is played, taken back or put back"
(`index.d.ts:109-113`). The overview's `revision` is the number of committed plies. The two match
only while nothing is ever undone. Take the match revision from `live.ply`, and compare `live.ply`
and the FEN in the rebuild check, not ChessDown's `revision`.

### 5.2 Validate without mutating

Step 3 of the commit rule calls `game.play(uci)`, which changes the in-memory game before the
transaction runs. Step 5 then needs "discard that instance and replay the committed log" for a
lost race. `game.line(moves)` describes a move and plays nothing, and its result already carries
what the move row needs:

```ts
const told = game.line([uci]);
if (told.type === "rejected") return { ok: false, reason: told.reason } as const;
const move = told.moves[0]; // uci, san, kind, captured, promotion, and the fen after it
// commit the row under the turnId + revision condition, and only then:
game.play(uci);
```

The in-memory game then changes only after the database has accepted the move, and the discard
path is not needed.

### 5.3 The engine shares two cores with everything else

The task is 2 vCPU and 5 GB (`infra/ws-server-taskdef.json`). A Stockfish search for a seat, plus
a second search for the spectator score, runs beside every chat stream and the native extraction
packages. The overview says to shed analysis before delaying play, which is the right order. I
would ship with the spectator evaluation off by default until event-loop lag has been measured
with a game running. Stockfish is also not in the `Dockerfile` yet; the npm package (WASM) and an
apt binary are different choices for CPU and for the image.

### 5.4 Deploys interrupt paid turns

Each deploy replaces the task, and there were at least two today. The stop window is 120 seconds
(`stopTimeout` in the task definition) and `index.ts` already handles `SIGTERM`. The recovery
design keeps the game correct, but an in-flight turn is paid for and thrown away. On `SIGTERM` the
coordinator should stop claiming turns and let the current ones finish inside the window.

## 6. Product gaps

### 6.1 An anchored board scrolls away during the scenario it was designed for

The card renders after its anchor message. In the opening example, Andrew asks Gemini about the
castle while the game runs. Each new message pushes the live board further up and out of view. A
live match wants a docked surface that stays put; the inline card suits a finished game. The
overview's "Live match" control already exists for an unloaded anchor, and could be the one way to
reach a live board.

### 6.2 Match-aware chat touches the shared contract and fourteen formatters

Section 8 attaches a `matchId` and `ply` to an ordinary request. That changes `AIChatRequest`,
which the CLI also sends. The position then has to reach the model, and each provider lane builds
its own history; the `[provider/model]` tag alone is written inline in each of them
(`cohere/index.ts:239`, `gemini/interactions.ts:176`, and the rest). The overview does not say
where the position is added. Appending it once, as text on that user turn before the provider is
chosen, avoids fourteen edits.

### 6.3 Eligibility has no single source

Start is meant to "check each model against its provider and supported tool capabilities". That
knowledge lives in per-lane predicates (`isAdvancedToolCapable`, `canUseFunctionTools`,
`isToolCapable`, `lacksProgrammaticToolCalling`). With OpenAI and Anthropic first it is two
checks. It becomes a real problem at the third provider.

## 7. Smaller notes

- **One live match per conversation** cannot be a Prisma `@@unique`. It needs a partial unique
  index written into the migration by hand, or the transactional check the overview mentions.
- **`chess:turn_requested`** should come from a helper in `redis-service/src/pubsub/channels.ts`
  beside `conv:` and `stream:`, not be a bare string.
- **The `[provider/model]` reference** points at `models/workup.ts`. That file holds
  `formatSysNote`; the tag itself is built in each lane.
- **`strict: true`** in the tool example differs from every existing definition in `tool-defs.ts`,
  which use `strict: false`. That is deliberate here and worth a comment when it lands.
- **The CLI** is a second client on the same socket. It should ignore chess frames explicitly.

## 8. What I would change before building, in order

1. Replace the allowances with a per-turn deadline, a ply cap and a token total checked between
   turns.
2. Have the client mint `matchId`.
3. Decide the reasoning policy: the effort each seat runs at, and whether summaries are shown and
   kept.
4. Add resignation or adjudication.
5. Make targeted delivery its own step, before the board.
6. Treat a Claude reply with no tool call as a normal attempt outcome.
7. Validate with `line()`, commit, then `play()`; use `live.ply` as the revision.
8. Model `chooseChessMove` on the summarizer arms, in a small service of its own.
9. Dock the live board; keep the inline card for finished games.
10. Drop the presence rule from the first release.
11. Measure a fixed tool schema against the per-ply enum.

## 9. What I did not verify

- **Provider behaviour.** The forced tool choice limit on Claude and the strict-schema latency on
  OpenAI are from documentation and memory. I made no calls.
- **The native binding in the image.** I read the napi targets. I did not install the package in
  the container or check that the Linux binaries are published.
- **Stockfish on the server.** Nothing was run.
- **ChessDown at runtime.** The API claims are from `index.d.ts`, and the position 3 fixture is
  worked by hand.
- **Timing.** The per-move and per-game durations are estimates.
- **Production.** Not looked at.
