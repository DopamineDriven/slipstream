# Hosted code execution across six providers

**2026-12-27 · Parked pending real programmatic turns.**
[ToolKind.CODE_EXECUTION](../../packages/db/prisma/schema/tool.prisma) already exists.
The relation stays commented out. The [reduced draft](#parked-prisma-draft) separates
the captured results from documented variants. No tables are approved.

All six successful captures were direct executions. In chat, a program often calls
one of Slipstream's tools and resumes after the lane returns its result. We need to
see both sides of that exchange across rounds before settling the tables. Missing
evidence includes Anthropic's Python results, encrypted stdout, inner tool calls and
container reuse, plus OpenAI's `program`, nested function call and `program_output`.
The [capture proposal](#proposed-captures-from-the-chat-lanes) identifies where to look.

**Keep the source on the call and the outputs in order.** A single program can produce
several logs or files. Only Anthropic and xAI labeled stdout and stderr in these runs.
OpenAI returned a third log containing `11`, the value of the cell's final expression.
All three logs had the same type and no stream labels.

## What the seven requests returned

Same prompt, one streaming request per row. Compute 17² + 23² + 41², print
`TOTAL=2499\n` on stdout and `CHECK=ok\n` on stderr, and save the total line to
`probe.txt` if the sandbox supports files. All six successful requests made one call.

| Provider · model · effort | Tool configured | What came back | Proposed result rows in order |
| --- | --- | --- | --- |
| Anthropic · `claude-opus-5-6` · max | `code_execution_20250825` | Bash, both streams, return code 0, one file ID | `PROCESS`, `FILE` |
| Anthropic · `claude-opus-5-6` · max | `code_execution_20260521` | Also Bash, same shape, different command, container and file ID | `PROCESS`, `FILE` |
| OpenAI · `gpt-6.2-sol` · xhigh | `code_interpreter` plus programmatic calling | Three logs, then a file citation on the answer | `TEXT`, `TEXT`, `TEXT` |
| Meta · `muse-spark-1.3` · max | `code_interpreter` | Two logs, then a file citation on the answer | `TEXT`, `TEXT` |
| Google · `gemini-4-neon` · high | `code_execution` | Python, one string, `is_error: false`. A document followed in a separate model output. | `TEXT` |
| xAI · `grok-4.7` · xhigh | `code_interpreter` | One JSON log containing both streams, exit code 0, timeout flag and one file with inline bytes | `PROCESS`, `FILE` |
| Sakana · `fugu` · high | `code_interpreter` | HTTP 400 before streaming. The endpoint rejected the tool type. | No call |

**Anthropic's version and operation are independent.** Opus had the same prompt and no
client functions in either request. Neither response exercised the persistent Python
interpreter. Record the requested version and read the actual operation from
`server_tool_use.name`. The [Anthropic section](#anthropic--messages) covers Python,
Bash and the editor separately.

## How the Anthropic lane handles Bash today

**The lane can replay the Bash command without its result.** This follows from
`handleAnthropicAiChatRequest` in `apps/ws-server/src/anthropic/index.ts`. Both
Opus captures ended with `end_turn`, so neither tested replay.

1. [Lines 421–479](../../apps/ws-server/src/anthropic/index.ts#L421-L479) accept
   every `server_tool_use`, including `bash_code_execution`. The builder keeps
   the ID, name and input. Only client `tool_use` blocks enter `toolAccumulators`.
   Slipstream never executes the Bash command locally.
2. [Lines 542–555](../../apps/ws-server/src/anthropic/index.ts#L542-L555) append
   the command fragments. The generic server branch sets `anthropicWebsearchToolUse`,
   so the existing info log can also print those fragments during a Bash call.
3. [Lines 509–521](../../apps/ws-server/src/anthropic/index.ts#L509-L521) copy the
   result ID and content only for `code_execution_tool_result`. A
   `bash_code_execution_tool_result` leaves a builder with just its type. The
   [pre-populated message path](../../apps/ws-server/src/anthropic/index.ts#L654-L665)
   makes the same distinction.
4. On `pause_turn` or a round with client tools, [lines 994–1002](../../apps/ws-server/src/anthropic/index.ts#L994-L1002)
   finalize and rebuild the assistant blocks. [The builder](../../apps/ws-server/src/anthropic/index.ts#L67-L167)
   parses and replays the generic server call, including `input.command`. Its
   `name === "code_execution"` check only controls a diagnostic. The result branch
   emits Python results only. A subsequent request can therefore carry an unpaired
   Bash call. We have no capture of how the provider responds to that sequence.

On [a terminal round](../../apps/ws-server/src/anthropic/index.ts#L854-L897)
the lane finalizes the answer and uses the rounds already in `roundRegistry`.
It returns [before rebuilding this round](../../apps/ws-server/src/anthropic/index.ts#L955-L959).
The answer can still arrive normally. A one-round Bash exchange contributes
neither block to the saved rounds.

## Proposed captures from the chat lanes

**Proposal only.** For each provider, use a temporary debug trace scoped to one
test turn with synthetic data. This observes the actual tool selection, replay and
terminal round. Keep streaming and explicit high or higher effort. Ask the model
to call an available client tool from a program and compute a count from its
return value. A direct call does not exercise this path.

Record the provider blocks in order before the lane transforms them, with a local
turn label, round, event type and index. Retain only the test program, tool fields,
IDs and synthetic results. Keep replay material in memory. Omit reasoning,
signatures, fingerprints, opaque values and file bytes from the trace. Record
the presence and byte count of encrypted stdout without its value.

### Anthropic capture

Use `claude-opus-5-6` at max effort with the
[full tool set](../../apps/ws-server/src/anthropic/vector-store.ts#L304-L319).
Ask Opus to call `tool_catalog` once from Python and print the length of its result.
Trace both sides of the exchange in `apps/ws-server/src/anthropic/index.ts`.

- [Lines 416–425](../../apps/ws-server/src/anthropic/index.ts#L416-L425), at the
  top of the stream loop, before dispatch. Include pre-populated `message_start`
  blocks, starts, input deltas, stops and `message_delta`. Assemble by round and
  block index. Read the inner `tool_use.caller` directly. The
  [accumulator](../../apps/ws-server/src/anthropic/index.ts#L450-L478) hardcodes
  its caller type and only copies the ID for `code_execution_20260120`.
- [Lines 378–380](../../apps/ws-server/src/anthropic/index.ts#L378-L380), immediately
  before each request, compare the outgoing `params.container` and newly appended
  blocks with the preceding response. Check both the
  [pause](../../apps/ws-server/src/anthropic/index.ts#L1023-L1034) and
  [client result](../../apps/ws-server/src/anthropic/index.ts#L1308-L1333) paths.
  The existing continuation log sees only rebuilt blocks and misses terminal results.

Look for `server_tool_use.id` → inner `caller.tool_id`, then the inner `tool_use.id`
→ returned `tool_result.tool_use_id`. On resumption, match the Python result's
`tool_use_id` to the outer ID. Check both [message start](../../apps/ws-server/src/anthropic/index.ts#L561-L577)
and [message delta](../../apps/ws-server/src/anthropic/index.ts#L674-L685) for the
container ID and compare it with the next request and response. Record the actual
result type. A plaintext result still leaves the encrypted variant unverified.

### OpenAI capture

Use `gpt-6.2-sol` at xhigh effort with
[programmatic calling enabled](../../apps/ws-server/src/openai/workup.ts#L337-L343).
Ask Sol to call `conversation_memory_search` once from JavaScript on an indexed
test conversation containing only synthetic entries and count its matches.
Trace both sides of the exchange in `apps/ws-server/src/openai/responses-chat.ts`.

- [Lines 301–309](../../apps/ws-server/src/openai/responses-chat.ts#L301-L309),
  at stream entry, collect added and done output items. At
  [lines 332–344](../../apps/ws-server/src/openai/responses-chat.ts#L332-L344),
  inspect the ordered `s.response.output` before `replayableOutput` on **every**
  round, including the last one with no function calls.
- [Lines 539–560](../../apps/ws-server/src/openai/responses-chat.ts#L539-L560),
  compare each `function_call_output` with its call and check the appended
  `roundOutput` and `toolOutputs` before the next
  [streamed request](../../apps/ws-server/src/openai/responses-chat.ts#L250-L277).
  With `store: false`, item order and the echoed caller matter.

Look for `program.call_id` → `function_call.caller.caller_id`, a distinct function
`call_id` echoed with its caller on the result, and a later `program_output.call_id`
matching the program. Compare item IDs across stream events and final output to
avoid counting the same program twice. A lone `code_interpreter_call` leaves this
question open.

## Parked Prisma draft

The only operation observed was running code. Each output is a process result,
a piece of text or a file. The encrypted stdout byte count remains provisional
until that documented variant appears in a lane capture.

```prisma
enum CodeExecutionResultKind {
  PROCESS
  TEXT
  FILE
}

model CodeExecutionTool {
  id          String   @id @default(cuid(2))
  toolUseId   String   @unique
  /// Versioned tool type sent to Anthropic.
  toolVersion String?
  language    String?
  /// Exact program or shell command, including newlines.
  code        String?
  /// Number of ordered output rows. Null until finalized.
  resultCount Int?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  toolUse ToolUse                   @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  results CodeExecutionToolResult[] @relation("CodeExecutionToolResultToCodeExecutionTool")
}

model CodeExecutionToolResult {
  id                   String                  @id @default(cuid(2))
  codeExecutionToolId  String
  ordinal              Int
  kind                 CodeExecutionResultKind
  /// PROCESS only. An empty stream differs from an absent stream.
  stdout               String?
  stderr               String?
  returnCode           Int?
  commandTimedOut      Boolean?
  encryptedStdoutBytes Int?
  /// TEXT includes plain interpreter logs, verbatim.
  text                 String?
  /// FILE includes media. Keep metadata only.
  providerFileId       String?
  filename             String?
  filePath             String?
  mimeType             String?
  sizeBytes            BigInt?
  url                  String?
  createdAt            DateTime                @default(now())
  updatedAt            DateTime                @updatedAt

  codeExecutionTool CodeExecutionTool @relation("CodeExecutionToolResultToCodeExecutionTool", fields: [codeExecutionToolId], references: [id], onDelete: Cascade)

  @@unique([codeExecutionToolId, ordinal])
}
```

### Candidate mapping for a call

Follow the [tool storage plan](../tool-tables/plan.md) and [web fetch](../web-fetch-tool/overview.md).
One `CodeExecutionTool` belongs to the **INPUT** use. The **OUTPUT** use belongs to
the block that supplied the result. Both have `toolKind = CODE_EXECUTION` and share
the provider's `toolCallId` within the turn. Each use retains its own block, ordinal
and round. A program can resume in a later round.

| Wire input | `ToolUse.name` | `toolCallId` | Language and source |
| --- | --- | --- | --- |
| Anthropic Bash `server_tool_use` | `bash_code_execution` | `id` | `bash`, whole `input.command` even when it launches Python |
| Anthropic Python `server_tool_use` (documented) | `code_execution` | `id` | `python`, `input.code` |
| Gemini `code_execution_call` | `code_execution` | `id` | `arguments.language`, `arguments.code` when supplied |
| OpenAI, Meta or xAI `code_interpreter_call` | `code_interpreter` | item `id` | `python` from the interpreter contract, `code` |
| OpenAI `program` (documented) | `program` | `call_id` | `javascript`, `code` |

- Keep `containerId`, `caller`, `callerToolCallId`, status, duration and errors on
  `ToolUse`. One sandbox can serve many calls. Never pair by container, code or position.
  Leave an absent container ID null.
- The outer program and a function it invokes have distinct call IDs. The function
  retains its own name and kind, with `caller = PROGRAMMATIC` and the outer call ID
  in `callerToolCallId`. Keep the original ordered items in memory when a provider
  requires them to resume. A pause for a function result leaves the outer call open.
- Map `in_progress` and `interpreting` to `IN_PROGRESS`, then use the item's
  `completed`, `failed` or `incomplete` for `COMPLETED`, `FAILED` or `INCOMPLETE`.
  An interrupted stream without a result leaves just the INPUT. Keep partial outputs
  when supplied. A nonzero exit code or text on stderr can accompany a completed call.
- Store each side's sanitized `payload`. For a combined Responses item the input
  carries the program and the output carries the status and outputs. Strip signatures,
  fingerprints, encrypted fields, opaque data, inline file bytes and data URLs
  **before** serializing either side. This includes data inside strings such as
  xAI's `logs`. Keep only byte counts for encrypted stdout, as
  [web search](../../packages/db/prisma/schema/web-search.prisma)
  does for encrypted content. Probe redaction markers are never database values.
- When a service keeps a generated file, upload its bytes to S3. The existing
  [AttachmentBlock](../../packages/db/prisma/schema/attachment-block.prisma)
  records the bucket, object key, `cdnUrl`, filename, MIME type and size. Keep
  bytes out of every database field, including nested JSON in `ToolUse.payload`.
  Local probes save the file beside the capture for inspection.

### Candidate mapping for each result

Assign consecutive zero-based ordinals. Emit a process row followed by its files
in provider order before moving to the next output. That keeps multiple process
results distinct. The six calls above would produce **12 rows**.

| Source | Kind | Columns |
| --- | --- | --- |
| Anthropic Bash or Python success | `PROCESS` | `stdout`, `stderr`, `return_code` → `returnCode`. For encrypted stdout leave `stdout` null and count the UTF-8 bytes of the encrypted string. |
| Anthropic `content.content[i]` | `FILE` | `file_id` → `providerFileId` |
| xAI decoded process log | `PROCESS` | `stdout`, `stderr`, `exit_code` → `returnCode`, `command_timed_out` → `commandTimedOut` |
| xAI `output_files[i]` | `FILE` | `file_name` → `filename`, `file_path` → `filePath`, `mime_type` → `mimeType`, `size` → `sizeBytes` |
| Plain interpreter log | `TEXT` | `logs` → `text`. Keep whitespace, repeated logs and empty strings. |
| Gemini string or text part, OpenAI program result | `TEXT` | The string or part's `text` |
| Interpreter image or Gemini media part inside a tool result (documented) | `FILE` | Use the supplied MIME type for `mimeType`, a usable `url` or `uri` for `url` and video `name` for `filename`. Keep inline bytes out of the row. |

Leave absent fields null. Set `resultCount` to the number of rows on finalization,
including zero for a tool error with no output or a completed call with no exposed
outputs. Preserve omitted, null and empty arrays in the sanitized payload.

**Answer files are separate.** A path in the code, a later Gemini document or a
`container_file_citation` on message text contributes no interpreter row.
[MessageCitationKind](../../packages/db/prisma/schema/message-citation.prisma) has no
container-file variant yet. Keep that as a separate citation decision. A container ID
alone cannot establish which program produced a file.

## Return types and evidence

These shapes describe assembled blocks, steps and items. The examples include fields
that must be discarded before storage. Each section identifies the captured branch.

### Anthropic · Messages

The [version guide](https://platform.claude.com/docs/en/agents-and-tools/tool-use/code-execution-tool)
and `@anthropic-ai/sdk@1.25.0` distinguish four versions.

| Request `tools[].type` | Capabilities | Evidence |
| --- | --- | --- |
| `code_execution_20250522` | Legacy Python-only tool | Guide |
| `code_execution_20250825` | Bash and file operations. Bash can run a Python script. | Bash captured |
| `code_execution_20260120` | Adds persistent Python state and programmatic tool calling | Guide |
| `code_execution_20260521` | Same runtime as January. The tool description explains the 90-second Python cell limit. | Bash captured |

The [chat tool builder](../../apps/ws-server/src/anthropic/vector-store.ts) sends
`code_execution_20260521` with eligible client tools when the full tool set is active.
The probes offered only the versioned server tool. Read `toolVersion` from that
request, independently of the caller tag.

```ts
type ExecutionCaller =
  | { type: "direct" }
  | { type: "code_execution_20250825" | "code_execution_20260120"; tool_id: string }

type AnthropicExecutionCall = {
  type: "server_tool_use"
  id: string
  caller?: ExecutionCaller
} & (
  | { name: "bash_code_execution"; input: { command: string } }
  | { name: "code_execution"; input: { code: string } }
)

type ExecutionErrorCode =
  | "invalid_tool_input" | "unavailable" | "too_many_requests" | "execution_time_exceeded"

type ProcessResult = { stderr: string; return_code: number }

type BashResult = {
  type: "bash_code_execution_tool_result"
  tool_use_id: string
  content:
    | (ProcessResult & {
        type: "bash_code_execution_result"
        stdout: string
        content: { type: "bash_code_execution_output"; file_id: string }[]
      })
    | {
        type: "bash_code_execution_tool_result_error"
        error_code: ExecutionErrorCode | "output_file_too_large"
      }
}

// Documented only. Both Opus captures returned BashResult.
type PythonResult = {
  type: "code_execution_tool_result"
  tool_use_id: string
  content:
    | (ProcessResult & {
        content: { type: "code_execution_output"; file_id: string }[]
      } & (
        | { type: "code_execution_result"; stdout: string }
        | { type: "encrypted_code_execution_result"; encrypted_stdout: string }
      ))
    | { type: "code_execution_tool_result_error"; error_code: ExecutionErrorCode }
}
```

Both runs began block 1 with `input: {}` and `caller.type: "direct"`. Concatenate
`input_json_delta.partial_json` by index and parse once at `content_block_stop`.
Block 2 matched `tool_use_id` to the earlier `id`. Both returned
`stdout: "TOTAL=2499\n"`, `stderr: "CHECK=ok\n"`, `return_code: 0` and one
`bash_code_execution_output`. The container arrived **after** the result in
`message_delta.delta.container.id`. Check `message_start.message.container` too.
The usage counters in these messages covered search and fetch only.

The SDK also defines tool errors. A Python execution can return a nonzero
`return_code` on a normal result, distinct from a `*_tool_result_error` block.
The [programmatic calling guide](https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling)
links an inner `tool_use` to its enclosing `server_tool_use.id` through
`caller.tool_id`. Neither capture exercised this path.

#### Anthropic editor reference

**Documented only. No capture and no proposed model.** These SDK shapes describe
the file editor available alongside execution. They have no mapping in the draft.

```ts
type EditorInput = { path: string } & (
  | { command: "view" }
  | { command: "create"; file_text: string }
  | { command: "str_replace"; old_str: string; new_str: string }
)

type EditorCall = {
  type: "server_tool_use"
  id: string
  name: "text_editor_code_execution"
  input: EditorInput
  caller?: ExecutionCaller
}

type EditorResult = {
  type: "text_editor_code_execution_tool_result"
  tool_use_id: string
  content:
    | {
        type: "text_editor_code_execution_view_result"
        file_type: "text" | "image" | "pdf"
        content: string
        num_lines: number | null
        start_line: number | null
        total_lines: number | null
      }
    | { type: "text_editor_code_execution_create_result"; is_file_update: boolean }
    | {
        type: "text_editor_code_execution_str_replace_result"
        lines: string[] | null
        old_start: number | null
        old_lines: number | null
        new_start: number | null
        new_lines: number | null
      }
    | {
        type: "text_editor_code_execution_tool_result_error"
        error_code: ExecutionErrorCode | "file_not_found"
        error_message: string | null
      }
}
```

### OpenAI and Meta · Responses

[OpenAI's interpreter](https://developers.openai.com/api/docs/guides/tools-code-interpreter)
and [Meta's interpreter](https://dev.meta.ai/docs/code-execution) share this item
shape in `openai@7.82.1` and the [Meta response schema](https://dev.meta.ai/docs/api-reference/responses/schemas).
Both requests included `code_interpreter_call.outputs`.

```ts
type InterpreterItem = {
  type: "code_interpreter_call"
  id: string
  status: "in_progress" | "interpreting" | "completed" | "incomplete" | "failed"
  container_id: string
  code: string | null
  outputs: (
    | { type: "logs"; logs: string }
    | { type: "image"; url: string }
  )[] | null
}

type ContainerFileCitation = {
  type: "container_file_citation"
  container_id: string
  file_id: string
  filename: string
  start_index: number
  end_index: number
}
```

Both items started with empty code. OpenAI started with `outputs: []`, Meta with
`outputs: null` and an empty container ID. Source streamed in
`response.code_interpreter_call_code.delta` events. Read the complete item at
`response.output_item.done`. Reconcile it by item ID with `response.completed.response.output`
when present. Both contained the same final call in each run, including on Grok.
Never append the final code to the accumulated deltas or count the item twice.

| Ordinal | OpenAI `logs` | Meta `logs` |
| --- | --- | --- |
| 0 | `"TOTAL=2499\n"` | `"TOTAL=2499\n"` |
| 1 | `"CHECK=ok\n"` | `"CHECK=ok\n"` |
| 2 | `"11"` | No third entry |

Sol ended the cell with `Path.write_text(...)`, which returned 11 characters written.
The API labeled all three values `logs`. Both answers separately cited `probe.txt`
with the matching container ID. No image output was observed.

The [OpenAI lane](../../apps/ws-server/src/openai/responses-chat.ts) requests outputs.
Its [tool builder](../../apps/ws-server/src/openai/workup.ts) also offers
[programmatic calling](https://developers.openai.com/api/docs/guides/tools-programmatic-tool-calling)
on Sol. The [Meta builder](../../apps/ws-server/src/meta/workup.ts) currently omits
the interpreter. The probes exercised direct interpreter calls only.

**Documented only.** The request enables programmatic calling. The returned item
is named `program`, so the proposed `ToolUse.name` is `program` on both sides.

```ts
type OpenAIProgram = {
  type: "program"
  id: string
  call_id: string
  code: string
  fingerprint: string
}

type OpenAIProgramOutput = {
  type: "program_output"
  id: string
  call_id: string
  result: string
  status: "completed" | "incomplete"
}
```

A JavaScript program and its output have distinct item IDs and the same `call_id`.
The documented nested function's `caller.caller_id` points to the program call ID.
Each function has its own `call_id` for its result. Confirm this sequence and
the final string in a real turn before settling the mapping.

### Google · Gemini Interactions

The [Interactions schema](https://ai.google.dev/api/interactions-api) and
`@google/genai@3.12.0` expose `CodeExecutionCallStep` and `CodeExecutionResultStep`.
The [chat lane](../../apps/ws-server/src/gemini/interactions.ts) uses Interactions
and currently omits [code execution](https://ai.google.dev/gemini-api/docs/code-execution).
The separate GenerateContent API's `outcome` and `output` fields do not appear here.

```ts
type GeminiExecutionCall = {
  type: "code_execution_call"
  id: string
  arguments: { code?: string; language?: string }
  signature?: string
}

// Projection of the SDK's Content union onto the text and media fields used here.
type ExecutionContent =
  | { type: "text"; text: string }
  | {
      type: "audio" | "document" | "image" | "video"
      data?: string
      mime_type?: string
      uri?: string
      name?: string
    }

type GeminiExecutionResult = {
  type: "code_execution_result"
  call_id: string
  result: string | ExecutionContent[]
  is_error?: boolean
  signature?: string
}
```

Assemble each step from `step.start`, `step.delta` and `step.stop` by index.
Pair the call's `id` at index 1 with the result's `call_id` at index 2. The call delta
held `arguments.language: "python"` and the program. The result delta carried
`result: "TOTAL=2499\n"` and `is_error: false`. The stderr marker was absent.
Use `FAILED` for `is_error: true` and retain any returned error text.

The SDK's streaming delta has a string result. The assembled step also allows a
content array. Neon sent the document **outside** that step, at index 3 with
`step.type: "model_output"` and `delta.type: "document"`. Its bytes were discarded.
Only the single string counts toward this call's results.

### xAI · Responses

The [xAI guide](https://docs.grok.com/developers/tools/code-execution) calls the
native SDK tool `code_execution`. Slipstream uses Responses. The captured
`response.tools` confirmed `code_interpreter`, so use that for `ToolUse.name` and
the `code_interpreter_call` item's `id` for `toolCallId`. The sandbox runs Python.

The [chat request](../../apps/ws-server/src/xai/stream-workup.ts) normally includes
only `reasoning.encrypted_content`. The [probe](../../apps/ws-server/src/test/code-execution/xai.sh)
also requested `code_interpreter_call.outputs`, which the
[xAI cookbook](https://docs.grok.com/cookbook/examples/csv-to-answers) identifies
as required to expose the output. Without it, keep the source and status. A
completed item with no visible outputs gets zero result rows. Never infer an exit code.

In the capture, `response.code_interpreter_call_code.done` supplied the whole
program before execution. `response.code_interpreter_call.completed` carried
only event and item identifiers. The log first arrived on `response.output_item.done`.
The final response repeated the item and reported one call in
`usage.server_side_tool_usage_details.code_interpreter_calls`. Count the item once.
These are the completed item and its decoded log.

```ts
type GrokInterpreterItem = {
  type: "code_interpreter_call"
  id: string
  status: "completed"
  code: string
  outputs: { type: "logs"; logs: string }[]
}

type GrokProcessLog = {
  stdout: string
  stderr: string
  exit_code: number
  command_timed_out: boolean
  output_files: {
    file_name: string
    mime_type: string
    size: number
    file_path: string
    data: number[]
  }[]
}
```

One log decoded to `stdout: "TOTAL=2499\n"`,
`stderr: "CHECK=ok\nsaved probe.txt\n"`, `exit_code: 0` and
`command_timed_out: false`. Its file was `probe.txt`, `text/plain`, 11 bytes at
`/home/workdir/probe.txt`. No file ID or answer citation arrived.

**Leave `ToolUse.containerId` null for this capture.** Grok returned no
`container_id`. The guide's multi-turn examples carry conversation history
forward, while the Python environment expires between requests. Keep
`filePath` as metadata about that run. A later request cannot rely on the
path still existing, even when it references the previous response.

Only decode a process record for xAI after checking its shape. Ordinary logs stay
verbatim even when their text looks like JSON. Remove each `output_files[].data`
array inside the string before keeping the output payload. If the file envelope
cannot be safely decoded, omit that log's content. Both the done item and final
response carried the bytes. The original capture has size markers in both places.
It predates local file extraction, so the original `probe.txt` cannot be
recovered from that capture.

### Sakana · Responses

The [Fugu request](../../apps/ws-server/src/test/code-execution/sakana.sh) sent
`{ type: "code_interpreter", container: { type: "auto" } }` without an output
include. The response was HTTP 400 with this error, before the first SSE event.

```ts
type FuguRejection = {
  error: {
    type: "invalid_request_error"
    message: string
    param: "tools"
    code: null
    request_id: string
  }
}
```

The message was `tools[0].type "code_interpreter" is not supported`. There was no
tool call, call ID or return type to map. Record a request failure outside the tool
tables. The [Sakana guide](https://console.sakana.ai/get-started) lists built-in
execution for Namazu, a different model. The [Fugu lane](../../apps/ws-server/src/sakana/workup.ts)
does not offer this tool. No other Sakana model or spelling was probed.

## Reproducing the evidence

The [six scripts](../../apps/ws-server/src/test/code-execution/) share one
[arithmetic prompt](../../apps/ws-server/src/test/code-execution/_common.sh).
They use the same [capture helper](../../apps/ws-server/src/test/hosted-tool-probe.sh)
as web fetch. For new runs the helper saves inline output files under
`__out__/<provider>-<model>-<effort>-files-<run>/` and prints their paths.
The readable stream shows a relative path and byte count in place of the data.
Repeated copies of the same named file in a run share one saved file. A file
ID, citation or remote URL alone does not trigger a download.
The following commands only print request bodies. Removing `DRY_RUN=1` makes each
invocation a live request that may incur charges.

```sh
cd apps/ws-server/src/test/code-execution
DRY_RUN=1 ./anthropic.sh claude-opus-5-6 code_execution_20250825
DRY_RUN=1 ./anthropic.sh claude-opus-5-6 code_execution_20260521
DRY_RUN=1 ./openai.sh
DRY_RUN=1 ./meta.sh
DRY_RUN=1 ./gemini.sh
DRY_RUN=1 ./xai.sh
DRY_RUN=1 ./sakana.sh
```

The ignored `__out__/` directory holds six redacted streams named
`<provider>-<model>-<effort>-scannable.sse`. Anthropic's provider prefix includes
the configured version, for example `anthropic-code_execution_20250825`.
`sakana-fugu-high-error.json` holds the rejection. The scripts make one request
each without retries. No files were downloaded from the sandboxes.
