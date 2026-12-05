# Continuity — 2026-12-05 — Claude Fable 5.2

Read first, in this order: this note, then `CONTINUITY/2026-11-29/anthropic/claude-fable-5-2.md` (older detail, still valid unless contradicted here), then `architectural-decisions/resume/2026-11-28.md` (running record; §12 holds the to-do list), then `architectural-decisions/provider-rosters/mixin-blueprint.md`.

Branch `attachment-blocks`. No git remote. Commit only when asked, never push. Andrew deploys with `infra/deploy-ws-server-full.sh` (docker build and push, an ECS task running `prisma migrate deploy`, then `update-service`).

## Where things stand

- **ws-server:** 0 type errors (I ran it 2026-12-05). **web:** 0 type errors (same day). Lint cannot run (typescript-eslint rejects TS 7).
- **Server deploy to prod was in progress** when this was written. It carries 20 migrations (everything since the 2026-10-14 deploy) and creates 18 tables. Andrew is not worried about the rollover window.
- **Dev is backfilled and current.** I ran `exe` on dev on 2026-12-05 after he asked "did you run dev yet?": 0 inserts, 131 ORIGINAL blocks with a 1970 date corrected, 724 ORIGINAL blocks given `uploadDuration`, 34 COMPAT blocks given `sourceUrl`, every cross-check 0.
- **Prod is deployed and backfilled (2026-12-05, later the same day).** The deploy and its migrations succeeded. On Andrew's word ("ready for you to run the updates, apply now please") I ran `plan`, two read-only checks, `rehearse`, then `exe` against prod; it committed. Prod now holds 3,789 blocks (3,196 ORIGINAL + 593 COMPAT), 3,021 Image, 560 Document, 208 Audio, 0 Video; 751 ordinals set; 3,195 upload durations; 593 COMPAT `sourceUrl`s; every cross-check 0 except the gap below. `asset-types` was not needed (0 typed UNKNOWN). The tree under `packages/db/src/test/__out__/att/prod` is 3,789 objects, which is 3,196 attachments.
- **The gap so far is one attachment:** `zobjq43w5kic4kqxeoqseasj` (pasted image, 2026-12-05 09:28 UTC, after the tree was built). It has no block. The gap run after the cutover picks it up: rebuild the tree (`coalesce` + `read`, Andrew's script), then `exe` again; every statement skips what exists.
- **What the prod checks found:** the 7 converted documents (docx/xlsx to pdf) hold the upload's checksum (CRC64NVME), etag, size and last-modified on the row, as the script assumes; their COMPAT blocks carry no checksum. All 586 images with a converted object hold a CRC32 on the row (dev had SHA-256): for 573 it is the converted object's, for 13 it matches neither file on disk, so those 13 COMPAT blocks carry a checksum that does not verify against the current bytes. ORIGINAL blocks of those images carry a SHA-256 computed from the file.

## The plan (his)

Stabilise and ship, migrate and backfill prod, then the hard cutover onto `attBlocks` / `Image` / `Video` / `Audio` / `Document` with video gen as part of it (written against the new tables), then a second backfill run for the gap. `gemini/video-gen.ts` is parked as a markdown file in the same folder; nothing referenced it. The legacy `AudioMetadata` goes away after this push.

## Rules (additions to the earlier note)

- No size caps on anything (memory `feedback_no_size_caps`).
- The overloads in `ProviderService.getInstance` and `any[]` in mixin types are his knowing choices; do not flag.
- He edits in parallel and fast. Check `git status --short` before touching a file; stay off files he has open; a syntax error in his file hides every other type error.
- DB: dev writes on his word; prod nothing without his word.
- Lineage (`parentAttachmentId`, `rootAttachmentId`, a root block's `sourceUrl`) waits for the studio side of the platform. Do not raise it.
- Typecheck with `../../node_modules/.bin/tsc --noEmit -p tsconfig.json` from the package. Apps read `@slipstream/types` through `dist`.
- Local Python for the Voyage bridge: `PYTHON_BIN=/Users/andrew/.local/share/uv/python/cpython-3.13-macos-aarch64-none/bin/python3.13`, with `voyageai==0.3.7` and `xai-sdk==1.4.0` (matches the Dockerfile). Verified working.

## What I built or changed since 2026-11-29

- **`apps/ws-server/src/range/index.ts`** (Andrew promoted my class; `ExtractService extends RangedSpecs`; reached as `this.wsServer.prisma.extractor.specs(url)`): ranged mimedown read, no byte cap, mimedown 0.13.0. A sound or a film with a sound track is read whole; the result's `sound` sits inside `facts.audio` / `facts.video` and also beside `specs`. Private `soundOf` does the whole-file read. Every `sound` shape is a direct property of an `as const` return so `sound.ok` narrows.
- **`resolver/asset-complete.ts`** (his `getSpecs` / `handleSpecs`): my edits are the audio and video `waveformPeaks` lines, `type` stripped from the four rows, the `imageFormatByExt` getter replacing a cast, the date fix `new Date(lastModified ?? Number.parseInt(timestamp, 10))`, and video `orientation: null`. **`prisma/attachment.ts`:** video arm in `updateAttachment`.
- **`tts/index.ts`:** waveform peaks on `updateAudioPostAttCreate` (0..100, three decimals, mp3 and wav only); the `audio:` block removed from `createAttachment`. **`tests/store.tests.ts`:** roster argument.
- **Schema (he migrated; migration `20261204230110_moved_several_columns_into_att_blocks`):** `AttachmentBlock.sourceUrl` / `uploadDuration` / `deletedAt`, `Attachment.allBlocksDeletedAt`.
- **`packages/db/src/test/attachment-block-backfill.ts`:** two UPDATEs after the inserts (ORIGINAL `uploadDuration` from the attachment; COMPAT `sourceUrl` = its ORIGINAL's `cdnUrl`), plan counts, three new cross-check lines. Not carried: a root block's `sourceUrl`, and `deletedAt` (0 soft-deleted on dev; only counted).
- **web:** `orm/user-message-service.ts` (six more relations in three reads, `compatSize` converted), `lib/attachment-mapper.ts` and `lib/img-gen-to-attachment.ts` (twelve required keys), `context/asset-context.tsx` (image size from `metadata.width` / `height`), `hooks/use-send-chat.ts` (`via` narrowed).
- **Rosters:** Andrew built mixins in `packages/types/src/providers/` and `ProviderRosters` in `providers/index.ts` along my design (base with `providers` and `narrow*Providers`; `listsByProvider`, `namesByProvider`, `get`, `has`, `displayName`, `providerOf`), injected through `ModelService` and `PrismaService` and built in `src/index.ts`. The by-provider lists also exist as generated output in `packages/types/src/codegen/__gen__/` with `src/models.ts` on top; my later recommendation was that lookups read those. Details and checks are in the blueprint doc.

## Reported to Andrew and left as is

- `apps/web/src/hooks/use-openai-img-gen.ts`: `getOpenAIAspectRatioOptions` returns the old four-size list for every model; `getOpenAIQualityOptions` gives `gpt-image-2` the xhigh/max ladder; `gif` and `svg` are offered to every OpenAI image model.
- `use-send-chat.ts` builds `latlng` as `"undefined,undefined"` without the cookie (the server reads the handshake cookie).
- `ProviderStore.set` in `apps/ws-server/src/providers/index.ts` never stores (it only assigns when an entry exists); fix is to assign unconditionally. Harmless today.
- `packages/types/src/models.ts`: `getModelsForProviderAudioGen` and `getDisplayNamesForProviderAudioGen` return indices; four hand-written lists; 43 casts.
- `AlibabaMixin` and `MiniMaxMixin` read `apiKeys.moonshotai`. `purgeDeletedAttachments` has no caller and an inverted comparison. The roster has `o3` where old code had `o3-mini`.

## To-do he asked me to record

- Remove the 10-attachments-per-message cap.
- After this migration: capture a pasted image's source URL (`handlePaste` in `apps/web/src/hooks/use-assets.ts` reads the clipboard's HTML fragment; the paste event carries it; finalize writes the ORIGINAL block's `sourceUrl`).
- After regenerating for any new `Attachment` column: add it to `AttachmentExcludeUnion` in `packages/types/src/contract/index.ts`.

## Memory files

`project_attachment_block_resume_2026_11_28`, `project_roster_mixins_source_of_truth`, `feedback_no_size_caps`, `feedback_provider_service_ts_ignore_sanctioned`. Scratch scripts were under `/private/tmp/claude-501/s/963739539925/scratchpad` and may be gone.
