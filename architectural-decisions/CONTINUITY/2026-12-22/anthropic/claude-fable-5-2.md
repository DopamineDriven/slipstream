# Continuity note, 2026-12-22 (claude-fable-5-2)

Read first: this note, then `CONTINUITY/2026-12-21/anthropic/claude-fable-5-2.md`. Where they differ,
this note wins. Branch `attachment-blocks`. Andrew commits, builds, migrates and deploys himself.
Run `git status` and `git log --oneline -5` first: I do not know exactly what is committed since
`d2169f89` ("omni videogen live").

## Where we are, in one paragraph

The order Andrew set: **message blocks first, then chess.** Within blocks: patch the image paths,
deploy, backfill prod, then the audio and video block work. I was mid-way through the image paths
when context ran out. **One question is open and waiting on him** (section 2).

## 1. Working rules that mattered this stretch

- Plan with snippets before code; wait for his go. "Do we need X?" is a question, not an instruction.
- Never run prisma. `pnpm build:db` runs `prisma generate`, so **he** builds db. Do not rebuild
  packages unprompted; builds are root scripts (`pnpm build:types`, `pnpm build:video-gen`, ...).
- Apps resolve `@slipstream/db`, `@slipstream/types`, `@slipstream/video-gen`, `@slipstream/img-gen`
  through their **`dist`**. A source edit in a package is invisible to ws-server/web until he rebuilds.
- pnpm is `12.30.1` and **installs before running a script** when manifests are ahead of the
  lockfile. A plain `pnpm typecheck` rewrote `pnpm-lock.yaml` once. Check the lockfile after scripts.
- Dev DB: read-only queries are fine (`apps/ws-server/.env`, has the `IS_PROD` local marker). Writes
  outside the app only on his word. Prod: nothing without his word, each time.
- Paid provider calls need his say per run. He runs the dev servers; if he asks me to, start with
  `pnpm run:ws-server` from the root and stop it after.
- Contract files: no prose, uniform ack shapes (`ok`, `reason?`), one frame does one thing, wire
  sub-fields optional. Undefined on the wire, null only at Prisma boundaries.
- Do not re-raise: the omni "saved thinking is shorter than the wait" point (generation time is on
  the job row; he is happy), the Vercel lane's 404 (v0 is deactivated, lane must stay), legacy
  `gemini/chat.ts` (inactive, kept for token counting), provider/model mismatch (impossible).

## 2. Message blocks: state and the open question

**Decided:** keep `IMAGE_GEN` as the block type; a separate column says how it came about.
`MessageBlock.genMode: MessageBlockGenMode? (JOB | INLINE)`. `VIDEO_GEN` and `AUDIO_GEN` were added
to `MessageBlockType`. The wait before an output is reasoning, so a generation block is never the
open block; it is pushed closed.

**Migrations (his):** `20261222074204_fixing_message_block_types` (added the enum, the column, and
`AUDIO_GEM` by typo) and `20261222074557_fixing_message_block_types` (the fix). Schema now says
`AUDIO_GEN`. I last saw the dev enum still reading `AUDIO_GEM` before the second one ran; verify.

**Built by me, typechecked after he rebuilt db and types:**

| File | Change |
| --- | --- |
| `packages/types/src/contract/message-blocks.ts` | `genMode?: $Enums.MessageBlockGenMode` on `ChatChunkAndResMsgBlock` (required on `IMAGE_GEN` through the existing `-?` mapping) |
| `apps/ws-server/src/prisma/chat-response.ts` | `genMode` copied onto the row; after the save, a `JOB` image's attachment gets `messageBlockId` (by url), as inline ones already did |
| `apps/ws-server/src/xai/responses-api-linear.ts` | image block `genMode: "INLINE"` |
| `apps/ws-server/src/openai/responses-img-gen.ts` | image block `genMode: "JOB"` |
| `apps/ws-server/src/xai/responses-types.ts` | open-block type excludes `IMAGE_GEN`, `VIDEO_GEN`, `AUDIO_GEN` |
| `apps/web/src/lib/ui-message-helpers.ts` | streaming block row carries `genMode` |
| `packages/cli/src/render.ts` | `genMode: block.genMode ?? undefined` where a saved row is passed as a wire block |

Checks: types, web, cli typecheck clean; ws-server clean except five unrelated errors (three test
scripts import the removed `@d0paminedriven/metadata`). Web tests 51/51, cli 107/107. **No real
image turn has run since**, so the save path has not written `genMode` or a job link yet.

**Backfill:** `packages/db/src/test/message-block-gen-backfill.ts`, modelled on
`attachment-backfill.ts`. `--env dev|prod --target inspect|exe`. Classifies each `IMAGE_GEN` block by
its attachment's output table (url is the join), sets `genMode`, links the attachment. Dev is
already applied (he ran `exe`): `{ 'IMAGE_GEN:JOB': 4, 'IMAGE_GEN:INLINE': 1 }`, nothing pending.

**OPEN QUESTION (my last message, unanswered):** he asked whether Gemini and Meta need fixing too.
They do, and more: only OpenAI's facilitated flow writes a block for a job image. On dev, final job
images with a block: OpenAI 4 of 51, Gemini 0 of 24, Grok 0 of 9, Meta 0 of 6. I recommended doing
it **once in the shared save** (`handleAiChatResponse`): one `IMAGE_GEN` / `JOB` block per final
image in `imgGenFields.images` that has no block yet (match by url), content the revised prompt,
`durationMs: 0`, ordinal after the lane's last block, attachment linked; partials get none. The
alternative is a block written in each of four lanes (`gemini/interactions-sse.ts`,
`meta/responses-image.ts`, `xai/img-gen.ts`, `openai/gpt-image.ts`). **Wait for his choice.**
Either way the backfill needs a second target that creates the missing blocks (86 on dev).

**Then:** he deploys (both migrations must be on prod first), runs the backfill on prod himself
(`inspect`, then `exe`), then the `VIDEO_GEN` / `AUDIO_GEN` block work: a block per job output,
attachments linked (clip and poster on one block), web and history formatters taught the new types
(the bubble currently prints an unknown block's `content` as text).

## 3. Chess (after blocks)

Docs in `architectural-decisions/chess/`: `overview.md` (Astra), `overview-review.md` (mine),
`overview-review-response.md` (Astra), `overview-review-response-reply.md` (mine),
`implementation.md` (mine: POC types; the contract section compiled in a throwaway probe).

Andrew's goal: two models play, **chosen in the UI**, he watches. No chatting during a match.
POC shape: a page of its own; six events (`chess_match_start`, `_start_ack`, `_cancel`, `_state`,
`chess_turn_chunk`, `chess_turn_settled`); in-memory match service at the composition root; seats
for OpenAI and Anthropic modelled on the summarizer arms; one tool `chess_submit_action({ move })`
where `move` is a UCI move or `"resign"`. No usage limits of any kind; all surfaced reasoning shown
to the owner. He added `@d0paminedriven/chessdown` (and `-wasm`) to ws-server.

Open before building: the five points at the end of `implementation.md` (the six events, effort on
the seat, one new resolver member, CLI no-op handlers, key resolution).

## 4. Done earlier this stretch (for reference)

- **Video player and lightbox:** built, he tested, committed and deployed. `InlineVideoGen`,
  `VideoAsset` in `lib/asset-view.ts`, video arms in the lightbox, page and spec sheet, the url
  parser's video arm (`sId` + `sOrdinal`), the echo removed from the omni lane.
- **`term_origin` tool:** `packages/db/prisma/sql/findTermOrigin.sql` (userId, phrase,
  caseSensitive, limit, wholeWord; returns `messageOrdinal` too), wrapper `findTermOriginTool` in
  `prisma/dto.ts`, definitions in `models/tool-defs.ts`, shared entry point
  `findTermOriginFromToolInput` in `memory/vector-store.ts`, wired into all 14 lanes and the tool
  catalog. Live on dev: 13 lanes answered correctly through the CLI harness. He deployed it.
- **Meta in `packages/video-gen`:** Meta branches in every handler, three input mime validators,
  `ModelToDuration` Meta branch in numbers, tests 144/144. Needs `pnpm build:video-gen` to reach the
  server. Left for the Meta lane: edit duration, the shared 20-image budget, input-video rules
  (24 fps, 4 s minimum, 30 s total, exact size, no rotation; rotation is on the `Video` row).
  The request contract still caps refs at 14 images / 3 videos / 3 audios, below Meta's 20 / 5 / 5.

## 5. Useful methods

- **Live lane checks without a browser:** drive `packages/cli/dist/bin/aic.js --env dev
  --no-workspace --no-markdown` over a fifo (`/model <id>`, then one prompt line, wait for the third
  `❯`). An unknown model id silently falls back to the default model; check the `→ … (this session)`
  line. Details in memory `reference_cli_live_test_harness.md`.
- **Dev DB reads:** `node -e` in `apps/ws-server` with `dotenv` + `pg`, inside
  `BEGIN TRANSACTION READ ONLY`. node-pg reads `timestamp` columns as local time; Prisma as UTC.
- **Running a db script without triggering pnpm:** `node --import tsx src/test/<file>.ts ...` from
  `packages/db`.

## 6. Loose ends I noticed and did not touch

- `packages/db/src/test/backfill-original-metadata.ts` no longer typechecks (stale imports).
- Three ws-server test scripts import the removed `@d0paminedriven/metadata`.
- `packages/video-gen` `canParseKeyframe` is unused.
- `DownloadButton` names any non-image user file `.pdf` through the user-side url parser.

## 7. Addendum, same day, after the note above

The open question in section 1 is answered: Andrew chose the shared save. He added three rules:
partials are tied to the same block as their final and the block's url is the final's; a block the
save creates sits one ordinal past the message's last block; for video the block's url is the
clip's, not the poster's, with a possible `posterCdnUrl String?` column on `MessageBlock` (his to
add).

Built, typechecked, not run on a real turn, not committed:

- `apps/ws-server/src/prisma/chat-response.ts`: one `IMAGE_GEN` / `JOB` block per final in
  `imgGenFields.images` that the lane did not bring; final and partials tied to it inside the
  transaction, next to the job update. The loop I had added after the transaction is gone.
- `packages/db/src/test/message-block-gen-backfill.ts`: creates the missing blocks, ties finals,
  ties partials, one transaction. New `--target rehearse` runs every write and rolls back.
  Dev rehearsal: 86 blocks, 86 finals tied, 146 partials tied, nothing left over. Dev itself is
  unchanged until he runs `exe`.

Two rules in that code are mine, for him to overrule: the caption is empty when a TEXT block of the
message already holds the revised prompt, and an image with no dimensions gets no block.

Decided and built: Gemini's interactions formatter is the one lane that hands another model's
generated image over as pixels (fresh context only), and tying the image to a block would have
turned that into a link. Andrew chose to keep the pixels. `formatInteractionsHistory` in
`gemini/interactions.ts` now sends a block-tied generated image as pixels in fresh context and
drops that block's link, keeping its caption; a failed upload falls back to the link. Grok's inline
images get the same treatment. `gemini/chat.ts` is untouched on his word ("it only matters in
interactions"). Typechecked, not run against Gemini.

Next, in his order: he deploys, rehearses and runs the backfill on prod, then audio and video
blocks.

## 8. Addendum, evening: prod image backfill done, audio and video blocks built

- Dev and prod image backfills ran (`exe`): dev 86 blocks / 146 partials, prod 98 blocks / 79
  partials. Andrew ran prod himself.
- Audio and video blocks, built and typechecked, not run on a real turn, not committed:
  - The lanes push the block themselves, bare: `gemini/interactions-video.ts` (`VIDEO_GEN`) and the
    lyria branch of `gemini/interactions-sse.ts` (`AUDIO_GEN`), both `genMode: JOB`, empty content.
  - `prisma/chat-response.ts` copies the clip's or track's url (and the clip's size) onto the row
    and ties track, clip and poster inside the transaction.
  - History rule, his: on the AI side, a block that owns an attachment mentions it and the
    attachment loop skips it. The skip line is as he first wrote it (I narrowed it, then restored
    it). Each formatter's assistant-side block loop has a new arm for `VIDEO_GEN` / `AUDIO_GEN`
    (13 files plus `gemini/interactions.ts`, whose fresh-context exception now covers any generated
    media).
  - The backfill script has audio and video passes. Dev rehearsal: 5 audio and 3 video blocks, 8
    tracks and clips tied, 3 posters tied, nothing left over. Dev `exe` not run.
- Not done: `posterCdnUrl String?` on `MessageBlock` (his migration, undecided). The include is
  unchanged by his decision: `messageBlocks` does not include its attachments.

## 9. Addendum, 2026-12-23 early: audio and video blocks backfilled

- `posterCdnUrl String?` is on `MessageBlock` (his migration `20261223005843_added_poster_cdn_url`,
  applied to dev and prod by him). The save fills it for `VIDEO_GEN` blocks; the backfill's video
  pass fills it for existing clips; the web's `toMessageBlocks` sets it to null for wire-built rows.
- Dev `exe` ran (his word): 5 audio and 3 video blocks, 8 tracks and clips tied, 3 posters tied.
  Verified by separate read-only queries.
- Prod: he ran the backfill himself and reported "all done". I ran nothing against prod and did not
  see the output.
- Still not exercised when written: a real image, lyria or omni turn through the new save path.
- Next in his order: chess. `architectural-decisions/chess/implementation.md` has open points that
  need his word first.
