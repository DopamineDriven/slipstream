# Web fetch: parked draft

**Superseded 2026-12-27** by `architectural-decisions/web-fetch-tool/overview.md`, which was
written from six real captures. This file is the earlier draft, kept for its history.

2026-12-27, claude-fable-5-2. Nothing here is applied.

Andrew, 2026-12-27: "please remove the web-fetch tool for teh time being as it is not properly
vetted or ready. we can move it to a markdown file in the architectural-decisions dir". The two
fetch tables were taken out of the schema that day, with the `webFetch` relation on `ToolUse` and
the `WEB_FETCH` member of `ToolKind`. Until a fetch table exists, a fetch call is held like any
tool with no typed table: a `ToolUse` row with a null `toolKind`.

This is the draft as it stood, kept for when the tool is picked up again. It was written from SDK
types before any real fetch payload was looked at, so treat every column as unverified. The
method is the one used for web search: probe each provider, read the dumps, then draw the table
(`web-search-signatures.md`, and the scripts in `apps/ws-server/src/test/web-search/`).

## What is already known

The draft below predates the dumps. What they already show about fetch:

- **OpenAI's `open_page` returns the page** as `text_result` pieces (`url`, `title`, `snippet`,
  up to 16 KB a piece) when `web_search_call.results` is included. The comment "OpenAI returns
  none" is wrong.
- **xAI fetches too:** Grok 4.7 emitted `open_page` (`url`) and `find_in_page` (`url`, `pattern`).
  Meta emitted `open_page`, once with no `url` on its `added` event.
- **Not probed yet:** Anthropic's `web_fetch` and Gemini's `url_context`.

`web-fetch.prisma`:

```prisma
/// Anthropic `web_fetch`, OpenAI `web_search_call` with an `open_page` or `find_in_page` action, Gemini `url_context_call`.
model WebFetchTool {
  id              String   @id @default(cuid(2))
  toolUseId       String   @unique
  // input: what the model asked
  /// The page asked for.
  url             String?
  /// Gemini: more than one page in one call, joined with `::`.
  urls            String?
  /// OpenAI find_in_page only: the text looked for in the page.
  pattern         String?
  // output
  resultCount     Int?
  createdAt       DateTime @default(now())
  updatedAt       DateTime @updatedAt

  toolUse ToolUse              @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  results WebFetchToolResult[] @relation("WebFetchToolResultToWebFetchTool")
}

/// One page a fetch returned, as the provider returned it. OpenAI returns none.
model WebFetchToolResult {
  id               String    @id @default(cuid(2))
  webFetchToolId   String
  /// Zero-based place among this call's results, as returned.
  ordinal          Int
  url              String?
  /// Gemini: success, error, paywall or unsafe.
  status           String?
  // Anthropic: the page or file
  title            String?
  retrievedAt      DateTime?
  /// Text only: a page's text, or a file's text as its parser extracts it. The file itself is never stored.
  content          String?
  /// What was fetched, e.g. `application/pdf`.
  contentMediaType String?
  citationsEnabled Boolean?
  createdAt        DateTime  @default(now())
  updatedAt        DateTime  @updatedAt

  webFetchTool WebFetchTool @relation("WebFetchToolResultToWebFetchTool", fields: [webFetchToolId], references: [id], onDelete: Cascade)

  @@unique([webFetchToolId, ordinal])
  @@index([url])
}
```

- **OpenAI's `find_in_page` is a `WebFetchTool` row with `pattern` set** (Claude's choice, put to
  Andrew 2026-12-27 and not yet answered): it acts on a page and returns nothing of its own.
- **A fetched page's text is stored; a fetched file's bytes never are** (Andrew, 2026-12-26: "I'd
  rather the url be stored that they fetch not the whole file", for PDFs, images and the like).
  Such a row has the `url` and the file's media type. Where the provider returns the file itself,
  its parser extracts the text into `content` and the bytes are dropped (Andrew: "extract the
  content without needing to store the whole file"): `pdfdown`, `docxdown`, `docdown`, `xlsxdown`
  and `xlsdown` are already on the server. Anthropic returns a fetched PDF as base64, and its
  fetch reads text, HTML and PDF today, a set its docs say can grow without notice. An image, or
  a type with no parser, has no `content`.
- **A fetch result has no `kind`** as drafted. That needs another look now that OpenAI returns
  page text too.

## Before this is ready

- Probe Anthropic's `web_fetch` and Gemini's `url_context` and read the real shapes.
- Decide whether OpenAI's page text, which only arrives with `web_search_call.results`
  included, is something the lane will ask for.
- Decide where `find_in_page` goes, now that xAI emits it as well as OpenAI.
- Put `WEB_FETCH` back in `ToolKind` and the `webFetch` relation back on `ToolUse` when the
  tables go in.
