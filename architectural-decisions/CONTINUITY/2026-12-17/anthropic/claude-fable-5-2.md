# Continuity note, 2026-12-17 (claude-fable-5-2)

Read first: this note, then `CONTINUITY/2026-12-14/anthropic/claude-fable-5-2.md` (mint design, HMEM
fix), then `architectural-decisions/client-minted-convoId/implementation.md`. Where they differ, this
note wins. Branch `attachment-blocks`. Andrew commits and deploys himself; I have committed nothing.

Last commits: `409326fb` "minting shift" (2026-12-15), `eecc81c5` "lyria-4" (2026-12-16). Everything
in "Shipped" below is inside those two. Everything in "Uncommitted" is in the working tree only.

## Working rules (all in force)

- Never pull, push or commit unless asked. Never run prisma CLI commands. Builds and dev servers only
  through named root scripts (`pnpm build:cli`, `pnpm build:types`, `pnpm run:ws-server`, `pnpm dev`),
  never `--filter` forms. Stop only processes I started.
- Prod: nothing without Andrew's word, each time, reads included; one approval does not carry to the
  next. DB method: `psql` with `DATABASE_URL` read at run time from `packages/credentials-service/.env`
  (strip the `pool` query param, set `PGSSLROOTCERT=system`), inside `BEGIN TRANSACTION READ ONLY`.
  Never print, store or repeat anything from that `.env`. Never read `~/.aws/credentials`.
- Dev DB reads are fine: `packages/db/.env`, same `psql` form. Dev writes on his say.
- Spending on his provider keys needs his say per run. Tiny "reply ok" probes during a test he asked
  for have been accepted; image, audio and video jobs I ask about first.
- **Run a fix past him first** (2026-12-15): when I find the cause of a bug in his code, stop at the
  diagnosis, show the smallest change, say what it does not cover, and wait. He may handle it
  elsewhere. Once he has described or approved the change, go ahead.
- **CLI: no guards.** He is its only user and "only offers a subset of models"; he had me remove
  image/audio job flags I had added. No defensive handling in `packages/cli` for things he does not do.
- CLAUDE.md type rules (no `any`, `satisfies` over `as`, no return annotations, `Array.of<T>()`, no
  barrels, no token caps on model calls). Type + oxlint are the gates; formatting is not.
- CLI code is class-only: new concerns join the service chain or are injected classes; no
  module-level functions outside tests. `packages/types/src/contract/*` is shared with prod web:
  change it only as far as needed and say so.
- "Server drives, React stays stupid." Generating an id on the client is fine; persistence stays on
  the server. Never send base64 to a provider.

## Shipped (committed and deployed by Andrew)

### Client-minted conversation ids, web + ws-server (`409326fb`)
As described in the 12-14 note. Verified before deploy with an image job as the first message
(GPT-6.3 Astra): URL final 2 ms after the click, frame carried the id with `isNewChat: true`, row +
`IMAGE_GEN` block + attachment all under that id. He later confirmed audio first sends on prod.

### Anthropic file mapping (`apps/ws-server/src/anthropic/workup.ts`, in `409326fb`)
- Bug: a pptx sent to Claude 10 s after upload, while Adobe's conversion was still `PENDING`. The lane
  uploaded the original to the Files API and stored `attachment -> file_id`. That mapping is keyed by
  attachment id only, so every later turn reused the pptx file (400 "Only PDF and plaintext").
- Fix: `ensureAnthropicAssetUploaded` reuses a stored file only when its filename ends in the served
  block's `ext` (from `attBlockConvoHistory`), in both the cache and the DB branch. A mismatch falls
  through to upload and the upsert re-points the row. He confirmed it works on prod.
- Also fixed there: `getMilliseconds()` -> `getTime()` in the orphan-file age test (line ~153).

### Web fixes in `eecc81c5`
- **Feed scroll hooks.** `apps/web/src/ui/chat/chat-feed/index.tsx`: exported `ChatFeed` returns
  `children` on home, otherwise renders `ChatFeedScroll`, which holds every hook and the scroll div.
  Reason: since the mint, a chat begun on `/` keeps the feed mounted, and `useScrollObserver` /
  `useLoadOlderHistory` (Motion `useScroll`) bind to the container once at mount, so the
  scroll-to-bottom arrow and older-page loading were dead there. Also removes the dev-only
  "Container ref is defined but not hydrated" error on `/`.
- **Blank chat after eviction.** `state/chat/store-registry.ts` `evictIfNeeded` now also does
  `this.bornHere.delete(id)`. Without it, a chat started in the tab and evicted (12-store LRU) was
  still marked "never fetch history" and reopened empty.
- **Lyria 4 lyrics.** New `lib/lyrics-markdown.ts` (`isMarkdownLyrics`, `lyricsForClipboard`) and
  `ui/chat/lightbox/lyrics-markdown.tsx`; `LyricsPanel` branches to it. A sheet with `#`/`##` headings
  and none of the `[[A0]]` / `[:]` markers renders through `processMarkdownToReact`; anything with
  markers still goes to `lib/lyrics.ts`, which is untouched on purpose (the other three Lyria models).

### Lyria 4 facts (probed 2026-12-16, his lane in `gemini/interactions.ts`)
- Interactions API rejects `thinking_level` ("not supported for this model") and
  `system_instruction` ("Developer instruction is not enabled"). `thinking_summaries: "auto"` alone is
  accepted and changes nothing: the stream has a `thought` step carrying only a ~3.7 MB signature, no
  `thought_summary`, `total_thought_tokens: 0`.
- Stream order: text delta (whole lyric sheet, markdown, with `is_full_song` / `mosic` / `bpm` lines),
  thought signature, one `audio/mpeg` delta. Probe script: `apps/ws-server/probe-lyria-stream.sh`
  (my edits left it sending `generation_config: { thinking_summaries: "auto" }` for every model).

## Uncommitted in the working tree (2026-12-17)

### CLI brought up to date (`packages/cli`)
- **Mints its own ids.** New `src/conversation-id.ts` (`CliConversationIdService extends
  CliLocalToolsService`; repl now extends it): `mintConversationId()` (cuid2), `isUnpersisted(id)`,
  `settleConversation(id)`. `repl.ts` sends `isNewChat: this.isUnpersisted(id)`; chunk, response, and
  error-with-a-real-`userMsgId` call `confirmConversation`, which settles and upserts `convoIndex`.
  A failed create (`userMsgId === "no-msg-id-yet"`) keeps the id and retries as new. A connection
  lost before any frame re-mints, because creating the same id twice fails for good.
- **Removed** (was only needed while the server minted): `freshConversationId()` and the literal
  `"new-chat"`, `rekeyLocalToolTurn`, and the "pre-rekey adoption" block in `local-tools.ts`.
  `isActiveTurnFrame` is now plain equality.
- **Files as links.** `MessageBlocksService.messageMedia(msg)` (IMAGE_GEN blocks first, then
  attachments by their ORIGINAL block, partials skipped, deduped by url). `render.ts` prints
  `▣ image · 1672×941 · https://…` in the stream (FINAL only), at the response, in `/expand` and in
  the attach tail. An image block's prompt no longer prints as answer text.
- **Roster** (`types.ts`): fable -> 5.2, gpt -> 6.2 Sol, grok -> 4.7, glm -> 5.4, minimax -> M4,
  deepseek -> v4-pro-0813, meta -> spark 1.3, added `opus-5.5`. `opus` stays 4.6 (his choice).
- **`list_directory` skips build and cache folders** (`workspace-read-tools.ts`,
  `opaqueDirectories`): `.git node_modules .turbo .next dist .cache .vercel .swc coverage target` are
  listed but not opened while recursing; asking for one by path still lists it. `generated` and
  `__out__` are not in the set (they hold tracked files). On this repo a depth-2 listing went from
  433 of 500 entries inside such folders to 0. Description updated in
  `packages/types/src/contract/local-tool-events.ts` (reaches models after `pnpm build:types` and a
  ws-server restart/deploy).
- Deps: `@paralleldrive/cuid2` added to the CLI (already in the workspace catalog); `pnpm-lock.yaml`
  changed (that entry plus a `minimatch` dedupe). Stale `lat`/`lng` test fixed. README rewritten;
  `architectural-decisions/sovereign-cli/local-tool-bridge.md` updated.
- Gates: typecheck 0, lint 0, tests 107 pass. Built with `pnpm build:cli`. Run:
  `node packages/cli/dist/bin/aic.js [--env prod]`. Not committed: two new files, so `git add -A`.
- Known and left alone at his word: `/model`'s picker lists the whole registry, so image, audio and
  video models are selectable and will not work from the CLI.
- Machine fact: `repo_search` needs a real `rg`; it was missing on the MacBook until he ran
  `brew install ripgrep` (16.0.0) on 2026-12-17. My own shell has an `rg` function that hides this.

### OpenAI programmatic tool calling (`apps/ws-server/src/openai`, `src/models/tool-defs.ts`)
His edits: `withAllowedCallers` on the three `…ToolOpenAI` helpers in `tool-defs.ts`, and
`toolingDefaults` in `workup.ts` adding `code_interpreter` + `{ type: "programmatic_tool_calling" }`.
My edits, approved:
- `responses-chat.ts` and `responses-img-gen.ts`: each round replays the whole output
  (`roundOutput = this.replayableOutput(s.response.output)`) and every `function_call_output` carries
  `caller: call.caller`. The image lane also filters out `image_generation_call` (base64).
- `workup.ts`: `replayableOutput` drops the five item kinds the SDK does not accept as input
  (`additional_tools`, `computer_call_output`, `video_metadata_call_output`, `video_read_call`,
  `video_read_call_output`); `lacksProgrammaticToolCalling(model)` holds his list plus `gpt-5.5` and
  `gpt-5.5-pro`; the helper wrappers take `programmatic = false` and `handleTooling` passes the check.

Facts established by test:
- Replaying only the function calls (the old line) hides the `program` item, and the model rewrites
  the same program every round with no error: 48 rounds in under 3 minutes on dev, ended only by a
  network blip. `MAX_TOOL_ROUNDS` is 10,000,000 and nothing in the loop notices a client leaving.
- With the fix: one round, correct answer, on GPT-6.2 Sol, 5.6 Sol and 6.3 Astra.
- OpenAI rejects the whole request (400) on GPT-5.5 and below when it carries the hosted tool **or**
  `"programmatic"` in any tool's `allowed_callers`. Every chat model from 5.6 up accepts both (all 28
  probed directly).
- Not tested: the image lane (needs the web toggle, costs an image; it uses `tool_choice:
  "required"` beside the new tools), the code interpreter, local tools from a program.
- `openai/summarizer.ts` attaches only the three function tools (no hosted tools) and replays only
  function calls; it is back to direct-only. Bounded at 10 tool rounds.

## Docket

1. **Local tools from a program, OpenAI.** One line in `localToolFunctionTools` (`workup.ts`):
   `allowed_callers: ["direct", "programmatic"]` when the model supports it; then test through the
   CLI. I offered; he has not answered.
2. **Anthropic PTC.** Docs: needs `code_execution_20260120` or later; the lane sends `20250825`.
   Change `vector-store.ts:259` to `code_execution_20260521`; `allowed_callers` at `:70 :116 :173
   :229` to `["direct", "code_execution_20260120"]`; widen the caller checks at
   `anthropic/index.ts:451` and `:629` (`caller && caller.type !== "direct"`) plus
   `BlockBuilder.caller` (`types.ts:91`, `index.ts:139`); local tools at `vector-store.ts:320` are
   `["direct"]`. The comment there and the bridge doc call direct-only a security boundary; Anthropic's
   docs say `allowed_callers` is not one. Pending results time out about 4 minutes after the call.
3. **Summarizer PTC**: asked whether he wants it; no answer yet.
4. **Describe tool outputs** for both providers (JSON string shape; OpenAI also has `output_schema`).
5. **OpenAI loop**: exit is still "no function calls"; the guide says continue when there is no final
   message. Not observed, not changed. No wall-clock or disconnect stop on the chat loop.
6. **Compat race (not fixed).** `asset_ready` goes out with `compatStatus: "PENDING"` before any
   conversion; the web send gate (`chat-input/index.tsx` `attachmentsReadyForSend`) ignores it and
   nothing on the web handles `asset_compat_ready` / `asset_compat_error`. A failed conversion still
   sends the original to Claude. Audio that is not wav/mp3 and video that is not mp4 are marked
   `PENDING` with no job behind them (`resolver/asset-compat.ts:78`, `asset-complete.ts:585`). He is
   building `pptx2pdf` (Rust + node bindings, like docx2pdf) to take pptx off Adobe.
7. **Composer "Maximum update depth" notice**: pinpointed to
   `setShowExpandButton(ta.scrollHeight >= 90)` in the auto-resize effect
   (`chat-input/index.tsx:364-372`), surfaces at `:645`. He wants a planned incision first. Candidate:
   set only when the boolean flips. Driving the dev app by browser tool, keep typed strings under 50
   characters (a burst drops a keystroke).
8. Web leftovers from the mint: dead rekey code (`rekeyBegin`, `recoupleIfInFlight`,
   `setRekeyHandler`, `urlTransitionInFlight`), attachment-registry row for uploads made during the
   first reply, ownership filter on appends, 404 + ownership in the history API, quota guard that
   does not stop the request (`resolver/chat.ts:81`).
9. Lyria 4 sheet still shows its `is_full_song` / `mosic` / `bpm` lines; Lyria 3 Clip sheet untested.

## Environment notes

- Dev ws-server is running on :4000, started by me (`pnpm run:ws-server`, log at
  `/private/tmp/claude-501/s/963739539925/scratchpad/ws-dev.log`). Web is not running.
- Dev DB holds roughly 25 short test conversations from 12-15 to 12-17.
- `pnpm dev` can build `@slipstream/img-gen` before `@slipstream/types`, leaving `any` in its d.ts and
  5 false type errors in web (`image-gen-context.tsx`, `asset-view.ts`); `pnpm build:img-gen` clears
  them. It also rewrites `apps/about/next-env.d.ts` and creates `apps/about/AGENTS.md`.
- Testing the CLI without spend: a throwaway `ws` server speaking the frames, driven by spawning
  `dist/bin/aic.js` and writing a line at each `❯ ` prompt. With spend: the same driver against dev,
  plus a watchdog that kills the server if one turn passes N tool rounds.
- `.vscode/settings.json` and anything else of his in the tree is his; leave it.
