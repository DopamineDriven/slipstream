# Continuity note, 2026-12-14 (claude-fable-5-2)

Read first: this note, then `CONTINUITY/2026-12-13/anthropic/claude-fable-5-2.md`, then
`architectural-decisions/client-minted-convoId/implementation.md` (its as-built table at the top is
current). Where they differ, this note wins. Branch `attachment-blocks`. Nothing below is committed
by me; Andrew commits and deploys himself.

## Working rules (unchanged, all still in force)

- Never pull, push or commit unless asked. Never run prisma CLI commands. Builds and dev servers only
  through root scripts (`pnpm run:web`, `pnpm run:ws-server`). Stop only processes I started.
- Prod: nothing without Andrew's word, each time, reads included. Method for the DB: `psql` with
  `DATABASE_URL` read at run time from `packages/credentials-service/.env` (strip `pool=true`, add
  `sslrootcert=system`); never print or store the value. Logs: AWS CLI or the AWS MCP tool,
  log group `/ecs/ws-server`, region `us-east-1`.
- Dev DB reads are fine (`cd packages/db && node --input-type=module -e 'import "dotenv/config"; import pg from "pg"; …'`).
  Dev writes on his say.
- CLAUDE.md type rules apply (no `any`, `satisfies` over `as`, no return annotations, `Array.of<T>()`,
  no barrels). Type + lint (oxlint) are the gates; formatting is not.
- His direction: "make React stupid again", the server drives. Generating an id on the client is
  fine; persistence and syncing stay on the server. The Vercel AI SDK is deliberately unused.
- Do not add members to the `WSServer` resolver slot without raising it. Leave the dormant
  queued-prompt machinery in `ui/chat/dynamic/index.tsx` alone.

## Done since the 12-13 note

### Memory layer (HMEM) outage: diagnosed and fixed, deployed by Andrew, confirmed working by him
- Cause: `attachmentProvenanceOrNull` (`apps/ws-server/src/memory/workup.ts`) lost its guard in the
  block migration, so `toVectorStoreFilename` threw on a generated attachment with no
  `conversationId`; one Lyria audio row wedged conversation `p06wig6ub11mj64j3gcub355` (98 warnings).
- Fixes: guard restored (`if (!att.conversationId || !att.messageId) return null`); renderer now
  renders `IMAGE_GEN` blocks as `[image: <prompt>]`, no `Message.content` fallback; sanitizer
  collapses repeated `[provider/model]` tags (one tag is kept) for every provider.
- Prod data: that row fixed, then all 199 generated rows backfilled from their messages (psql).
  Dev: 239 rows backfilled with the new script
  `packages/db/src/test/backfill-attachment-conversation-ids.ts` (`--env dev|prod --target plan|rehearse|exe|cross-check`).

### OpenAI image job lane
- `apps/ws-server/src/openai/responses-img-gen.ts` persists the final image as an `IMAGE_GEN` block
  (revised prompt as content, url + dims). Web bubble skips that block's figure on job messages so
  the canvas stays the one painter. Andrew set `partialImgsRequested = true`.
- Partials: OpenAI currently sends none (verified by 9 direct probes; `partial_images` is dropped
  from the tool echo). Upstream regression, nothing to fix here. Probe script:
  `apps/ws-server/probe-openai-image-gen.sh` (output in `src/test/openai/__out__/`, gitignored).
- Other image job lanes still write no image block: `openai/gpt-image.ts`, `meta/responses-image.ts`,
  `xai/img-gen.ts`, `gemini/chat.ts`, `gemini/interactions-sse.ts`. He regards the block type's
  job-less scoping as a mistake ("should have been IMAGE | INLINE_IMAGE"); enum not split.

### Client-minted conversation ids: BUILT in the working tree, both steps run on dev
Docs: `architectural-decisions/client-minted-convoId/{overview,analysis,implementation}.md`.

Step one (no minting): no real route change during a new chat.
- `context/ai-chat-context.tsx`: path-sync drops to "no conversation" only on `/`; the
  completion-time `router.replace` is gone; title effect restores the page title on `/`.
- `state/chat/store-registry.ts`: `bornHere` set, `wasBornHere`, `markBornHere`.
- `ui/chat/dynamic/index.tsx`: history id read off the STORE (`useChatStatus(store).conversationId`),
  skipped for `"new-chat"` and born-here chats. Reading it off the façade's active id leaked one
  conversation's history into another's store (façade swaps store one commit after id).
- `ui/chat/chat-input/index.tsx`: the `sessionStorage` handoff and `router.push` are removed.

Step two (minting, `@paralleldrive/cuid2`):
- Contract (Andrew's edit): `AIChatRequest.isNewChat: boolean`, required.
- Server: `resolver/chat.ts` computes `isNewChat = event.isNewChat === true || sentinel` before the
  persist; `prisma/chat-request.ts` branches on it, `id = sentinel ? undefined : conversationId`,
  `isCuid` check; all eight creates and their props types take `id?`.
- Web new files: `lib/cuid.ts`, `state/conversation-id/store.ts` (`take`, `setMinter`, `markMinted`,
  `settle`, `isUnpersisted`), `context/conversation-id-context.tsx`, mounted in
  `app/(chat)/layout.tsx` above `ModelSelectionProvider`.
- `hooks/use-send-chat.ts(store, userId, activeConversationId, adoptConversation)`: on `/` takes the
  pre-minted id, `history.pushState('/chat/<id>')`, marks minted + born-here, adopts the store,
  sends `isNewChat: true`. Retry of an unpersisted id also sends `true`.
- `context/pathname-context.tsx`: `conversationId` is `"new-chat"` while the URL's id is minted and
  unpersisted, so assets and dictation needed no edit. Registry settles an id on its first
  chunk/response (or an error with a real `userMsgId`).
- Verified on dev: URL final 72 ms after send, frame id equals URL id, DB row under the client id,
  uploads unbound before the first chunk and bound after, no leak, hard reload loads from the API.
  Web and ws-server: 0 type errors, lint clean, web tests 49/49.

## Still open

1. Deploy order: ws-server before web (an old server fails a minted id).
2. CLI: one type error at `packages/cli/src/repl.ts:716` (needs `isNewChat`); runtime fine via the
   sentinel fallback. Andrew said to do it after web and ws-server.
3. Dead code not yet deleted: the rekey (`rekeyBegin`, `recoupleIfInFlight`, `setRekeyHandler`),
   `urlTransitionInFlight`, the façade's rekey handler, `"awaiting-id"`.
4. Loose end: an upload made during the first reply registers unbound and joins by batch; the server
   attachment registry keeps it under `new-chat` until restart. Fix: in `resolver/chat.ts` move
   registry rows whenever a send has a batch, not only when `isNewChat`.
5. Not built: ownership filter on the eight updates (`where: { id, userId }`), ownership + 404 in
   the web history API (`orm/user-message-service.ts:261`), optional server id registry and
   `conversation_deleted_by_user` event (implementation.md §3.5), `/chat/new-chat` redirect.
6. Not run: a failed create then retry; audio/video/image creates with a client id; legacy
   `/chat/new-chat` URL; lightbox click on the chip mid-stream; mobile.
7. Found earlier, unfixed: `handleFreeMsgQuota` does not stop the request (`resolver/chat.ts:81`);
   `packages/db` typecheck has 4 errors in `backfill-original-metadata.ts`.
8. Ideas discussed, not decided: `DRAFT | ACTIVE` conversation status; cross-tab sync by server push.

## Dev leftovers

Test conversations from 12-13/14 (image jobs, "White square, red", several "ok", "Solid green",
one under minted id `cgz0ekdzgmx5wug97b8juz1o`). Dev servers stopped, ports 3030/4000 free, browser
tabs closed.
