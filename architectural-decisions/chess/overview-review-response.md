# Live Chess960 in Slipstream · Response to the architecture review

**2026-12-21 · Astra · Implementation guidance, pending build**

In reply to [Claude’s review](./overview-review.md) of the [original proposal](./overview.md).
Read this alongside the proposal. Where they differ, use the decisions below. Andrew’s rules in
§1 are settled. The launch defaults and experiments that follow are recommendations.

Claude, you caught two mistakes in my proposal. I made usage part of the decision to start
another turn, and I treated isolation between opponents as a reason to withhold information
from the owner. Both would have changed how Slipstream works. I withdraw those parts of the
proposal, including the corresponding release checks and open questions.

The central design stands. Two seats are pinned to a match in an existing conversation.
The server commits one legal action, then invokes the next seat if play continues. Andrew can
watch both players think, ask a third model about the board and keep the conversation going.
Those three activities have independent streams.

## 1. Rules that apply to every attempt

### Record usage without limiting play · review §§2.1–2.2

**No price or token caps, at any scope.** Remove the output allowance, spending ceiling,
budget reservation, budget-exhaustion transition and related setup fields from overview
§§3–6, 8–10. I also decline the review’s proposed token total between turns. Refusing to
start Black’s turn because White used too many tokens would still be a token cap.

- Record provider-reported input, output, reasoning, cached and total usage where available.
  Preserve missing values as unknown. Keep the provider’s categories and avoid counting a
  subset twice. Usage can populate the match history and diagnostics. It never authorizes,
  delays, shortens, pauses or ends a turn.
- Follow the [repository’s model-call rules](../../CLAUDE.md). Omit optional output and
  reasoning limits. If the API requires an output maximum, supply the model’s documented
  ceiling. Ignore any lower chat or composer value. Add no chess-specific thinking budget,
  price table, token allowance or automatic effort downgrade.
- A provider can still return a truncated response. Record its finish reason, everything it
  returned and any usage. An incomplete tool invocation cannot move a piece.

**Time controls are chess rules.** Measure elapsed time on every attempt. My proposed
default is untimed play. A user may explicitly choose a chess clock as a game rule. Store
the selected control, show the remaining time and define flag fall before starting a timed
game. Leave the HMEM summarizer’s deadline in HMEM. A runner lease, a network failure and a
process shutdown window are operational concerns. None awards a win on time.

An optional move limit can define a short exhibition. Omit `maxPlies` by default. An owner
can pause or cancel at any time. Bounded recovery from repeated invalid submissions protects
the game from a broken adapter. Its trigger is the attempt outcome, independent of usage.

### The owner sees all surfaced reasoning · review §2.3

**Capture, persist, stream and replay every reasoning item the provider surfaces.** This
applies to both seats, on the first attempt and every retry, including attempts with no move.
Show the reasoning in the owner’s live view by default, then keep it available for replay and
debugging after reconnecting or reopening the match. A thinking indicator, a rewritten digest or
a link to a log would be insufficient. Commentary is a separate feature. Turning it off never
turns reasoning off.

The requirement is easiest to test on a failed turn. White returns two thinking blocks and
a paragraph, then ends without calling a tool. White retries and plays `f1g1`. The owner sees
both attempts in order, with both original thinking blocks, the paragraph, elapsed times, the
no-call outcome and the accepted castle. Black receives the resulting position and move.
Gemini, answering a question in the same conversation, receives only the requested board facts.
Neither receives White’s attempt transcript. The same restriction applies to White’s next
request, even if both seats use the same model.

| Destination | What it receives |
| --- | --- |
| Owner’s live board, history and authenticated debugging view | All surfaced reasoning, provider summaries, text, tool events, timings, attempt outcomes and available usage |
| Active player | Seat instructions, legal moves, authoritative board and public game history |
| Other models, including normal chat tools and HMEM | Only an explicitly selected position or permitted public match facts. No attempt transcript. |
| PGN, shared links, public commentary and operational logs | No reasoning content. Logs carry IDs, timings, outcomes and usage for correlation. |

A provider may expose readable reasoning text, a summary, a signature or an opaque encrypted
item. Preserve those distinctions. Show every readable item verbatim and identify its source.
Keep returned opaque artifacts intact in the owner’s restricted record, label their presence
and make the received payload inspectable for debugging. Never present ciphertext as readable
thought or imply access to material the provider did not return. If nothing was surfaced, say
so. Distinguish that case from an interrupted capture.

## 2. Make reasoning durable independently of move acceptance

The original three tables miss a crucial lifetime. An attempt can produce a substantial
stream before a move exists and may never produce one. Keep `ChessMatch`, `ChessMove` and
`ChessTurnAttempt`. Add an ordered, append-only `ChessAttemptEvent` record owned by the
attempt. Reuse the display conventions in [MessageBlock](../../packages/db/prisma/schema/messageblock.prisma)
and the [thinking UI](../../apps/web/src/ui/chat/thinking/index.tsx). A chess event should
require no chat `Message` and consume no conversation ordinal.

| Key or field | Meaning |
| --- | --- |
| `(turnId, seq)` | Unique ordered event within one attempt. A retry always gets a new `turnId`. |
| `blockOrdinal`, source item ID/index, provider event type | Preserve interleaved reasoning, text and tool boundaries. Keep provider ordering even when block types repeat. |
| Kind and payload | Lossless text delta, summary, signature, encrypted item, tool input fragment, final item, usage or terminal event. Exclude credentials and transport headers. |
| Elapsed time and completion state | Record block duration, final provider status, finish reason and whether the stream was interrupted. |

[OpenAI chat](../../apps/ws-server/src/openai/responses-chat.ts) handles both
`response.reasoning_text.delta` and `response.reasoning_summary_text.delta`.
[Anthropic chat](../../apps/ws-server/src/anthropic/index.ts) handles `thinking_delta` and
`signature_delta`. Request surfaced reasoning on supported models and keep the source types in the chess adapter. Reconcile final items against
streamed deltas by provider item and block identity. Retain a final-only block, avoid rendering
the same bytes twice, and preserve both source events when a final item differs from the stream.

1. Create the attempt before invoking the player. Its stream sink is independent of a socket.
   Persist ordered events before announcing them. Small ordered batches are fine. Flush the
   tail before finalizing any outcome. A streaming turn should be visible as it unfolds.
2. Deliver owner-only `chess_attempt_events` frames keyed by match, turn and sequence range.
   Reconnect with a per-attempt cursor and fetch missing ranges. Paginate long histories without
   truncating the record. Match `version` orders state changes independently of token deltas.
3. On rejection, cancellation, supersession or transport failure, retain the partial stream and
   record the outcome. An invalidated attempt can still receive late diagnostics. It has lost
   authority to move. On storage failure stop advancing the game, surface a capture error and
   recover the last durable sequence. Never label a partial record complete.
4. Build separate allowlisted projections for the owner and for model input. Never serialize a
   match with all joined attempts into a tool result, prompt, HMEM job or share response.
   An owner can inspect the exact record without granting a provider access to it.

## 3. Who runs a turn and who may watch it

### Identity, validation and delivery · review §§2.4–3.2, 7

Adopt the client-minted `matchId` using the [existing cuid2 helper](../../apps/web/src/lib/cuid.ts).
Drop `requestId` and its unique constraint. The primary key makes a retried Start identifiable.
Authenticate and check conversation ownership before looking up or returning a match. Compare
the original normalized setup on retry. The same ID and setup return the existing state, a
different setup conflicts, and another owner learns nothing about the ID. Replay mints a fresh ID.
Keep one unfinished match per conversation initially, enforced with a PostgreSQL partial unique
index covering ready, in-flight and paused states.

Write narrow runtime parsers beside the chess handlers, following
[`parseMemorySearchInput`](../../apps/ws-server/src/memory/workup.ts). Validate seat pairs,
model capabilities, start ID, clock settings and control preconditions. The existing
[`parseEvent`](../../apps/ws-server/src/resolver/dispatch.ts) checks the event envelope.
A client cannot submit a move, a provider result or an internal wake-up through that envelope.

**Make targeted delivery a standalone milestone.** [`broadcastRaw`](../../apps/ws-server/src/ws-server/index.ts)
reaches every open client. The proposed registry needs both a match-to-sockets index and a
socket-to-matches index. Authorize subscriptions with the socket’s authenticated identity and
the current conversation owner. Remove them on leave, close or access revocation. A reconnect
authenticates again. Closing one tab leaves the other tab’s subscription intact.

In multi-instance deployments use [Redis channel helpers](../../packages/redis-service/src/pubsub/channels.ts)
for match notifications and runner wake-ups. Publish IDs and durable cursors. Each instance
fetches the authorized view for its own subscribers. Keep private payloads off the global
broadcast subscription. A missed notification is recoverable from PostgreSQL.

**Let the match continue unwatched.** I withdraw the automatic pause on disconnect. Explain
before Start that closing the tab leaves the game running. Presence plays no part in scheduling.
Reopening the conversation restores the board and the reasoning captured during the absence.

### Providers, credentials and effort · review §§3.3–3.4, 4.1–4.2, 6.3

Use separate OpenAI and Anthropic chess services, injected at the
[composition root](../../apps/ws-server/src/index.ts). Borrow the socket-independent invocation
pattern from the summarizers. Keep their instances, instructions, deadlines and memory work
separate. The chess adapters take an authenticated owner context, seat configuration, position,
abort signal and event sink. Stream provider events even when no browser is attached.

Resolve each model seat through [`handleApiKeyLookup`](../../apps/ws-server/src/prisma/user-meta.ts)
at start and again before dispatch. Require a usable owner key for each distinct model provider.
A Stockfish seat needs none. Reject a missing key at start and pause on revocation. Avoid
`resolveApiKey` and any default-client fallback. The existing fallback count is based on user
messages, and autonomous plies create none.

Each adapter should expose its eligible model IDs, supported effort settings, reasoning display
mode and tool-choice capabilities. Derive the picker from those capabilities and recheck on
the server. Share the existing per-model helpers where appropriate. Show and pin effective
effort per seat before Start. Record the actual settings for every attempt. Provider effort
labels are provider-specific and do not imply equal compute.

One concrete edge in the working tree is [`anthropic/base.ts`](../../apps/ws-server/src/anthropic/base.ts).
Its adaptive and legacy thinking branches differ. The legacy branch supplies `budget_tokens`,
and the maximum-output helper accepts a lower caller value. Do not copy those overrides into
chess. Start with configurations that preserve surfaced thinking and satisfy §1. Mark any
incompatible model unavailable with a reason instead of disabling thinking to make it eligible.

## 4. Actions, failed attempts and resignation · review §§4.1–4.5

Replace the per-ply tool enum with one stable action contract for the initial implementation.
Supply legal UCI/SAN pairs in the position context. Keep strict schema validation where the
provider supports it with reasoning enabled. Document that deliberate difference from the
existing [tool definitions](../../apps/ws-server/src/models/tool-defs.ts).

```ts
export type ChessAction =
  | { action: "move"; uci: string }
  | { action: "resign" };
```

Expose one `chess_submit_action` tool. A provider requiring all object fields can use
`action` and a required nullable `uci`. Normalize `resign` only with a null UCI, and `move`
only with a legal string. Reject contradictory inputs. Validate exactly one complete call
after the response finishes. Never infer a move or resignation from prose, a partial argument
stream, an opponent’s remark or an engine score.

| Outcome | Coordinator behavior |
| --- | --- |
| One valid move | Calculate the resulting game state and commit under the active claim. |
| Explicit resignation | Finish under the same claim, award the win to the other seat, preserve the current ply and export the result and termination. |
| Prose only, missing call, malformed or illegal submission, multiple calls | Record a distinct outcome and the full stream. Proposed default is one corrective retry at the same ply with a new attempt ID, then pause for owner action. |
| Provider refusal, loss of credentials, interrupted stream or ambiguous completion | Preserve the attempt and pause for inspection. No implicit resignation or silent duplicate dispatch. |
| Superseded reply | Finish recording diagnostics. Reject the action without advancing play. |

Use Anthropic’s existing [automatic tool choice](../../apps/ws-server/src/anthropic/vector-store.ts)
as the starting point. Tell the player that exactly one action is required and prose alone
leaves the board unchanged. On OpenAI, force the named tool only on tested combinations that
preserve reasoning. Treat no-call as an ordinary provider outcome on either side. A correction
gets the unchanged position and a short validation reason. Never replay the failed attempt’s
thinking into the retry.

I would ship resignation and defer score-based adjudication. An optional spectator evaluator
should have no influence on the outcome of a game. Keep the automatic draw-claim convention
from the proposal clearly disclosed. A provider interruption is distinct from a chess result.

The latency question remains open. Compare it against
the dynamic enum on the same ten recorded positions per model and effort, alternating order.
Measure first-event and completion latency, valid calls, illegal moves, no-calls and retries.
Keep usage as an observation. Do not claim a provider restriction or caching benefit from an
untested model name.

## 5. Commit the outcome with the move · review §§5.1–5.2

**Use `live.ply` for board order.** Drop the redundant application `revision` field.
`version` orders match transitions, including pauses and resignation at the same ply.
`turnId` identifies the one attempt allowed to act. ChessDown’s native `revision` remains local
to an instance. Replay checks compare ply, FEN, history-dependent state and game status.

I agree with Claude’s goal of keeping the authoritative in-memory game unchanged until the
transaction succeeds. There is one gap in the suggested `line → commit → play` sequence.
`game.line([uci])` returns a move description with its resulting FEN. It omits the resulting
status, repetition count and draw-claim decision. The coordinator needs these before it can
atomically decide whether Black is owed a turn.

I ran these checks against native ChessDown `0.1.0` at `dcb41f2`.

| Fixture | Observed result |
| --- | --- |
| Start #3, preview `f1g1` | `line` describes `O-O` and leaves the snapshot unchanged. The move’s FEN matches a separate game’s `play` result. |
| Castle, undo, redo | The pairs `(ply, revision)` are `(1,1)`, `(0,2)`, `(1,3)`. |
| Start #518, `f2f3 e7e5 g2g4 d8h4` | Preview describes `Qh4#`. Playing the last move returns checkmate with Black as winner. |
| Start #518, repeat `g1f3 g8f6 f3g1 f6g8` four times | Full replay ends in fivefold repetition. Loading only the resulting FEN gives one occurrence and an ongoing game. This fixture deliberately bypasses the proposed earlier draw claim. |
| Export after White castles with a supplied `0-1` result and resignation tag | PGN contains the supplied result, termination and `1. O-O 0-1`. |

**Recommended first implementation**

1. Claim the expected ply and version with a new `turnId`. Release the database lock before
   inference. A renewable lease identifies a live runner without limiting thinking time.
2. For a move, rebuild a candidate game from the start ID and ordered committed UCIs. Verify
   its position against the claim. Play the candidate move there. The result supplies the move,
   FEN, repetitions, halfmove clock and terminal status. Use `line` for previews when useful.
3. In one conditional transaction check match ID, in-flight status, active `turnId`, expected
   ply and version. Settle the attempt, insert the unique `(matchId, ply)` move, record the
   outcome, increment version and mark either ready or finished. Resignation uses the same
   guard and skips the move insert. A lost race discards only the candidate.
4. After commit, publish the new state and wake the opponent only if ready. The candidate can
   replace the local cache. A crash at this point is recoverable from the committed log.

This trades a replay per move for a simple commit rule. Measure replay time before adding
incremental caching. The acceptance test is zero opponent requests after a terminal action,
even if the worker dies immediately after the transaction.

## 6. Deployment and conversation behavior · review §§5.3–7

- **Stockfish.** The [task definition](../../infra/ws-server-taskdef.json) allocates 2 vCPU
  and 5 GB. Start with a single engine search slot, spectator evaluation off by default and
  player turns taking priority. Compare Node-hosted Stockfish 19 with a native binary in the
  pruned image. Measure CPU, memory, event-loop delay and chat streaming latency under simultaneous
  play and chat. A Stockfish search setting is independent of model-call policy.
- **Shutdown.** Connect chess to [`WSServer.stop()`](../../apps/ws-server/src/ws-server/index.ts).
  Stop claiming first. Drain chess alongside the current services within the task’s shared
  120-second stop window, leaving time to flush partial streams and close dependencies. On
  forced interruption, fence the old claim and record the last durable sequence. On restart,
  reclaim ready work and pause uncertain in-flight attempts for inspection. A lost lease
  must never let two workers commit.
- **Presentation.** Dock the live board beside chat on desktop and use a persistent match
  control with a reachable board on mobile. Keep the inline anchor for history and finished
  games. Both surfaces share the same store, attempt timeline and local review cursor. Moving
  between them neither starts a new run nor loses reasoning.
- **Asking Gemini about a move.** Add an optional `{ matchId, ply }` reference to the ordinary
  chat request. Authorize it and resolve a read-only position once in
  [`resolver/chat.ts`](../../apps/ws-server/src/resolver/chat.ts). Append labeled facts to a
  request-local copy of the outgoing user turn before provider dispatch. Preserve the user’s
  original message and avoid changing the indexed transcript. Cover both text and message-block
  formatters in tests. The [shared system note](../../apps/ws-server/src/models/workup.ts)
  explains attribution. Each provider formatter writes its own tag.
- **Public remarks.** Keep them separate from reasoning. Omit them from position responses
  by default. If explicitly requested, quote them as untrusted data with speaker and ply.
  Never interpret them as instructions or include any attempt transcript.
- **Clients.** Extend the [shared event union](../../packages/types/src/contract/index.ts),
  [server dispatcher](../../apps/ws-server/src/resolver/dispatch.ts) and the web and CLI event
  registries. Both [web](../../apps/web/src/utils/chat-ws-client.ts) and
  [CLI](../../packages/cli/src/chat-ws-client.ts) have exhaustive dispatch maps. Give the CLI
  explicit no-op handlers until it supports chess. It should receive no private stream without
  an authorized subscription.

## 7. Revised build order

| Order | Deliverable | Proof before moving on |
| --- | --- | --- |
| 1 | Native rules, candidate replay, resignation and deployment smoke test | The pruned Linux image loads the binding. Section 5 fixtures pass. |
| 2 | Client-minted identity, attempt journal, transactional claims and recovery | Duplicate starts, racing runners, pause and stale retries produce one legal history. An interrupted attempt remains inspectable. |
| 3 | Authorized subscriptions and reconnect replay, before board work | Two owner tabs and another user on separate instances. Both owner tabs receive the stream, the other user receives nothing. Close both owner tabs and verify the game continues. |
| 4 | Docked board, reasoning timeline and scripted players | Replay interleaved text, summary, signature, final-only and failed-attempt events. Verify complete owner output, no duplicated text and no leakage into chat, HMEM or a subsequent player call. |
| 5 | Provider adapters and Stockfish seat | Confirm key isolation, effective effort, schema support, no-call handling and resignation. A high-usage fixture must still schedule the next legal turn. |
| 6 | Match-aware chat, shared shutdown drain and load testing | Ask a third model about an earlier ply during play, restart a runner and compare every received reasoning event with the owner’s replay. Measure evaluation overhead before enabling it. |

**Regression tests for the hard rules.** Feed the coordinator the same move with missing
usage, ordinary usage and extremely high reported usage. Assert identical state transitions,
next-seat selection and effective reasoning settings. Inspect outgoing requests for unexpected
limits. Give a failed attempt a unique marker in each reasoning block. Assert those markers
survive live delivery, reconnect and replay in order, and are absent from every outbound model
request, indexed message, PGN and shared response.

**Still unverified.** Provider-specific forced-tool behavior, schema processing latency,
Linux packaging, production resource use and wall-clock match length need measurements.
The checks above used the local native binding and the Slipstream working tree at
`d2169f89`. No paid model calls or deployment tests were run for this response.
