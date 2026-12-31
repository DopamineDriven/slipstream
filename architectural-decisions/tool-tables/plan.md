# Tool tables and message citations

**2026-12-24 · claude-fable-5-2 · A plan. Nothing here is applied except the chess value checks.**

Starting point: Andrew's day-job tables in [./reference/](./reference/)
(`ToolBlock`, `ToolHit`, `MessageCitation`), reshaped for Slipstream. Related:
[../chess/implementation.md](../chess/implementation.md), and Astra's review of an earlier shape,
[plan-review.md](./plan-review.md).

Scope of this piece: the schema and its types. Writing rows from the lanes comes after, chess first.

This is the eighth shape, and the simplest. Andrew collapsed the tool block into the use on
2026-12-24. A call is a `ToolUse` row and its result is another, each in the block where it
appeared, sharing the provider's tool id. Everything about the call is on one typed row, and a
search's results are rows of their own.

## The model

```
chat                                       chess
MessageBlock (TOOL_USE)                    ChessTurnBlock (TOOL_USE)
  └─ ToolUse[]   side INPUT or OUTPUT        └─ ChessToolUse[]   side INPUT or OUTPUT
       └─ one typed row, by toolKind              └─ ChessTool
            └─ result rows, for a search
```

One file search, as it is stored:

```
block 3 (TOOL_USE)   ToolUse  INPUT   toolCallId call_abc   payload '{"query": …}'
                       └─ UserStoreTool         query, maxResults, … then counts and jaccard
                            └─ UserStoreToolResult × N
block 5 (TOOL_USE)   ToolUse  OUTPUT  toolCallId call_abc   payload '{ …the result… }'
```

- **A tool use is a block-level event** (Andrew), as reasoning is, and as a document, image, video
  or audio is. It hangs from a `TOOL_USE` transcript block the way an `Attachment` hangs from a
  `MessageBlock`.
- **One block can hold several uses.** With parallel tool calls more than one tool is started at
  once, so the relation is `MessageBlock -> ToolUse[]`. `ordinal` orders the uses of a block.
- **A row for the call and a row for the result** (Andrew, modelling what happens): "we can use
  the toolids to correlate them, but they will appear in separate message blocks more often than
  not. in SSE they stream in that way and they share the same id". `side` says which, and
  `toolCallId` pairs them. There is no separate tool block table.
- **One typed row per call, with everything on it.** "There's really no reason to keep result
  separate from all the other data on specific tool tables" (Andrew). The typed row hangs from the
  `INPUT` row. It is made with the call's input fields, and gets its output fields and its result
  rows when the result arrives. The `OUTPUT` row marks where the result appeared and carries the
  raw result.
- **Everything a tool returns has a designated column on the tool's own tables** (Andrew,
  2026-12-26): "there should be designated columns appropriate to each tool for said output",
  "not just a catch all". The typed row and its result rows hold all of the returned data. A
  tool is not finished until every field of its real payload has a column. No typed table has
  a raw-output column.
- **The rows follow the wire: input, then output.** In Andrew's hand-written Grok contract
  (`apps/ws-server/src/xai/event-types.ts`) a tool use is one item with one id, arriving as
  `in_progress` with its input side and finishing as `completed` or `failed` with its output
  side.
- **Chess stays in its own domain** (Andrew). A match can exist with no conversation, so its tool
  rows do not share tables with chat's. The two sets have the same shape and no foreign key runs
  between them.

## The kinds of tool

`ToolKind`, one member per typed table (Andrew's list):

- `HMEM_SEARCH`: `conversation_memory_search`.
- `HMEM_GET_CHUNK`: `conversation_memory_get_chunk`.
- `USER_STORE`: `file_search`, which OpenAI and Gemini know as `user_store_search`.
- `LOCAL_TOOLING`: `repo_search`, `read_file` and `list_directory`.
- `TERM_ORIGIN`.
- `WEB_SEARCH` covers web searches across providers.
- `WEB_FETCH` covers fetching URLs and finding text within a page. See the
  [web fetch overview](../web-fetch-tool/overview.md).
- `IMAGE_GEN`.
- `X_SEARCH`: keyword, semantic and user search.
- `CODE_EXECUTION`. Andrew listed it with a question mark. It is kept, because a programmatic
  call is made from a code execution use.

A table that covers more than one tool says which with an enum of its own, so each tool's name
lives in one place. Chess is not a kind; its tools have their own tables, below.

A tool with no typed table is still stored: a `ToolUse` with its raw name, input and output, and
a null `toolKind`. That is how `tool_catalog` and an MCP call are held, and how a tool a provider
adds tomorrow is held before any migration.

**Provider-hosted vector store search gets no table** (Andrew, 2026-12-27). xAI's collections
(`file_search_call`), Gemini's file search store and OpenAI's `file_search` still exist in the
code and are not in use: models are not equipped with them, and the user store took their place.
For Gemini, `fss.ts` is kept only for the uploads to Google's file store, which every attachment
needs and which expire after 48 hours. Two paths in the code still attach one:

- `xai/stream-workup.ts` adds xAI's `file_search` for `grok-4.20-multi-agent-0309`. This is
  deliberate (Andrew, 2026-12-27): that model cannot use function tools, only xAI-provided ones,
  so it cannot be given the user store tool.
- `openai/responses-img-gen.ts` still fills an OpenAI vector store when the user has OpenAI
  assets, where `handleTooling` adds `file_search` for a pure image model. Not traced to live
  traffic.

As drafted, a call from either is held as a `ToolUse` with a null `toolKind`. Open, for when
xAI's own tools are drafted: whether the multi-agent model's `file_search_call` gets a typed
table, since it is the one place a provider's vector store search is still live.

## The tool use

```prisma
enum ToolKind {
  HMEM_SEARCH
  HMEM_GET_CHUNK
  USER_STORE
  LOCAL_TOOLING
  TERM_ORIGIN
  WEB_SEARCH
  WEB_FETCH
  IMAGE_GEN
  X_SEARCH
  CODE_EXECUTION
}

enum ToolIO { 
  INPUT 
  OUTPUT
}

enum ToolStatus { 
  IN_PROGRESS 
  COMPLETED 
  FAILED 
}

enum ToolCaller { 
  DIRECT 
  PROGRAMMATIC 
}

enum SearchStrategy {
 FULLTEXT
 SEMANTIC
 DUAL
}

model ToolUse {
  id               String        @id @default(cuid(2))
  /// The TOOL_USE block it hangs from. Several uses can share one block.
  messageBlockId   String
  /// Zero-based place among the uses of its block.
  ordinal          Int           @default(0)
  /// The call, or its result.
  side             ToolIO
  /// Which typed table holds the call's detail. Null for a tool that has none yet.
  toolKind         ToolKind?
  /// The provider's id for the call: `call_id`, or the item's id for a tool the provider runs.
  /// The INPUT row and the OUTPUT row of one call share it.
  toolCallId       String?
  /// Minted per provider turn attempt by the local-tool contract; the same across its rounds.
  turnId           String?
  round            Int
  /// The name the model called, as it wrote it.
  name             String
  /// Who made the call: the model itself, or code running under code execution.
  caller           ToolCaller    @default(DIRECT)
  /// For a programmatic call: the call id of the code execution use that made it, as the
  /// provider gave it. A plain string, not a relation.
  callerToolCallId String?
  /// The code execution container this use ran in, or was called from.
  containerId      String?
  status           ToolStatus @default(IN_PROGRESS)
  /// INPUT: as the model produced it. OUTPUT: as the tool returned it. Never parsed here.
  payload          String
  outputBytes      Int?
  errorCode        String?
  errorMessage     String?
  durationMs       Float         @default(0)
  createdAt        DateTime      @default(now())
  updatedAt        DateTime      @updatedAt

  messageBlock MessageBlock      @relation("ToolUseToMessageBlock", fields: [messageBlockId], references: [id], onDelete: Cascade)
  citations    MessageCitation[] @relation("MessageCitationToToolUse")

  hmem          HmemTool?
  userStore     UserStoreTool?
  local         LocalTooling?
  termOrigin    TermOriginTool?
  webSearch     WebSearchTool?
  webFetch      WebFetchTool?
  imageGen      ImageGenTool?
  xSearch       XSearchTool?
  codeExecution CodeExecutionTool?

  @@unique([messageBlockId, ordinal])
  @@index([toolCallId, side])
  @@index([toolKind, createdAt])
  @@index([turnId, round])
  @@index([containerId])
}
```

- **Status is the wire's:** in progress, completed, failed, each row's own. An interrupted call has
  its `INPUT` row and no `OUTPUT` row.
- **Columns are filled on the side they belong to.** The name, caller and container are known at
  the call. The error, duration and output size are known at the result.
- **The provider's tool id is indexed, not unique.** The writer pairs a result with its call
  inside the turn it is running.
- **Both direct and programmatic calls are supported** (Andrew; OpenAI and Anthropic both make
  programmatic calls). `caller` takes the two values the tool definitions already use in
  `allowed_callers`.
- **No parent and children relation** (Andrew). What is kept is the one thing the wire says: on
  Anthropic a programmatic call arrives with `caller.tool_id`, the call id of the code execution
  use that made it, and the handler already reads it (`anthropic/index.ts`). It is stored as a
  plain string, `callerToolCallId`.
- **The container is tracked** (Andrew): `containerId`, for a code execution use and for every
  call made from its code. The Anthropic handler holds the id today in an in-memory map, one per
  conversation (`ptcContainerRegistry` in `anthropic/index.ts`). One container can serve many
  program runs, so it says which sandbox, and `callerToolCallId` says which run.
- **Deleting works through the block.** A message is never deleted on its own. The one delete is
  a whole conversation, which takes its messages and their blocks, and with a block its uses,
  their typed rows and their result rows.
- **`turnId` and `outputBytes` are from Slipstream's own local-tool contract**
  (`packages/types/src/contract/local-tool-events.ts`). That contract counts `round` from 1; the
  column counts from 0, and the writer converts.
- **`payload` is filled on every row,** typed table or not, so every tool is stored the same way.
  For a typed tool the two payloads repeat what its typed row and result rows hold.

## The typed tables

Each has its own `id` and a unique `toolUseId`, the id of the call's `INPUT` row: id fields, then
input fields, then output fields (Andrew). An input column holds the value the tool ran with, and its default is the tool's own
default, as Andrew set `TermOriginTool`. A value a model chose from a list, such as a scope or a
direction, is a string, because a model can send one the list does not have.

Drafted from the code: `apps/ws-server/src/models/tool-defs.ts`, `store/types.ts`,
`local-tool-events.ts` and the queries in `packages/db/prisma/sql`.

```prisma
model UserStoreTool {
  id          String @id @default(cuid(2))
  toolUseId   String @unique
  // input
  query       String
  /// 1 to 10
  maxResults  Int    @default(5)
  filename    String?
  searchTerms String?
  // output
  semanticThreshold Float?
  semanticCount     Int?
  fulltextCount     Int?
  overlapCount      Int?
  jaccardSimilarity Float?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  toolUse ToolUse               @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  results UserStoreToolResult[] @relation("UserStoreToolResultToUserStoreTool")
}

/// One distinct chunk a user store search returned.
model UserStoreToolResult {
  id              String         @id @default(cuid(2))
  userStoreToolId String
  /// Zero-based place among this search's results, in the order the model was shown them.
  ordinal         Int
  /// SEMANTIC: found only by meaning. FULLTEXT: only by exact words. DUAL: by both.
  strategy        SearchStrategy
  /// Set when the semantic search found it. A rank is within one embedding model's run.
  semanticScore   Float?
  semanticRank    Int?
  /// Set when the fulltext search found it.
  fulltextScore   Float?
  fulltextRank    Int?
  /// The search terms found in the chunk, joined with `::`.
  matchedTerms    String?
  /// Where they were found in `content`: `start-end` pairs joined with `::`.
  matchedSpans    String?
  // the chunk
  chunkId           String?
  docId             String?
  /// `${conversationId}-${messageId}-${attachmentId}-${hexFilename}.${ext}#${chunkIndex}`. It
  /// stands in for separate conversation, message, attachment and doc provenance columns.
  chunkProvenanceId String?
  chunkIndex        Int?
  content           String?
  tokenCount        Int?
  startOffset       Int?
  endOffset         Int?
  pageStartOffset   Int?
  pageEndOffset     Int?
  hasImages         Boolean?
  hasAnnots         Boolean?
  embeddingModel    String?
  // its doc
  filename            String
  mimeType            String
  docEmbeddingModel   String
  originatingModel    String?
  originatingProvider String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  userStoreTool UserStoreTool      @relation("UserStoreToolResultToUserStoreTool", fields: [userStoreToolId], references: [id], onDelete: Cascade)
  chunk         UserStoreDocChunk? @relation("UserStoreToolResultToUserStoreDocChunk", fields: [chunkId], references: [id], onDelete: SetNull)
  doc           UserStoreDoc?      @relation("UserStoreToolResultToUserStoreDoc", fields: [docId], references: [id], onDelete: SetNull)

  @@unique([userStoreToolId, ordinal])
  @@index([chunkId])
  @@index([docId])
}
```

- **A search's results are rows** (Andrew): "it's an array of them (up to 5 or 10 total each) …
  there's a lot of data that could be useful to have not stringified". The unique is his,
  `[userStoreToolId, ordinal]`.
- **A row is a distinct chunk** (Andrew), not an entry in one of the lists. `strategy` is his
  enum: `SEMANTIC`, `FULLTEXT`, or `DUAL` when both searches found it. A dual row has both
  scores and both ranks, which is the `overlap_results` shape applied to every chunk.
- **The search's own numbers follow from the rows.** In the example in
  [reference/example.md](./reference/example.md): 10 semantic hits and 4 fulltext hits with 3 in
  both are 11 rows, 3 of them `DUAL`, and 3 over 11 is the 0.2727 its metadata reports.
- **A rank does not identify a row.** The query runs once per embedding model and the runs are
  merged, so the semantic list has two hits at each rank. `ordinal` is the key.
- **`DUAL` comes from the chunk being in both lists,** not from a hit's own flag. The flag is
  wrong on the fulltext side. In the example, chunk 13 of `Wowhole-Part-VI.pdf` is `both` in
  `semantic_results`, `both` in `overlap_results`, and `fulltext` in `fulltext_results`. The cause
  is in the code today: the hybrid query runs once per embedding model, its fulltext part is the
  same in both runs, and the flag on a fulltext row is true only in the run whose semantic list
  holds that chunk. `partitionHybridRows` then keeps one of the two copies, and it can be the one
  flagged false. The overlap list is worked out afterwards from the two lists, so it is right.
  Nothing in the code has been changed for this.
- **`matchedTerms` and `matchedSpans` are computed by the server** for fulltext and hybrid hits
  (`store/vector-store.ts`), not returned by the query.
- **The row holds what the search found, which is more than the model is shown.** The model gets
  eight fields per hit (filename, score, content, the two offsets, chunk index, rank, match
  type), with scores rounded to four places. The chunk's own id is in the query's row and is
  dropped before the model sees the result. The writer has the full row, so the id is stored.
- **`chunkId` and `docId` are real foreign keys that clear if the chunk or doc is deleted.** The
  copied columns stay, so the row still reads the same after a document is re-chunked.
- **`docId` stays beside `chunkId`** (Andrew). It is part of the chunk's own compound unique,
  `[docId, chunkIndex, schemaVersion]`, so with `chunkIndex` the row holds a chunk's natural key
  as well as its row id. The third part, `schemaVersion`, is not on the row, because
  `searchUserStoreChunksHybrid` does not return it. There is one version today, `v1_0`. Holding
  the whole key means a `schemaVersion` column here and one more column in that query's select.
- **Both links are many result rows to one.** A chunk or a doc can be returned by many searches,
  so the field on `UserStoreDocChunk` and on `UserStoreDoc` is a list.
- **The provenance id replaces four columns** (Andrew): `attachmentId`, `conversationId`,
  `messageId` and the doc's `provenanceId` are all inside `chunkProvenanceId`, so the row does
  not repeat them. Checked on dev, read-only: all 2,196 chunks' ids follow the pattern, and none
  is used twice. They are read back with the parser that already exists,
  `parseVectorStoreChunkProvenanceId` in `apps/ws-server/src/prisma/utils.ts`, behind its
  `canParseVectorStoreChunkProvenanceId` guard. It splits on `-` and returns the conversation,
  message and attachment ids, the decoded filename, the extension and the chunk number.
- **`filename` and `chunkIndex` stay as plain columns** although that parser returns them too, so
  a row can be read and sorted in SQL without decoding hex.

```prisma
model TermOriginTool {
  id          String @id @default(cuid(2))
  toolUseId   String @unique
  // input
  term          String
  caseSensitive Boolean @default(true)
  wholeWord     Boolean @default(true)
  /// max 3
  maxResults    Int @default(1)
  // output
  matchCount Int?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

enum LocalToolingType { 
  REPO_SEARCH 
  READ_FILE 
  LIST_DIRECTORY 
}

model LocalTooling {
  id            String           @id @default(cuid(2))
  toolUseId     String           @unique
  type          LocalToolingType
  // input
  path          String?
  query         String?
  literal       Boolean?
  maxResults    Int?
  startLine     Int?
  endLine       Int?
  maxDepth      Int?
  // output
  resolvedPath  String?
  /// read_file: the lines read.
  content       String?
  truncated     Boolean?
  readStartLine Int?
  readEndLine   Int?
  totalLines    Int?
  matchCount    Int?
  entryCount    Int?
  retryable     Boolean?
  createdAt     DateTime         @default(now())
  updatedAt     DateTime         @updatedAt

  toolUse ToolUse              @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  results LocalToolingResult[] @relation("LocalToolingResultToLocalTooling")
}
```

- **The memory tools have their own section below,** written up on 2026-12-26.
- **`TermOriginTool`'s inputs are Andrew's lines,** unchanged.
- **Local tooling is one table** (Andrew): the three tools share `path` and `truncated` and have
  one to three fields each of their own.

Result tables for the other two searches follow the same pattern, each shaped by its own query:

- `TermOriginToolResult`, unique on `[termOriginToolId, ordinal]`, from `findTermOrigin`:
  `firstUsedAt`, `senderType`, `speaker`, `model`, `conversationId`, `messageOrdinal`, the
  message's id as a foreign key to `Message`, and `messageText`.

  **Applied 2026-12-27, not migrated: the block the term originates in.** Andrew: "tool use
  happens at the message block level", and of the joined `messageText`, "it still originates
  there". The query tests each `TEXT` block but returns the message, so the block is lost. The
  change adds `messageBlockOrdinal Int?` beside `messageId`, and the pair is a compound foreign
  key to `MessageBlock`'s `@@unique([messageId, ordinal])` (Andrew: "messageId +
  messageBlockOrdinal as compound unique for messageblock to point at it that way"). The
  relation to `Message` is gone; the message is reached through the block. Both columns are
  optional because the key is `ON DELETE SET NULL`, which clears the pair when the block goes. In
  `packages/db/prisma/sql/findTermOrigin.sql` the `EXISTS` test becomes a lateral join that
  returns the first matching block's ordinal:

  ```sql
  JOIN LATERAL (
    SELECT b.ordinal
    FROM "MessageBlock" b
    WHERE b."messageId" = m.id
      AND b.type = 'TEXT'::"MessageBlockType"
      AND CASE
            WHEN $5::boolean THEN b.content ~ (SELECT pattern FROM needle)
            WHEN $3::boolean THEN strpos(b.content, $2) > 0
            ELSE strpos(lower(b.content), lower($2)) > 0
          END
    ORDER BY b.ordinal
    LIMIT 1
  ) hit ON true
  ```

  with `hit.ordinal AS "messageBlockOrdinal"` in the select list. The tool hands its rows to the model as JSON, so the model sees the
  new field too. Checked read-only on dev: the new query returns the same messages in the
  same order as the old one, and over 400 hits its ordinal was the first matching `TEXT` block
  every time (295 at ordinal 0, 105 at ordinal 1).

The schema also includes `WebSearchTool` and `WebFetchTool`, each with its own result
table. See [web search](#web-search) and [web fetch](#web-fetch).

Outlined only, to settle when each is written. The fields come from the wire contract:

- `XSearchTool`: `type` (`KEYWORD`, `SEMANTIC`, `USER`); input `query`, `limit`, `mode`.
- `ImageGenTool`: input `prompt`; output a link to the attachment it made. To be set against the
  image generation tables that exist.
- `CodeExecutionTool`: input the code; output stdout, stderr and the return code. The container's
  id is on the use.

## HMEM: memory search and get-chunk (second tool, proposed 2026-12-26)

Read from the input types in `apps/ws-server/src/memory/types.ts`, the two builders
(`formatMemoryResults` in `memory/workup.ts`, `getMemoryChunkForTool` in
`memory/vector-store.ts`), the query's row (`MemoryHybridRow`), and a real logged round
([reference/hmem-ref.md](./reference/hmem-ref.md)). Neither payload has a named type, because both
builders return a string. The shapes below were written out and the compiler required each to be
identical to what its builder makes.

**What the search returns.** Always one shape, even when empty: `query`, `search_terms`, `scope`,
`semantic_results`, `fulltext_results`, `overlap_results` (chunk ids only) and `metadata` with
the three counts, the Jaccard figure and the threshold. `metadata.note` is the one field that
comes and goes. A hit has `chunk_id`, `conversation_id`, `conversation_title`, `chunk_index`,
`ordinal_start`, `ordinal_end_exclusive`, `excerpt`, `token_count`, the two timestamps,
`provider_models`, `has_attachments`, `score` and `match_type`.

**What get-chunk returns.** A union on `found`. Not found: `found` and a `reason`, one of four.
Found: the section's ids, title, index, ordinal range, counts, state, models, attachments,
timestamps and whole `transcript`, plus `previous` and `next` as refs to its neighbours.

**Two tables, not one.** Search and get-chunk share no input and no output. Folded into one
table every column would be nullable and none could carry a default. Apart, each is exact.

```prisma
enum HmemSearchScope { 
  CURRENT_CONVERSATION 
  ALL_CONVERSATIONS 
}

model HmemSearchTool {
  id        String @id @default(cuid(2))
  toolUseId String @unique
  // input, as the tool ran with it
  query             String
  searchTerms       String?
  scope             HmemSearchScope @default(CURRENT_CONVERSATION)
  conversationTitle String?
  /// 1 to 25
  maxResults        Int             @default(5)
  /// 0 to 0.99
  threshold         Float           @default(0)
  // output
  semanticCount     Int?
  fulltextCount     Int?
  overlapCount      Int?
  jaccardSimilarity Float?
  /// Set only when nothing was searched.
  note              String?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  toolUse ToolUse                @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  results HmemSearchToolResult[] @relation("HmemSearchToolResultToHmemSearchTool")
}

/// One distinct section a memory search returned.
model HmemSearchToolResult {
  id               String         @id @default(cuid(2))
  hmemSearchToolId String
  /// Zero-based place among this search's results, in the order the model was shown them.
  ordinal          Int
  strategy         SearchStrategy
  semanticScore    Float?
  semanticRank     Int?
  fulltextScore    Float?
  fulltextRank     Int?
  // the section
  chunkId             String?
  /// `${conversationId}-${ordinalStart}-${ordinalEndExclusive}-${schemaVersion}`
  provenanceId        String
  conversationId      String
  /// The first and last message the section covers.
  messageIdStart      String?
  messageIdEnd        String?
  chunkIndex          Int
  /// Messages covered: ordinalStart <= ordinal < ordinalEndExclusive.
  ordinalStart        Int
  ordinalEndExclusive Int
  /// The conversation's title when the search ran.
  conversationTitle   String?
  /// What the model was shown of the transcript: its first 1,200 characters.
  excerpt             String
  tokenCount          Int
  messageTimestampStart DateTime
  messageTimestampEnd   DateTime
  providerModelsRaw   String
  hasAttachments      Boolean
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  hmemSearchTool HmemSearchTool           @relation("HmemSearchToolResultToHmemSearchTool", fields: [hmemSearchToolId], references: [id], onDelete: Cascade)
  chunk          ConversationMemoryChunk? @relation("HmemSearchToolResultToConversationMemoryChunk", fields: [chunkId], references: [id], onDelete: SetNull)

  @@unique([hmemSearchToolId, ordinal])
  @@index([chunkId])
}

enum HmemGetChunkMode { 
  BY_ID 
  BY_ORDINAL 
}
enum HmemGetChunkDirection { 
  PREVIOUS 
  NEXT 
}

model HmemGetChunkTool {
  id        String @id @default(cuid(2))
  toolUseId String @unique
  // input
  mode             HmemGetChunkMode
  /// BY_ID: the id the model asked for. A plain string, since a model can ask for one that
  /// does not exist.
  requestedChunkId String?
  /// BY_ORDINAL: the conversation and the message ordinal asked for.
  conversationId   String?
  ordinal          Int?
  direction        HmemGetChunkDirection?
  // output
  found            Boolean?
  /// Why not, when found is false.
  reason           String?
  /// The section returned. With a direction it is a neighbour of the one asked for.
  chunkId          String?
  // the section returned, as the tool gave it
  chunkConversationId        String?
  conversationTitle          String?
  chunkIndex                 Int?
  /// Messages covered: ordinalStart <= ordinal < ordinalEndExclusive.
  ordinalStart               Int?
  ordinalEndExclusive        Int?
  chunkedMessagesCount       Int?
  tokenCount                 Int?
  chunkingState              MemoryChunkingState?
  providerModelsRaw          String?
  hasAttachments             Boolean?
  attachmentProvenanceIdsRaw String?
  messageTimestampStart      DateTime?
  messageTimestampEnd        DateTime?
  transcript                 String?
  // its neighbours, as refs
  previousChunkId             String?
  previousOrdinalStart        Int?
  previousOrdinalEndExclusive Int?
  nextChunkId                 String?
  nextOrdinalStart            Int?
  nextOrdinalEndExclusive     Int?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  toolUse ToolUse                  @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  chunk   ConversationMemoryChunk? @relation("HmemGetChunkToolToConversationMemoryChunk", fields: [chunkId], references: [id], onDelete: SetNull)

  @@index([chunkId])
}
```

- **Input columns hold what the tool ran with,** after the code's own defaults and limits:
  `scope` falls back to the current conversation and a title forces all conversations,
  `maxResults` is cut to 1 to 25, `threshold` to 0 to 0.99. The tool description says 1 to 10 for
  `max_results`; the code allows 25. The two enums are safe because the parser has already
  reduced whatever the model sent to one of their values.
- **A result row is one distinct section,** with Andrew's `SearchStrategy` and both scores and
  ranks, as for the user store search.
- **A result row holds the hit as the model was shown it, and the section's text is not
  copied.** A memory section runs to about 8,000 tokens, and the model is shown an excerpt of
  1,200 characters. The whole transcript and the summary stay on `ConversationMemoryChunk`, one
  join away. That table's history is append-only by its own comment, so the text does not change
  under the row.
- **Nullability follows the chunk table, not the query's generated type.** That type marks every
  column nullable. `chunkIndex`, `tokenCount`, `providerModelsRaw` and both timestamps are
  required on the chunk.
- **`provenanceId` stands in for `conversationId` and `contextId`,** as on the user store result.
  For a memory section it is unique in the database. The ordinal range is kept as two integer
  columns as well, to sort and filter on.
- **Get-chunk stores the section it returned, field by field** (Andrew, 2026-12-26). Every field
  of the payload has a column on `HmemGetChunkTool`: the section's conversation, title, index,
  range, counts, state, models, attachments, timestamps and transcript, and the previous and
  next refs. `chunkId` still links the live chunk row, and is set null if that row goes.
- **`threshold` is stored once.** The payload's `semantic_threshold` is the same number the input
  column holds.

Taken (Andrew, 2026-12-26), and in the schema files: `ToolKind` has `HMEM_SEARCH` and
`HMEM_GET_CHUNK` in place of `HMEM`, so there is still one member per typed table; `ToolUse` has
`hmemSearch` and `hmemGetChunk`; and `ConversationMemoryChunk` has two list fields for the other
side of the relations.

What the logged round shows beside the shapes: one round with two calls made at once, a memory
search and a file search. Two `tool_use` blocks, then two `tool_result` blocks, each pair sharing
its `toolu_…` id. That is two `INPUT` rows and two `OUTPUT` rows paired by `toolCallId`.

## Web search and fetch

Andrew: the web tool gets its input and output too. Every provider has one, and the location the
server holds for the user goes in with the query.

**Search and fetch are two tools** (Andrew, 2026-12-27: "shouldnt web fetch and web search be two
separate tools?"). Anthropic has `web_search` and `web_fetch`, and Gemini has `google_search` and
`url_context`, so each gets its own kind, `WEB_SEARCH` and `WEB_FETCH`, and its own pair of
tables. OpenAI, xAI, Meta and Sakana have one `web_search_call` item whose `action` says which it
is: a `search` action goes to the search tables, an `open_page` or `find_in_page` action to the
fetch tables. The applied `tools` migration still has `ToolKind.WEB`. The pending enum
rebuild replaces it with `WEB_SEARCH` and `WEB_FETCH`.

**How this section is worked** (Andrew, 2026-12-27). Each tool goes into the schema after
Andrew reviews its draft against the captures and calls it ready.
**For Gemini only the Interactions API is modelled.**

**Schema status · 2026-12-27**

- [Web search](../../packages/db/prisma/schema/web-search.prisma) and
  [web fetch](../../packages/db/prisma/schema/web-fetch.prisma) are in the schema.
  Both pairs of tables await migration, along with `WebFetchAction`, the `ToolKind` rebuild
  and `ToolStatus.INCOMPLETE`.
- X search, image generation, code execution and the chess tool tables remain separate work.
- `resolveGoogleRedirect` and `handleAnnotationUrls` are on `GeminiInteractionsService` and
  nothing calls them yet; the Gemini lane still ignores `text_annotation_delta`.

**Web search payloads.** The search captures were taken on 2026-12-27 with the
scripts in `apps/ws-server/src/test/web-search/`. The dumps and their readable `-scannable` twins
are in `__out__/` there, and `web-search-signatures.md` beside this file sets them side by side.

### Web search

Six lanes turn it on: Anthropic, OpenAI, xAI, Gemini, Meta and Sakana.

**Andrew's calls, 2026-12-27**, numbered as they were put to him.

- **Call 1.** Gemini's `search_suggestions` is not stored. It is a styled widget whose only
  content is the queries, which the call already holds.
- **Call 2.** OpenAI's `image_result` has no columns until one is seen. None appeared, image
  settings on.
- **Call 3.** OpenAI's text results keep their columns. The chat lane does not request them
  today; one `include` turns them on.
- **Call 4.** Where a provider sends `query` and `queries` together (OpenAI, Meta), `queries` is
  stored. `query` is its first entry.
- **Call 5.** xAI's sources are read from `response.completed`, whose list is fuller than the one
  at `response.output_item.done`. Andrew on xAI's stream: the `added` and `done` events that wrap
  an item are the data-rich ones and the events between are ceremony; "taking responses.output
  and filtering for the exact data we need is fine".
- **Call 7.** xAI's `filters.enable_image_understanding` has a column.
- **Earlier the same day.** Step signatures are not stored: "they're just massive encrypted
  blocks. not sure how they'd be analytically significant". They ran from 1 KB to 2.8 MB on a
  search step. The lane only ever uses the thought step's signature, from memory, between tool
  rounds. The writer also leaves `signature` out of the `payload` it stores for these steps, the
  one place `payload` is not the step exactly as returned.

- **Call 6.** No `latitude` or `longitude` on the search table ("drop lat and lng"). The SDK
  types a latitude in two places only: the `google_maps` tool on Interactions, which is commented
  out in `getInteractionTools`, and `toolConfig.retrievalConfig.latLng` on the older content
  generation API, which is not modelled. The Interactions `google_search` tool takes
  `search_types` alone, so the lane works the pair out and sends it nowhere. If `google_maps` is
  turned on it gets its own tool tables and the pair goes there.
- **`queries` is one `::` list for every provider** ("appended like any other array
  query1::query2::query3"). Anthropic and xAI send one query, held as a one-entry list.

- **No `kind` on a hit** (Andrew, 2026-12-27: "why is this necessary? if we're abstracting this
  into provider agnostic fields"). A row is a hit: a url and whatever came with it. The columns
  already show whether it is a bare source or a fuller result.
- **Every hit column is optional,** `url` included.

- **`snippet` and `pageAge` stay** as optional columns on `WebSearchToolResult`.
- **Offsets.** Andrew's list also had a start and an end offset. Those are positions in the
  answer text, and no provider says which search call a citation came from, so they stay on
  `MessageCitation` (`offsetStart`, `offsetEndExclusive`), which is migrated.

The following block annotates the fields in [web-search.prisma](../../packages/db/prisma/schema/web-search.prisma).

```prisma
/// Anthropic `web_search`; OpenAI, xAI, Meta, Sakana `web_search_call` with a `search` action;
/// Gemini `google_search_call`.
model WebSearchTool {
  id                 String   @id @default(cuid(2))
  toolUseId          String   @unique
  // input: what the model asked
  /// The call's queries in order, joined with `::`. Null when none comes back.
  queries            String?
  /// Gemini: web_search, image_search or enterprise_web_search.
  searchType         String?
  // input: what the server supplied
  city               String?
  region             String?
  country            String?
  timezone           String?
  /// Meta: low, medium or high.
  searchContextSize  String?
  /// xAI `filters.enable_image_understanding`.
  imageUnderstanding Boolean?
  // output
  resultCount        Int?
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt

  toolUse ToolUse               @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  results WebSearchToolResult[] @relation("WebSearchToolResultToWebSearchTool")
}

/// One hit a search returned.
model WebSearchToolResult {
  id                    String   @id @default(cuid(2))
  webSearchToolId       String
  /// Zero-based place among this call's hits, in the order returned.
  ordinal               Int
  url                   String?
  title                 String?
  /// OpenAI text result.
  snippet               String?
  /// Anthropic: how old the page is, as the provider words it.
  pageAge               String?
  /// Anthropic: the size of the hit's `encrypted_content`, which is not stored.
  encryptedContentBytes Int?
  createdAt             DateTime @default(now())
  updatedAt             DateTime @updatedAt

  webSearchTool WebSearchTool @relation("WebSearchToolResultToWebSearchTool", fields: [webSearchToolId], references: [id], onDelete: Cascade)

  @@unique([webSearchToolId, ordinal])
  @@index([url])
}
```

**Where each column's value comes from, by provider.** A reference for the writer. The two
database tables are the same for every provider.

| Column | Anthropic | OpenAI | xAI | Gemini | Meta | Sakana |
|---|---|---|---|---|---|---|
| `queries` | `[input.query]` | `action.queries` | `[action.query]` | `arguments.queries` | `action.queries` | `action.queries` |
| `searchType` | | | | `search_type` | | |
| `city`, `region`, `country`, `timezone` | sent | sent | | | sent | sent |
| `searchContextSize` | | | | | `"high"` | |
| `imageUnderstanding` | | | sent | | | |
| Result rows | from `content[]` | from `action.sources[]`, then `results[]` | from `action.sources[]` | none | none | from `action.sources[]` |

**When the writer has it.**

| Provider | Call | Result |
|---|---|---|
| Anthropic | the `server_tool_use` block, once its `input_json_delta`s end | the `web_search_tool_result` block |
| OpenAI, Meta, Sakana | `response.output_item.done` | the same event |
| xAI | `response.completed`, filtering `response.output` | the same event |
| Gemini | the `google_search_call` step | the `google_search_result` step |

OpenAI's `added` event has no `action`, and xAI's has a placeholder (`search`, `query: ""`) even
for an item that finishes as `open_page`, so neither is read. Gemini varies by model: neon and
nano banana 3 send `call_<digits>` ids and a signature on each step; nano banana 2.1 sends short
ids, no signature, the search steps after the output, and `is_error` on the result. Image search
on nano banana 3 returns no query.

**Rules.**

- **Every returned field has a column** (Andrew's rule, 2026-12-26), with the exceptions he made
  above. The columns a hit does not have stay null.
- **The location columns hold what the provider was sent for that turn.** `postalCode` is in the
  user's context and is sent to no provider, so it has no column. `type: "approximate"` has none
  either (Andrew, 2026-12-26: "that's implied when working with api derived geolocation").
- **Two tool settings the server sends have columns:** Meta's `search_context_size` and xAI's
  `enable_image_understanding`.
- **A failure goes on `ToolUse`,** as the status `FAILED` with the provider's `errorCode` where
  it gives one. `ToolStatus` gained `INCOMPLETE` for OpenAI's `incomplete`. Only xAI's failed
  item has been seen (the same item with `status: "failed"`); Anthropic's error block and
  Gemini's `is_error: true` are known from the SDK types alone.
- **Anthropic's `encrypted_content` is not stored** (Andrew, 2026-12-27: "yeah omit it please",
  reversing his call of the day before). Only its size is kept, in `encryptedContentBytes`. Its
  one use is being sent back to Anthropic, and no lane replays a search result on a later turn.
  It ran 1 to 2.4 KB on each of 48 hits in the opus dump. The writer leaves it out of the stored
  `payload` too, as it does a signature.
- **A Sakana source is a Google redirect link** and is stored as received. The resolver for those
  links is on the Gemini class and Sakana's lane cannot reach it.
- **Citations are not here.** What a search leads the model to cite arrives on the answer text
  and belongs to `MessageCitation`; for Gemini and Meta the citations are the only record of
  which pages were used.

### Web fetch

[`WebFetchTool` and `WebFetchToolResult`](../../packages/db/prisma/schema/web-fetch.prisma)
are in the schema under `ToolKind.WEB_FETCH`. The required `WebFetchTool.action` is
`FETCH` or `FIND_IN_PAGE`. `ToolUse.name` keeps the provider's tool name.
The [web fetch overview](../web-fetch-tool/overview.md) records the six providers' return
types, the captures and the mapping to these tables.

## Citations (written 2026-12-26, in `message-citation.prisma`)

Built from what the providers send, not from the day-job draft. Two lanes produce citations
today, and nothing stores them: the Anthropic handler logs each one and drops it.

- **Anthropic**, as `citations_delta` on a text block, five types. Three cite a document sent
  with the request: `char_location`, `page_location`, `content_block_location`, each with
  `cited_text`, `document_index`, `document_title`, `file_id` and a start and end in characters,
  pages or blocks. `web_search_result_location` has `cited_text`, `title`, `url` and an opaque
  `encrypted_index`. `search_result_location` has `cited_text`, `title`, `source`,
  `search_result_index` and a block range.
- **xAI and OpenAI Responses**, as `url_citation` annotations on the output text. The full form
  has `url`, `title`, `start_index` and `end_index`. The short form has `url` alone. Old xAI
  captures cite a collection file as `collections://collection_…/files/file_…`; collections search
  is decoupled, so a live url is a web address.

```prisma
enum MessageCitationKind {
  URL_CITATION
  WEB_SEARCH_RESULT_LOCATION
  CHAR_LOCATION
  PAGE_LOCATION
  CONTENT_BLOCK_LOCATION
  SEARCH_RESULT_LOCATION
}

model MessageCitation {
  id                 String              @id @default(cuid(2))
  messageId          String
  messageBlockId     String              // the TEXT block the citation is in
  toolUseId          String?             // the OUTPUT row of the tool use it cites, when known
  ordinal            Int
  kind               MessageCitationKind
  offsetStart        Int?                // where in the answer
  offsetEndExclusive Int?
  citedText          String?             // what was cited
  title              String?
  url                String?
  attachmentId       String?
  sourceStart        Int?                // where in the source: characters, pages or blocks
  sourceEndExclusive Int?
  sourceIndex        Int?
  providerFileId     String?
  source             String?
  encryptedIndex     String?

  @@unique([messageId, ordinal])
}
```

- **`kind` is the provider's own citation type,** so the source range can be read: characters,
  pages or content blocks.
- **A citation is a child of the tool use it came from** (Andrew), through `toolUseId`. That is
  null for a document the user attached, where no tool ran, and for a bare url in a turn with more
  than one search, where the writer cannot say which.
- **It says where the answer used it:** the text block, and offsets into that block's stored
  `content`. xAI and OpenAI give offsets. Anthropic gives none: there the cited span is the text
  block the citation arrives on, and the writer works the offsets out.
- **`attachmentId` is the one link to our own rows.** A document citation's `document_index` is
  the document's place among those sent, which the handler that built the request can turn back
  into an attachment.
- **Left out, against the earlier draft:** links to a memory chunk, a user store doc or chunk,
  and a source message, and the `sourceKind` column that went with them. Nothing produces a
  citation of those today. Our own tools return JSON text, and no provider cites into it. Each
  is a nullable column if that changes. The `SourceKind` enum is deleted from
  `tool.prisma` (Andrew, 2026-12-26): the chess tools get tables of their own.

## The chess tables

In `chess.prisma`, named the way that file names things, and referring to nothing in
`tool.prisma`:

```prisma
enum ChessToolUseIO { INPUT OUTPUT }
enum ChessToolUseStatus { IN_PROGRESS COMPLETED FAILED }
enum ChessToolCaller { DIRECT PROGRAMMATIC }
enum ChessToolType { SUBMIT_ACTION INSPECT_POSITION EXPLORE_LINE HINT }

model ChessToolUse {
  id               String             @id @default(cuid(2))
  /// The TOOL_USE block it hangs from.
  turnBlockId      String
  /// Zero-based place among the uses of its block.
  ordinal          Int                @default(0)
  side             ChessToolUseIO
  /// The provider's id for the call, shared by its INPUT and OUTPUT rows.
  toolCallId       String?
  /// The name the model called, as it wrote it.
  name             String
  caller           ChessToolCaller    @default(DIRECT)
  callerToolCallId String?
  containerId      String?
  status           ChessToolUseStatus @default(IN_PROGRESS)
  payload          String
  errorCode        String?
  errorMessage     String?
  durationMs       Float              @default(0)
  createdAt        DateTime           @default(now())
  updatedAt        DateTime           @updatedAt

  turnBlock ChessTurnBlock @relation("ChessToolUseToChessTurnBlock", fields: [turnBlockId], references: [id], onDelete: Cascade)
  tool      ChessTool?

  @@unique([turnBlockId, ordinal])
  @@index([toolCallId, side])
  @@index([containerId])
}
```

The model above is the shape agreed on 2026-12-29, not yet migrated: in the database a use still
has a required `attemptId` and an optional `turnBlockId`. The whole reshape of the chess tables is
in [../chess/implementation.md](../chess/implementation.md) §1.

- **A chess use has one link, its turn block,** as a chat use has its message block. The call id
  is indexed with `side`, as on `ToolUse`, and is no longer unique within an attempt, since the
  attempt table goes.
- **The small enums are repeated with a `Chess` prefix,** as `ChessBlockType` already repeats
  `MessageBlockType`.
- **`ChessTool` hangs from the call's `INPUT` row** through a unique `toolUseId`, with `type` and then the input
  and output fields of the four chess tools, which settle when those tools are defined. A hint's
  row has the requested depth and the link to the exact `ChessPositionAnalysis` row shown. The
  depth the engine reached stays on the analysis row.
- **A program a model writes during its turn is a chess use too.** It is stored as `ChessToolUse`
  rows with its raw name and payloads and no `ChessTool` row. The hint it calls has rows of its
  own, whose `callerToolCallId` is the program's call id.
- **A person's hint is not a tool use** (Andrew, 2026-12-29): "the hint is just the hint, a tool
  is what a model uses to arrive at the hint. the dom is what a user uses to arrive at the hint".
  A person's toggle makes no block and no tool rows. It is recorded on the turn's hint columns,
  which a model's first request fills too, so the turn says a hint was shown the same way for
  both. This replaces the earlier line here that stored a person's hint as a use with no block.
  Two requests by a model can point at the same cached analysis, and each is still counted.

## The chess tools

Four values of `ChessToolType`, in two groups:

- **Always offered.** `SUBMIT_ACTION` plays a move or resigns and ends the turn.
  `INSPECT_POSITION` looks at an earlier position, since history is navigable for a model as it
  is for a person.
- **Offered only to a player given the capability, and measured.** `EXPLORE_LINE` tries a line of
  moves without playing it, through ChessDown. `HINT` returns the engine's best move for the
  current position. Both are help a player would not have over the board, which is the point:
  each is its own value so that reaching for it is its own row. Which models use them, how often,
  after how much reasoning, and whether they follow the advice are then reads of `ChessTool` by
  `type`, joined to the turn's player.

A hint is the engine's opinion at one depth, not the answer. Depth 12 and depth 20 can name
different moves, so a model still has to judge what it is given. The depth is recorded with every
hint, on the turn (`hintDepth`) and on the analysis row it came from.

**The depth is the player's to choose, user and model alike** (Andrew). A user sets it with a
control on the page; a model passes it as an optional input to the hint tool. With none given,
the player's `hintDepth` is used, and `hintMaxDepth` is the deepest the player may ask for.

The turn's hint columns record the first hint of a turn. A second request in the same turn is a
second use.

## Hints, read for three questions (drafted 2026-12-28, nothing applied)

Andrew's questions about hints: (a) do models reach for one, (b) when, and (c) do they play the
move they were given or keep to their own. This section says where each is read from, defines the
`ChessTool` row that the section above left open, and lists what is still missing. None of
`ChessToolUse`, `ChessTool` or `ChessPlayerCapabilities` is in `chess.prisma` yet.

### Where each answer comes from

| Question | Read |
| --- | --- |
| (a) Was a hint asked for | `ChessTool` rows of type `HINT`. One row is one request |
| (a) Out of how many chances | Turns taken by players whose `ChessPlayerCapabilities.hint` is true |
| (a) By whom | The turn's `ChessMatchPlayer`: provider, model, effort |
| (b) Standing at the time | The `EVALUATION` row for the turn's match and ply, its score turned to the mover's side |
| (b) How far into the turn | `ChessTool.elapsedMs` against the turn's `activeMs` |
| (b) After how much thinking | The `THINKING` blocks ordered before the hint's block in the turn |
| (b) Before or after a refused move | Whether a submit block with a `FAILED` result comes before the hint's block in the turn |
| (b) How far into the game | The turn's `ply` |
| (c) Was it played | `ChessTurn.uci` against the shown analysis's `bestMoveUci`, for hints about the turn's own position (`ChessTool.ply = ChessTurn.ply`) |
| (c) What not playing it cost | The `EVALUATION` at `ply + 1` against the one at `ply`, from the mover's side |

**The control for (c) is already stored.** Every position gets an `EVALUATION` row, so on a turn
with no hint `ChessTurn.uci` can be set against that row's `bestMoveUci` too. That is how often a
model finds the engine's move by itself. What a hint changed is the gap between that rate and the
rate on turns where a hint was shown. Without the control, a model that agrees with the engine
anyway would be counted as following its hints.

**A hint can be asked about any position the game has reached** (Andrew, 2026-12-29: "players
should be able to see what the best path hint was for a previous turn"). The best move and line of
every position are already stored on its `EVALUATION` row, whether or not anyone asked, so a hint
about an earlier position is a read and runs no search. Such a hint is a `ChessTool` row like any
other, with `ply` set to the position asked about, but it does not fill the turn's hint columns:
those record only a hint about the position the turn is being played from, asked before the move.
That keeps (a) to (c) about help with the move in hand, and leaves looking back countable by
itself (`ChessTool.ply < ChessTurn.ply`).

### The typed row

```prisma
model ChessTool {
  id             String        @id @default(cuid(2))
  toolUseId      String        @unique
  type           ChessToolType
  /// The turn the call was made in. Its player, colour and ply are read through it.
  turnId         String
  /// Active time from the start of the turn to this call.
  elapsedMs      Float?

  // SUBMIT_ACTION
  /// As submitted: a UCI move, or the word resign.
  move           String?

  // INSPECT_POSITION, HINT
  /// Which position was looked at or hinted: the one after so many moves.
  ply            Int?

  // EXPLORE_LINE
  /// The moves tried, in order, joined with `::`.
  lineUci        String?

  // HINT
  /// The depth asked for. Null when none was given and the player's hintDepth was used.
  requestedDepth Int?
  /// The exact analysis shown: the position's EVALUATION, or a HINT search at another depth.
  analysisId     String?

  createdAt      DateTime      @default(now())
  updatedAt      DateTime      @updatedAt

  toolUse  ChessToolUse           @relation("ChessToolToChessToolUse", fields: [toolUseId], references: [id], onDelete: Cascade)
  turn     ChessTurn              @relation("ChessToolToChessTurn", fields: [turnId], references: [id], onDelete: Cascade)
  analysis ChessPositionAnalysis? @relation("ChessToolHintAnalysis", fields: [analysisId], references: [id], onDelete: SetNull)

  @@index([turnId, type])
  @@index([type, createdAt])
  @@index([analysisId])
}
```

- **`turnId` is on the row although the use's attempt leads to it.** Every read in the table
  above starts from the turn, and this saves two joins each time.
- **`elapsedMs` is on every hint.** The turn's `hintElapsedMs` holds only the first of a turn.
- **Whether the hint was followed is not stored.** It is the turn's `uci` against the analysis's
  `bestMoveUci`, both of which are kept.
- **The best move and line shown are not copied here.** They are on the analysis row the hint
  points at, with the depth the engine reached.

### What a model is told, and what that does to the numbers

- **A hint returns the best move and the line. The score is not part of it, because every model
  already has the score on every turn** (Andrew, 2026-12-28: relative advantage is synced to the
  models on each move, as a person playing sees it). So asking for a hint can only mean "what
  should I play", and for (b) a model that reaches for one while behind knows that it is behind.
- **The tool's description says nothing about being recorded.** A model told that its use is
  counted may use it differently.
- **Unlimited or scarce.** With no limit, "when" shows habit. With a few per match, it shows when
  a model thinks it most needs one. A limit is one integer on `ChessPlayerCapabilities`. Not
  decided.

### Still missing from every plan

- **The wording in force.** How the hint tool is described moves all three numbers, so matches
  played under different wording cannot be pooled. One label column on `ChessMatch` naming the
  prompt and tool set would do it.
- **`ChessSeat` in the contract has no capability fields,** so a request cannot yet say that a
  seat gets hints.

## Player capabilities (decision 5, proposed)

Andrew: a player's capabilities are a first-class type with a table of their own, the way
`ConversationSettings` is a table of its own. So: one row per player, with a typed column for
each capability.

```prisma
model ChessPlayerCapabilities {
  id           String   @id @default(cuid(2))
  playerId     String   @unique
  /// The explore-line tool is offered to this player.
  exploreLine  Boolean  @default(false)
  /// The hint is offered: a tool for a model, a button for a user.
  hint         Boolean  @default(false)
  /// The depth a hint is searched to when the player names none. Set when hint is true.
  hintDepth    Int?
  /// The deepest this player may ask for. Set when hint is true.
  hintMaxDepth Int?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  player ChessMatchPlayer @relation("ChessPlayerCapabilitiesToChessMatchPlayer", fields: [playerId], references: [id], onDelete: Cascade)
}
```

- **Who has a row:** every `USER` and `MODEL` player, created with the player in one transaction.
  An `ENGINE` player has none; its engine config already describes it.
- **`hintsAllowed` on `ChessMatchPlayer` goes.** `hint` here replaces it.
- **A new capability is a new column,** an additive migration.

Not decided, each one a column if wanted:

- A limit on how many hints or explored lines a player gets in a match.
- ~~Whether a player is shown the engine's evaluation of the position.~~ Decided 2026-12-28: every
  model is told who is ahead on every turn. It is not a capability.
- Switches for the general tools a model seat has, such as code execution and web search.

## Changes to what exists

- `MessageBlockType` gains `TOOL_USE`.
- `ChessBlockType`: `FUNCTION_CALLED` and `FUNCTION_OUTPUT` are replaced by one value, `TOOL_USE`
  (agreed 2026-12-29, not migrated). Andrew: "we want to keep our worlds (domains) separate
  (conversation bound always vs conditionally associated (chess))", and "since we have Tools and
  we have ChessTools". A chat tool use is always bound to a conversation. A chess match may or may
  not be tied to one, so nothing chess stores ever hangs from chat's tables, and `ToolUse` gets no
  link to chess.

  ```prisma
  enum ChessBlockType {
    ENCRYPTED_THINKING
    THINKING
    TEXT
    TOOL_USE
  }
  ```

  A `TOOL_USE` block holds `ChessToolUse` rows and nothing else. For one of chess's four tools
  the call's `INPUT` row carries the typed `ChessTool` row. For a program the model runs, the rows
  carry the provider tool's raw name and payloads and no typed row. An entry that stood here
  earlier on 2026-12-29 gave the enum a second value, `CHESS_TOOL_USE`; that was a misreading and
  is withdrawn. The dev test matches were cleared that day, so the enum change meets no rows.
- `ChessTurnBlock` loses `name`, `callId` and `@@index([attemptId, callId])`. They live on
  `ChessToolUse` as `name` and `toolCallId`. The block also moves under its turn: see "Reshape
  agreed 2026-12-29" in [../chess/implementation.md](../chess/implementation.md) §1, which is
  where the whole reshape of the chess tables is written down.
- `ChessMatchPlayer` loses `hintsAllowed` and gains the back-relation to its capabilities.
- Back-relations in chat: on `MessageBlock` (its uses); on `UserStoreDocChunk`, `UserStoreDoc`,
  `ConversationMemoryChunk` and `Message` for result rows; and on `Message`, `Attachment`,
  `ConversationMemoryChunk`, `UserStoreDoc` and `UserStoreDocChunk` for citations.
- Back-relations in chess: on `ChessTurnBlock` (its uses) and on `ChessPositionAnalysis`. The one
  on `ChessTurnAttempt` goes with that table in the 2026-12-29 reshape.
- A singleton in `types.ts` for each new table, without `user`. The new optional fields go on the
  block and player singletons.

No chat lane writes tool rows in this piece, so the history formatters and the page see no new
block type until a lane is changed to write it.

## Rules Prisma cannot express (decision 3, settled)

A `CHECK` constraint is a rule on a table that Postgres tests on every insert and update. A write
that breaks it is refused with error `23514`, whoever makes it. Settled (Andrew): checks are added
by hand to a migration made with `--create-only`.

The tool tables need none. The citation table has one, at the end of the migration that creates
it. The second check of the earlier draft compared `sourceKind`, which is gone:

```sql
ALTER TABLE "MessageCitation" ADD CONSTRAINT "MessageCitation_span_check" CHECK (
  ("offsetStart" IS NULL) = ("offsetEndExclusive" IS NULL)
  AND ("offsetStart" IS NULL OR ("offsetStart" >= 0 AND "offsetStart" <= "offsetEndExclusive"))
);
```

How it sits with Prisma:

- **Prisma does not see a check afterwards.** It reports no drift, and `pnpm db:diff` never shows
  it. A `///` comment on the model is the only trace in the schema.
- **Dropping a column that a check names drops the check too,** without a word from Postgres. A
  later migration that drops one of these columns has to add the check back.
- **A check that compares an enum column to a value gets in the way of removing or renaming a
  value of that enum.** Comparing through text, as the second check does, avoids it. This is
  from how Postgres rebuilds a column's constraints, not from a run against this database.
- **Two rules span tables, which a check cannot.** A typed row hangs from an `INPUT` row, never
  an `OUTPUT` one. A call has only the typed row its `toolKind` names: each unique `toolUseId`
  allows one row within its table, and nothing stops a row in two of the eight. The writer keeps
  both. Two more stood here for chess (a use's block belongs to the use's attempt; only a user's
  use has no block). The 2026-12-29 reshape removes both: a chess use has no attempt and always
  has a block.

## Value checks on the chess tables (applied on dev)

**Applied on dev 2026-12-24:** 13 checks across the seven tables, in
`20261224204016_chess_checks`. Prod gets them when that migration is deployed.

They are Astra's, written for an earlier iteration of the chess schema as an upgrade script. Every
`ADD CONSTRAINT` was taken. The lock, the precision guard, the column type changes and the two
`DROP CONSTRAINT` lines were left out, because they upgrade a schema this one never was. Two rules
were tightened: her checks on the engine's move time and on the turn's three durations said only
`< 'Infinity'`, which lets negative numbers and negative infinity through, so both gained the
`>= 0` bound her other duration checks have. The names follow `AudioRef_type_arm_check`.

Her script assumes an earlier file, `chess-typed-constraints.sql`, was already installed, and
names `chess-complete-constraints.sql` for a fresh install. Neither is in the repo, so any rule
that lived only there is not applied.

Checked read-only on dev before it was applied: all 19 columns are `double precision`, every
expression parsed against its table, and the seven tables held no rows.

## Decisions

1. **Settled: strings, always.** JSON is stored as text and read with `JSON.parse<T>`. Prisma's `Json` type is never used.
2. **Settled: a search's results are rows of their own,** under the tool's typed row. The figures
   the search reported, such as `jaccardSimilarity`, are columns on the typed row.
3. **Settled: `CHECK` constraints by hand, in a migration made with `--create-only`.**
4. **Settled: a `ToolUse` row for the call and one for the result, each hanging from the
   `TOOL_USE` block it appeared in, several to a block, paired by the provider's tool id; one
   typed row per call, by `toolKind`. Chat and chess each have their own tables.**
5. **Proposed: `ChessPlayerCapabilities`,** one row per player.
6. **Settled: the hint is its own tool,** `HINT` in `ChessToolType`.
7. **Settled: the hint's depth is configurable by the player,** user and model alike.

## Open

1. **Where the typed row hangs.** Here it hangs from the call's `INPUT` row and is filled in when
   the result arrives. Andrew has not said so in as many words.
2. **What a `TOOL_USE` block holds in `content`.** The pick here is an empty string, as the
   generation blocks have, so the text has one home. The comment on `ChessTurnBlock.content`,
   which puts the tool's JSON there, would change.
3. **Table names.** Andrew's two, `LocalTooling` and `UserStoreTool`, end differently. The rest
   are named `…Tool` here.
4. **Decision 5.**

## The first test, when rows are written

Astra's. A program requests a hint, receives it, and then fails. The owner sees the program's
input, the hint's input and output, all surfaced reasoning, and the program's failure, in order.
On a retry, provider call ids are resolved within the new attempt, and a late output from the
original program never attaches to the retry. The OpenAI handler
(`apps/ws-server/src/openai/responses-chat.ts`) shows why this matters: a provider response can
complete before Slipstream starts running the function it asked for.

## Not in this piece

- The wire fields that carry tool rows to the page.
- Writing any of these rows.

## Order of work

One tool at a time (Andrew, 2026-12-24), so each write-up is small enough to check:

- First: `ToolUse` itself and the user store search, `UserStoreTool` with `UserStoreToolResult`.
  Both are written out in full above.
- Then, one per pass: `HmemTool`, `TermOriginTool`, `LocalTooling`, `WebSearchTool`,
  `WebFetchTool`, `XSearchTool`, `ImageGenTool`, `CodeExecutionTool`. Each is drafted in this
  file first and goes into the schema only once Andrew calls it ready (his rule, 2026-12-27).
- Chess last, in its own file: `ChessToolUse` and `ChessTool`.

Each pass ends with Andrew's yes on that tool before the next is written up. The steps below then
run once for whatever has been agreed.

1. Done on dev: the `chess_checks` migration.
2. You settle the open points.
3. I write `tool.prisma` and the edits to the existing schema files. The hook validates each edit, and `pnpm db:diff` shows the SQL.
4. You make that migration with `--create-only`, the citation span check goes at its end, then you
   apply, generate and build.
5. The singletons in `types.ts`.
6. `chess.ts` and `implementation.md` brought in line.
