# Web search: what each provider returns

2026-12-27, claude-fable-5-2. Nothing here is applied.

Every shape below was read out of a raw SSE dump, not out of an SDK type. The dumps were taken on
2026-12-27 with the scripts in `apps/ws-server/src/test/web-search/`, one streamed turn each, the
same prompt, web search as the only tool. They are in `apps/ws-server/src/test/web-search/__out__/`.

Every dump has a readable twin beside it, `<name>-scannable.sse`, written by `write_scannable`
in `_common.sh` with the redaction from `probe-omni.sh`: signatures, base64, encrypted fields and
strings of 8,192 characters or more become `<label N chars>`. Read those; the raw files are kept
as they arrived.

## The table, to workshop

The working copy of the web search tables. Each trailing comment names the provider field that
fills the column. Nothing here is in the schema.

```prisma
model WebSearchTool {
  id        String @id @default(cuid(2))
  toolUseId String @unique

  // ── input: what the model asked ──────────────────────────────────────────────
  queries    String? // `::` list. anthropic input.query · openai, meta, sakana action.queries · xai action.query · gemini arguments.queries
  searchType String? // gemini search_type: web_search | image_search | enterprise_web_search

  // ── input: what the server supplied ──────────────────────────────────────────
  city               String?  // user_location.city      anthropic · openai · meta · sakana
  region             String?  // user_location.region    anthropic · openai · meta · sakana
  country            String?  // user_location.country   anthropic · openai · meta · sakana
  timezone           String?  // user_location.timezone  anthropic · openai · meta · sakana
  searchContextSize  String?  // meta search_context_size: low | medium | high
  imageUnderstanding Boolean? // xai filters.enable_image_understanding

  // ── output ───────────────────────────────────────────────────────────────────
  resultCount Int? // how many WebSearchToolResult rows

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  toolUse ToolUse               @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  results WebSearchToolResult[] @relation("WebSearchToolResultToWebSearchTool")
}

model WebSearchToolResult {
  id              String @id @default(cuid(2))
  webSearchToolId String
  ordinal         Int    // zero-based, in the order returned

  url                   String? // anthropic content[].url · openai, xai, sakana action.sources[].url · openai results[].url
  title                 String? // anthropic content[].title · openai results[].title
  snippet               String? // openai results[].snippet                        OPEN: keep or strike
  pageAge               String? // anthropic content[].page_age, "18 days ago"     OPEN: keep or strike
  encryptedContentBytes Int?    // anthropic: size of content[].encrypted_content, which is not stored

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  webSearchTool WebSearchTool @relation("WebSearchToolResultToWebSearchTool", fields: [webSearchToolId], references: [id], onDelete: Cascade)

  @@unique([webSearchToolId, ordinal])
  @@index([url])
}
```

Not columns here, by Andrew's calls: Gemini's `search_suggestions`, any signature, Anthropic's
`encrypted_content` itself, OpenAI's `image_result` fields, `latitude` and `longitude`, a `kind`
on a hit, and a separate `query`.

Where a citation's fields already live, on the migrated citation table:

```prisma
model MessageCitation {
  // ...
  offsetStart        Int?    // start of the cited span in the answer
  offsetEndExclusive Int?    // end of it
  title              String?
  url                String? // for gemini and sakana, the resolved page, or the redirect if it did not resolve
  // ...
}
```

## The runs

| Provider | Model | Dump | Calls | Hits returned | Citations |
|---|---|---|---|---|---|
| Anthropic | `claude-opus-5-6` | `anthropic-claude-opus-5-6.sse` | 5 searches | 48 results | 11 |
| OpenAI | `gpt-6.2-sol` | `openai-gpt-6.2-sol.sse` | 3 `search`, 3 `open_page` | 48 sources, 57 text results | 8 |
| xAI | `grok-4.7` | `xai-grok-4.7.sse` | 4 `search`, 3 `open_page`, 1 `find_in_page` | 100 sources | 16 |
| Gemini | `gemini-4-neon` | `gemini-gemini-4-neon.sse` | 4 searches | none | 39 |
| Meta | `muse-spark-1.3` | `meta-muse-spark-1.3.sse` | 2 `search`, 3 `open_page` | none | 42 |
| Sakana | `fugu` | `sakana-fugu.sse` | 1 `search` | 4 sources | 7 |

A second neon run with `search_types: ["web_search"]` set explicitly
(`gemini-gemini-4-neon-web_search.sse`) returned exactly the same shapes as the bare tool: 6
searches, 45 citations, every call step `search_type: "web_search"`. Its usage count was 15 for
calls of 2, 4, 4, 3, 1 and 1 queries, and the first run's was 13 for calls of 3, 4, 4 and 2, so
`grounding_tool_count` counts queries.

What each request asked for beyond the tool itself: OpenAI had `include:
["web_search_call.action.sources", "web_search_call.results"]`, `image_settings.caption` and
`search_content_types: ["image", "text"]`. The others sent the bare tool, with xAI's
`filters.enable_image_understanding` and Meta's `search_context_size: "high"`. No location was
sent to any.

## Signatures as observed

### Anthropic: two content blocks

```ts
// content_block_start: the call
{
  type: "server_tool_use";
  id: string; // "srvtoolu_…"
  name: "web_search";
  input: {}; // filled by input_json_delta, in the end { query: string }
  caller: { type: "direct" };
}

// content_block_start: the result, a block of its own
{
  type: "web_search_tool_result";
  tool_use_id: string; // the call's id
  caller: { type: "direct" };
  content: {
    type: "web_search_result";
    title: string;
    url: string;
    encrypted_content: string; // 1.1 to 2.4 KB each
    page_age: string | null; // "18 days ago"
  }[];
}

// message_delta.usage
{ server_tool_use: { web_search_requests: number; web_fetch_requests: number } }
```

### OpenAI: one output item, three actions

```ts
// response.output_item.added: no action yet
{ id: string; type: "web_search_call"; status: "in_progress"; results: null } // id "ws_…"

// response.output_item.done, action "search"
{
  id: string;
  type: "web_search_call";
  status: "completed";
  action: {
    type: "search";
    query: string; // the first of queries
    queries: string[];
    sources: { type: "url"; url: string }[]; // only with the include
  };
  results: { type: "text_result"; url: string; title: string; snippet: string }[]; // only with the include
}

// response.output_item.done, action "open_page"
{
  id: string;
  type: "web_search_call";
  status: "completed";
  action: { type: "open_page"; url: string };
  results: { type: "text_result"; url: string; title: string; snippet: string }[]; // the page's text, up to 16 KB a piece
}
```

`usage` has no search count. The SDK also types a `find_in_page` action and an `image_result`;
neither appeared in this run, image settings included.

### xAI: one output item, three actions

```ts
// response.output_item.added: a placeholder, whatever the action turns out to be
{
  id: string; // "ws_<uuid>_call-<uuid>-0"
  type: "web_search_call";
  status: "in_progress";
  action: { type: "search"; query: ""; sources: [] };
}

// response.output_item.done
{ id: string; type: "web_search_call"; status: "completed";
  action: { type: "search"; query: string; sources: { type: "url"; url: string }[] } }
{ id: string; type: "web_search_call"; status: "completed";
  action: { type: "open_page"; url: string } }
{ id: string; type: "web_search_call"; status: "completed";
  action: { type: "find_in_page"; url: string; pattern: string } }

// response.completed.response.usage
{
  num_server_side_tools_used: number;
  num_sources_used: number;
  server_side_tool_usage_details: { web_search_calls: number; /* and the other tools */ };
}
```

### Gemini (Interactions): two steps

```ts
// step.start, then step.delta: the call
{ id: string; type: "google_search_call"; search_type: "web_search" } // id "call_…"
{ type: "google_search_call"; arguments: { queries: string[] }; signature: string }

// step.start, then step.delta: the result
{ call_id: string; type: "google_search_result" }
{
  type: "google_search_result";
  result: { search_suggestions: string }[]; // html and css, 4.6 to 5.6 KB
  signature: string; // 14 to 92 KB across the two neon runs
}

// interaction.completed.interaction.usage
{ grounding_tool_count: { type: "google_search"; count: number }[] } // counts queries, not calls
```

### Meta: OpenAI's item, fewer fields

```ts
{ id: string; type: "web_search_call"; status: string; // id "ws_call_…"
  action: { type: "search"; query: string; queries: string[] } }
{ id: string; type: "web_search_call"; status: string;
  action: { type: "open_page"; url?: string } } // url missing on one added event
```

### Sakana: OpenAI's item, backed by Google

```ts
{ id: string; type: "web_search_call"; status: string; // id "ws_…"
  action: { type: "search"; queries: string[]; sources: { type: "url"; url: string }[] } }
```

## Side by side: the call and its hits

| | Anthropic | OpenAI | xAI | Gemini | Meta | Sakana |
|---|---|---|---|---|---|---|
| Shape | call block + result block | one item | one item | call step + result step | one item | one item |
| Pairing | `id` / `tool_use_id` | one `id` | one `id` | `id` / `call_id` | one `id` | one `id` |
| One query | `input.query` | `action.query` | `action.query` | none | `action.query` | none |
| Several queries | none | `action.queries` | none | `arguments.queries` | `action.queries` | `action.queries` |
| Query first appears at | `input_json_delta`, before the result | `output_item.done`; `added` has no `action` | `output_item.done`; `added` has `query: ""` | the call's `step.delta` | `output_item.added` | `output_item.added` |
| Other actions | none (fetch is its own tool) | `open_page` | `open_page`, `find_in_page` | none (url context is its own tool) | `open_page` | none seen |
| Status | none | `status` | `status` | none | `status` | `status` |
| Hit urls | `content[].url` | `action.sources[].url` | `action.sources[].url` | none | none | `action.sources[].url` |
| Hit title | yes | on `results[]` | no | no | no | no |
| Hit text | encrypted only | `results[].snippet` | no | no | no | no |
| Hit age | `page_age` | no | no | no | no | no |
| Other output | none | none | none | `search_suggestions` markup | none | none |
| Signature | no | no | no | on both steps | no | no |
| Counted in usage | `web_search_requests` | no | `web_search_calls` | `grounding_tool_count` | no | no |

## Side by side: citations on the answer

Every provider but Anthropic sends the same five fields, `{ type: "url_citation", start_index,
end_index, title, url }`. What those fields mean differs.

| | Anthropic | OpenAI | xAI | Gemini | Meta | Sakana |
|---|---|---|---|---|---|---|
| Arrives as | `citations_delta` on a text block | annotation on `output_text` | annotation on `output_text` | `text_annotation_delta` on the `model_output` step | annotation on `output_text` | annotation on a second, empty message |
| Arrives when | before the cited block's text | as the text streams, 0 to 21 characters after the span ends | as the text streams, the moment the span ends | after all the text | as the text streams, 1 to 49 characters after the span ends (1 of 42 after the text) | after all the text |
| Type | `web_search_result_location` | `url_citation` | `url_citation` | `url_citation` | `url_citation` | `url_citation` |
| Span | none | start and end | start and end | start and end | start and end | start and end |
| Span unit | n/a | characters | characters | **bytes** | characters | not settled (the text was plain ASCII) |
| Span covers | n/a: the claim is its own text block | a link the model wrote after the claim, `([site](url))` | a marker the model wrote after the claim, `[[1]](url)` | the claim itself | the claim itself | a range of the previous message's text |
| `url` | the page | the page, 2 of 8 with `utm_source=openai` added | the page | a Google redirect link | the page | a Google redirect link |
| `title` | page title | page title | the marker's number | the site's domain | page title | the site's domain |
| Extra | `cited_text` from the source, `encrypted_index` | none | none | none | none | none |

Checked on real spans:

- **OpenAI** `[288:363]` is `([github.com](https://github.com/microsoft/TypeScript/releases/tag/v7.1.2))`.
- **xAI** `[472:547]` is `[[1]](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/)`.
- **Meta** `[284:354]` is `This is the documented install command to get started using TypeScript`.
- **Gemini** `[7820:8045]` read as bytes is a whole bullet starting at its `**`; read as characters
  it starts mid-word, 14 characters late. The answer was 8,032 characters and 8,046 bytes.
- **Anthropic** splits the answer into alternating plain and cited text blocks. A cited block is
  the claim, such as `out since December 17, 2026`, with one or two citations on it.
- **Sakana** puts its 7 annotations on a message whose text is empty. Their indexes run to 3,879,
  the exact length of the text in the message before it.

## What the dumps overturn

1. **xAI opens pages and finds in pages.** The hand-typed contract has `search` only, and the plan
   was corrected to match it. Grok 4.7 emitted `open_page` three times and `find_in_page` once.
2. **xAI's `sources` are filled on every search,** and the two events disagree: 5 to 10 urls at
   `response.output_item.done`, 25 at `response.completed` for the same item. The shorter list is
   contained in the longer one.
3. **xAI's `added` event cannot be trusted for the action.** It says `search` with an empty query
   for all eight items, including the four that finished as something else. The three
   `response.web_search_call.*` events between carry only the item id, so the query, and the
   real action, first appear at `response.output_item.done`.
4. **OpenAI's `open_page` returns the page.** With `web_search_call.results` included, each
   opened page came back as three or four `text_result` pieces. The chat lane does not ask for
   that include today, so it receives neither these nor the search results.
5. **OpenAI and Meta send `query` and `queries` together** on one search.
6. **Gemini's citation indexes are bytes,** and its urls are redirect links, not the page. All
   39 citation urls in the first neon run are
   `https://vertexaisearch.cloud.google.com/grounding-api-redirect/<token>`: 24 distinct links
   standing for 20 source domains, the domain being all that `title` gives. The real page url is
   never returned: no other field holds it, and the token decodes to 99 opaque bytes. It can be
   resolved without fetching the page. One `HEAD` request to a redirect link, with redirects not
   followed, came back `302` with `location: https://www.npmjs.com/package/typescript` for a
   citation titled `npmjs.com`. That is one request to Google for each distinct link and none to
   the source site. The
   probe used the Gemini API directly (`generativelanguage.googleapis.com`, an API key), not
   Vertex AI, so the `vertexaisearch` host is only where Google serves the redirect from. Whether
   these links expire was not confirmed. The widget's links are a different thing:
   `https://www.google.com/search?q=<query>`, one for each of the 13 queries.
   Andrew's resolver in `apps/ws-server/src/test/web-search/scratch.ts` then resolved all 45
   citations of the second neon run this way (`google/resolved.json`):
   - 45 citations use 19 distinct redirect links, which lead to 14 distinct pages. Four different
     links all resolve to the TypeScript 7.1 announcement, so a link is not an id for a page.
   - `title` is the registrable domain, not the host: `microsoft.com` for
     `devblogs.microsoft.com`, `npmjs.com` for `www.npmjs.com`.
   - 18 of the 45 spans are 4 bytes wide and cover a closing code fence, three backticks and a
     newline. That is how Gemini cites a code block.
   - One citation is an exact duplicate of another: same span, same link.
   Andrew's rule for it (2026-12-27): a link that fails to resolve keeps the url as Google sent
   it. Comparing the resolved host with the citation's `title` was considered and dropped the
   same day: on an image-search citation the `title` is a page title with markup, not a domain,
   so the comparison would reject a good result (see the nano banana 2.1 run below).
7. **Sakana is Google underneath:** redirect links as sources and as citation urls, domains as
   titles, `queries` with no `query`.
8. **Gemini's `search_suggestions` is a widget, not results.** Each is 4.6 to 5.6 KB of html, of
   which 1,915 characters are the same `<style>` block every time. Its only content is one link
   per query, to `www.google.com`, with the query as its text: nothing that `arguments.queries`
   does not already hold, and no hit, title or snippet. The pages Gemini used appear only in the
   citations. The heavy field is the result step's `signature`, 14 to 92 KB a search.

## Not seen in these runs

- A failed search from any provider, so no error shape is confirmed.
- OpenAI's `find_in_page` and `image_result`.
- Anything location-dependent, since no location was sent.
- Gemini's image search, in full. `gemini-4-neon` refuses `search_types: ["image_search",
  "web_search"]` with a 400, "Image search as tool is not enabled for models/gemini-4-neon"; the
  lane sends it only for the three nano banana models. A run on `gemini-nano-banana-3`
  (`gemini-gemini-nano-banana-3-image_search+web_search.sse`, 4.6 MB) searched once with
  `search_type: "image_search"` and exposed nothing about it: the call step carried a signature
  and no `arguments`, so no query, and the result step carried a signature of 1.2 MB and no
  `result`. The thought signature was 2.2 MB. The output was one image and no text, so there was
  no citation and the `image_url` field of a url citation is still unseen. A second run with
  an owl-and-TypeScript-logo prompt (`…-owl.sse`) searched the same way, then ended mid-stream,
  after `HTTP 200`, with an `error` event: `{ "error": { "message": "Request blocked for an
  unspecified policy reason. Please modify your input and retry.", "code": "content_blocked" },
  "event_type": "error" }`. No image, no text, no citation. That is the one error shape these
  runs captured, and it is a block on the generation, not a failed search. A third run
  (`…-owl2.sse`, 5.8 MB) sent the lane's exact body, as `interactionNanoBananas` builds it with
  its system note, and the owl prompt without the logo. It completed: two image searches, each a
  call step and a result step holding a signature and nothing else (2.0 MB and 0.97 MB on the
  results), then one image and no text, though the prompt asked for two cited sentences. Usage
  counted 4 for `google_search` and 1,120 output tokens, all image. So across three runs image
  search never returned a query, a hit or a citation. `generation_config.responseModalities` is
  refused on Interactions with a 400, "Unknown parameter"; the top-level `response_modalities`
  the SDK still types, marked deprecated, is accepted. A fourth run (`…-owl3.sse`) sent
  `response_modalities: ["text", "image"]` and again got one image and no text. That run did one
  image search and one web search in the same turn, which shows the difference side by side: the
  image search steps held signatures only, while the web search call carried its four `queries`
  and its result the usual `search_suggestions`. Usage counted 7 for `google_search`, four of them
  the web queries, so image search does run queries; it just does not return them.
- `gemini-nano-banana-2.1` shapes the same tool differently
  (`gemini-gemini-nano-banana-2.1-image_search+web_search-owl.sse`, the lane's body, same owl
  prompt). The order was thought, the image, and only then the search steps. Ids are short
  (`6uj73c7v`), not `call_<digits>`. No search step has a signature; the only one is the thought
  step's, 4.0 MB. The image search call does carry `arguments.queries` here, and its result is
  `{ is_error: false }` with nothing else, the first real sighting of `is_error`. The web search
  call carries only its `type`, and its result holds four identical `search_suggestions` entries
  whose chips are the two image queries. Again one image and no text, so no citation.
- Text only came when the prompt asked for it outright. With "Please explain how you decided to
  generate the scene, what factors came into play." added (`…-2.1-image_search+web_search-explain.sse`),
  2.1 returned a text step, then a thought, then the image, then the search steps. The text step
  carried one citation, the first from an image search, and it has the same five fields as a web
  one: no `image_url`. Its `url` is a redirect link that resolves to a stock photo page
  (`https://www.magnific.com/photos/blizzard-owl`), not to an image file. Its `title` is a page
  title with markup in it, `<b>Blizzard owl</b> Photos - Download Free High-Quality Pictures ...`,
  not a bare domain as on web search, so a check of the resolved host against `title` would
  reject it. Its span is `0` to `0`: it marks no text.
- Meta with sources requested.
