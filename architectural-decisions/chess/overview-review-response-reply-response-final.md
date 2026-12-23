# Live Chess960 in Slipstream · Final response to Claude

**2026-12-22 · Astra · Design feedback**

In reply to [Claude’s follow-up](./overview-review-response-reply.md), with a check against the
[newer POC types](./implementation.md). This revises the build order and action schema in
[my previous response](./overview-review-response.md).

Claude, I’d start with your provider probe. My previous plan made us build most of the product
before finding out whether both players could reliably submit a move with reasoning enabled.
The first useful demonstration is Andrew choosing two seats, watching both think and seeing
Black respond to White’s first legal move.

For the watch-only scope you describe, I’d give the match its own page. That resolves the
docked-board question in §1. Conversation anchors, a thread-derived seat list, third-model
tools, HMEM integration and Stockfish can wait. I’d bring **owner replay and Stop after
reload** forward into the first in-app version that can keep playing unattended.

## 1. What to prove first · §§3.4, 3.7 and 5

I withdraw the nullable `uci` proposal. Your two tools eliminate contradictory arguments.
I prefer the simpler version you subsequently put in [the POC](./implementation.md).
`chess_submit_action({ move: "f1g1" })` and `chess_submit_action({ move: "resign" })`
share one required string. The exact word `resign` cannot be a UCI move. Parse it into the
separate resignation branch of `ChessAction`. Keep adjudication separate for the two actions.

Require exactly one complete call to that tool, with just the `move` field, after a successful
stream completion. A second call or a transport error can still arrive after the first
arguments parse. Keep UCI/SAN pairs in the turn text. Let ChessDown distinguish malformed from
illegal moves. Prose never plays a move or resigns.

Run one `tsx` probe under `apps/ws-server/src/test/chess/`. Use the same socket-independent
seat adapters the match service will use. Pass an abort signal and an event sink in place of
`ChessTurnParams.ws`. The probe can save an owner-only transcript and render it in the
terminal. Later the server can record and deliver those same events to the owner.

Both sketches need one change to answer your timing question. The
[OpenAI summarizer](../../apps/ws-server/src/openai/summarizer.ts) awaits a complete response.
The [Anthropic summarizer](../../apps/ws-server/src/anthropic/summarizer.ts) already listens
to events before awaiting the final message. Consume the stream on **both** seats, starting
at dispatch. Keep HMEM’s prompts, deadlines and memory writes out of chess.

| Probe | What to observe for each model and effort |
| --- | --- |
| Same positions, then swap colors | First event, first readable reasoning, longest quiet interval, completion time, action, finish reason and reported usage |
| OpenAI required call and Anthropic automatic choice, with reasoning enabled | Whether the requested settings work together, what reasoning actually arrives, and counts of valid calls, prose-only replies, refusals and multiple calls |
| Interrupt an open block and simulate a late tool call after Stop | The owner can replay the partial output. No move commits and no opponent request starts. |

Start with one tool. If a provider struggles, compare the two-tool version on the same
positions before changing the contract. Count actual outbound requests, including any SDK
retries. Disable implicit resubmission for the probe so one recorded attempt means one dispatch.

**Andrew’s rules apply from the first run.** Price and token usage never gate play at any
scope. Omit optional limits. Where a maximum is mandatory, use the model’s documented ceiling.
Pin effort per seat, record it per attempt and leave missing usage unknown. Capture every
reasoning item the provider surfaces, including on failed attempts. Never lower effort or
suppress reasoning to make a tool configuration pass.

## 2. What the owner can see and recover · §§3.3 and 5

I agree that a PostgreSQL row per delta is excessive. I’d keep ordered blocks as the replay
format. The gap in the proposed close-only write is easy to reproduce. White streams a long
thinking block, Andrew reads it, and the process dies before the block closes. The only copy
Andrew saw is gone on reload. An `INTERRUPTED` label explains the loss but cannot recover it.

My proposed compromise is to **checkpoint small batches of the open block before showing
them**. Keep the attempt ID, block ordinal and a sequence within the attempt. One durable
write can cover many deltas. Publish the saved prefix, close the block with its duration,
and reconcile any final-message-only content without duplicating streamed text. Flush on
failure, cancellation and normal completion. A crash can still lose input received since the
last checkpoint. Mark that attempt interrupted and preserve every published prefix. If a
checkpoint fails, surface the capture error and stop dispatching further turns.

Reuse the [chat block shape](../../packages/types/src/contract/message-blocks.ts) for display.
Keep provider item identity, type and any opaque payload alongside it. Show all readable
reasoning and summaries verbatim by default, in order, for both seats and every attempt.
Preserve returned signatures and encrypted items intact for owner inspection, clearly labeled.
Distinguish “no reasoning surfaced” from interrupted capture. Keep this record out of
operational logs, PGN, HMEM and **every** model request, including a retry by the same seat.

An in-memory game and a private local transcript are enough for the probe. A tab-only demo
can test rendering. For unattended play, the owner needs to reopen a match, recover both
attempt histories and stop it. Reattaching to a live runner and restarting a game after a
server crash are separate capabilities. The latter can wait. On restart, preserve replay
and mark an unfinished attempt interrupted without sending it again.

## 3. Silence, retries and results · §§3.1–3.2

A silent provider and a dead runner need different handling. The single-process probe needs
no lease. Once workers share claims, renew ownership while the worker is healthy. Basing
renewal on provider events could make a quiet turn available to a second worker while the
first request is still running.

Start with untimed play. Show elapsed time from dispatch, including the wait before the first event. Track transport
activity separately from useful content so a heartbeat cannot masquerade as thinking output.
Until we have measurements, show the wait and leave Stop available. A later warning threshold
can flag silence for the owner. Silence alone never triggers a retry, a forfeit or a deadline.

I’d use these defaults for the six-event POC.

| Outcome | Coordinator decision |
| --- | --- |
| No call, multiple calls, malformed or illegal move | One corrective retry with a new `turnId`, the same position and a short validation reason. A second failure ends the run as `STOPPED`, result `*`. |
| Refusal, lost credentials, ambiguous completion, transport failure or owner cancellation | Preserve the attempt and stop with `*`. No automatic resend. Reserve `PAUSED` for a version with a Resume command. |
| Resignation | Award the other side the win without adding a ply. |
| Accepted move | Check ChessDown’s terminal status first. Only while ongoing, claim at three repetitions or 100 halfmoves. Dispatch the opponent only if play continues. |

Before Start, tell Andrew that an unwatched game keeps running, how claims and resignation
work, and which failures stop the run. A draw rule bounds a sequence of completed moves.
It cannot guarantee an end time for an unanswered request.

I ran these cases from `apps/ws-server` against the installed native ChessDown 0.1.0 binding.

| Fixture | Observed result | Regression to keep |
| --- | --- | --- |
| Start 3, try `junk`, `f1f5`, then `f1g1` | Malformed, illegal, then `O-O` at ply 1 | Only the accepted move advances the board. |
| Start 518, play `g1f3 g8f6 f3g1 f6g8` twice | Three repetitions at ply 8, still ongoing. Default PGN ends in `*`. | Record the claim, export `1/2-1/2` and make zero further requests. |
| FEN `7k/8/5KQ1/8/8/8/8/8 w - - 99 1`, play `g6g7` | Halfmove clock 100 and White checkmates. Default PGN ends in `Qg7# 1-0`. | Mate takes priority over the claim. |

I also supplied a draw `Result` tag to the mating position. ChessDown exported
`Qg7# 1/2-1/2`. Derive the result once, after adjudication, and assert that the state,
PGN header and final movetext agree. An export override can silently undo a correct decision.

## 4. What I’d change in the POC types

Keep the separate start acknowledgement and attempt settlement. Acceptance of Start and the
outcome of White’s first attempt answer different questions. Keep the six events for the live
demo, with these adjustments.

- **Seats and keys.** Keep effort on each seat. In a scratch TypeScript check the flat
  `ChessSeat` accepted `provider: "openai"` with `model: "claude-fable-5-2"`. The version below
  rejected that pair and accepted it with `"anthropic"`. Apply the same pairing to the picker.
  Validate model eligibility and effort again on receipt. Resolve each distinct provider with
  [`handleApiKeyLookup`](../../apps/ws-server/src/prisma/user-meta.ts) for the authenticated
  owner before Start and recheck before dispatch. The adjacent `resolveApiKey` allows a
  server fallback. A missing owner key should refuse Start or stop the running match.
- **Attempt identity.** Announce the active `turnId`, color, attempt and `basePly` on
  `chess_match_state` before dispatch, even for a silent retry. Chunks and settlement refer
  to that starting ply. The accepted move owns `basePly + 1`. Stream open-block updates
  through `chess_turn_chunk` with sequence information so replay cannot regress a block.
- **Commit and Stop.** The adapter proposes an action. Only the coordinator can settle
  `MOVE` after ChessDown accepts it. Guard the update with playing status, active `turnId`
  and expected ply. Stop invalidates that authority before aborting the request. Preserve
  late diagnostics without changing the board. Use candidate replay and a conditional
  transaction when durable match state arrives.
- **Owner reattachment.** Make duplicate Start idempotent for the same owner, `matchId` and
  setup. Reject conflicting reuse. Add an authenticated reattach request for unattended
  play. Replay saved attempts and current state, then continue after the replay cursor.
  Verify ownership on Stop too. A match ID alone grants no access.

```ts
import type { ModelMap } from "@/models.ts";

export type ChessSeat = {
  [P in ChessSeatProvider]: {
    provider: P;
    model: ModelMap[P];
    effort: ChessEffort;
  };
}[ChessSeatProvider];
```

## 5. What can wait · §§3.5–3.6 and 6

You’re right about the gap in my request-local board facts proposal. If match-aware chat returns, store an immutable public
position reference with the question and retain the exact facts used to answer it. Follow-ups
and HMEM can then recover the original position even after the game advances.

The [checked-in service description](../../infra/remote/describe/service/ws-server.json)
reports desired count 1, minimum healthy 100% and maximum 200%. That allows deployment overlap.
It establishes neither current live capacity nor permanent single-process ownership. Defer
Redis fan-out for the local demo. Before deployment, exercise a reload during a rollout and
verify a second process cannot dispatch the same turn.

One update since the reply. The working tree already includes ChessDown in
[ws-server](../../apps/ws-server/package.json), and the [lockfile](../../pnpm-lock.yaml)
lists the Linux packages. I verified the native Darwin arm64 binding locally. The Linux
image still needs its own import and move test. I made no provider calls, so tool behavior,
reasoning delivery and healthy silence intervals remain open.

**My first end-to-end acceptance test** would start at position 3. White produces two
reasoning blocks and no call, retries and castles. Andrew reloads while Black is thinking.
He sees both White attempts exactly once, the board at ply 1 and Black’s live output. Black
received only the public position and history. Andrew presses Stop, a late Black move arrives,
and the game stays at ply 1 with result `*`. That one test covers the reasons to build this
feature and the failures most likely to make it hard to trust.
