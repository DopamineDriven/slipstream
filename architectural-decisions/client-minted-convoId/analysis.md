# Client-minted conversation ids: analysis (2026-12-13)

Companion to `overview.md` (2026-10-04). That document says what the idea is. This one checks it
against the code as it stands on `attachment-blocks` at `ff2b0a2b`, says how I would build it, and
lists every file that would change.

**Nothing here is built, and no code was changed to write it.**

How it was checked:

- Read: every non-test occurrence of the sentinel in `apps/web`, `apps/ws-server`, `packages/types`
  and `packages/cli`, plus the chat store, registry, façade, composer, the persist path, the
  attachment registry, the dictation lane and the Next router source in `node_modules`.
- Run, in Chrome against the web dev server (ws-server off, so no send and no stream): the two
  experiments in §3.1 and §3.4.
- Everything else is read from source and has not been exercised. Where that matters it says so.

---

## 1. Findings in brief

1. **The proposal holds.** The overview's central point, that the sentinel does two jobs and only
   "no id yet" goes away, is still right against today's code.
2. **Sending can be navigation-free today, with no new route state.** A native
   `history.pushState` to `/chat/<id>` updates the URL and `usePathname()` without changing the
   route's params, so nothing suspends and nothing remounts (§3.1, run). That changes which route
   option is best: mint at send and push the URL natively (§3.3). It also removes the
   `sessionStorage` handoff and closes the gap found on 12-13, where a new chat's first bubble has
   no attachment chip until the response lands.
3. **Minting at send shrinks the unbound window to one round trip.** While the user composes on `/`
   there is no id at all, so uploads and recordings say `"new-chat"` exactly as they do now. The
   overview's `persisted` fact is still needed, but only for the gap between the send and the
   server's create (§4).
4. **The server should acknowledge the create with its own frame.** The first chunk is too late to
   mean "the row exists", and `ai_chat_error` cannot mean it at all, because it is sent both
   before and after persist (§5.2).
5. **The persist path has grown and has a property that matters for client ids.** It is now 8
   create methods in 4 files behind 4 predicates, and every create is two statements. A failure
   between them leaves a row that owns the client's id (§5.3).
6. **Title generation should not move in this migration** (§5.5).
7. **Blast radius**: in web, 13 source files and 2 test files edited, 1 file added, 2 optional
   edits. In ws-server, 4 to 5 files. In types, 2. None in the CLI. No schema change (§6).
8. **Five defects turned up while reading** that exist today regardless of this work (§8). Two are
   missing ownership checks.

Decisions that are yours are collected in §9.

---

## 2. What has moved since the overview

| item | overview (10-04) | today |
|---|---|---|
| persist blocks | audio, image, fallthrough | audio, **video**, image, fallthrough: 4 blocks of 4 branches, 16 in all |
| create methods | 6, two of them shared | 8, none shared, in `prisma/chat-request-workup.ts`, `-audio.ts`, `-video.ts`, `-img-gen.ts` |
| sentinel predicates in `handleAiChatRequest` | 3 | 4: `isNewChat()` at `chat-request.ts:56`, `:145`, `:235`, and the literal `=== "new-chat" && model` at `:306` |
| where the sentinel becomes a null foreign key | `resolver/asset-fetch.ts`, `asset-complete.ts`, `prisma/utils.ts` | one place: `convoId()` at `prisma/utils.ts:188`, called from `prisma/attachment.ts:232` and `:348`. `asset-fetch.ts` no longer exists |
| Next | not stated | 16.5.1, which patches `history.pushState` and `replaceState` (§3.1) |
| appendix | web and ws-server only | the CLI holds 9 occurrences (`repl.ts`, `local-tools.ts`); `packages/types` and `packages/storage-s3` hold 3, all in comments |

---

## 3. The route

The overview calls this the piece to prototype first. It is also where I found the most.

### 3.1 What a native history update does here (run)

On a hard load of `/`, I ran `history.pushState(null, "", "/chat/probe0000000000000000000")` from
the console, waited, then `history.back()`. Run twice.

- **`usePathname()` followed the URL.** `PathnameSync` logs the pathname on every change and it
  logged the new path, then `/` again after going back. The hero left the page at the push and
  came back on going back, so `isHome` followed too.
- **The route's params did not change.** In the 7 s after the push no request went out for
  `/api/users/<uid>/chat/<id>`, which a param of `<id>` would have triggered (§3.4). So
  `ChatInterface` still held `conversationId: "home"`.
- **Nothing remounted.** The composer's `<textarea>` was the same DOM node before the push, after
  it, and after going back. `loading.tsx` never showed.

This matches the source. `next/dist/client/components/app-router.js` wraps both history methods and
dispatches a restore with the new URL and the *current* tree, so the canonical URL moves and the
segment params stay.

Not covered by the run: a send or a stream. The evidence that a stream survives this call is the
live design, which makes the same call mid-stream in production.

Two things follow for the code as it is now, whatever is decided:

- The comments at `state/chat/store-registry.ts:38` and `:190`, and the memory note
  `project_newchat_router_deception`, say the pathname trails after the `replaceState`. On this
  Next version it does not. What trails is the route's params.
- That is how `AssetProvider` and `STTProvider` reach the real id mid-stream today. Neither has a
  rekey handler. They read `PathnameContext`, which is fed by `usePathname()`.

### 3.2 Three ways to put a minted id in the URL

| | A. navigate at send | B. navigate at "new chat" | C. native push at send |
|---|---|---|---|
| in the overview | §8 "minimum version" | §8 "further version" | no |
| id is minted | at send | on landing on `/` or clicking New chat | at send |
| route change | one real one, before content | one real one per visit to home | none |
| `loading.tsx` shown | once, at send, as today | on every landing | never |
| composer remounts at send | yes | no | no |
| `sessionStorage` handoff | stays | goes | goes |
| unbound window | send to create | from landing until the first send, possibly minutes | send to create |
| ids minted and never used | none | one per visit to home | none |
| home URL | `/` | `/chat/<random>` for an empty chat | `/` |
| first bubble's attachment chip (12-13 gap) | still missing, needs its own fix | present | present |
| router tree | truthful | truthful | param stays `home` until the next real navigation |

### 3.3 Recommendation: C

Mint in the send handler, `pushState` the URL, and never reconcile the router afterwards.

What it buys beyond the overview's goals:

- No loader at any point in a new chat, including the one that exists today between `/` and
  `/chat/new-chat`.
- The composer never remounts, so the previews it holds are still there when the optimistic bubble
  is built. The existing-conversation path already works this way: on 12-13 the chip appeared with
  its real attachment id 0.4 s after send and the lightbox opened during the stream. New chats
  would take the same path. This is expected, not yet observed.
- `chat.initialPrompt`, `chat.initialAttachments` and `chat.initialAttachmentsBatchId` have nothing
  left to carry across.
- The unbound state the overview worries about in §3.1 mostly never arises (§4).

What it costs, stated plainly: C keeps one half of the deception. The URL says `/chat/<id>` while
the router's tree still says `home`, and it stays that way until the user really navigates. What it
drops is the timed half: the mid-stream rekey, the transition flag, and the reconcile at completion.
The native history integration is documented Next behaviour, but its documented uses are search
params and the like, so this should be re-checked on Next upgrades.

For the stale param to be harmless, nothing may read the route param for identity. Two things do
today:

| reader | where | change |
|---|---|---|
| history hydration | `ui/chat/dynamic/index.tsx:98`, from the `conversationId` prop set in `chat/[conversationId]/page.tsx` | hydrate by the façade's active id |
| committed-route attachment warmer | `ui/navigation-sync/index.tsx:58`, `useParams()` | none needed: `home` already maps to the unbound bucket, and the rekey acks move the rows |

One visible consequence: clicking the sidebar entry for the conversation you are already in becomes
a real navigation from `home` to `<id>`, so the loader shows once, at a click.

If holding a stale tree is not acceptable, A is the fallback. It delivers the overview as written
and keeps the remount, the handoff, and the attachment gap.

Considered and set aside: pushing the URL on the server's ack instead of at send, so the URL only
ever names a row that exists and no consumer needs a bound value. It fails on the error path. With
the URL still at `/`, the surface is in home mode, which renders the hero in place of the feed, so
a refused create has nowhere to show its bubble or its error.

### 3.4 An id with no row (run)

A hard load of `/chat/probe0000000000000000000` today:

- `GET /api/users/<uid>/chat/<id>` answers **500** (`getConversationMessagesPage` uses
  `findUniqueOrThrow`, `orm/user-message-service.ts:261`). SWR is configured to retry it twice,
  5 s apart.
- The page shows the composer and an empty area. No hero, no message.

Under C this is reachable by refreshing between the send and the create, or after a refused create.
Under A and B it is reachable far more often. The rule I would use:

- the endpoint answers 404 for "no such conversation, or not yours", one answer for both
- the loader treats 404 as final, no retry
- the surface answers a 404 for an id this session did not mint by replacing the URL with `/`
- an id this session did mint and has not had acknowledged never fetches at all

### 3.5 The façade on `/`

`ai-chat-context.tsx:158` adopts the path's id only when there is one. On `/` there is none, so
after visiting conversation A and clicking New chat, the façade's active id is still A. The feed
hides this, because home renders the hero. The composer does not: `chat-input/index.tsx:500` and
`:510` pass that id to `registerAssets`, so an upload made on `/` after visiting A is registered
against A, with A in its draft id and A as its foreign key. It is re-pointed when the new chat is
sent, because the create path connects by batch. Read from code, not run.

Under any option the façade must drop to "no conversation" on `/`, and the composer should take its
id from `PathnameContext`, which already says `"new-chat"` there.

---

## 4. `persisted`, and who reads the bound id

With C the timeline of a new chat is:

```
on /            no id. uploads and dictations say "new-chat"            (as today)
send            mint id, store for id begins the send, URL pushed
                the frame is ai_chat_request_new
ack             the server has created the row                          persisted = true
first chunk     title arrives, sidebar inserts                          (as today)
```

The only stretch where an id exists without a row is send to ack. Frames on one socket are handled
concurrently (`ws-server/index.ts:483` does not await the previous handler), so an `asset_attached`
or `stt_user_connect` carrying the minted id could reach `createAttachment` before the conversation
insert commits and fail the foreign key. The overview's remedy stands: until `persisted`, job 2's
consumers say `"new-chat"`.

**Where the fact lives.** `AssetProvider` and `STTProvider` are mounted above `AIChatProvider` in
`app/(chat)/layout.tsx`, so they cannot read the façade. They do not need to. Every job 2 reader
can go through one value:

| reader | reads today | change |
|---|---|---|
| `AssetProvider` | `PathnameContext.conversationId` (`asset-context.tsx:131`) | none |
| `STTProvider` | `PathnameContext.conversationId` (`stt-context.tsx:160`) | none |
| composer | the façade's active id (`chat-input:500`, `:510`) | read `PathnameContext` instead (§3.5) |
| attachment warmers | the transition URL and `useParams()` | none under C |

So `PathnameContext.conversationId` becomes the bound id: the path's id, or `"new-chat"` while that
id is minted and unacknowledged. The registry is a module singleton and is the natural owner of the
set of unacknowledged ids. `PathnameProvider` reads it through `useSyncExternalStore`.

**The flip must be prompt.** If it waited for the first chunk, it would lag the create by the whole
of title generation, which is two model calls with no deadline. An upload in that stretch would
register unbound, join the *next* message by batch through an update branch, and never be moved in
the attachment registry, because `resolver/chat.ts:188` rekeys only on a new chat. The row would
sit in the `"new-chat"` bucket on both sides until the process restarts. Opening it by id would
still work. That is the reason for §5.2.

---

## 5. The server

### 5.1 The lane

`ai_chat_request_new`, as the overview has it. Both ends validate the frame type against a list
(`resolver/dispatch.ts:180`, `utils/chat-ws-client.ts:17`), so an unknown type is dropped at parse.
That fixes the deploy order: **the server learns the frame before any client sends it**. A stale
tab keeps sending `ai_chat_request` with the sentinel, which keeps working.

Adding the frame on the server touches three places in `resolver/dispatch.ts` (the `routeEvent`
switch at `:75`, `EVENT_TYPES` at `:180`, the `wsServer.on` registration at `:369`).

`handleAIChat` is one linear method of about 450 lines, and all but the persist step is shared by
both lanes. I would keep it one method and let it accept both events, with the event type as the
discriminant:

- the persist call (`chat.ts:123` and `:129`) picks the new-lane entry for the new frame
- `isNewChat` (`chat.ts:170`) reads the lane as well as the sentinel
- the ack is sent right after persist

Everything downstream (the registry rekey, dictation coupling, indexing, title, dispatch, all
providers' use of `isNewChat`) is unchanged and takes the same branch it takes today.

### 5.2 A create acknowledgement

One small frame, server to client, sent as soon as the create has committed, in the uniform ack
shape: the same fields on success and refusal, `reason` undefined on success.

```
ai_chat_request_new_ack   conversationId, ok, reason?
reason                    INVALID_ID | ID_TAKEN | PERSIST_FAILED
```

Why it earns a frame of its own:

- it is the exact moment `persisted` flips (§4)
- `ai_chat_error` is ambiguous. The quota guard and the persist catch send it before a row exists
  (`chat-utils.ts:266`, `chat.ts:136`), every provider sends it after. With a minted id both carry
  the same id.
- the intent table in overview §5 needs somewhere to report a refusal

A refusal still sends `ai_chat_error` as today, so the store leaves streaming through the path it
already has. The ack says what happened to the row. The error says what happened to the turn.

One recovery rule on the client: if the socket drops between send and ack, the client cannot know
whether the row exists. On `ID_TAKEN` for an id it minted itself, it fetches the conversation. If
it is there, the earlier send landed, and the store hydrates and is `persisted`.

### 5.3 Creating with a client id

Each of the 8 creates is `conversation.create` followed by `conversation.update` that adds the
first message (`chat-request-workup.ts:32` then `:39`, and the same shape in the other three
files). The message block needs the conversation id, which is why it is two steps.

Today a failure between them leaves an empty conversation under a server-minted id that nobody
holds. With a client id the leftover row *owns the client's id*: the retry is refused as
`ID_TAKEN`, and the chat is stuck.

Two ways to build the lane:

| | (a) thread `id` through the existing 8 | (b) new-lane create methods |
|---|---|---|
| in the overview | §6.2 | no |
| edit | `id` into 8 `data` objects and their props types | 4 to 8 new methods beside the existing ones |
| sentinel lane | one optional field added to live methods | byte-identical |
| atomic | no, unless the 8 are also wrapped in a transaction | yes, by construction |

In (b) the id is known before the insert, so the first message, its block and the attachment
connects can go into one nested `conversation.create`. That is the one thing a minted id makes
possible on the server that was not possible before.

I recommend (b). It is the additive-lane rule applied, it leaves the CLI's path untouched, and it
removes the stuck-id failure instead of handling it. I have read the plain pair of creates in full.
For the six audio, video and image creates I confirmed only that each holds one
`conversation.create`, so the nested form needs checking against each of them before committing
to it.

Validation, lookup and refusal follow overview §6.3 unchanged: `isCuid` first, then a lookup that
is a verification and never a fallback, and the primary key as the guard for two racing sends.
ws-server already imports `@paralleldrive/cuid2` in three files.

### 5.4 What the append lane gains

The overview's table also refuses an append to a conversation that is gone or is someone else's.
The first is already an error today (the update throws and `chat.ts:131` reports it). The second is
not checked at all today (§8, item 2). Fixing it is independent of this migration and can ship
first.

### 5.5 Title generation stays where it is

Overview §7 moves title generation ahead of persist. I would leave that out of this migration:

- it puts provider calls before the user's message is saved, against the standing rule that the
  message is persisted before any provider is called
- it delays the create by the title call, which stretches the unbound window in §4 from one round
  trip to seconds
- the URL goal does not need it

With the ack in place it can be revisited on its own later.

---

## 6. Blast radius

Assuming C on the client and (b) on the server.

### 6.1 `apps/web`

| file | change |
|---|---|
| `state/chat/store-registry.ts` | **delete**: the pending branch of `resolveStore`, `rekeyBegin`, `recoupleIfInFlight`, `setRekeyHandler`, the `ChatRekey*` types (about 80 of 262 lines). **add**: the set of unacknowledged ids with a subscribe, and routing for the ack |
| `state/chat/store.ts` | delete `urlTransitionInFlight`, `setUrlTransitionInFlight`, `setConversationId`, `isAwaitingRealId`. `isNewChat` derives from the frame type at `:189` |
| `state/chat/store-types.ts` | `ChatStatus` loses `urlTransitionInFlight`. `"awaiting-id"` is renamed or folded, since `isEvictable` still needs a send-to-first-chunk phase |
| `context/ai-chat-context.tsx` | delete the rekey effect (`:138`) and its `router.replace`. Path-sync adopts "no conversation" on `/` and loses the flag half of its bail. `isNewChat` (`:215`) and `isWaitingForRealId` (`:230`) need a new source or go |
| `hooks/use-send-chat.ts` | the new-chat branch: mint, resolve the store for the id, build `ai_chat_request_new`, begin the send, set the active id, push the URL |
| `ui/chat/chat-input/index.tsx` | delete the home branch of `handleSend` (`:398` to `:434`) and the `router.replace` at `:314`. `registerAssets` takes its id from `PathnameContext` |
| `ui/chat/dynamic/index.tsx` | hydrate by the active id. The `"new-chat"` comparisons at `:173` and `:219` become null checks. The `sessionStorage` restore effect (`:154`) loses its writer. `_handlePromptClick` keeps its queue and loses its navigation |
| `context/pathname-context.tsx` | `conversationId` becomes the bound id. The `console.log` at `:41` is a note about watching `history.state` during the deception and has nothing left to watch |
| `utils/chat-ws-client.ts` | the two new frame names in `EVENT_TYPES` and the handler map |
| `orm/user-message-service.ts`, the two history routes | absent or not yours answers 404 (§3.4) |
| `hooks/use-conversation-messages.ts` | 404 is final |
| `next.config.ts` | optional: redirect `/chat/new-chat` to `/` |
| `context/stt-context.tsx` | optional: move onto the shared cuid loader (overview §4) |
| `tests/store.test.ts`, `tests/attachment-registry-store.test.ts` | 17 lines between them name the sentinel or the rekey |
| new: a shared cuid loader | overview §4, unchanged |

Not touched: `context/asset-context.tsx`, `context/attachment-registry-context.tsx`,
`ui/navigation-sync`, `state/attachments/store.ts`, `lib/helpers.ts` (draft ids keep both forms),
`ui/chat/sidebar` (its guard at `:76` already handles "no conversation"), `ui/chat/chat-feed` (the
façade keeps handing it a boolean).

Three of those edits remove lines you wrote for the current flow: the home branch in `handleSend`,
the restore effect in `dynamic`, and the note in `pathname-context`. I would list them again at the
time rather than delete them in passing.

### 6.2 `apps/ws-server`

| file | change |
|---|---|
| `resolver/dispatch.ts` | the frame in three places (§5.1) |
| `resolver/chat.ts` | `handleAIChat` accepts both events: persist branch, `isNewChat`, the ack. About 15 lines in the hot handler |
| `prisma/chat-request.ts`, or a new file in the same chain | the new-lane entry: validate, look up, pick the create |
| the new-lane creates | 4 to 8 methods (§5.3) |
| `types/index.ts` | their props |

Not touched: the 8 existing creates, the 8 updates, `handleAiChatResponse`, the asset handlers,
the attachment registry, the dictation lane, every provider, redis.

### 6.3 `packages/types`

`contract/ai-chat-events.ts` gains the request type (the derived line in overview §5) and the ack.
`contract/index.ts` gains both in the event union. These are your files.

### 6.4 Nothing

`packages/cli`, `packages/db` (no schema change, no migration), `packages/redis-service`,
`packages/storage-s3`.

---

## 7. An order that keeps every step shippable

Revised from overview §11.

1. **Web API**: 404 for an absent or foreign conversation, with the ownership filter. Independent
   of everything else.
2. **Server lane**: contract types, dispatch, the new-lane persist, the ack. Nothing sends the
   frame yet. Deploy the ws-server.
3. **Client groundwork**, with the sentinel route still in place: the cuid loader, the façade
   dropping to "no conversation" on `/`, the composer reading `PathnameContext`, hydration by the
   active id. The only observable change is that uploads on `/` stop registering against the last
   conversation visited.
4. **Client switch**: the send path mints, sends the new frame and pushes the URL. The bound id
   and the ack routing land here. The handoff and the three navigations go.
5. **Client deletion**: the rekey, the flag, the handler, the tests.
6. Later or never: the sentinel lane stays for the CLI.

Step 4 is the one to prototype before committing to C. What to watch on dev with a live stream:

- the push at send does not remount the composer or the feed
- a refresh during the stream lands on the conversation
- back to `/` and forward again
- a refused create (send the same id twice from the console)
- an upload dropped straight after pressing send
- two tabs each starting a chat

---

## 8. Found while reading

These exist today and do not depend on this work. All read from code unless marked.

1. **The free-tier guard does not stop the request.** `handleFreeMsgQuota` sends its error and
   returns (`chat-utils.ts:294`), but `handleAIChat` does not look at the result (`chat.ts:81`) and
   goes on to persist and dispatch. An over-quota user is told they are limited and the request
   runs anyway. For a new chat the client then drops the chunks, because the errored store is no
   longer awaiting an id.
2. **Appending does not check ownership.** The 8 update methods use
   `where: { id: conversationId }` (for example `chat-request-workup.ts:145` and `:196`). A request
   carrying another user's conversation id adds a message to that conversation. Ids are 24-character
   cuid2s, so this needs the id to be known.
3. **The history API does not check ownership either.** Both routes compare the session to the
   `userId` in the URL and then query by conversation id alone (`orm/user-message-service.ts:261`).
   A signed-in user who knows an id can read that conversation. The ws-server's own hydration does
   filter by user (`prisma/convo-hydration.ts:59`).
4. **Uploads on `/` can register against the previous conversation** (§3.5).
5. **An unknown conversation id gives a 500 and a blank page** (§3.4, run).

---

## 9. Decisions

| # | question | my recommendation |
|---|---|---|
| 1 | Route: A, B or C (§3.2) | C, with a prototype of step 4 first |
| 2 | A create ack frame, and its shape (§5.2) | yes. The shape is a contract decision and yours |
| 3 | Server: thread `id` through the live creates, or a new lane (§5.3) | new lane, with a single nested create |
| 4 | Title generation: move it now or leave it (§5.5) | leave it |
| 5 | The 12-13 attachment gap: patch now or fold in | fold in. Under C it closes with no patch of its own. Under A it would need one |
| 6 | `/chat/new-chat` as a URL after the switch | redirect to `/` |
| 7 | The ownership checks in §8 | fix both ahead of this work, as step 1 and beside it |
| 8 | The quota guard in §8 | separate fix, any time |
