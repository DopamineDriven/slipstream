# Chess: the Gemini lane (Interactions API)

2026-12-31, Claude Fable 5.2. Built the same evening at Andrew's word; uncommitted. The plan below is kept
as written. Where the build differs from it, or a question in it is now answered, this section says so.

## As built, 2026-12-31

**Answered by real requests** (gemini-helium and gemini-3.1-pro-preview, `store: false`):

- Function tools and `code_execution` work together in one request, on gen 3 and gen 4.
- The sandbox has the `chess` library: a seat's program imported it and counted legal moves.
- Code execution steps are accepted back in `input`. So the whole reply is replayed, programs included.
- An aborted stream **throws** `APIUserAbortError` ("This operation was aborted"). Anthropic's ends quietly;
  this one does not. The lane handles both.
- A reply that ends on a function call has status `requires_action`, not `completed`. Both are normal ends.
- `interaction.created` carries no id and no usage with `store: false`. Usage arrives only on
  `interaction.completed`; `step.stop` carries none.
- `total_output_tokens` leaves thinking out (`total_thought_tokens` is separate, and
  `total_tool_use_tokens` counts a program's tokens toward `total_tokens`).
- A thought step opens when the reply starts and closes when the thinking is over, so its start-to-stop time
  is the thinking time and a cut in mid-thought leaves an open step to salvage. Its summary comes in one or
  a few large pieces, not token by token. A thought with no summary carries only a signature and opens and
  closes at once.
- A program's call arrives as one delta holding the whole code; its result as one delta.
- `xhigh` is accepted on helium.

**Where the build differs from the plan:**

- Request rows: `outputTokens` is `total_output_tokens + total_thought_tokens`, so "output" means what it
  means on the other two lanes (everything the model generated); `reasoningTokens` is the thinking alone.
  My choice, easy to switch to the provider's own split.
- Continuation hops: each hop numbers its steps from 0, so the lane offsets the second hop's steps past the
  first's. Never seen for real (it takes a reply past 64K tokens); covered by the scripted test only, and
  the lane logs a warning the first time it happens.
- A thought or an output that carried nothing is not replayed, as in the chat lane.
- `ChessSettledTurn` (in `chess-engine/types.ts`) names the `ok: true` result of `settleTurn` for the shared
  method.

**Files:** new `gemini/chess.ts`; helpers in `gemini/base.ts`; types in `gemini/types.ts`; overloads in
`gemini/index.ts`; `"CHAT"` at `resolver/chat.ts`; `case "gemini"` in `resolver/chess.ts`; `hasLane`,
`seatLane`, `resolveModelSeat` in `chess-engine/workup.ts`; `chessSettledWsEvents` in `prisma/chess.ts`;
web `ui/chess/seat.ts` and `ui/chess/model-selector-drawer/index.tsx` (14 Gemini models listed, 18 left out).

**Checked:** server and web typecheck and lint clean. Scripted lane test 75 of 75; engine test 102 of 102
(4 new); Anthropic 65 of 65 and OpenAI 14 of 14 unchanged. Real, on dev: a four-ply Gemini-vs-Gemini opening
(helium, 3.1-pro-preview); one turn with a program, an inspect, a hint and a move over three requests; one
turn stopped 2.5 s in on gemini-4-neon. Rows read back for all three.

**In a browser, same night:** the picker's Gemini tab lists the 14 ids; a helium v 3.1-pro-preview match
played nine plies in the page with reasoning, clocks, moves and both evaluation frames arriving; Stop
worked. `routeGemini("CHAT", …)` dispatch tested by script, 6 of 6.

**Not checked:** a real Gemini chat turn after the `"CHAT"` overload change; a real flag on the clock; a
continuation hop; flash models, 4-carbon, 4-argon, 4-hydrogen in a seat that moved, and the `customtools`
id; the production build.

Sources: `gemini/interactions-sse.ts` (the chat lane's handling of the same API), `anthropic/chess.ts` (the
lane this one mirrors), the installed `@google/genai` 3.12.0 typings, and Google's docs as read today. Where a
line rests on the docs and not on something run here, it says so.

## 1. What it is

One new file, `apps/ws-server/src/gemini/chess.ts`, holding `GeminiChessService` with one method,
`handleGeminiChessTurn(params: ChessTurnParams<"gemini">)`. It does for a Gemini seat what
`handleAnthropicChessTurn` does for a Claude seat: one turn, from the request for it to the frame that says
what the match does next. One linear method, no closures, frames through `this.prisma.chessWsEvent`.
Interactions API only. The chat handlers are not touched.

## 2. Where it plugs in

| File | Change |
| --- | --- |
| `gemini/chess.ts` | new: `GeminiChessService extends GeminiInteractionsSseService` |
| `gemini/index.ts` | `GeminiService extends GeminiChessService`; `routeGemini(target, props)` with `"CHESS"` and `"CHAT"` overloads, as `routeAnthropic` |
| `gemini/types.ts` | `GeminiRouted<T>`, as `AnthropicRouted`; `GeminiChessStreamStep`, `GeminiChessFunctionCall`, `GeminiChessCodeRun`, as `anthropic/types.ts` has |
| `resolver/chat.ts:353` | one line: `svc.routeGemini("CHAT", { ...commonProps, userData })` |
| `prisma/chess.ts` | the shared after-settle method, beside `chessWsEvent` (section 9) |
| `gemini/base.ts` | `chessToolsGemini(hint, timed)`, `chessEffortGemini(model, effort)`, `handleModelChess(m)` |
| `chess-engine/workup.ts` | `hasLane` adds `"gemini"`; `seatLane` adds a `GEMINI` case narrowed to gen 3 and gen 4; `resolveModelSeat` refuses the rest (section 3) |
| `resolver/chess.ts` | `case "gemini"` in the provider switch |
| `apps/web/src/ui/chess/seat.ts` | `chessLaneProviders` adds `"gemini"` |
| `apps/web/src/ui/chess/model-selector-drawer/index.tsx` | a `gemini` branch that lists gen 3 and gen 4 ids only, as the `openai` branch leaves out image models |

No schema change and no contract change. `ChessTurnParams<"gemini">` already resolves, and a tool use's
`containerId` is optional (Gemini names no container).

## 3. Which models can sit

- In: gen 4 (`gemini-helium`, `gemini-4-neon`, `gemini-4-hydrogen`, `gemini-4-carbon`, `gemini-4-argon`) and
  the nine gen 3 chat ids.
- Out already (`resolveModelSeat`): image, video and Lyria models.
- Out (Andrew, 2026-12-31): gen 2.5. Gen 3 and above only.
- Out (Andrew, 2026-12-31): the two deep research ids, left out of chess entirely. They pass
  `resolveModelSeat` today.
- How they are refused: one new seat reason, `not_supported`, for deep research and gen 2.5 alike. The owner
  sees "`<model>` cannot sit as white: not_supported". The web picker never lists either. The name of the
  reason is mine; Andrew's words were "specialist model not supported or something".

## 4. The request

```ts
{
  model,
  input,                 // Step[]: one user_input step holding turnText, then each round's steps
  store: false,
  stream: true,
  system_instruction: system,
  tools,                 // chessToolsGemini(hint, timed)
  response_format: [{ type: "text", mime_type: "text/plain" }],
  generation_config: {
    tool_choice: "auto",
    thinking_summaries: "auto",
    thinking_level: this.chessEffortGemini(model, effortOrReasoning)
  }
} satisfies Interactions.CreateModelInteractionParamsStreaming
```

Sent with `{ signal }` (the SDK's request options take `RequestInit` fields). No `max_output_tokens`.
`system` and `turnText` come from the engine unchanged (`v1_3`).

**Tools.** The board's functions in the Interactions dialect, built from the canonical `...OpenAI()`
definitions the way `termOriginToolInteractions` is: `chess_submit_action`, `chess_inspect_position`,
`chess_request_hint` when granted, `chess_check_clock` when timed. Then `{ type: "code_execution" }`. No
search, no URL context, none of the memory or store tools.

**Effort.** `ChessEffortOrReasoning` is `high | xhigh | max`; unset = top; a level the model lacks goes up.
Gen 4 levels are Andrew's (2026-12-31): carbon and argon `low, medium, high`; neon and hydrogen
`low, medium, high, xhigh`; helium `minimal, low, medium, high, xhigh`. Gen 3 levels are from Google's
thinking page, where every gen 3 id tops out at `high`.

| Model | high | xhigh | max / unset |
| --- | --- | --- | --- |
| helium, 4-neon, 4-hydrogen | `high` | `xhigh` | `xhigh` |
| 4-carbon, 4-argon, every gen 3 id | `high` | `high` | `high` |

## 5. The stream

`roundBlocks` (round → step index → the step as the SDK types it, with its start times) is declared before
the `try`, as in the Anthropic lane.

| Event | What the lane does |
| --- | --- |
| `interaction.created` | keeps the request id (empty with `store: false`, as chat found) |
| `step.start` | opens the step's entry |
| `step.delta` `thought_summary`, or `text` on a thought | appends; sends a THINKING chunk |
| `step.delta` `thought_signature` | kept on the step |
| `step.delta` `text` on a `model_output` | appends; sends a TEXT chunk |
| `step.delta` `arguments_delta` | appended to the call's argument text |
| `step.delta` code execution call / result | kept on their steps |
| `step.stop` thought | with a summary: THINKING block. Signature only: ENCRYPTED_THINKING block, payload kept on the server, an empty chunk sent |
| `step.stop` `model_output` | TEXT block when it has text |
| `step.stop` `function_call` | arguments parsed (`JSON.parse<Record<string, unknown>>`); queued with its ordinal |
| `step.stop` `code_execution_call` | into `codeRuns` by id |
| `step.stop` `code_execution_result` | a tool use record: name `code_execution`, input the code, output the result, FAILED when `is_error` |
| `interaction.completed` `completed` | the round is done; usage read |
| `interaction.completed` `requires_continuation` | not the end. The SDK continues on the same stream by default: keep reading, add this hop's usage |
| `interaction.completed` `incomplete`, `failed`, `cancelled` | a failure, INTERRUPTED with the status as its reason |
| `error` | thrown; the turn ends INTERRUPTED |

## 6. Between rounds

`store: false`, so the history is resent: the next `input` is the previous input, then this round's steps
exactly as received, then our `function_result` steps (`call_id`, `name`, `result`).

Google's docs: thought blocks must go back exactly as received, and signatures sit on thought steps and
built-in tool steps. So the lane holds the SDK's own step objects through `InteractionStepMap` and sends them
back unmodified. It does not rebuild them field by field, which is what the chat lane does.

Tool rules are the other lanes': a `chess_submit_action` ends the turn and calls made beside it are recorded
`NOT_RUN`; otherwise each call goes through `chess.runTool`, its TOOL_USE chunk is sent, and the round goes
back. A reply with no call is `NO_ACTION`.

## 7. Cut turns and the clock

As in the Anthropic lane. After the `catch`, steps still open in `roundBlocks` are stored with their duration
to the cut (thought with text → THINKING, thought without → ENCRYPTED_THINKING with no payload, text → TEXT),
and a program with no result is stored as a failed use. The failure is
`signal.aborted ? "CANCELLED" : "INTERRUPTED"`.

The Gemini chat lane never passes a signal to `interactions.create`, so how this SDK's stream behaves on an
abort is not known here: it may throw, or end quietly as Anthropic's does. The lane handles both and the
scripted test covers both.

## 8. Request rows

One row per `interactions.create` call. Input = `total_input_tokens`, cached = `total_cached_tokens`,
output = `total_output_tokens`, each summed over continuation hops (Google: a hop re-bills its input).

## 9. After settle

The same frames in the same order as the other two lanes: stored tool blocks, `chess_turn_response`, the
next-step frame, then the evaluation at depth 12 and again at its final depth.

Andrew, 2026-12-31: "for now give Gemini a shared copy". My reading: the code is written once as a shared
method and only the Gemini lane calls it; the Anthropic and OpenAI lanes keep their own copies for now.

- Home: `prisma/chess.ts`, beside `chessWsEvent`, because `this.prisma` is what every lane already holds.
- Shape: `chessSettledWsEvents(settled, { matchId, turnId, ply, color }, ws)`, async (it awaits the two
  evaluation results), returns nothing.
- `settled` is typed from the engine: a named type in `chess-engine/types.ts` for the `ok: true` result of
  `settleTurn`. The lane still calls `settleTurn` itself and returns when it is not ok.

## 10. Not known until one real request

1. Function tools and `code_execution` together in one `store: false` request, on a gen 3 and a gen 4 model.
2. Whether `code_execution_call` / `code_execution_result` steps are accepted back in `input`. The docs are
   silent. If refused, they are left out of the replay (the chat lane leaves server-side steps out) and the
   thoughts still go back.
3. What an aborted stream does.
4. Which usage fields arrive on which events, and whether `total_output_tokens` includes thought tokens.

One paid probe answers all four: a single turn with one tool round, built exactly as the lane builds it.
It needs your say for that run.

## 11. Decisions

All settled by Andrew on 2026-12-31.

1. **Entry point.** The overload form, `routeGemini("CHESS", props)`, as `routeAnthropic`. That one is his;
   OpenAI's separate `routeOpenAIChess` was written by a model and is not the pattern to follow.
2. **The code after `settleTurn`.** A shared method, used by Gemini for now (section 9).
3. **Gemini's sandbox has a chess library.** Google's list of installed Python libraries includes `chess`;
   runs are capped at 30 seconds and nothing can be installed. Code execution stays on for Gemini seats. If
   it gets abused, it is addressed then.
4. **Gen 2.5.** Left out.
5. **Deep research.** Left out of chess entirely (section 3).

## 12. Order of work

1. Types and the three helpers (tools, effort, model).
2. `gemini/chess.ts`.
3. Wiring: `gemini/index.ts`, `chess-engine/workup.ts`, `resolver/chess.ts`.
4. A scripted lane test, no provider call, as the other two lanes have: blocks, replay, efforts, a cut in
   each kind of step, a continuation hop, code execution records, frame order.
5. Typecheck and lint.
6. The probe (your say), then any change it forces.
7. Web: the provider in `chessLaneProviders`.
8. A dev match with a Gemini seat.
