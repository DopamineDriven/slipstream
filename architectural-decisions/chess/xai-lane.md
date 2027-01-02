# Chess: the xAI lane (Grok, hand-rolled Responses client)

2027-01-01, Claude Fable 5.2. Written as a plan; applied the same morning at Andrew's word ("yes please
input it"). Uncommitted. The plan below is kept as written; this section says where the build differs.

## As built, 2027-01-01

- Sections 6 to 9 are in the code: the lane in `xai/chess.ts`, `routeXai` overloads, the engine, both
  resolvers and the web picker (six Grok chat models listed, seven left out).
- The four tool types were already in `xai/responses-types.ts`, hand-typed by Andrew, with his three new
  memory tool types beside them. I added the four to `ToolUnion`, and the two lane types and `GrokRouted`.
- One word changed in his `ChessInspectPositionTool`: `ply` was `type: "number"`, and the definition in
  `models/tool-defs.ts` sends `"integer"`, so the definition did not fit the type. It is `"integer"` now,
  as in his `ChessRequestHintTool`.
- His two unused imports in `xai/chess.ts` (`GrokProviderChatRequestEntity`, `$Enums`) are removed; lint
  warned on both.
- Section 11's decisions were not answered, so the build takes the plan's defaults: board tools only (no
  code interpreter; changed the same afternoon, see "Code execution" below), `strict: false` on the move
  tool, `grok-build-0.1` refused as `not_supported`, the 4.20 pair seated with no effort.
- Checked: server and web typecheck and lint clean; a scripted lane test fed as SSE text through
  `ResponsesStreamParser`, 43 of 43; the other lanes' tests unchanged.
- Not done: any request to xAI for chess. Section 10 items 2 to 6 are still unknown.
- Section 10 item 1 is answered (later the same day): Andrew captured a code run and typed it by hand in
  `event-types.ts`. The item is `code_interpreter_call` (`id` starting `ci_`, `code`, `outputs`), opened by
  `response.output_item.added`, then `response.code_interpreter_call.in_progress`,
  `response.code_interpreter_call_code.delta` and `.done`, `response.code_interpreter_call.interpreting`,
  `.completed`, and `response.output_item.done` carrying the code and `outputs`. A `logs` output is a JSON
  string with `stdout`, `stderr`, `exit_code`, `command_timed_out` and `output_files`. The seven captured
  events fit his types and parse through `ResponsesStreamParser`. The lane did not offer the tool at that
  point; it does now, see below.

### Code execution, added 2027-01-01 afternoon

At Andrew's word ("yes please else it's not fair"), answering section 11 decision 1. Uncommitted.

- **Tool.** `chessToolsGrok` pushes `{ type: "code_interpreter" }` last, after the board's functions.
- **Request.** `include` is `["reasoning.encrypted_content", "code_interpreter_call.outputs"]`. Andrew
  changed that line himself.
- **A run opens** on `response.output_item.added` with a `code_interpreter_call` item. It takes its place
  among the turn's blocks there and is held in `codeRuns` (a Map, `ci_` item id to `GrokChessCodeRun`:
  `code`, `ordinal`, `round`, `startedOn`, `startedAt`). The type is in `xai/responses-types.ts`.
- **Its code** comes from `response.code_interpreter_call_code.delta` (appended) and `.done` (replaces).
  The three `response.code_interpreter_call.*` state events carry nothing the lane needs and pass through.
- **A run closes** on `response.output_item.done`: a stored tool use named `code_interpreter`, `input` the
  item's code, `output` `JSON.stringify(item.outputs)`, timed from `added` to `done`. `COMPLETED` when the
  item's status is `completed`; otherwise `FAILED` with the item's status as `errorCode`.
- **A run still open when the turn ends** (a cut, a dropped stream) is stored `FAILED` / `NO_RESULT` with
  the code that had arrived. On a cut while a program is open, no duration-only reasoning block is added:
  the model was running a program, not thinking.
- **The reasoning anchor** moves on when a run's item finishes, as for every finished item, so reasoning
  after a program is timed from the program's end.
- **Not replayed.** A later request in the same turn carries function calls and their outputs only, as
  before. A program run before a board tool call is not in the next request's input. Whether xAI accepts a
  `code_interpreter_call` item in `input` is not known.
- **Checked:** the scripted lane test, 54 of 54. It covers a program followed by a board tool and a move,
  a program xAI reports as failed, a cut while a program runs, a cut while its code is still arriving, and
  a replay of Astra's captured stream
  (`src/test/code-execution/__out__/xai-grok-4.7-xhigh-scannable.sse`: two summary parts, one program, the
  text "OK"). The other six scripted tests pass; server typecheck clean; lint has no finding in the changed
  files.
- **Not done:** any request to xAI for chess. The `image` output shape is typed but no capture shows one
  (the run that wrote a PNG reported it under `output_files` in its `logs` output).

### First real turn, 2027-01-01 evening

One paid turn on `grok-4.7` at Andrew's word, through the lane itself, with the lane's `fetch` wrapped so
each stream was saved untouched. Dev match `goyps9pajf37qc4z0g370ud5`: effort `high`, `BLITZ_5_0`, hints
on. The turn text carried a probe line asking for a short program that writes a small file, then
`chess_inspect_position`, then the move. Match stopped after the ply.

- **It played.** Two requests, 13.9 s, `e2e4`, then `chess_turn_response`, `chess_turn_ready` and the
  evaluation. Both request rows `COMPLETED` with xAI's id and usage (6,821 in, 4,352 cached, 263 out, 216
  reasoning; then 7,427, 6,528, 658, 601).
- **Stored, in order:** THINKING, the program, ENCRYPTED_THINKING (605 ms, from the anchor), the inspect
  call, THINKING, a second program, THINKING, the submission. Eight blocks, places 0 to 7.
- **No event outside his union.** HTTP 200, no `[DONE]` line; the stream ends after `response.completed`.
- **Section 10 item 4, answered.** A reasoning item with a summary opens when its summary starts: its
  `output_item.added`, `part.added` and first delta arrive together. Its closing events arrive only when
  the next item opens. A reasoning item with no summary arrives opened and closed in the same instant,
  after the fact, so the anchor is what times it.
- **Section 10 item 6, in part.** The board's tools, the instructions and the turn text cost about 3,500
  input tokens (`usage.context_details.input_tokens`: 3,534). `usage.input_tokens` was 6,821 on the same
  request: it counts each pass of xAI's own tool loop. The 4.20 pair were not run.
- **Still unknown:** items 2 (a failed response), 3 (`strict: true`) and 5 (an abort mid-stream).
  `response.error` and `response.incomplete_details` exist on the response object; both were null.
- **The program ran twice.** The second request carries the board call and its result but not the first
  program, and the model, reading the probe line again with no program in sight, ran it again. That is
  the cost of not replaying programs, seen once.
- **Files come back whole.** Each run's `logs` output listed `probe.txt` under `output_files` with its
  bytes as a number array, and the lane stored them in the OUTPUT row as they came. Plan for that:
  `architectural-decisions/chess/xai-code-files.md`.
- **The streamed thinking time runs behind the stored one.** The lane sends a chunk per summary delta and
  none when a part closes, as the other lanes do. xAI holds a part's closing events until the next item,
  so one block's last streamed figure was 4,307 ms and its stored one 6,469 ms.

### A program item sent back as input, 2027-01-01 evening

One more paid request at Andrew's word ("try sending a code_interpreter_call as input"). It was the
traced turn's second request as the lane builds it, with the first request's finished
`code_interpreter_call` item added: `input` was user text, the program item as xAI returned it (`id`,
`type`, `status`, `code`, `outputs`), the `function_call`, the `function_call_output`. The texts came from
a fresh dev match at the same start (`fwpx2c9swcnebcs3b4ulmo2x`), stopped before the request; no turn was
claimed.

- **Accepted.** HTTP 200, a normal stream, `response.completed`.
- **The model did not run the program again.** It reasoned about the position and called
  `chess_submit_action` with `e2e4`. With the same text and no program item (the traced turn), it ran the
  program a second time. One run each way.
- **The lane does not replay programs yet.** The change is small: keep each finished program item of a
  request and put it in the next request's `input` ahead of the calls. `ResponsesComprehensive` already
  admits the item (`xAIResponses.OutputItem.Done["item"]`), so no type changes.
- **A replayed item carries its `outputs`**, file bytes included. Whether xAI accepts the item with the
  bytes taken out is not known.

### What prod says about this, read 2027-01-01 evening

Aggregates only, read-only, at Andrew's word. 11 matches, 501 turns, 502 requests (OpenAI, Gemini,
Anthropic seats).

- One turn in 501 took a second request. Board tools other than the submission were called twice in all
  (`chess_check_clock`, once each by an OpenAI and an Anthropic seat).
- 36 programs in 21 turns: `gpt-5.6-sol` 25 in 16 of its 62 turns, `claude-fable-5-2` 4 in 4 of 88,
  `gemini-3.1-pro-preview` 7 in one turn (3 failed). No other seat ran one.
- No program was followed by a later request in its turn. So the case where a missing program costs
  anything has not happened in prod on any lane.
- No program wrote a file (none of the 36 sources opens a file for writing or saves a figure).
- A turn with a program runs about four times as long: 38.5 s against 9.4 s on OpenAI seats, 47.3 s
  against 9.6 s on Anthropic seats. The programs themselves took 3.6 s and 1.5 s of that.

Read for this: `xai/event-types.ts`, `xai/responses-types.ts`, `xai/response-sse.ts`, `xai/stream-workup.ts`,
`xai/responses-api-linear.ts` (the chat handler), `xai/base.ts`, `xai/index.ts`, and the Sakana lane, which
is the nearest shape (Responses API, `store: false`, calls and outputs replayed).

The lane code in section 7 was compiled as a throwaway file against the current tree, with the type
additions declared locally, and gave 0 errors. The four tool types of section 6 were compiled separately
against the canonical definitions in `models/tool-defs.ts`: each definition fits its own type, and four
wrong shapes are refused. Nothing has run against xAI.

## 1. What is different about xAI

- **No SDK.** The request is a `fetch` to `this.baseUrl` (`https://api.x.ai/v1/responses`) with a bearer key,
  and the stream is read by `ResponsesStreamParser.createXAIResponsesParser(response)`, which yields
  `{ event, data }` typed by `XAIResponsesSSEEvent` from `event-types.ts`. The lane can only see what those
  types name.
- **`createResponsesStream` is chat-shaped.** It takes the whole chat request and builds chat tools (web
  search, X search, code interpreter, the memory tools). The chess lane does its own `fetch` with the same
  URL, headers and parser, and passes `signal`, which the chat handler never does.
- **`include: ["reasoning.encrypted_content"]` stays on.** It shapes the whole stream, the summary events
  included.
- **Reasoning items are never sent back.** Between requests the lane replays the function calls and their
  outputs and nothing else, as the chat handler does. A reasoning item in the input breaks the API.
- **Durations follow the chat handler**, the reference for exact clocks: a summary part is one THINKING
  block, timed from `reasoning_summary_part.added` to `reasoning_summary_part.done`, never rounded.

## 2. Where it plugs in

| File | Change |
| --- | --- |
| `xai/chess.ts` | add `chessEffortGrok`, `chessToolsGrok`, `handleGrokChessTurn` to the class already there |
| `xai/responses-types.ts` | four hand-written tool types, one per board tool, join `ToolUnion`; `GrokActiveChessBlock`, `GrokChessFunctionCall` |
| `xai/types.ts` | `GrokRouted<T>`, as `AnthropicRouted` |
| `xai/index.ts` | `xAIService extends GrokResponsesChessService`; `routeXai(target, props)` overloads |
| `resolver/chat.ts:401` | one line: `svc.routeXai("CHAT", commonProps)` |
| `resolver/chess.ts` | `case "grok"` in the provider switch |
| `chess-engine/workup.ts` | `hasLane` adds `"grok"`; `seatLane` adds a `GROK` case; `resolveModelSeat` refuses `grok-build-0.1` |
| `apps/web/src/ui/chess/seat.ts` | `chessLaneProviders` adds `"grok"` |
| `apps/web/src/ui/chess/model-selector-drawer/index.tsx` | a `grok` branch listing the chat models only |

No schema change, no contract change.

## 3. Which models can sit

From `handleModelChess` as written: every Grok model except image, video, multi-agent and build. That
leaves `grok-4.7`, `grok-4.6`, `grok-4.5`, `grok-4.3`, `grok-4.20-0309-reasoning` and
`grok-4.20-0309-non-reasoning`.

`resolveModelSeat` already refuses image and video (`generation_only`) and multi-agent
(`no_function_tools`). `grok-build-0.1` passes it today; it needs a refusal there (decision 3).

## 4. The request

```ts
{
  model,
  input: roundInput,      // one user item with turnText, then each round's calls and outputs
  store: false,
  stream: true,
  instructions: system,
  reasoning: this.chessEffortGrok(model, effortOrReasoning),
  user: userId,
  logprobs: false,
  tools,                  // chessToolsGrok(hint, timed)
  include: ["reasoning.encrypted_content"],
  tool_choice: "auto",
  parallel_tool_calls: true
} satisfies ResponsesContentWorkup
```

No `max_output_tokens`, `temperature` or `top_p`. A response that is not `ok` throws with its status and
body, as `createResponsesStream` does.

**Effort.** `ChessEffortOrReasoning` is `high | xhigh | max`; a level the model lacks goes up; unset = top.
No Grok model takes `max`.

| Model | high | xhigh | max / unset |
| --- | --- | --- | --- |
| grok-4.7, grok-4.6 | `high` | `xhigh` | `xhigh` |
| grok-4.5, grok-4.3 | `high` | `high` | `high` |
| grok-4.20-0309-reasoning, -non-reasoning | no `reasoning` field | | |

**Tools.** The board's functions from the canonical `...OpenAI()` definitions: submit, inspect, hint when
granted, clock when timed. The submit tool goes out `strict: false`; every function tool the chat handler
sends is. No web search, no X search, no memory or store tools. Code execution is decision 1.

## 5. The stream, by the names in `event-types.ts`

| Event | What the lane does |
| --- | --- |
| `response.created` | keeps `response.id` for the request row |
| `response.output_item.added`, not reasoning | closes the open block |
| `response.output_item.added`, `function_call` | opens the call in a Map by item id, arguments empty |
| `response.function_call_arguments.delta` / `.done` | appends to, then sets, that call's arguments |
| `response.reasoning_summary_part.added` | closes the open block; opens a THINKING block, clock from here |
| `response.reasoning_summary_text.delta` | appends; marks the item as surfaced; sends a THINKING chunk |
| `response.reasoning_summary_part.done` | closes that THINKING block; moves the anchor |
| `response.output_text.delta` | opens or appends a TEXT block; sends a TEXT chunk |
| `response.output_item.done`, `reasoning`, not surfaced | ENCRYPTED_THINKING block holding `encrypted_content`, timed from the anchor; an empty chunk is sent |
| `response.output_item.done`, `function_call` | the finished call takes its ordinal and is queued, once |
| `response.output_item.done`, any | moves the anchor |
| `response.completed`, status `completed` | closes the open block; writes the request row with usage |
| the stream ends without it | a failure: CANCELLED if the signal is aborted, else INTERRUPTED |

The anchor is the Sakana lane's: set when a request goes out and moved on by every finished item and
summary part. It times reasoning that has no summary, which the chat handler stores with 0 ms, and it times
a cut that lands while nothing with text is open.

Usage read from `response.usage`: `input_tokens`, `input_tokens_details.cached_tokens`, `output_tokens`,
`output_tokens_details.reasoning_tokens`, `total_tokens`.

Tool rules, the NOT_RUN record, cut-turn salvage and the after-settle frames
(`prisma.chessSettledWsEvents`) are the other lanes'.

## 6. Type additions

`xai/responses-types.ts`. One type per tool, written by hand in the style of `SlatherUserStoreTool`: each
tool has its own parameters, so a name cannot be paired with another tool's shape. (The first draft of this
plan had one loose `ChessFunctionTool` with `Record<string, …>` properties, after `MemoryFunctionTool`. It
let any of the four names go with any parameters. Andrew, 2027-01-01: "don't they each have their own
shape?", and "I hand typed everything meticulously, I don't want that to change now".)

`required` is a `readonly` tuple because the canonical definitions are `as const`.

```ts
export type ChessSubmitActionTool = {
  type: "function";
  name: "chess_submit_action";
  description: string;
  parameters: {
    type: "object";
    properties: {
      move: {
        type: "string";
        description: string;
      };
    };
    required: readonly ["move"];
    additionalProperties: false;
  };
  strict?: boolean | null;
};

export type ChessInspectPositionTool = {
  type: "function";
  name: "chess_inspect_position";
  description: string;
  parameters: {
    type: "object";
    properties: {
      ply: {
        type: "integer";
        minimum: 0;
        description: string;
      };
    };
    required: readonly ["ply"];
    additionalProperties: false;
  };
  strict?: boolean | null;
};

export type ChessRequestHintTool = {
  type: "function";
  name: "chess_request_hint";
  description: string;
  parameters: {
    type: "object";
    properties: {
      depth: {
        type: "integer";
        minimum: 1;
        maximum: 20;
        description: string;
      };
      ply: {
        type: "integer";
        minimum: 0;
        description: string;
      };
    };
    required: readonly [];
    additionalProperties: false;
  };
  strict?: boolean | null;
};

export type ChessCheckClockTool = {
  type: "function";
  name: "chess_check_clock";
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, never>;
    required: readonly [];
    additionalProperties: false;
  };
  strict?: boolean | null;
};

export type ToolUnion =
  | RemoteMCPTool
  | WebSearchTool
  | XSearchTool
  | FileSearchTool
  | CodeInterpreterTool
  | SlatherUserStoreTool
  | ImageGenerationTool
  | MemoryFunctionTool
  | LocalToolFunctionTool
  | ChessSubmitActionTool
  | ChessInspectPositionTool
  | ChessRequestHintTool
  | ChessCheckClockTool;

export interface GrokActiveChessBlock {
  content: string;
  startedAt: number;
  startedOn: Date;
  type: Include<$Enums.ChessBlockType, "TEXT" | "THINKING">;
}

export interface GrokChessFunctionCall {
  call: FunctionCallContext;
  ordinal: number;
  startedOn: Date;
}
```

`xai/types.ts`:

```ts
export type GrokRouted<T extends "CHESS" | "CHAT" = "CHESS"> =
  T extends "CHESS"
    ? ChessTurnParams<"grok">
    : T extends "CHAT"
      ? ProviderChatRequestEntity
      : never;
```

## 7. `xai/chess.ts`, whole

The constructor and `handleModelChess` are Andrew's, unchanged apart from indentation. Two imports in his
file are not used by the lane and are left out here: `GrokProviderChatRequestEntity` and `$Enums`.

```ts
import type {
  ChessRoundFailure,
  ChessSubmissionCall,
  ChessTurnParams
} from "@/chess-engine/types.ts";
import type { LocalToolBroker } from "@/local-tools/local-tool-broker.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type {
  ChessToolUseRecord,
  ChessTurnBlockInput,
  ChessTurnRoundInput
} from "@/prisma/chess.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type {
  FunctionCallContext,
  FunctionCallOutput,
  GrokActiveChessBlock,
  GrokChessFunctionCall,
  InputReasoningProps,
  ResponsesComprehensive,
  ResponsesContentWorkup,
  ToolUnion
} from "@/xai/responses-types.ts";
import { ResponsesStreamParser } from "@/xai/response-sse.ts";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type { S3Storage } from "@slipstream/storage-s3";
import type {
  ChessEffortOrReasoning,
  GrokModelIdUnion
} from "@slipstream/types";
import { GrokResponsesApiLinearService } from "./responses-api-linear.ts";

/**
 * Chess for Grok models, beside chat and never inside it: one turn of one seat, from the request for it to
 * the frame that says what the match does next. It streams to the socket that asked, as the chat method does.
 */
export class GrokResponsesChessService extends GrokResponsesApiLinearService {
  constructor(
    redis: EnhancedRedisPubSub,
    s3: S3Storage,
    logger: LoggerService,
    prisma: PrismaService,
    userStore: UserStoreVectorService,
    memoryService: ConversationMemoryVectorService,
    apiKey: string,
    managementKey: string,
    localToolBroker: LocalToolBroker
  ) {
    super(
      redis,
      s3,
      logger,
      prisma,
      userStore,
      memoryService,
      apiKey,
      managementKey,
      localToolBroker
    );
  }

  protected handleModelChess(m: string | undefined) {
    if (!m) return "grok-4.7";
    else if (!this.prisma.isGrokModel(m)) return "grok-4.7";
    else if (this.prisma.isGrokImgModel(m)) return;
    else if (this.prisma.isGrokVideoModel(m)) return;
    else if (this.prisma.isGrokMultiAgentModel(m)) return;
    else if (this.prisma.isGrokBuild(m)) return;
    else {
      return m;
    }
  }

  /** the seat's effort. A level the model lacks goes up to the next it has, never down; unset is the model's top */
  protected chessEffortGrok(
    model: GrokModelIdUnion,
    effortOrReasoning: ChessEffortOrReasoning | undefined
  ) {
    // low | medium | high | xhigh
    if (model === "grok-4.7" || model === "grok-4.6")
      return {
        effort: effortOrReasoning === "high" ? "high" : "xhigh"
      } satisfies InputReasoningProps<"grok-4.7">;
    // 4.5: low | medium | high. 4.3: none | low | medium | high
    if (model === "grok-4.5" || model === "grok-4.3")
      return { effort: "high" } satisfies InputReasoningProps<"grok-4.5">;
    // the 4.20 pair takes no effort
    return undefined;
  }

  /** a seat's tools: the board's functions. No search, nothing that reads the owner's conversations and documents */
  protected chessToolsGrok(hint: boolean, timed: boolean) {
    const tools = Array.of<ToolUnion>(
      // not strict: no function tool the chat lane sends is
      { ...this.prisma.chessSubmitActionToolOpenAI(), strict: false },
      this.prisma.chessInspectPositionToolOpenAI()
    );
    if (hint) tools.push(this.prisma.chessHintToolOpenAI());
    if (timed) tools.push(this.prisma.chessCheckClockToolOpenAI());
    return tools;
  }

  protected async handleGrokChessTurn({
    chess,
    game,
    userId,
    matchId,
    turnId,
    ply,
    color,
    ws,
    blockOffset,
    roundOffset,
    model,
    effortOrReasoning,
    apiKey,
    system,
    turnText,
    hint,
    timed,
    signal
  }: ChessTurnParams<"grok">) {
    const tools = this.chessToolsGrok(hint, timed);

    const submissions = Array.of<ChessSubmissionCall>();
    const rounds = Array.of<ChessTurnRoundInput>();
    const blocks = Array.of<ChessTurnBlockInput>();
    // uses that are not chess tools: a call left unrun
    const toolUses = Array.of<ChessToolUseRecord>();
    // the place the next block takes among the turn's blocks
    let nextOrdinal = blockOffset;
    let activeBlock: GrokActiveChessBlock | undefined = undefined;
    // reasoning items whose summary was surfaced as text
    const surfaced = new Set<string>();
    let failure: ChessRoundFailure | undefined = undefined;
    let currentRound = roundOffset;
    let tRound = 0;
    // reasoning with no summary has no events of its own until it is over: its clock runs from here. Set at
    // each request, moved on by every finished item and summary part
    let anchor = performance.now();
    let anchoredOn = new Date(Date.now());
    // a request went out
    let inFlight = false;
    // backstop only, as in the chat lane
    const MAX_TOOL_ROUNDS = 10_000_000;
    let roundInput = Array.of<ResponsesComprehensive>({
      role: "user",
      content: turnText
    });

    try {
      // `round` is the request's number within the turn, not within this run
      for (
        let round = roundOffset;
        round <= roundOffset + MAX_TOOL_ROUNDS;
        round++
      ) {
        currentRound = round;
        tRound = performance.now();
        anchor = performance.now();
        anchoredOn = new Date(Date.now());
        // a turn cut between requests sends nothing
        inFlight = !signal.aborted;
        const response = await fetch(this.baseUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model,
            input: roundInput,
            store: false,
            stream: true,
            instructions: system,
            // no max_output_tokens: reasoning and visible output share one cap
            reasoning: this.chessEffortGrok(model, effortOrReasoning),
            user: userId,
            logprobs: false,
            tools,
            // always on: it shapes the whole stream, summaries included
            include: ["reasoning.encrypted_content"],
            tool_choice: "auto",
            parallel_tool_calls: true
          } satisfies ResponsesContentWorkup),
          signal
        });
        if (!response.ok) {
          throw new Error(
            `xAI Responses API error (${response.status}, ${response.statusText}): ${await response.text()}`
          );
        }
        const parser = ResponsesStreamParser.createXAIResponsesParser(response);

        // item id → the call as its arguments arrive
        const pending = new Map<
          string,
          { call: FunctionCallContext; startedOn: Date }
        >();
        const functionCalls = Array.of<GrokChessFunctionCall>();
        let requestId: string | undefined = undefined;
        let roundCompleted = false;

        for await (const chunk of parser) {
          if (chunk.event === "response.created") {
            requestId = chunk.data.response.id;
          } else if (chunk.event === "response.output_item.added") {
            if (chunk.data.item.type !== "reasoning") {
              // any item that is not reasoning ends the block that is open
              if (activeBlock && activeBlock.content.length > 0) {
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: activeBlock.type,
                  content: activeBlock.content,
                  durationMs: Math.max(
                    0,
                    performance.now() - activeBlock.startedAt
                  ),
                  startedAt: activeBlock.startedOn,
                  endedAt: new Date(Date.now())
                });
              }
              activeBlock = undefined;
            }
            if (chunk.data.item.type === "function_call") {
              pending.set(chunk.data.item.id, {
                call: {
                  type: "function_call",
                  id: chunk.data.item.id,
                  call_id: chunk.data.item.call_id,
                  name: chunk.data.item.name,
                  arguments: chunk.data.item.arguments
                },
                startedOn: new Date(Date.now())
              });
            }
          } else if (chunk.event === "response.function_call_arguments.delta") {
            const open = pending.get(chunk.data.item_id);
            if (typeof open !== "undefined")
              open.call.arguments += chunk.data.delta;
          } else if (chunk.event === "response.function_call_arguments.done") {
            const open = pending.get(chunk.data.item_id);
            if (typeof open !== "undefined")
              open.call.arguments = chunk.data.arguments;
          } else if (chunk.event === "response.reasoning_summary_part.added") {
            // a summary part is a THINKING block of its own: its clock runs from here to part.done
            if (activeBlock && activeBlock.content.length > 0) {
              blocks.push({
                round,
                ordinal: nextOrdinal++,
                type: activeBlock.type,
                content: activeBlock.content,
                durationMs: Math.max(
                  0,
                  performance.now() - activeBlock.startedAt
                ),
                startedAt: activeBlock.startedOn,
                endedAt: new Date(Date.now())
              });
            }
            activeBlock = {
              content: "",
              startedAt: performance.now(),
              startedOn: new Date(Date.now()),
              type: "THINKING"
            };
          } else if (chunk.event === "response.reasoning_summary_text.delta") {
            if (activeBlock?.type !== "THINKING") {
              // a delta with no part.added before it: the same as part.added
              if (activeBlock && activeBlock.content.length > 0) {
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: activeBlock.type,
                  content: activeBlock.content,
                  durationMs: Math.max(
                    0,
                    performance.now() - activeBlock.startedAt
                  ),
                  startedAt: activeBlock.startedOn,
                  endedAt: new Date(Date.now())
                });
              }
              activeBlock = {
                content: "",
                startedAt: performance.now(),
                startedOn: new Date(Date.now()),
                type: "THINKING"
              };
            }
            activeBlock.content += chunk.data.delta;
            surfaced.add(chunk.data.item_id);

            this.prisma.chessWsEvent(
              "chess_turn_chunk",
              {
                matchId,
                turnId,
                ply,
                color,
                block: {
                  type: "THINKING",
                  content: activeBlock.content,
                  ordinal: nextOrdinal,
                  round,
                  durationMs: Math.max(
                    0,
                    performance.now() - activeBlock.startedAt
                  )
                }
              },
              ws
            );
          } else if (chunk.event === "response.reasoning_summary_part.done") {
            // the THINKING block for this part closes here
            if (activeBlock && activeBlock.content.length > 0) {
              blocks.push({
                round,
                ordinal: nextOrdinal++,
                type: activeBlock.type,
                content: activeBlock.content,
                durationMs: Math.max(
                  0,
                  performance.now() - activeBlock.startedAt
                ),
                startedAt: activeBlock.startedOn,
                endedAt: new Date(Date.now())
              });
            }
            activeBlock = undefined;
            anchor = performance.now();
            anchoredOn = new Date(Date.now());
          } else if (chunk.event === "response.output_text.delta") {
            if (activeBlock?.type !== "TEXT") {
              if (activeBlock && activeBlock.content.length > 0) {
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: activeBlock.type,
                  content: activeBlock.content,
                  durationMs: Math.max(
                    0,
                    performance.now() - activeBlock.startedAt
                  ),
                  startedAt: activeBlock.startedOn,
                  endedAt: new Date(Date.now())
                });
              }
              activeBlock = {
                content: "",
                startedAt: performance.now(),
                startedOn: new Date(Date.now()),
                type: "TEXT"
              };
            }
            activeBlock.content += chunk.data.delta;

            this.prisma.chessWsEvent(
              "chess_turn_chunk",
              {
                matchId,
                turnId,
                ply,
                color,
                block: {
                  type: "TEXT",
                  content: activeBlock.content,
                  ordinal: nextOrdinal,
                  round,
                  durationMs: Math.max(
                    0,
                    performance.now() - activeBlock.startedAt
                  )
                }
              },
              ws
            );
          } else if (chunk.event === "response.output_item.done") {
            if (
              chunk.data.item.type === "reasoning" &&
              chunk.data.item.encrypted_content.length > 0 &&
              !surfaced.has(chunk.data.item.id)
            ) {
              // reasoning the provider kept to itself (a tco_ item, or an rs_ with no summary): the block
              // holds its payload and how long it ran since the anchor. `done` fires once per item
              if (activeBlock && activeBlock.content.length > 0) {
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: activeBlock.type,
                  content: activeBlock.content,
                  durationMs: Math.max(
                    0,
                    performance.now() - activeBlock.startedAt
                  ),
                  startedAt: activeBlock.startedOn,
                  endedAt: new Date(Date.now())
                });
              }
              activeBlock = undefined;
              const durationMs = Math.max(0, performance.now() - anchor);
              blocks.push({
                round,
                ordinal: nextOrdinal++,
                type: "ENCRYPTED_THINKING",
                content: chunk.data.item.encrypted_content,
                durationMs,
                startedAt: anchoredOn,
                endedAt: new Date(Date.now())
              });

              // the payload is opaque and stays on the server
              this.prisma.chessWsEvent(
                "chess_turn_chunk",
                {
                  matchId,
                  turnId,
                  ply,
                  color,
                  block: {
                    type: "ENCRYPTED_THINKING",
                    content: "",
                    ordinal: nextOrdinal - 1,
                    round,
                    durationMs
                  }
                },
                ws
              );
            } else if (chunk.data.item.type === "function_call") {
              // the call keeps the place it was made in. Its block and rows are written when it is run, or
              // when the turn settles for a submission
              const id = chunk.data.item.id;
              const open = pending.get(id);
              if (!functionCalls.some(f => f.call.id === id))
                functionCalls.push({
                  call: {
                    type: "function_call",
                    id,
                    call_id: chunk.data.item.call_id,
                    name: chunk.data.item.name,
                    arguments:
                      typeof open !== "undefined" &&
                      open.call.arguments.length > 0
                        ? open.call.arguments
                        : chunk.data.item.arguments
                  },
                  ordinal: nextOrdinal++,
                  startedOn: open?.startedOn ?? new Date(Date.now())
                });
              pending.delete(id);
            }
            // a finished item: the model was not reasoning until at least here
            anchor = performance.now();
            anchoredOn = new Date(Date.now());
          } else if (
            chunk.event === "response.completed" &&
            chunk.data.response.status === "completed"
          ) {
            if (activeBlock && activeBlock.content.length > 0) {
              blocks.push({
                round,
                ordinal: nextOrdinal++,
                type: activeBlock.type,
                content: activeBlock.content,
                durationMs: Math.max(
                  0,
                  performance.now() - activeBlock.startedAt
                ),
                startedAt: activeBlock.startedOn,
                endedAt: new Date(Date.now())
              });
            }
            activeBlock = undefined;
            const used = chunk.data.response.usage;
            rounds.push({
              round,
              requestId: requestId ?? chunk.data.response.id,
              // a request that called nothing left the board as it was
              ending: functionCalls.length > 0 ? "COMPLETED" : "NO_ACTION",
              elapsedMs: performance.now() - tRound,
              inputTokens: used?.input_tokens,
              outputTokens: used?.output_tokens,
              reasoningTokens: used?.output_tokens_details.reasoning_tokens,
              cachedTokens: used?.input_tokens_details.cached_tokens,
              totalTokens: used?.total_tokens
            });
            roundCompleted = true;
          }
        }

        if (!roundCompleted) {
          if (typeof failure === "undefined")
            failure = {
              ending: signal.aborted ? "CANCELLED" : "INTERRUPTED",
              reason: "the response stream ended without completing"
            };
          break;
        }
        if (functionCalls.length === 0) break;

        // a submitted action ends the turn; calls made beside it are not run
        for (const { call, ordinal, startedOn } of functionCalls) {
          if (call.name === "chess_submit_action")
            submissions.push({
              toolCallId: call.call_id,
              payload: call.arguments,
              ordinal,
              round,
              startedAt: startedOn
            });
        }
        if (submissions.length > 0) {
          // what was called beside the action stays on record, unrun
          for (const { call, ordinal, startedOn } of functionCalls) {
            if (call.name !== "chess_submit_action")
              toolUses.push({
                round,
                ordinal,
                startedAt: startedOn,
                name: call.name,
                toolCallId: call.call_id,
                input: call.arguments,
                output: "",
                status: "FAILED",
                errorCode: "NOT_RUN",
                errorMessage:
                  "not run: an action was submitted in the same reply"
              });
          }
          break;
        }

        const toolOutputs = Array.of<FunctionCallOutput<string>>();
        for (const { call, ordinal, startedOn } of functionCalls) {
          const ran = await chess.runTool({
            game,
            turnId,
            ordinal,
            round,
            startedAt: startedOn,
            name: call.name,
            payload: call.arguments,
            toolCallId: call.call_id,
            signal
          });
          toolOutputs.push({
            type: "function_call_output",
            call_id: call.call_id,
            output: ran.output
          });

          this.prisma.chessWsEvent(
            "chess_turn_chunk",
            {
              matchId,
              turnId,
              ply,
              color,
              block: {
                type: "TOOL_USE",
                content: "",
                ordinal,
                round,
                durationMs: Math.max(0, Date.now() - startedOn.getTime()),
                toolUses: ran.toolUses
              }
            },
            ws
          );
        }
        // the calls go back with their results and nothing else: a reasoning item sent back breaks the API
        const calls = Array.of<ResponsesComprehensive>();
        for (const { call } of functionCalls) calls.push(call);
        roundInput = [...roundInput, ...calls, ...toolOutputs];
      }
    } catch (error) {
      failure = {
        ending: signal.aborted ? "CANCELLED" : "INTERRUPTED",
        reason: this.prisma.safeErrMsg(error)
      };
      this.logger.warn(
        { turnId, round: currentRound, err: failure.reason },
        "Grok chess turn did not finish"
      );
    }

    // a round that never completed still holds the block that was open
    if (activeBlock && activeBlock.content.length > 0) {
      blocks.push({
        round: currentRound,
        ordinal: nextOrdinal++,
        type: activeBlock.type,
        content: activeBlock.content,
        durationMs: Math.max(0, performance.now() - activeBlock.startedAt),
        startedAt: activeBlock.startedOn,
        endedAt: new Date(Date.now())
      });
    } else if (signal.aborted && inFlight) {
      // cut while nothing with text was open: only how long the model had been silent is kept
      blocks.push({
        round: currentRound,
        ordinal: nextOrdinal++,
        type: "ENCRYPTED_THINKING",
        content: "",
        durationMs: Math.max(0, performance.now() - anchor),
        startedAt: anchoredOn,
        endedAt: new Date(Date.now())
      });
    }
    // the request that never completed still gets its row, saying how it ended
    if (rounds.length <= currentRound - roundOffset)
      rounds.push({
        round: currentRound,
        ending: failure?.ending ?? "INTERRUPTED",
        errorMessage: failure?.reason,
        elapsedMs: performance.now() - tRound
      });

    const settled = await chess.settleTurn({
      userId,
      matchId,
      turnId,
      ply,
      ownerPresent: ws.readyState === ws.OPEN,
      submissions,
      failure,
      rounds,
      blocks,
      toolUses
    });
    if (!settled.ok) return;

    // S→C: the settled turn's frames
    await this.prisma.chessSettledWsEvents(
      settled,
      { matchId, turnId, ply, color },
      ws
    );
  }
}
```

## 8. `xai/index.ts`

`xAIService extends GrokResponsesChessService`, and `routeXai` takes a target. The chat branch is the
existing body.

```ts
  public async routeXai(
    target: "CHESS",
    props: ChessTurnParams<"grok">
  ): Promise<void>;
  public async routeXai(
    target: "CHAT",
    props: ProviderChatRequestEntity
  ): Promise<void>;
  public async routeXai(
    target: "CHESS" | "CHAT",
    props: GrokRouted<typeof target>
  ) {
    if (target === "CHESS") {
      const { model, ...rest } = props;
      const m = this.handleModelChess(model);
      // seatLane lets only the models of section 3 through: anything else here is a wiring fault
      if (typeof m === "undefined")
        throw new Error(`${model} cannot sit at the board`);
      if (target === "CHESS" && "ply" in rest) {
        return this.handleGrokChessTurn({ model: m, ...rest });
      }
    } else {
      const { model, ...rest } = props;
      if (!model || !this.prisma.isGrokModel(model)) {
        throw new Error(
          typeof model === "undefined"
            ? `no model passed to routeXai`
            : `non-grok model passed to routeXai ${model}`
        );
      }
      if (target === "CHAT" && "msgs" in rest) {
        if (this.prisma.isGrokImgModel(model)) {
          return this.handleGrokImageGenRequest({ model, ...rest });
        } else {
          return this.handleGrokResponsesApiRequest({
            management_api_key: this.xaiManagementKey,
            model,
            ...rest
          });
        }
      }
    }
  }
```

A throw in the chess branch is caught by the resolver, which gives the turn back and pauses the match.

## 9. Engine, resolver, web

`chess-engine/workup.ts`:

```ts
  public hasLane(provider: string) {
    return (
      provider === "openai" ||
      provider === "anthropic" ||
      provider === "gemini" ||
      provider === "sakana" ||
      provider === "grok"
    );
  }

  // in seatLane, before `return undefined`
    if (
      provider === "GROK" &&
      this.prisma.isGrokModel(model) &&
      !this.prisma.isGrokImgModel(model) &&
      !this.prisma.isGrokVideoModel(model) &&
      !this.prisma.isGrokMultiAgentModel(model) &&
      !this.prisma.isGrokBuild(model)
    )
      return { provider: "grok", model } as const;

  // in resolveModelSeat's "grok" case, after the multi-agent refusal
        if (this.prisma.isGrokBuild(model))
          return {
            ok: false,
            reason: "not_supported",
            provider,
            model
          } as const;
```

`resolver/chess.ts`:

```ts
        case "grok": {
          const svc = this.providers.getRequiredInstance("grok");
          await svc.routeXai("CHESS", {
            ...turn.params,
            chess: this.chessEngine,
            ws,
            model: turn.lane.model
          });
          break;
        }
```

`resolver/chat.ts:401`: `await svc.routeXai("CHAT", commonProps);`

Web: `"grok"` in `chessLaneProviders`, and a `grok` branch in the drawer whose filter drops image and video
models (`imgCtx.filterForGrokImgModel`, `imgCtx.filterForGrokVideoGenModel`) and the two ids
`grok-4.20-multi-agent-0309` and `grok-build-0.1`. The web has no predicate for those two.

## 10. Not known until a traced request

1. **What a code run looks like.** The chat handler turns `code_interpreter` on for every request, but
   `event-types.ts` has no item or event for a program: only
   `usage.server_side_tool_usage_details.code_interpreter_calls`. A run would pass the lane unseen.
2. **What a failed response sends.** The event union has no `response.failed`, `response.incomplete` or
   `error`. Today a stream that ends without `response.completed` is the only failure the types can see.
3. **Whether xAI accepts `strict: true`** on a function tool.
4. **When a reasoning item opens.** If `output_item.added` for reasoning arrives when thinking starts, the
   anchor and it agree. If it arrives when thinking ends, as on Sakana, the anchor is what keeps the time.
5. **What an abort does** to `fetch` and the reader mid-stream. The lane catches either.
6. **Whether the 4.20 pair take these tools**, and what the board tools cost in input tokens.

One paid trace of a two-request turn on `grok-4.7` answers 2 to 6; a second, nudged to run a program with
`code_interpreter` on, answers 1. Each needs Andrew's say.

## 11. Decisions for Andrew

1. **Code execution for Grok seats.** GPT, Claude and Gemini seats have a code tool; Sakana's lane has
   none. I'd add `{ type: "code_interpreter" }` once a trace shows its item, type that item in
   `event-types.ts`, and record each run as a tool use as the other lanes do. Until then the lane in
   section 7 offers the board's tools only.
2. **The submit tool's `strict`.** `false`, as every function tool xAI gets from us, or try `true`.
3. **`grok-build-0.1`.** Refuse it with `not_supported`, the reason Gemini's gen 2.5 and deep research ids
   get, or another name.
4. **The 4.20 pair.** They reach the lane with no `reasoning` field. Seat them, or leave them out with
   build and multi-agent.
5. **The trace.** Which model, and a go-ahead for the paid requests.

## 12. Order of work

1. The trace (decision 5), then the additions to `event-types.ts` it calls for.
2. Section 6 types, section 7 lane, section 8 route.
3. Section 9 wiring.
4. A scripted lane test with no provider call, as the other four lanes have.
5. Typecheck and lint.
6. A real turn on dev, a real stop, then the browser.
