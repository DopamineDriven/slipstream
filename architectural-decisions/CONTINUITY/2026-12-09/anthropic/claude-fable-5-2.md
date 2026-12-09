# Continuity — 2026-12-09 — Claude Fable 5.2

Read first, in this order: this note; `CONTINUITY/2026-12-07/anthropic/claude-fable-5-2.md` (same work, piece-by-piece detail; I kept amending it through 2026-12-09); `CONTINUITY/2026-12-05/anthropic/claude-fable-5-2.md`; `architectural-decisions/resume/2026-11-28.md`; the memory index. Where they differ, this note wins.

## Working rules (unchanged, all still in force)

- Branch `attachment-blocks`, remote `origin`. Andrew pushes. Never pull or push for him; commit only when he asks. 132 files are uncommitted on top of `7055c133` ("part II stash").
- Gates: `pnpm typecheck` and `pnpm lint` from the package root (`apps/ws-server`, `apps/web`, `packages/img-gen`). Never call the `tsc` binary by `npx` or by path. Formatting is not a gate. No prisma CLI, ever.
- **Prod: nothing without his word, each time, reads included.** I have not touched prod since 2026-12-06. Approval for one operation does not carry to the next.
- Dev database: reads are fine; writes only on his say-so. Look at the target before deleting. S3 objects and ECR images: never delete without his say.
- `nodemon` watches `apps/ws-server/src`: any edit I save restarts his dev server. Do not edit there while he is mid-test.
- He works section by section. Review the piece shown; report only what the compiler cannot see. Name any deletion of his lines and why. A "do we need X?" is a question: recommend and wait.
- Dev DB access I used (read-only): `cd packages/db && node --input-type=module -e 'import "dotenv/config"; import pg from "pg"; …'` (dev = `DATABASE_URL` from that package's `.env`; prod = `new Credentials().get("DATABASE_URL")`, which is what `attachment-block-backfill.ts --env prod` does).

## NEXT: what he is about to do

His words (2026-12-09): "I'm about to want to start doing the backfilling of any prod assets added in the last day or two and then deploy and then doing the cutover backfill as well."

### State of prod, as far as I know it (last touched 2026-12-06)

- Migrations up to `20261206081510_added_width_and_height_denormalized_to_att_block`. **Not pruned**: `20261206094312_attachment_block_prune` has NOT run there.
- Prod still runs the OLD server code. It writes the legacy `Attachment` columns and the old metadata tables and creates NO blocks. So every attachment created on prod since the last gap run (2026-12-06) is a gap: legacy columns, no block.
- Fully backfilled as of 2026-12-06: 3,198 attachments, 3,791 blocks, 3,023 Image / 560 Document / 208 Audio, every cross-check 0. Block display dims, ordinal renumbering and null `compatStatus` → `ALIASED` were all applied then.
- **Gap run 2026-12-09 (done, on his word):** `plan` found two block-less finalized rows, both PNGs pasted 2026-12-07 from his account: `stxzk21bnezees2od6rjflyy` (2752×1176, no message) and `b9h85usymedyz6aabxmjnhgk` (2798×1194). Added to the tree with a per-id fetch (scratchpad `gap-fetch.mjs`, run as `GAP_IDS=a,b pnpm exec tsx --input-type=module -e "$(cat …)"` from `packages/db`), then `rehearse` and `exe --ids`. Prod now: 3,793 blocks, 3,025 Image / 560 Document / 208 Audio, 0 absent, 0 ordinal repeats. Both were `compatStatus: PENDING` (the sharp fractional-size bug, his confirmation); set to `ALIASED` on his word.
- **PRUNE APPLIED on prod 2026-12-09 08:29 UTC** (his deploy; `_prisma_migrations` shows `20261206094312_attachment_block_prune` finished, legacy columns and the 8 old tables gone, both unique indexes present). `plan` was clean immediately before. `attachment-block-backfill.ts` can no longer run on prod: every target reads legacy columns.
- **TTS tags done on prod 2026-12-09 (his word):** all 181 TTS `Audio` rows now carry `title` = source message ordinal, `artist` = `Provider, model`, `album` = conversation title, the same rule as `createTTSAttachment`. Script: scratchpad `tts-tags.mjs` (rehearses unless `COMMIT=1`). Not run on dev.
- **Still `PENDING` on prod, each needs a real conversion, not a status flip** (from the local tree, statuses as of 2026-12-05): HEIC `cx7s7pewdt9dk5lmubqtbmdq` (3350×2006, 2026-11-26), GIF `gc8jduqfjg2tuahwlhk9m19l` (2326×1599, 2025-09), DOCX `xjwv25uwv90gwgo3ilk1siqy` (2026-07-16). `attBlockHandler` serves the ORIGINAL block for anything not `ACTIVE`, so none of them breaks a send.
- **Post-prune integrity read on prod, 2026-12-09, clean** (scratchpad `post-prune-check.mjs`, read-only): 3,200 attachments, 3,793 blocks, 3,025 Image / 560 Document / 208 Audio / 0 Video; 0 attachments without a block; 0 without exactly one ORIGINAL; 593 `ACTIVE`, each with its COMPAT block; 0 blocks without a metadata row; 0 metadata rows disagreeing with their block; `compatStatus` 2,604 `ALIASED` / 593 `ACTIVE` / 3 `PENDING`. Nothing had been created since the prune, so the new writers are still unexercised on prod.
- **Not run on prod:** `conversationId` on existing generated rows (203 are null: 174 generated images + 26 generated audio derivable from their message; 3 have no message). Those rows sit in the hydration registry's new-chat bucket (`prisma/attachment-hydration.ts` keys on `conversationId ?? NEW_CHAT`). Also not run: the 3 TTS ordinal ties, the peaks' third decimal.

### Step 1: gap backfill on prod, BEFORE the deploy

It must come first. The script reads the legacy columns and the old metadata tables, and the prune destroys them. It cannot run on a pruned database.

```
cd packages/db
# his tree builder first: index + bytes, then specs + waveforms
pnpm tsx src/test/attachment-backfill.ts … --target coalesce
pnpm tsx src/test/attachment-backfill.ts … --target read
pnpm tsx src/test/attachment-block-backfill.ts --env prod --target plan
pnpm tsx src/test/attachment-block-backfill.ts --env prod --target rehearse
pnpm tsx src/test/attachment-block-backfill.ts --env prod --target exe --ids <id>,<id>
pnpm tsx src/test/attachment-block-backfill.ts --env prod --target cross-check
```

- `plan` lists any attachment the local tree (`packages/db/src/test/__out__/att/prod`) does not hold. `rehearse` runs everything in one transaction and rolls back; `exe` commits.
- For the two earlier gaps I added one attachment at a time to the local tree with a scratch script (same projection and layout as his `coalesce` + `read`: one read-only SELECT, one CDN GET) and ran `exe --ids`. That scratch script is gone; rebuild it or use his.
- After the rows land, check the same follow-ups for the new rows: `compatStatus` NULL where there is an ORIGINAL block and no COMPAT block (set to `ALIASED`; I ran that as a separate UPDATE last time: 124 on prod), and that `(batchId, ordinal)` / `(seriesId, ordinal)` have no repeats (the script's plan and cross-check print both).
- **The window matters.** Anything uploaded or generated on prod between the gap run and the deploy is created by old code with no block, and the prune then drops its legacy columns, `cdnUrl` included. Run `plan` again immediately before deploying and keep the window as close to zero as he can.

### Step 2: deploy

- `infra/deploy-ws-server-full.sh`: buildx amd64 build and push, the ECS migrate task (this is what applies the prune), then `update-service`. ECR login lasts 12 h. `.dockerignore` already excludes `packages/db/src/test/__out__/`.
- The web client has to ship in step: rows and wire frames now carry `attBlocks`, and both apps are written against that.
- Before it: `pnpm typecheck` in both apps. Known open error in ws-server: `src/gemini/interactions.ts:604`, `nanoBananaFamTokenMax` (line 373) has no entry for `gemini-nano-banana-3` while `isNanoBananaFam` (`gemini/base.ts:285`) admits it. It needs that model's input token limit; I do not know the number. `apps/web` was at 0 when last run.
- `@slipstream/img-gen` and `@slipstream/storage-s3` are consumed from `dist`; the image build rebuilds them, a local run needs a rebuild.

### Step 3: "the cutover backfill"

He has not said exactly what this covers. My reading: the data fixes that only make sense once the new code and schema are live. Candidates I know of, none run on prod, each needs his word:

- **`conversationId` on generated rows** (he called the missing value a bug). New rows get it from the code now. Existing ones can take it from their message. Works on the pruned schema. Not run on dev either (dev: 236 generated images and 3 generated audio derivable, 8 images have no message; prod uncounted):
  ```sql
  UPDATE "Attachment" a SET "conversationId" = m."conversationId"
  FROM "Message" m
  WHERE m."id" = a."messageId" AND a."conversationId" IS NULL AND m."conversationId" IS NOT NULL;
  ```
- Offered earlier and still waiting: album / title / artist on the 181 prod TTS audio rows (24 have none), the 3 prod TTS ordinal ties, a third decimal on stored waveform peaks, the two orphan S3 objects in `ws-server-assets-prod` (`upload/nrr6h4r4480f6kviycyo1zhf/1795058511710-writeup.pdf` and `…/1795058580475-writeup.pdf`).
- Ask him what he means before assuming.

## What has and has not run

Typecheck and lint are the only checks on most of this. Real runs on dev so far:

- **Asset complete** ran once (a pasted 3056×1964 PNG): the row reached `READY` with its ORIGINAL block. The image compat step then threw in sharp (fixed since, not re-run). I deleted that row on his word (`wr5t9fjs7s01tutbezp4qiix`); its S3 object is still in `ws-server-assets-dev` at `pasted/nrr6h4r4480f6kviycyo1zhf/1796766573190-image.png`.
- **OpenAI image job** (`gpt-5.6-sol`) ran once end to end: one attachment, one ORIGINAL block, Image row with `attachmentId`, `conversationId` set, `ImageGenOutput` FINAL. No partials (zero were requested, see below).
- **Never run:** the TTS writer, the audio (lyria) lane, the Grok inline lane after my change, the image compat writer, the document compat writer (prod only: Adobe's webhook is https-only), the memory-lane queries, `specsRaw` inside the OpenAI lanes after the last edits, the whole web client in a browser.

## Code state by area

All in `apps/ws-server/src` unless a package is named.

- **Upload INIT** (`resolver/asset-attach-or-paste.ts`, his): creates only the base attachment (`REQUESTED`, `compatStatus: PENDING`, ordinal from the `draftId`) and fills `assetDraftCacheByDraftId`.
- **Asset complete** (`resolver/asset-complete.ts`): `s3.finalize` → ONE `extractor.specs(cdnUrl)` (`s`) → `handleCompatStat(s.ok ? s.specs : null)` (his, `resolver/asset-compat.ts`; images under 3000 on both sides and jpg/png/webp are `ALIASED`) → `getAttachment` → `prisma.updateAttachment(row, s)` → registry + `hydrate_attachment_by_id_ack` + `asset_ready` (metadata = the written row plus `type`) → compat trigger. Exact filename comes from the draft cache, falling back to the key's cleaned name; the cache entry is deleted after the write. `batchId` / `draftId` fall back to the row's.
- **Writers** (`prisma/attachment.ts`): `createAttachment(CreateAssetDraftProps)`; `handleSpecs(cdnUrl)` = read + `specsWorkup(rt, cdnUrl)`; `updateAttachment(row, rt: RangedSpecsRead)` creates the ORIGINAL block + metadata row (with `attachmentId`), sets `assetType` from the specs and image display dims (swapped for EXIF orientation 5 to 8), returns `AttachmentSingleton<true>`; `updateAttachmentCompat` (documents, his) and `updateImgAttachmentCompat` (images) create the COMPAT block + row + status in one write, bucket hardcoded `isProd ? "ws-server-assets-prod" : "ws-server-assets-dev"` (his choice). Image `format` is stored `jpeg` / `heic` (not `jpg` / `heif`) to match the backfill. `data` objects carry `satisfies AttachmentUncheckedUpdateInput` / `…CreateWithoutMessageInput`; that guard is verified to flag stale keys.
- **Ranged reader** (`range/index.ts`): `specs(url)` and, new, `specsRaw(bytes, { fileName?, peakCount? })` for a buffer: same answer shape, assignable to `RangedSpecsRead`, no failed arm. Verified on a PNG, a WAV, a PDF and an SVG.
- **Image compat** (`image/index.ts`): takes mimedown `Specs`. One `maxEdge` getter (3000) feeds the trigger and the resize. Resize is a square box, `fit: "inside"`, `withoutEnlargement: true`, so sharp works out the other side (4032×3024 turned by EXIF → 2250×3000). `calcDims` is gone: it had lost its `Math.round` on 2026-11-25 and sharp rejects fractional sizes.
- **AI response persist** (`prisma/chat-response.ts`): three lanes each create the attachment with one nested ORIGINAL block + metadata row; ids pre-generated with `createId()` so the metadata row carries `attachmentId`. The image job lane adapts the still-flat `AIChatResponseImgGenSubFields` (NOT converted; the builders compile against it), takes `ordinal` from the url suffix `-N.ext` (245 of 245 dev rows match), and now writes `conversationId: data.conversationId`. Audio and inline spread the wire `attBlock`. Both read-backs use `attachmentInclude`; the inline link update matches on a block's `cdnUrl`. `persist` in the return has no reader.
- **OpenAI image lanes** (`openai/gpt-image.ts`, `openai/responses-img-gen.ts`): read bytes with `specsRaw`. `responses-img-gen.ts:838` still hardcodes `.png` for the final filename (will mislabel GIF / SVG); `outputSize` on the job row is written as the byte count there (line 1028).
- **Partial images**: `handlePartialImgGen` (`packages/img-gen/src/provider-validation/index.ts`) returns `undefined` when no count is set and clamps an explicit count to 0..3. The `?? 3` is applied where the request to OpenAI is built; both lanes gate on `(r.partialImagesRequested ?? 3) > 0`. The job row stays `null` when the default applied (his rule: the column records what the user asked for). Cause of "no partials": every OpenAI job since 2026-04-14 had requested 0.
- **Roster** (2026-12-09): `ProviderValidation extends ProviderRosters`, so the roster's methods are on `this` in every prisma class. I removed `roster: ProviderRosters` from all 18 prisma classes and from `src/index.ts`, `tests/store.tests.ts`, `test/memory-section-dryrun.ts`, `test/transcript-gen.ts`, `tests/mistral-thinking-blocks.tests.ts` (`new ModelService(new VideoGenValidation())`, one argument).
- **Old spec reader**: no runtime call to `extractRemote` is left in ws-server. Leftovers he chose to leave: the `ImgMetadataEntity` slot in the live `ImageGenPartialArr` tuples, a commented line at `resolver/asset-fetch.ts:64`, five scripts under `src/test`. `analyzeBuffer` (audiodown) is still used by `gemini/interactions-sse.ts` and `tts/index.ts` and is a different thing.
- **Fetch lane** (`resolver/asset-fetch.ts`): unused; made to compile only. It creates the base row (`REQUESTED` / `PENDING`) and writes no block.
- **Memory lane**: `findAttachmentsByIds` and `getMessagesByOrdinalRange` (`prisma/convo-memory-service.ts`), `attachmentUrlMime` (`memory/vector-store.ts`), and the select in `prisma/provider-store.ts` are on blocks. The two storage-stats methods in `prisma/attachment.ts` are still stale and have no callers.
- **Web client** (`apps/web/src`): his `lib/att-blocks.ts` exports `attBlockHelper`; I added `attBlockOriginal(att)` (non-throwing, the block a person sees). `lib/asset-view.ts`, `ui/chat/message-bubble/index.tsx`, `ui/chat/dynamic/index.tsx`, `lib/img-gen-to-attachment.ts`, `lib/attachment-mapper.ts`, `orm/user-message-service.ts`, `app/actions/message-actions.ts`, `lib/draft-to-message.ts` are on blocks. The two INIT upload events no longer send `metadata`.

## Rules I learned this stretch

- **Prisma blind spots**: a stale key inside `select`, `include`, `data` or `where` compiles. After a schema change, grep; put `satisfies <Model>Unchecked…Input` on `data`.
- **System defaults are not written into request columns.** Unset travels as `undefined`, is saved as `null`, and the default is applied at the provider call.
- **`IMAGE_GEN` is a first-class message block for every image in every stream handler**, job lane included. Today only `xai/responses-api-linear.ts` emits it. Do not describe the job lane as "not using blocks" as if that were the design.
- **`gemini/chat.ts` is legacy**, kept as a fallback; the live Gemini lane is `gemini/interactions*.ts`.
- **No closures in handlers.** Block accounting follows the Grok linear file.
- Decisions not to reopen: cap is 3000px; generated images reach providers as markdown (Gemini binds files); only `ACTIVE` attachments have two blocks; the client shows the ORIGINAL block; the six `orderBy: createdAt` sites and the `sourceUrl: "buffer"` sites stay; the batch join's missing status filter is his call (his fix is the cancel events).

## On hold or later (do not start unasked)

- **ON HOLD, he will plan it first**: `IMAGE_GEN` blocks in the OpenAI and Gemini lanes, with the client changes that go with it (skip the job canvas when the block is present; read `kind` from the block while streaming; link `messageBlockId` for job-lane images).
- **Separable, also held**: the thinking durations going to 0 in `responses-img-gen.ts`. The closures push a 0 ms `ENCRYPTED_THINKING` block per reasoning item and drop the time of encrypted-only items (dev run: 3 `THINKING` blocks with time, 5 `ENCRYPTED_THINKING` at 0).
- **TOP PRIORITY once the refactor is finished**: asset cancel / abort / recover events in the style of `packages/types/src/contract/stt-events.ts`, plus an `ORPHANED` `AssetStatus` (a schema change, his). Reason: a block-less row in a batch makes `attBlockConvoHistory` throw and fails the send. Memory: `project_asset_cancel_events_post_refactor`.
- **Client spec extraction**: `hooks/use-asset-metadata.ts`, `ui/chat/attachment-preview/index.tsx` and `context/asset-context.tsx:91` still use `@d0paminedriven/metadata`'s `ExtractClient` and the old shapes. He wants mimedown-wasm (0.14.0, already a dependency; nothing in `src` imports a wasm package yet). I asked which browser entry to load (the default `wasip1` one, or `./threads`, which needs cross-origin isolation); unanswered.
- **Composer options he wants**: partial images (the slider at `img-gen-controls/index.tsx:242` only renders when the value is already truthy), a complexity option (low / medium / high), GIF and SVG output.
- Other open notes: `lib/ui-message-helpers.ts` drops `videoGenJob` and nulls `conversationMemoryChunkId` in both creators; 8 old `PENDING` documents on dev; the ref tables (`ImageRef`, `VideoRef`, `AudioRef`, `DocumentRef`, `Keyframe`) still carry a second copy of attachment facts fed from the wire; audio generation request messages are saved as `TEXT`.

Scratch files lived in `/private/tmp/claude-501/s/963739539925/scratchpad` and may be gone; none is needed to continue.
