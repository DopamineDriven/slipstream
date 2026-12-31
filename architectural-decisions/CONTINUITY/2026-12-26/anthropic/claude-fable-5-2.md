# Continuity: 2026-12-26 (claude-fable-5-2)

Earlier notes: `../../2026-12-22/anthropic/claude-fable-5-2.md` and `../../2026-12-24/anthropic/claude-fable-5-2.md` (Addenda 1 to 4). This file covers 2026-12-26. Branch `attachment-blocks`. Andrew commits, pushes, migrates, generates and deploys himself.

## 1. Production incident (closed)

- **Symptom:** a 1,179-message conversation (`p06wig6ub11mj64j3gcub355`) hit Claude's input limit. Its memory watermark was stuck at ordinal 737; no section had been created on prod since 2026-12-20.
- **Cause:** the image ran `pip install voyageai==0.3.7` with `tokenizers` unpinned. A rebuild pulled `tokenizers` 1.0, which has no `Tokenizer.no_truncation()` or `encode_batch()`. The Python script's `except` returned a dict, Node's `JSON.parse` threw a masking `SyntaxError`, every indexing pass failed before inserting a section. It ran six days on warn-level logs only.
- **Not explained:** the first 14 failures (12-20 11:28 to 12-21 08:39, old task) were bridge timeouts: Python stopped answering `import builtins`.
- **Outcome:** Python is gone (section 2). Andrew deployed server and client; he confirmed in DBeaver that the conversation is fully backfilled with 0 errors.
- **How catch-up works:** `resolver/chat.ts:429` schedules `onTurnPersisted` after a completed turn; one pass covers everything from the watermark; summaries run only for `QUEUED` or `ERROR` under the retry cap; `refreshConversationSummaries` has no callers.

## 2. Python removed; voyagedown

### `~/dev/rust/assetdown` (his napi workspace)
- **`crates/voyagedown`** (core): `VoyageTokenizer::from_bytes`, `count`, `count_each`; `ImageLimits::new(min, max, per_token)` and `.usage(width, height)`; `VoyageError { UnsupportedFormat, Encode, InvalidLimits }`. Dependency: `tokenizers = "=1.0.1"`, `default-features = false`, features `bpe`, `convert`, `normalizers` (Astra's probe: `architectural-decisions/replace-snek/probe.md`).
- **`crates/voyagedown-node`** (`@d0paminedriven/voyagedown`, now 0.2.0, published): class `VoyageDown` (`constructor(buffer)`, `static openAsync`, `countTokens`, `countTokensAsync` returning `{ counts, total }`) and `imageUsage(width, height, { pixelsMin, pixelsMax, pixelsPerToken })`. Template was `videodown-node` (no browser sub-package); async via `AsyncTask` like `rtfdown-node`.
- Tests: 11 core, 13 Node native, 7 WASI; parity with the Python client on 19 texts (2,319 tokens) and 8 image sizes. The real `tokenizer.json` is an untracked fixture at `__test__/fixtures/private/`; that suite skips visibly without it.
- Also changed there: Clippy 1.101 fixes (`.then(||…)` to `.then_some(…)`) in `mimedown/src/image/svg.rs:63`, `mimedown/src/image.rs:183`, `docx2pdf/src/check/source.rs:26`; `MACOSX_DEPLOYMENT_TARGET` raised from 13.5 to `"15.0"` in all 14 workflows; workflow, `ci/`, root scripts, `version.sh`, README rows added for voyagedown.
- CI installs `stable` (1.101); his machine has 1.100. GitHub macOS arm64 runners are scarce; a self-hosted runner was suggested, not set up.

### `packages/voyage` (`@slipstream/voyage`, new, Andrew's)
- `src/voyage/index.ts`: `VoyageEmbeddingService extends Fs`, `constructor(apiKey)`. `countTokens(texts, model: Voyage.Tokenize.Model)` returns `{ counts, total, model }`; `countUsage(inputs: ({t}|{w,h})[][])`; `countUsageFromPaths(inputs: ({t}|{f})[][])` reads each image's size with `@d0paminedriven/mimedown` `specsAsync`. Usage result: `{ text_tokens, image_pixels, video_pixels: 0, total_tokens, model }`.
- Tokenizer files: `src/tokenizers/tokenizer.json` (7 MB, shared by `voyage-context-3`, `voyage-context-4`, `voyage-multimodal-3.5`) and `client_config.json`, pulled by `src/services/gen.ts`, copied to `dist/tokenizers` by `postbuild`. Paths use `this.absPath([import.meta.dirname, "../tokenizers/…"])`; verified from `packages/voyage`, `apps/ws-server` and the repo root.
- Removed: pythonia bridge, `hfToken`, `exitPython`, Python script builders, `Py*` types. NUL characters are no longer stripped before counting.
- `ws-server`: constructor call and three test files updated; Andrew removed `pythonia`, `tiktoken` and two scratch scripts. `Dockerfile`: no Python in the shipped image; `python3` only in the builder stage for node-gyp.
- Possibly left: `HF_TOKEN` in `turbo.json` and `packages/credentials-service/src/types/index.ts` (unused).

## 3. Tool tables (schema in `packages/db/prisma/schema/`)

- Model: `MessageBlock (TOOL_USE) -> ToolUse[]`; `ToolUse` rows per side (`INPUT`, `OUTPUT`) paired by `toolCallId`; one typed table per kind hanging from the `INPUT` row; result rows `@@unique([parentId, ordinal])`.
- **Rule (Andrew, today):** everything a tool returns has designated columns on the tool's own tables, always; no catch-all raw column. `UserStoreTool` is his model of done. Check each tool's real return shape in code before calling a table finished.
- Applied (dev and prod): `20261226171334_tools`, `20261226224347_message_citations` (the `MessageCitation_span_check`). Check constraints need nothing in the Prisma schema; hand-made indexes need `@@index(..., map:)`.
- Today's schema changes: `ToolKind.HMEM` split into `HMEM_SEARCH`, `HMEM_GET_CHUNK`; `SourceKind` deleted; `HmemGetChunkTool` got columns for the returned section and neighbour refs; `HmemSearchToolResult` got `conversationId`, `messageIdStart`, `messageIdEnd`; `LocalTooling.content`.
- **Superseded 2026-12-27:** web search and web fetch became two tools, and Andrew's rule is now draft in `architectural-decisions/tool-tables/plan.md` first, schema only when he calls a tool ready; see that plan's "Web: search and fetch" section for the current state. What follows is how it stood on 2026-12-26. **Pending migration (plain `migrate dev`):** `web-tool.prisma` (`WebTool`, `WebToolResult`, enums `WebToolType { SEARCH FETCH FIND_IN_PAGE }`, `WebToolResultKind`), `web` relation on `ToolUse`, `ToolStatus.INCOMPLETE`. `encryptedContent` is a store-only column; a fetched file's bytes (PDF, image) are never stored, only `url` and media type, with its text extracted into `content` by the matching parser (`pdfdown`, `docxdown`, …) where the provider returns the file (Anthropic PDFs arrive as base64); fetched page text is stored.
- Not written: X search, image generation, code execution tables; chess `ChessToolUse` / `ChessTool`; singletons in `packages/types/src/types.ts`; writers.
- Plan: `architectural-decisions/tool-tables/plan.md`; sidebar copy at `~/.claude/plans/a2c8fdf5-651a-432b-9dec-94492469b026-drafts/plan-for-review.md`, regenerated with `sed '3,9d'`.

## 4. Anthropic lane

- Now on `code_execution_20260521` for the tool type and `allowed_callers`; caller checks in `anthropic/index.ts` and `types.ts` compare `"code_execution_20260120"` (the API always tags that). Web tools set back to `web_search_20250305` and `web_fetch_20250910`: the newer ones default to being called from code, 400 on Haiku 4.5, and `buildAssistantContentBlocks` does not replay their nested blocks.
- Live probes: both forms work on `claude-sonnet-5-6` and `claude-opus-4-6`. Code execution adds roughly 2,650 to 4,100 input tokens per request; the newer versions are about 230 lighter.
- Title generation uses Sonnet 5.6 (`AnthropicWorkup.generateTitle`); deployed, never exercised by me.
- Rule: reasoning is never sent back across turns, only between tool rounds, because replay makes a model dig in on a misreading.

## 5. Open, in order

1. Web tables migration, generate, rebuild.
2. Remaining tool tables, one at a time, each audited against real payloads.
3. Search response format (`architectural-decisions/search-response/plan.md`), awaiting his go.
4. Alarm on `memory indexing pass failed` (CloudWatch metric filter, alarm, SNS); offered twice, unanswered.
5. pdfdown `structuredTextAsync()` puts a newline between words (about 45% more tokens); lowest priority.

## 6. Working rules

- Prisma: only `pnpm db:validate` and `pnpm db:diff`. Builds via root scripts (`pnpm build:voyage`). `pnpm typecheck` from the package root.
- Prod database and AWS: ask before each use; never print secrets. Dev reads via `scratchpad/devq.sh`.
- Run fixes past him first; name deletions of his lines; never push; commit only when asked.
- Prod logs printing the user context are intentional.
- Memory notes updated today: schema rule, reasoning replay rule, prod logs; the `PYTHON_BIN` note was deleted.
