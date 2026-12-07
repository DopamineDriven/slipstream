# Continuity — 2026-12-07 — Claude Fable 5.2

Read first, in this order: this note; `CONTINUITY/2026-12-05/anthropic/claude-fable-5-2.md` (same work, earlier detail, extended through 2026-12-06); `architectural-decisions/resume/2026-11-28.md`; the memory index. Where they differ, this note wins.

Branch `attachment-blocks`, remote `origin` = `git@github.com:DopamineDriven/slipstream.git` (Andrew pushes; never pull or push for him). Typecheck: `../../node_modules/.bin/tsc --noEmit -p tsconfig.json` from the package, filter by file. No prisma CLI. Prod: nothing without his word, each time.

## Where things stand

- **The hard cutover is in progress on dev.** Andrew migrated dev with `20261206094312_attachment_block_prune`: `Attachment` keeps only identity and lifecycle (`ordinal`, `conversationId`, `draftId`, `batchId`, `generationGroupId`, `seriesId`, `userId`, `messageId`, `origin`, `status`, `uploadMethod`, `assetType`, `compatStatus`, `allBlocksDeletedAt`, lineage ids); the eight legacy metadata tables are gone; `@@unique([batchId, ordinal])` and `@@unique([seriesId, ordinal])` exist. `ordinal` still has `@default(0)` (he said he would drop it; not done when checked).
- **Prod has NOT had the prune.** It has every migration up to `20261206081510` (block `width` / `height`). Hold prod deploys until the cutover code is ready; run `plan` on prod right before that deploy, because the prune destroys the columns the backfill reads.
- **ws-server type errors:** 632 at the start of the refactor, 365 when last run. He works section by section and the compiler leads; caller errors are expected.
- **Data, both databases:** every attachment has an ORIGINAL block and a metadata row; every cross-check 0. Prod: 3,198 attachments, 3,791 blocks, 3,023 Image / 560 Document / 208 Audio. Dev: 732 attachments, 766 blocks.

## Prod and dev operations I ran (all on his word)

Block `width` / `height` backfill (display size; swapped when EXIF orientation is 5 to 8): dev 585, prod 3,021. Ordinal renumbering for the unique keys: dev 21, prod 10. Two gap attachments backfilled on prod one at a time (`zobjq43w5kic4kqxeoqseasj`, `jui30cwtyynkmsuqnxhjmjdf`): I add the attachment to the local tree with a scratch script that mirrors his `coalesce` + `read` for one id, then `attachment-block-backfill.ts --env prod --target exe --ids <id>`. Null `compatStatus` set to `ALIASED` where there is an ORIGINAL block and no COMPAT block: dev 50, prod 124. Two unfinished-upload rows deleted on prod; their S3 objects still exist (`ws-server-assets-prod`, `upload/nrr6h4r4480f6kviycyo1zhf/1795058511710-writeup.pdf` and `…/1795058580475-writeup.pdf`), his call. Added `packages/db/src/test/__out__/` to `.dockerignore` (the 2026-12-05 image had the 7.4 GB asset trees baked in; he cleaned ECR). Anything uploaded on prod after the last gap run is a new gap.

## Code I wrote or changed in the refactor

- `packages/db/src/test/attachment-block-backfill.ts`: display-dims step, ordinal rule that renumbers a batch whose derived ordinals repeat, repeat counts in `plan` and cross-check. It cannot run on a pruned database.
- `apps/ws-server/src/models/index.ts`: `attBlockGeminiHistory` beside his `attBlockHandler` (returns `readonly [original] | readonly [original, compat]`) and `attBlockConvoHistory` (`{ cdnUrl, assetType, name, mime, ext, size }` of the served block; `name` = the user's filename with the SERVED extension).
- History formatters on the helpers: `sakana/workup.ts` and `meta/workup.ts` (rewritten Zai-shaped: `lastIndex`, one reverse walk into a `bound` map for one pdf / three images, emit loop), `openai/workup.ts`, `openai/base.ts`, `handleEdits` in `openai/gpt-image.ts`, `gemini/interactions.ts`, `gemini/workup.ts`, `gemini/ensure.ts`.
- `prisma/tts.ts` `createTTSAttachment`: one read of the source message (its ordinal, conversation title, highest attachment ordinal) then ONE nested create (attachment → `attBlocks.create` → `audio.create`), no transaction. Ordinal = highest on the message + 1 (a count is wrong where ordinals have gaps: 45 prod AI messages). `album` = conversation title, `title` = message ordinal as text, `artist` = provider and model of the source message, `format` = codec. `tts/index.ts` calls it once. Typechecked, never run.
- Waveform peaks: three decimals on 0..100 everywhere (`extract/index.ts` `waveformPeaksColumn` was rounding to whole numbers; `asset-complete.ts` two sites).

## What the compiler does not catch (verified by probes)

On this Prisma client a dropped field inside `select` / `include` compiles when the object also has a valid key, and an unknown key inside `data` passed to `create` / `update` is never flagged. `satisfies <Model>UncheckedCreateInput` (nested creates included) and `as const satisfies <Model>Include` restore the check. Known unflagged stale blocks on `Attachment`: `convo-hydration.ts:76`, `chat-response.ts:329` and `:617`, `convo-memory-service.ts:441` and `:564`, `attachment.ts` (several), `provider-store.ts:575`, `user-store.ts:473`, `attachment-provider.ts:318` (`key: true`), plus web `orm/user-message-service.ts` and `app/actions/message-actions.ts`. Memory: `project_prisma_stale_select_blind_spot`.

## Upload flow: where the design discussion stopped

- INIT (`resolver/asset-attach-or-paste.ts`, his, 0 errors): creates only the base attachment through the new small `createAttachment(data: CreateAssetDraftProps)` with `status: "REQUESTED"`, `compatStatus: "PENDING"`, ordinal from the `draftId`. It also fills `assetDraftCacheByDraftId` (`AssetDraft`: attachmentId, filename, mime, bucket, key, expiresAt, batchId).
- Facts established: `asset_upload_complete` always carries `conversationId`, `userId`, `bucket`, `key`, `attachmentId`, `versionId` (`draftId` / `batchId` are optional on it); bucket follows from environment + origin (`BUCKET_MAP`, `selectBucket` is private); origin and user are in the key; mime is the object's `ContentType`; every uploaded object has S3 metadata `u`, `conv`, `batch`, `draft`, `origin`, `filename` (non-ASCII filenames come back RFC 2047 encoded; 19 of 2,814 on prod); the key holds the cleaned name (anything outside `[a-zA-Z0-9._-]` becomes `_`; 88 of 2,814 prod names differ).
- **Open question he was deciding when context ran out:** whether the cache is needed at all. It now only supplies the exact filename. My three options: accept cleaned names (no cache); read the name from S3 metadata in `finalize` and decode (my pick if exact names matter); keep the cache for the filename.
- Asset complete plan I gave (not started): resolve draft → `s3.finalize` → ONE `extractor.specs(cdnUrl)` read (today it reads twice: `extractRemote` for compat + converter, `handleSpecs` for metadata) → derive metadata row in the new shapes mirroring the backfill, display dims, real `assetType`, `compatStatus` → one write (attachment update to `READY` with nested ORIGINAL block + metadata row; check for an existing block first) → registry + `hydrate_attachment_by_id_ack` + `asset_ready` → compat post-processing whose writers create the COMPAT block + row + `ACTIVE` in one write. Decisions I asked for: one read or two; mapping stays in `handleSpecs`; leave the `asset_ready` contract; row state on failure.

## Decisions he made (do not reopen)

Cap moves 2000px → 3000px (not implemented; also my notes on the rotation box and an orientation trigger). Generated images reach providers as markdown, so they bypass the cap on purpose; Gemini binds files. `compatStatus` should always be set. Only `ACTIVE` attachments have two blocks. Wire sub-fields are flat with one `attBlock`; the poster is its own sibling slot. Video is paused until this migration is over and is implemented immediately after. He declined to change the six `orderBy: createdAt` sites and the `sourceUrl: "buffer"` sites. The server-side batch join ignoring status is not to be raised. Review each section in isolation; report only what the compiler cannot see.

## Still to do

- His: rest of `prisma/attachment.ts` (finalize writer, compat writers, storage stats, `purgeDeletedAttachments`, `copyAttachment`), `asset-complete.ts`, the generation builders (`openai/gpt-image.ts`, `openai/responses-img-gen.ts`, `openai/base.ts`, `meta/responses-image.ts`, `gemini/chat.ts`, `gemini/interactions-sse.ts`) which wait on converting `AIChatResponseImgGenSubFields`, the stale `select` / `include` blocks, the web client.
- Offered and waiting on his word: fill album / title / artist on the 181 prod TTS audio rows (24 have none); fix the 3 prod TTS ordinal ties; re-read audio files for a third decimal on stored peaks; delete the two orphan S3 objects; sweep the stale `select` / `include` blocks; write the asset-complete pieces.
- Before the prune reaches prod: `plan` on prod, backfill any gap, ship the cutover code in the same deploy.

Scratch scripts lived in `/private/tmp/claude-501/s/963739539925/scratchpad` and may be gone; none is needed to continue.
