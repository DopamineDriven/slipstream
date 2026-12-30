# Web fetch across six providers

**2026-12-27 · In the Prisma schema, pending migration.** The
[web fetch tables](../../packages/db/prisma/schema/web-fetch.prisma) follow
[web search](../../packages/db/prisma/schema/web-search.prisma) and the
[tool storage plan](../tool-tables/plan.md). This overview supersedes the
[earlier draft](../tool-tables/web-fetch.md). The writer rules below describe future work.

**Store the requested URLs once on the call and each returned item in order.** A fetch can
succeed with no exposed results. One requested URL can also yield several different URLs.
A result row represents one returned item, even when it only reports a retrieval error.

**Decisions after reviewing the captures · 2026-12-27**

1. Use the resolved destination for a Google redirect when available. Otherwise keep the
   original URL, as `handleAnnotationUrls` does.
2. `WebFetchTool.action` is a required `WebFetchAction`. `ToolUse.name` keeps the tool
   name the model called.
3. Fetch results keep separate `snippet` and `content` columns. Search results retain
   both `snippet` and `pageAge`.

| Provider and model | Fetch discriminator | Observed output | Result rows per call |
| --- | --- | --- | --- |
| Google · `gemini-4-neon` | `url_context_call` → `url_context_result` | Two URLs in reverse order, one `success` and one `error`, with `is_error: false` | 2 |
| Anthropic · `claude-opus-5-6` | `server_tool_use.name = web_fetch` → `web_fetch_tool_result` | One titled text document, retrieval time and citation setting | 1 |
| OpenAI · `gpt-6.2-sol` | `web_search_call.action.type = open_page` | Ten `text_result` entries across three calls with results enabled | 3, 3, 4 |
| Sakana · `fugu` | `open_page` | One completed action with a URL | 0 |
| Meta · `muse-spark-1.3` | `open_page` | Three completed actions with URLs | 0, 0, 0 |
| xAI · `grok-4.7` | `open_page` or `find_in_page` | Three opens with URLs and one find with a URL and pattern | 0, 0, 0, 0 |

The last four providers use `web_search_call`. Route its **final** `action.type` to
`WEB_SEARCH` for `search` and `WEB_FETCH` for `open_page` or `find_in_page`. A find operates
on a specific page and can reuse a previous retrieval. Keep the literal pattern. A search
with URLs in `action.sources` is still a search. If no identifiable action arrives, leave
`ToolUse.toolKind` null.

## Prisma models

[tool.prisma](../../packages/db/prisma/schema/tool.prisma) defines `ToolKind.WEB_FETCH` and
the optional `ToolUse.webFetch` relation. [web-fetch.prisma](../../packages/db/prisma/schema/web-fetch.prisma)
defines the action and both tables.

```prisma
enum WebFetchAction {
  FETCH
  FIND_IN_PAGE
}

model WebFetchTool {
  id          String         @id @default(cuid(2))
  toolUseId   String         @unique
  action      WebFetchAction
  /// Request URLs in call order, joined with `::`. Keep the original Google URL if resolution fails.
  urls        String?
  /// Literal find_in_page pattern.
  pattern     String?
  /// Null until finalized. Counts returned rows, including per-URL failures.
  resultCount Int?
  createdAt   DateTime       @default(now())
  updatedAt   DateTime       @updatedAt

  toolUse ToolUse              @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  results WebFetchToolResult[] @relation("WebFetchToolResultToWebFetchTool")
}

model WebFetchToolResult {
  id               String    @id @default(cuid(2))
  webFetchToolId   String
  /// Zero-based position in the returned sequence.
  ordinal          Int
  /// Result URL, keeping the original Google URL if resolution fails.
  url              String?
  /// Per-URL retrieval status. ToolUse.status covers the whole call.
  status           String?
  title            String?
  /// Text excerpt supplied by the provider.
  snippet          String?
  /// Document text, including text extracted from a file.
  content          String?
  contentMediaType String?
  retrievedAt      DateTime?
  citationsEnabled Boolean?
  createdAt        DateTime  @default(now())
  updatedAt        DateTime  @updatedAt

  webFetchTool WebFetchTool @relation("WebFetchToolResultToWebFetchTool", fields: [webFetchToolId], references: [id], onDelete: Cascade)

  @@unique([webFetchToolId, ordinal])
  @@index([url])
}
```

### How to write a call

Keep the provider's tool name on both uses. Set the required action on the typed row.

| Provider call | `ToolUse.name` | `WebFetchTool.action` |
| --- | --- | --- |
| Anthropic `web_fetch` | `web_fetch` | `FETCH` |
| Gemini `url_context_call` | `url_context` | `FETCH` |
| Responses `web_search_call` with `open_page` | `web_search` | `FETCH` |
| Responses `web_search_call` with `find_in_page` | `web_search` | `FIND_IN_PAGE` |

- Attach the single `WebFetchTool` to the **INPUT** `ToolUse.id`. The **OUTPUT** use records
  where the result appeared. Set `toolKind = WEB_FETCH` on both. Pair the two by
  `toolCallId` within the turn and round, using the provider's call or item `id`.
  A Responses item supplies both sides. Reconcile repeated events by item ID before writing.
- Put `arguments.urls`, `[input.url]` or `[action.url]` in `urls`. Join multiple entries
  with `::`. One URL stands alone. Map `action.pattern` to `pattern` only for `FIND_IN_PAGE`.
  Keep duplicates and order. Use the sanitized input payload for exact list boundaries if a
  URL itself contains `::`. Leave `urls` null when no URL was supplied.
- Fill `resultCount` with the number of child rows when the call finishes. A completed action
  with no visible results gets zero. Never manufacture a result from a request URL, a search
  source or a citation. Keep the distinction between omitted, null and empty `results` in
  the sanitized output payload.
- Keep `ToolUse.status`, `errorCode` and `errorMessage` at call level. Map Responses
  `in_progress` and `searching` to `IN_PROGRESS`, then `completed`, `failed` or `incomplete`
  to `COMPLETED`, `FAILED` or `INCOMPLETE`. Preserve returned rows even on partial failure.
- Store answer annotations and offsets on [`MessageCitation`](../../packages/db/prisma/schema/message-citation.prisma).
  Link its `toolUseId` to the OUTPUT use only when attribution is known.

### What goes on each result

| Returned item | Source of result fields |
| --- | --- |
| Gemini `result[i]` | `url` and `status` from that entry, including failures |
| Anthropic success `content` | `url`, `retrieved_at` → `retrievedAt` as a timestamp, ordinal 0 |
| Same Anthropic result, nested `content.content` | `title`, `citations.enabled` → `citationsEnabled`, `source.media_type` → `contentMediaType`, text from `source.data` → `content` |
| Responses text entry `results[i]` | `url`, `title`, `snippet` when present. The excerpt can be short or span many kilobytes. |

All other fields stay null. Keeping `snippet` separate from `content` lets a reader distinguish
an excerpt from a document without inferring completeness from the provider or text length.

**Apply the same storage rules to both `ToolUse.payload` strings and the typed rows.**
Keep direct page URLs and resolved destinations. A Google redirect link that does not resolve
is kept as it was received (Andrew, 2026-12-27), which is what the
[Gemini citation helper](../../apps/ws-server/src/gemini/interactions.ts) already does, so
citations and fetches follow one rule and a row never loses its only pointer.
Omit signatures, encrypted data, opaque tokens and file bytes. Extract file text in memory
with the matching parser (e.g. `pdfdown`) and keep the URL and media type even if extraction
yields no text. Never serialize the base64 into the payload.

## Return types and evidence

These are the assembled blocks, steps and final output items. The streaming events can be
partial. The examples distinguish fields seen on the wire from variants known through the
SDK or provider reference.

### Google · Gemini Interactions

Google calls URL extraction [URL context](https://ai.google.dev/gemini-api/docs/url-context).
The [chat request](../../apps/ws-server/src/gemini/interactions.ts) enables `{ type: "url_context" }`.
There is no `url_extraction` event in the capture.
The [Interactions schema](https://ai.google.dev/api/interactions-api) and
`@google/genai@3.12.0` name the steps `URLContextCallStep` and `URLContextResultStep`.

```ts
type GeminiFetchCall = {
  type: "url_context_call"
  id: string
  arguments: { urls?: string[] }
  signature?: string
}

type GeminiFetchResult = {
  type: "url_context_result"
  call_id: string
  is_error?: boolean
  result: { url?: string; status?: string }[]
  signature?: string
}
```

Assemble each step by SSE `index` from `step.start` through `step.delta` to `step.stop`.
The two steps have different indices. Match the call's `id` to the result's `call_id`.

In the high-effort run Neon requested example.com first. The stored `urls` value would be
`https://example.com/::https://www.iana.org/help/example-domains`. The result reported
`is_error: false`, so the call is `COMPLETED` with `resultCount = 2`.

| Result ordinal | Returned URL | Status |
| --- | --- | --- |
| 0 | `https://www.iana.org/help/example-domains` | `success` |
| 1 | `https://example.com/` | `error` |

Never pair by array position. `is_error: true` marks a failed call. A single URL failure
doesn't imply that. The SDK also lists `paywall` and `unsafe` and allows new strings.
The title arrived on a later `url_citation`. Google's reference includes a sample with
`title` and `snippet`, but both the field list and the captured entries contain only URL
and status.

### Anthropic · Messages

The [chat request](../../apps/ws-server/src/anthropic/vector-store.ts) uses
`web_fetch_20250910` with citations enabled. The [web fetch guide](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-fetch-tool)
and `@anthropic-ai/sdk@1.25.0` (`BetaWebFetchToolResultBlock`) cover these branches.

```ts
type FetchCaller =
  | { type: "direct" }
  | { type: "code_execution_20250825" | "code_execution_20260120"; tool_id: string }

type AnthropicFetchCall = {
  type: "server_tool_use"
  name: "web_fetch"
  id: string
  input: { url: string }
  caller?: FetchCaller
}

type FetchDocument = {
  type: "document"
  title: string | null
  citations: { enabled: boolean } | null
  source:
    | { type: "text"; media_type: "text/plain"; data: string }
    | { type: "base64"; media_type: "application/pdf"; data: string }
}

type FetchErrorCode =
  | "invalid_tool_input" | "url_too_long" | "url_not_allowed" | "url_not_in_prior_context"
  | "url_not_accessible" | "unsupported_content_type" | "too_many_requests"
  | "max_uses_exceeded" | "unavailable" | "content_too_large"

type AnthropicFetchResult = {
  type: "web_fetch_tool_result"
  tool_use_id: string
  caller?: FetchCaller
  content:
    | {
        type: "web_fetch_result"
        url: string
        retrieved_at: string | null
        content: FetchDocument
      }
    | { type: "web_fetch_tool_result_error"; error_code: FetchErrorCode }
}
```

Opus started with `input: {}`. Concatenate `input_json_delta.partial_json` for the same
block index and parse at `content_block_stop`. The next result block carried the matching
`tool_use_id`, direct caller, `Example Domains` title, 2,947 characters of plain text,
`retrieved_at` and `citations.enabled: true`. A later `char_location` citation belongs to
the answer. Usage reported `server_tool_use.web_fetch_requests = 1`.

The PDF branch is documented but still lacks a live capture. It is the only current
fetch path that requires extracting text from file bytes.
The documented error branch yields zero document rows and
`ToolUse.status = FAILED` with `errorCode = content.error_code`, even on HTTP 200.
A programmatic caller maps to `ToolUse.caller = PROGRAMMATIC` and
`callerToolCallId = caller.tool_id`.

### OpenAI · Responses

The [web search guide](https://developers.openai.com/api/docs/guides/tools-web-search)
defines the actions. This is the fetch subset of the
[response item](https://developers.openai.com/api/reference/resources/responses/methods/retrieve)
after classification. The REST reference allows a missing or null URL for both actions.
`openai@7.82.1` requires a string for `ResponseFunctionWebSearch.Find.url`.

```ts
type OpenPage = { type: "open_page"; url?: string | null }
type OpenAIFind = { type: "find_in_page"; pattern: string; url?: string | null }
type WebTextResult = {
  type: "text_result"
  url?: string
  title?: string
  snippet?: string
}

type WebImageResult = {
  type: "image_result"
  image_url: string
  source_website_url: string
  thumbnail_url: string | null
  caption: string | null
  image_height?: number
  image_width?: number
  thumbnail_height?: number
  thumbnail_width?: number
}

type OpenAIFetchItem = {
  type: "web_search_call"
  id: string
  status: "in_progress" | "searching" | "completed" | "failed" | "incomplete"
  action: OpenPage | OpenAIFind
  results?: (WebTextResult | WebImageResult)[] | null
}
```

`response.output_item.added` had no action and `results: null`. Read `item` on
`response.output_item.done`. The three opens all targeted the TypeScript announcement.
The first returned that post **and two GitHub URLs**. In the second, the requested page
appeared third. Keep each snippet with its own URL and title.

The probe included `web_search_call.results`. The [chat request](../../apps/ws-server/src/openai/responses-chat.ts)
requests only `web_search_call.action.sources` for web search. To populate page excerpts in
chat, add `web_search_call.results` to `include`. Neither `find_in_page` nor `image_result`
appeared in this run.
Following the [search decision](../tool-tables/plan.md#web-search),
the schema has no image-specific columns. If an image result appears, retain sanitized
metadata in the payload and exclude it from the text row count. Preserve the original
ordinals of the text entries.

### Sakana · Responses

[Sakana documents](https://console.sakana.ai/models) a hosted `web_search` tool for
Fugu. The [request builder](../../apps/ws-server/src/sakana/workup.ts) uses that tool.
The earlier search capture contained only a search. The direct URL probe confirmed this
additional shape on both `response.output_item.added` and `response.output_item.done`.

```ts
type SakanaFetchItem = {
  type: "web_search_call"
  id: string
  status: "in_progress" | "completed"
  action: { type: "open_page"; url: string }
}
```

The completed item repeated in `response.output` on `response.completed` with the same ID.
Fugu exposed the IANA URL and no `results` or `sources`. This observed type makes no
claim about Fugu returning a find action, page text or failure fields.

### Meta · Responses

The [Meta response schema](https://dev.meta.ai/docs/api-reference/responses/schemas)
also allows a find and optional results. The [search guide](https://dev.meta.ai/docs/search-grounding)
describes the `web_search_call.results` include. The saved run and
[chat request](../../apps/ws-server/src/meta/chat.ts) both omit it.

```ts
type PageFind = { type: "find_in_page"; url: string; pattern: string }
type MetaFetchItem = {
  type: "web_search_call"
  id: string
  status: "in_progress" | "searching" | "completed" | "failed"
  action: OpenPage | PageFind
  results?: { type?: string; url?: string; title?: string; snippet?: string }[] | null
}
```

One of three `open_page` actions lacked a URL on `added`. All three had the same URL
and distinct IDs on `done`. Keep all three calls. No result array was present.

### xAI · Responses

[xAI's tool reference](https://docs.grok.com/developers/tools/tool-usage-details)
distinguishes SDK tool names from the Responses envelope. The
[local event types](../../apps/ws-server/src/xai/event-types.ts) currently type only
`search` on a finished web item. Grok emitted both of the following actions.

```ts
type GrokFetchItem = {
  type: "web_search_call"
  id: string
  status: "completed"
  action: { type: "open_page"; url: string } | PageFind
}
```

Every `added` item began as `{ type: "search", query: "", sources: [] }`.
The final action first appeared at `done`. Use `response.output` on `response.completed`
when available, falling back to the done item by ID. The find supplied a single
pattern with literal `|` separators. Neither action exposed matching text, offsets
or a results array. The captured fetches all completed.

## Reproducing the evidence

The new [web-fetch scripts](../../apps/ws-server/src/test/web-fetch/) isolate one hosted tool
and stream one turn. The first three rows below are new captures with explicit effort.
The last three come from the [saved web-search runs](../tool-tables/web-search-signatures.md).
The effort column describes **the current fetch scripts**.

| Script | Effort | Capture used, relative to `apps/ws-server/src/test/` |
| --- | --- | --- |
| `gemini.sh` | high | `web-fetch/__out__/gemini-gemini-4-neon-high-scannable.sse` |
| `anthropic.sh` | max | `web-fetch/__out__/anthropic-claude-opus-5-6-max-scannable.sse` |
| `sakana.sh` | high | `web-fetch/__out__/sakana-fugu-high-scannable.sse` |
| `openai.sh` | xhigh | `web-search/__out__/openai-gpt-6.2-sol-scannable.sse` |
| `meta.sh` | max | `web-search/__out__/meta-muse-spark-1.3-scannable.sse` |
| `xai.sh` | xhigh | `web-search/__out__/xai-grok-4.7-scannable.sse` |

From the repository root, `DRY_RUN=1 apps/ws-server/src/test/web-fetch/gemini.sh`
prints the request without credentials or a network call. Omit `DRY_RUN=1` for a billable
run. Set `PROMPT` to change the public example. The scripts write redacted SSE to the
ignored `__out__/` directory. Placeholders in those files mark omissions and have no
place in the database. The OpenAI and Meta probes explicitly request optional results.
