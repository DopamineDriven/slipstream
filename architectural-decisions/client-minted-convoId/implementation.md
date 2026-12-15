# Client-minted conversation ids: implementation (2026-12-13)

Third document in this folder. `overview.md` is the idea, `analysis.md` is the blast radius, this is
what the code would look like, area by area.

**Status, 2026-12-14: both steps are built in the working tree and run on dev. Nothing is
committed.** The snippets below are the sketches they were built from, with line numbers from
2026-12-13. Where the build differs from a sketch, this list wins:

| section | as built |
|---|---|
| §2, §3.1 to §3.3 | as sketched. `isNewChat` is a required field in the contract, and the server still treats a missing one as false and falls back to the sentinel |
| §4.1 | `lib/cuid.ts`, as sketched |
| §4.8 | the store (`state/conversation-id/store.ts`) and provider (`context/conversation-id-context.tsx`) exist, mounted in `app/(chat)/layout.tsx`. The bound id is computed inside `PathnameContext` from that store, so assets and dictation needed no edit and there is no separate path-sync leaf or hook |
| §4.5 | the send takes the pre-minted id, pushes `/chat/<id>`, and switches the façade to the new store itself, in the same batch as the active id. The sketch left that to path-sync; doing it directly avoids a blank frame and is safe because the store is already streaming |
| §4.6 | the composer no longer pushes any URL. Uploads take their id from `PathnameContext`, which is the bound id |
| §4.7 | unchanged from step one. The registry's `bornHere` is marked at the mint as well as at the rekey |
| §4.2, §4.3, §4.4 | the rekey, `urlTransitionInFlight` and the façade's handler are still in the code. No web send uses the sentinel any more, so they never run. Deleting them is a follow-up |
| §3.4, §3.5, §4.10, §4.11 | not built: the ownership filter, the id registry and delete event, the 404 handling, the old-URL redirect |
| CLI | not touched. It has one type error until it sends the flag, and works at runtime through the sentinel fallback |

Run on dev for step two: a new chat with an attachment, a follow-up with an attachment, New chat,
back and forward, the sequence that leaked messages in step one, and a hard reload. The URL was
final 72 ms after send, the frame carried the same id with `isNewChat: true`, and the database row
has that id. Uploads said `"new-chat"` before the first chunk and the real id after it.

It follows the shape settled on 2026-12-13, which is simpler than `analysis.md` §9 on the wire:

| piece | here |
|---|---|
| route | mint at send, move the URL with a native `pushState`, then send, all in one handler |
| request | the existing `ai_chat_request`: the minted id in `conversationId`, plus `isNewChat: true` |
| server | proceeds as usual and passes the id into its existing creates |
| "the row exists" signal | the first frame for the id, as today. §4.2 says what an ack frame would add |
| title generation | untouched |

There is no new frame, no lookup before the create, and no change to dispatch or the ws client
lists.

**Reading order.** There are two steps, and the document describes them in the opposite order to
the one they would be built in:

| step | what it is | where |
|---|---|---|
| one | stop doing real route changes during a new chat. No minting, no server change | §7 |
| two | the client mints the id, so the URL is final at send and the store never changes key | §2 to §6 |

Read §7 first. §2 to §6 assume it has landed.

---

## 1. The flow, before and after

### Today

```mermaid
sequenceDiagram
    participant C as Composer on /
    participant R as Next router
    participant S as Chat store registry
    participant W as ws-server

    C->>R: router.push("/chat/new-chat") + sessionStorage handoff
    Note over R: param changes, loading.tsx shows, composer remounts
    C->>W: ai_chat_request { conversationId: "new-chat" }
    W->>W: persist (id from the schema default)
    W->>W: title generation
    W-->>S: first ai_chat_chunk { conversationId: realId, title }
    S->>S: rekeyBegin: move store, history.replaceState, flag on
    W-->>S: ai_chat_response (done)
    S->>R: router.replace("/chat/realId")
    Note over R: param changes again, loading.tsx shows again
```

### Proposed

```mermaid
sequenceDiagram
    participant C as Composer on /
    participant S as Chat store registry
    participant W as ws-server

    C->>C: id = (await loadCuid2())()
    C->>C: history.pushState("/chat/" + id)
    Note over C: URL and usePathname() move. No navigation, no remount.
    C->>S: getOrCreate(id).beginSend(...) and markMinted(id)
    C->>W: ai_chat_request { conversationId: id, isNewChat: true }
    W->>W: persist as usual, id passed into the create
    W->>W: title generation (unchanged)
    W-->>S: first ai_chat_chunk { conversationId: id, title }
    S->>S: the row exists, bound id flips from "new-chat" to id
    W-->>S: ai_chat_response
    Note over C,S: nothing else happens to the URL or the router
```

`router.push` is not the shallow move here: to the same `[conversationId]` route it changes the
param, suspends into `loading.tsx` and remounts the composer. `history.pushState` is. Run on dev,
it left the composer the same DOM node (`analysis.md` §3.1).

### What each reader sees, moment by moment

| moment | URL | façade active id | bound id (assets, dictation) | history fetch |
|---|---|---|---|---|
| composing on `/` | `/` | none | `"new-chat"` | none |
| sent, before the first chunk | `/chat/<id>` | `<id>` | `"new-chat"` | none |
| after the first chunk | `/chat/<id>` | `<id>` | `<id>` | none (minted in this tab) |
| after a reload | `/chat/<id>` | `<id>` | `<id>` | yes |

---

## 2. Contract (`packages/types`)

One optional field in `contract/ai-chat-events.ts`. The boolean already exists on both sides, each
deriving its own from the sentinel (`ws-server/src/types/index.ts:563`, `web` `store.ts:189`). This
puts it on the wire.

```diff
 export type AIChatRequest = {
   type: "ai_chat_request";
   conversationId: string;
+  isNewChat?: boolean;
   prompt: string;
```

`conversationId` keeps the two meanings it has today for anyone who omits the flag: the sentinel, or
an existing id. With the flag it is the id to create under.

---

## 3. Server (`apps/ws-server`)

Dispatch does not change: same frame, same handler.

### 3.1 Resolver: the flag, with the sentinel as the fallback

`resolver/chat.ts`. `isNewChat` is declared today at line 170, after the persist. It moves above
`reqObj` so the persist receives it, and the declaration at 170 goes.

```diff
+    // the client says so, or the sentinel does (the CLI, a tab on an older bundle)
+    const isNewChat =
+      event.isNewChat === true || conversationIdInitial.startsWith("new-chat");
+
     const reqObj = {
       userId,
       batchId,
       conversationId: conversationIdInitial,
+      isNewChat,
       prompt,
```

```diff
-    const isNewChat = conversationIdInitial.startsWith("new-chat"),
-      msgs = res.messages satisfies MessageSingleton<true>[],
+    const msgs = res.messages satisfies MessageSingleton<true>[],
```

Everything below reads the same `isNewChat` it reads today: the registry rekey at 188, the
`conversation:created` publish at 297, and `commonProps` for the providers.

The two error frames sent before a row exists (the quota guard, and the persist catch at line 136)
already echo `conversationIdInitial`. That is now the minted id, so they reach the right store on
the client with no change.

### 3.2 Persist: four branch points, eight calls

`prisma/chat-request.ts`. The flag decides the branch. The id goes into the create only when it is
not the sentinel, so the sentinel lane still leaves it to the schema default.

```diff
+import { isCuid } from "@paralleldrive/cuid2";
...
     const { keyId, apiKey } = await this.handleApiKeyLookup(provider, userId);
     const { model, topP, maxTokens, systemPrompt, temperature } = data;
+    const isNewChat = data.isNewChat === true || this.isNewChat(conversationId);
+    // the sentinel leaves the id to the schema default; a minted id is used as sent
+    const id = this.isNewChat(conversationId) ? undefined : conversationId;
+    // client input headed for a primary key
+    if (isNewChat && typeof id !== "undefined" && !isCuid(id)) {
+      throw new Error(`malformed conversation id ${id}`);
+    }
```

The throw lands in the resolver's existing persist catch, the same place a malformed id ends up
today.

The three `isNewChat(conversationId)` checks (lines 56, 145, 235) and the literal at 306 read the
flag, and each of the eight create calls gains the id:

```diff
-      if (this.isNewChat(conversationId)) {
+      if (isNewChat) {
         if (typeof batchId !== "undefined") {
           /** CREATE, WITH ATTACHMENTS, WITH AUDIO GEN */
           return await this.createWithAttachmentsWithAudioGen({
+            id,
             batchId,
```

```diff
-    if (conversationId === "new-chat" && model) {
+    if (isNewChat && model) {
```

No lookup precedes the create. A cuid2 will not collide, and if the same id ever arrives twice the
primary key refuses the second create.

### 3.3 The creates: one field each

The eight creates in `chat-request-workup.ts`, `-audio.ts`, `-video.ts` and `-img-gen.ts`, and their
props types in `types/index.ts`. `undefined` is treated as omitted, so the sentinel lane is
unchanged.

```diff
 export type CreateSansAttachmentsProps = {
+  id?: string;
   prompt: string;
```

```diff
   protected async createSansAttachments({
+    id,
     apiKey,
     create,
     ...
   }: CreateSansAttachmentsProps) {
     const convo = await this.prismaClient.conversation.create({
       data: {
+        id,
         userId,
         userKeyId: keyId,
         conversationSettings: { create }
       }
     });
     const p = await this.prismaClient.conversation.update({
       where: { id: convo.id },
```

One thing changes in meaning, not in code. Each create is two statements. If the second fails
today, an empty row is left under an id nobody holds. With a minted id the leftover row owns the
client's id, and a retry of that chat hits the primary key. It is rare. Wrapping the pair in
`$transaction` closes it without changing either statement.

### 3.4 Not part of this, worth doing beside it

The append lane's eight updates use `where: { id: conversationId }`. Adding the owner makes a
foreign id fail the same way a missing one does:

```diff
-      where: { id: conversationId },
+      where: { id: conversationId, userId },
```

### 3.5 Optional: a conversation id registry

An in-memory set per user of the conversation ids that exist. It lets the server check what a
frame claims before any write, and it checks ownership on an append for free, because a foreign id
is never in your set. It does not replace the flag: the frame still has to say which one the client
meant. This makes that statement checkable.

**Lifecycle**, in the registry pattern the attachment registry already follows:

| stage | where | what |
|---|---|---|
| populate | connection established | one query for the user's ids, replacing the set |
| write-through | `handleAIChat`, right after the persist returns | a new conversation's id is added |
| reconcile | the next connect | the set is rebuilt, which drops ids deleted since |

```ts
// the prisma chain, beside attachmentRegistry
  /** userId → ids of that user's conversations: filled at connect, written through at every create */
  public conversationIdRegistry = new Map<string, Set<string>>();

  public async hydrateConversationIdRegistry(userId: string) {
    const rows = await this.prismaClient.conversation.findMany({
      where: { userId },
      select: { id: true }
    });
    this.conversationIdRegistry.set(userId, new Set(rows.map(row => row.id)));
  }
```

```ts
// resolver, where the connection is established
    void this.wsServer.prisma.hydrateConversationIdRegistry(userId);
```

**The check**, in `handleAIChat` before the persist. A hit is trusted. A miss asks the database,
because the set may not be hydrated yet, and another process could have created the row.

```ts
    const known =
      this.wsServer.prisma.conversationIdRegistry
        .get(userId)
        ?.has(conversationIdInitial) === true;

    if (isNewChat && known) {
      // the frame says new, the id already exists: refuse before any write
      ws.send(JSON.stringify({ /* ai_chat_error, "conversation id already in use" */ }));
      return;
    }
    if (!isNewChat && !known) {
      const owned = await this.wsServer.prisma.conversation.findUnique({
        where: { id: conversationIdInitial, userId },
        select: { id: true }
      });
      if (!owned) {
        // gone, or someone else's: one answer for both
        ws.send(JSON.stringify({ /* ai_chat_error, "conversation not found" */ }));
        return;
      }
      this.wsServer.prisma.conversationIdRegistry
        .getOrInsertComputed(userId, () => new Set<string>())
        .add(conversationIdInitial);
    }
```

The sentinel passes straight through: `"new-chat"` is never in a set, and the flag is true.

**The write-through**, downstream of the persist, beside the attachment registry move at line 188.
It sits in the resolver, not inside the create methods.

```ts
    if (isNewChat) {
      this.wsServer.prisma.conversationIdRegistry
        .getOrInsertComputed(userId, () => new Set<string>())
        .add(conversationId);
    }
```

**What each combination does:**

| the frame says | id in the user's set | outcome |
|---|---|---|
| new | yes | refused before any write |
| new | no | created. The primary key is still the final guard. The id joins the set |
| append | yes | appended |
| append | no | one query. Found and yours: it joins the set and the append goes ahead. Otherwise refused |

**Where it can be stale:**

| case | the set says | effect |
|---|---|---|
| created through this server (web or CLI) | exists | none: the write-through covers it |
| deleted through the web app's API route | gone, once the client reports it (below) | none |
| deleted, and the report never arrived | still exists, until the next connect | the append reaches the database and fails there, as it does today |
| created by a second server task, if there ever is one | does not exist | the miss falls through to the database |

**Deletes.** The web app deletes a conversation through its own API route, so the server has to
be told. One small frame, client to server, sent after the delete succeeds.

```ts
// packages/types, contract
export type ConversationDeletedByUser = {
  type: "conversation_deleted_by_user";
  conversationId: string;
};
```

```diff
 // apps/web/src/hooks/use-conversations.ts, after the DELETE comes back ok
       if (!response.ok) throw new Error("Delete failed");
+      sendEvent("conversation_deleted_by_user", {
+        type: "conversation_deleted_by_user",
+        conversationId: id
+      });
```

```ts
// ws-server resolver
  protected handleConversationDeletedByUser(
    event: EventTypeMap["conversation_deleted_by_user"],
    _ws: WebSocket,
    userId: string
  ) {
    this.wsServer.prisma.conversationIdRegistry
      .get(userId)
      ?.delete(event.conversationId);
    // the same delete leaves a bucket behind in the attachment registry
    this.wsServer.prisma.attachmentRegistry
      .get(userId)
      ?.delete(event.conversationId);
  }
```

`use-conversations.ts` does not use the socket today, so it gains `sendEvent` from
`useChatWebSocketContext()`.

The server does not verify the claim. It only touches the sender's own set, and an id removed while
its row still exists is found again by the next append's fall-through. No ack is needed: the client
has nothing to do with the answer.

Being a new frame name, it goes in the same places any frame does: the contract union, the
server's `EVENT_TYPES`, `routeEvent` and `wsServer.on`, and the web client's two lists. An older
server drops the unknown frame, which only means the id lingers.

With one server task the set is then exact for creates and for deletes. The one way it can lag is a
report that never arrives, and that direction is harmless.

With this in place the ownership filter in §3.4 is a second line of defence instead of the only one.

---

## 4. Web (`apps/web/src`)

### 4.1 The cuid loader (new file)

`lib/cuid.ts`, as overview §4 has it. `stt-context.tsx:203` can move onto it later.

```ts
let cuid2: Promise<() => string> | undefined;

export function loadCuid2() {
  cuid2 ??= import("@paralleldrive/cuid2")
    .then(t => t.createId)
    .catch((err: unknown) => {
      cuid2 = undefined;
      throw err;
    });
  return cuid2;
}
```

### 4.2 Registry: the rekey goes

`state/chat/store-registry.ts`.

The registry holds no new state. The map of minted ids lives in the conversation id store (§4.8),
and the registry only tells it when a row exists.

Routing. A chunk or a response for the id means the persist ran, which is the same moment the
rekey fires today. An error is the one frame that can arrive either side of the persist: the two
sent before it carry the placeholder `userMsgId`, every provider error carries the real one.

```diff
   private route(evt: ChatWsEvent) {
     switch (evt.type) {
       case "ai_chat_chunk":
+        conversationIdStore.settle(evt.conversationId);
         this.resolveStore(evt.conversationId)?.applyChunk(evt);
         break;
       case "ai_chat_response": {
         const store = this.resolveStore(evt.conversationId);
         if (store === null) break;
+        conversationIdStore.settle(evt.conversationId);
         store.applyResponse(evt);
-        if (evt.done) this.recoupleIfInFlight(store, evt.conversationId);
         break;
       }
       case "ai_chat_error": {
         const store = this.resolveStore(evt.conversationId);
         if (store === null) break;
+        // a real userMsgId means the message was saved before the failure
+        if (evt.userMsgId !== "no-msg-id-yet") {
+          conversationIdStore.settle(evt.conversationId);
+        }
         store.applyError(evt);
-        this.recoupleIfInFlight(store, evt.conversationId);
         break;
       }
```

`resolveStore` loses its second half:

```diff
   private resolveStore(conversationId: string) {
     const existing = this.stores.get(conversationId);
-    if (existing) {
-      this.touch(conversationId);
-      return existing;
-    }
-    const pending = this.stores.get("new-chat");
-    if (
-      pending !== undefined &&
-      conversationId !== "new-chat" &&
-      pending.isAwaitingRealId()
-    ) {
-      this.rekeyBegin(pending, conversationId);
-      return pending;
-    }
-    return null;
+    if (!existing) return null;
+    this.touch(conversationId);
+    return existing;
   }
```

Deleted outright: `rekeyBegin`, `recoupleIfInFlight`, `setRekeyHandler`, `rekeyHandler`,
`ChatRekeyPhase`, `ChatRekeyEvent`, `ChatRekeyHandler`.

**What an ack frame would add.** The first chunk arrives only after title generation, so for a few
seconds the row exists while the client still says `"new-chat"`. An upload dropped in that stretch
registers unbound and joins the next message by batch. That works, with one loose end: the server
moves registry rows out of the unbound bucket only on a new chat (`resolver/chat.ts:188`), so that
row would stay in the `"new-chat"` bucket until restart. Either of these closes it:

- run that registry move whenever the send carries a batch, not only on a new chat
- send a small ack right after the create, and settle on that instead of on the first chunk. It
  would also replace the `userMsgId` test above with a plain flag.

### 4.3 Store

`state/chat/store.ts`. The request type does not change. The store reads the flag instead of
comparing against the sentinel.

```diff
-    this.isNewChat = request.conversationId === "new-chat";
-    this.phase = this.isNewChat ? "awaiting-id" : "streaming";
+    this.isNewChat = request.isNewChat === true;
+    this.phase = "streaming";
```

Deleted: the `urlTransitionInFlight` field and its line in `buildStatus` and `statusEqual`,
`setUrlTransitionInFlight`, `setConversationId`, `isAwaitingRealId`, and `"awaiting-id"` in
`isEvictable` and in `ChatStreamPhase` (`store-types.ts`). `ChatStatus` loses
`urlTransitionInFlight`.

### 4.4 Façade

`context/ai-chat-context.tsx`. The path becomes the only thing that moves the active id.

```diff
-  // The React-bound half of the router deception ...
-  useEffect(() => {
-    chatStoreRegistry.setRekeyHandler(event => {
-      if (event.phase === "decoupled") {
-        setActiveConversationId(event.conversationId);
-      } else {
-        router.replace(`/chat/${event.conversationId}`, { scroll: false });
-      }
-    });
-    return () => chatStoreRegistry.setRekeyHandler(null);
-  }, [router]);
```

```diff
   useEffect(() => {
-    if (status.isStreaming || status.urlTransitionInFlight) return;
+    if (status.isStreaming) return;
     const pathId = pathParser(pathname).conversationId ?? null;
-    if (pathId && pathId !== activeConversationId) {
-      setActiveConversationId(pathId);
+    // "/" has no id: the façade drops to no conversation there. The lightbox
+    // and settings paths have no id either, but sit over a chat and keep it
+    const next = pathId ?? (pathname === "/" ? null : activeConversationId);
+    if (next !== activeConversationId) {
+      setActiveConversationId(next);
     }
-  }, [pathname, activeConversationId, status.isStreaming, status.urlTransitionInFlight]);
+  }, [pathname, activeConversationId, status.isStreaming]);
```

```diff
-        isNewChat: status.urlTransitionInFlight,
+        // true through the first response of a chat born in this tab
+        isNewChat: status.isNewChat && status.isStreaming,
...
-        isWaitingForRealId: store.isAwaitingRealId(),
```

The send does not set the active id itself. It pushes the URL, `usePathname()` follows, and this
effect adopts the id. On `/` the façade's store is the empty placeholder, which is never streaming,
so the bail does not block the adoption.

### 4.5 The send path

`hooks/use-send-chat.ts`. The hook gains one argument, the façade's `activeConversationId`, where
`null` means the composer is on `/`. Today's body builds the request and the optimistic bubble from
line 135 and sends at 223. There are three cases:

| case | id | `isNewChat` | URL |
|---|---|---|---|
| on `/` | minted now | `true` | pushed |
| in a chat minted here whose create never landed (a retry) | the same id | `true` | already there |
| any other conversation | its id | omitted | unchanged |

```ts
      if (activeConversationId !== null) {
        // lines 135 to 226 as they are, with one field added to the request:
        //   isNewChat: conversationIdStore.isUnpersisted(activeConversationId) || undefined
        return;
      }
      // minted ahead by the layer in §4.8, so nothing is awaited here
      const conversationId = conversationIdStore.take();
      if (conversationId === undefined) return; // the cuid chunk never loaded: the prompt stays put

      // the shallow move: the URL and usePathname() change, the router does
      // not, so nothing suspends or remounts
      window.history.pushState(null, "", `/chat/${conversationId}`);

      const target = chatStoreRegistry.getOrCreate(conversationId);
      conversationIdStore.markMinted(conversationId);

      // the same fields the append lane builds (written out, not spread, in
      // the real thing); the optimistic bubble and its attachments carry the
      // minted id
      const request = {
        ...requestFields,
        type: "ai_chat_request",
        conversationId,
        isNewChat: true
      } satisfies AIChatRequest;

      target.beginSend(request, optimisticUser);
      sendEvent("ai_chat_request", request);
      startNewBatch();
      rotateSttBatch();
```

Push, then send, in one synchronous handler. The id was minted before the user typed anything, and
taking it mints the next one.

### 4.6 Composer

`ui/chat/chat-input/index.tsx`. The home branch of `handleSend` (lines 398 to 434) goes, so home
falls through to the same `onUserMessage` call every other send uses.

```diff
-      if (isHome) {
-        try {
-          sessionStorage.setItem("chat.initialPrompt", composed);
-          ... chat.initialAttachments, chat.initialAttachmentsBatchId ...
-        } catch (err) {
-          console.log(err);
-        }
-        router.push(`/chat/new-chat`, { scroll: false });
-        setIsSubmitting(false);
-        isLockedRef.current = false;
-        return;
-      }
       try {
         const optimistic = attachmentsRef.current;
```

Because the composer no longer remounts, `attachmentsRef.current` still holds the previews here, so
a new chat's first bubble gets its attachments the way an existing conversation's does.

The id an upload registers under comes from the conversation id layer (§4.8).
`isHome` loses its three readers in this file (lines 314, 398 and the dependency at 477), so it can
leave the destructure once they are gone:

```diff
   const { isHome } = usePathnameContext();
+  const boundConversationId = useBoundConversationId();
...
-        const convId = activeConversationId ?? "new-chat";
-        assetUpload.registerAssets(created, convId, "PASTED");
+        assetUpload.registerAssets(created, boundConversationId, "PASTED");
```

And in the initial-prompt effect (line 314):

```diff
     if (autoSubmitInitialPrompt) {
-      if (isHome) router.replace("/chat/new-chat", { scroll: false });
       requestAnimationFrame(() => formRef.current?.requestSubmit());
     }
```

### 4.7 The chat surface

`ui/chat/dynamic/index.tsx`. Hydration follows the active id, not the route param, since the param
stays `home` after the push. A conversation minted in this tab never fetches: its store already
holds every message, and a fetch mid-stream would bring in the real user row beside the optimistic
one.

```diff
+  const mintedHere = useSyncExternalStore(
+    conversationIdStore.subscribe,
+    () =>
+      activeConversationId !== null &&
+      conversationIdStore.wasMintedHere(activeConversationId),
+    () => false
+  );
   const historyConversationId =
-    conversationId === "new-chat" || conversationId === "home"
-      ? undefined
-      : conversationId;
+    activeConversationId === null || mintedHere
+      ? undefined
+      : activeConversationId;
```

The queued-prompt machinery stays. Its guards change from the sentinel to "no conversation", and
its navigation goes:

```diff
     if (
-      activeConversationId !== "new-chat" ||
+      activeConversationId !== null ||
       !queuedPrompt ||
-      processedRef.current ||
-      isWaitingForRealId
+      processedRef.current
     ) {
       return;
     }
```

```diff
       if (isHome) {
-        try {
-          sessionStorage.setItem("chat.initialPrompt", prompt.trim());
-        } catch (err) {
-          console.log(err);
-        } finally {
-          router.push("/chat/new-chat", { scroll: false });
-        }
       }
       setQueuedPrompt(prompt.trim());
```

The `sessionStorage` restore effect (lines 154 to 166) has no writer left.

### 4.8 The conversation id layer (new)

One small layer above every provider that reads a conversation id. It owns the mint and the bound
id. `PathnameContext` stays as it is.

**Where it sits** (`app/(chat)/layout.tsx`):

```diff
     <ChatWebSocketProvider user={session.user}>
+      <ConversationIdProvider>
         <ModelSelectionProvider>
           <ApiKeysProvider>
             <SettingsDrawerProvider>
               <AssetProvider userId={session.user.id}>
                 <STTProvider userId={session.user.id}>
```

**The store** (`state/conversation-id/store.ts`). React-free, one per client runtime, like
`chatStoreRegistry`. Never touched during server render.

```ts
type Listener = () => void;

export class ConversationIdStore {
  /** the id in the URL, written by the childless leaf below; null on "/" */
  private pathId: string | null = null;
  /** ids minted in this tab → whether the server has persisted the conversation */
  private readonly minted = new Map<string, boolean>();
  /** minted ahead so the send never awaits; handed out once */
  private nextId: string | undefined = undefined;
  private mint: (() => string) | undefined = undefined;
  private readonly listeners = new Set<Listener>();

  public readonly subscribe = (listener: Listener) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** what a pre-send upload or recording belongs to */
  public readonly getBound = () =>
    this.pathId === null || this.minted.get(this.pathId) === false
      ? "new-chat"
      : this.pathId;
  public readonly getServerBound = () => "new-chat";

  /** minted here and not yet persisted: no row exists to reference */
  public readonly isUnpersisted = (conversationId: string) =>
    this.minted.get(conversationId) === false;
  /** minted here at all: the chat store already holds every message */
  public readonly wasMintedHere = (conversationId: string) =>
    this.minted.has(conversationId);

  public setPath(pathId: string | null) {
    if (this.pathId === pathId) return;
    this.pathId = pathId;
    this.notify();
  }

  /** once the cuid chunk is in, minting is synchronous */
  public setMinter(mint: () => string) {
    this.mint = mint;
    this.nextId ??= mint();
  }

  public take() {
    const id = this.nextId;
    this.nextId = this.mint?.();
    return id;
  }

  public markMinted(conversationId: string) {
    this.minted.set(conversationId, false);
    this.notify();
  }

  public settle(conversationId: string) {
    if (this.minted.get(conversationId) !== false) return;
    this.minted.set(conversationId, true);
    this.notify();
  }

  private notify() {
    for (const listener of this.listeners) listener();
  }
}

export const conversationIdStore = new ConversationIdStore();
```

**The provider and its hook** (`context/conversation-id-context.tsx`):

```tsx
const ConversationIdContext = createContext<ConversationIdStore | undefined>(
  undefined
);

export function ConversationIdProvider({
  children
}: Readonly<{ children: ReactNode }>) {
  // an effect, never render: render also runs on the server and twice under
  // StrictMode. setMinter keeps the first id if it runs twice.
  useEffect(() => {
    void loadCuid2().then(createId => conversationIdStore.setMinter(createId));
  }, []);

  return (
    <ConversationIdContext.Provider value={conversationIdStore}>
      <ConversationPathSync />
      {children}
    </ConversationIdContext.Provider>
  );
}

/** childless leaf: the route hook lives here, so the provider never re-renders for a navigation */
function ConversationPathSync() {
  const pathname = usePathname();
  useEffect(() => {
    conversationIdStore.setPath(pathParser(pathname).conversationId ?? null);
  }, [pathname]);
  return null;
}

export function useBoundConversationId() {
  const store = useContext(ConversationIdContext);
  if (!store) {
    throw new Error(
      "useBoundConversationId must be used within ConversationIdProvider"
    );
  }
  return useSyncExternalStore(
    store.subscribe,
    store.getBound,
    store.getServerBound
  );
}
```

**What is stable, and when anything changes:**

| piece | identity | changes when |
|---|---|---|
| the context value | the store, one object for the life of the tab | never |
| the provider | no state, no route hook | never re-renders on its own |
| the pre-minted id | a field on the store, not React state | on `take()`, and nothing renders from it |
| `useBoundConversationId()` | a string snapshot | the path's id changes, or a minted id is persisted |
| a consumer that never calls the hook | untouched | never |

Nothing here subscribes to chunk frames, so a stream re-renders none of it.

**The readers.** Assets and dictation each change one line, and keep everything downstream of it:

```diff
 // context/asset-context.tsx:131 and context/stt-context.tsx:160
-  const { conversationId: pathConvId } = usePathnameContext();
+  const pathConvId = useBoundConversationId();
```

Only the send path (§4.5) calls `take()`. Nothing else can reach a minted id before its row exists.

### 4.9 The ws client

No change. There is no new frame name, so the parser list and the dispatch table stay as they are.

### 4.10 An id with no row

`orm/user-message-service.ts:256`. One answer for "absent" and "not yours".

```diff
   public async getConversationMessagesPage(
     conversationId: string,
+    userId: string,
     take = 25,
     cursorOrdinal?: number
   ) {
-    const convo = await this.prismaClient.conversation.findUniqueOrThrow({
-      where: { id: conversationId },
+    const convo = await this.prismaClient.conversation.findUnique({
+      where: { id: conversationId, userId },
       include: { ... }
     });
+    if (!convo) return null;
```

Both routes under `app/api/users/[userId]/chat/[conversationId]/`:

```diff
     const page = await prismaConversationService.getConversationMessagesPage(
       conversationId,
+      userId,
       CONVERSATION_PAGE_SIZE
     );
+    if (!page) {
+      return NextResponse.json({ error: "not found" }, { status: 404 });
+    }
     return NextResponse.json(page);
```

`hooks/use-conversation-messages.ts`: a 404 is final.

```diff
       errorRetryCount: 2,
       errorRetryInterval: 5000,
+      shouldRetryOnError: (err: Error) => !err.message.startsWith("HTTP 404"),
```

And in the surface, an id that was not minted here and has no row goes home:

```ts
  useEffect(() => {
    if (historyError?.message.startsWith("HTTP 404")) {
      router.replace("/", { scroll: false });
    }
  }, [historyError, router]);
```

### 4.11 The old URL

`next.config.ts`, optional. Nothing navigates to `/chat/new-chat` any more, but a bookmark might.

```ts
  async redirects() {
    return [{ source: "/chat/new-chat", destination: "/", permanent: false }];
  },
```

---

## 5. What disappears

| what | where |
|---|---|
| `"new-chat"` as a URL | three navigation sites, `next.config.ts` |
| `"new-chat"` as a store key | registry, store, `EMPTY_STATUS`, `ssrPlaceholderStore` |
| the rekey | `rekeyBegin`, `recoupleIfInFlight`, `setRekeyHandler`, the `ChatRekey*` types |
| the transition flag | `urlTransitionInFlight` in store, status, façade bail |
| the completion-time `router.replace` | façade |
| `isAwaitingRealId`, `isWaitingForRealId`, `"awaiting-id"` | store, façade, surface |
| the `sessionStorage` handoff | composer, surface: three keys, one writer, two readers |

What stays, on purpose: `"new-chat"` as the word for unbound in every asset, dictation and
attachment-registry path on both sides, the draft id format, the whole sentinel lane on the server,
and the CLI.

---

## 6. Order and what to watch

The order is `analysis.md` §7: web API, server lane, client groundwork, client switch, client
deletion. In terms of this document:

| step | sections | observable change |
|---|---|---|
| 1 | §4.10, §3.4 | an unknown id answers 404, a foreign one too |
| 2 | §2, §3.1 to §3.3 | none: nothing sends the flag |
| 3 | §4.1, the `null` half of §4.4, the id line of §4.6 | uploads on `/` stop registering against the last conversation |
| 4 | §4.2 (added half), §4.5, §4.6, §4.7, §4.8 | new chats have no loader and a truthful URL |
| 5 | §4.2 (deleted half), §4.3, the rest of §4.4, §4.11 | none |

Step 4 is the one to run on dev before trusting any of this:

- send from `/`: the composer and feed do not remount, the first bubble shows its attachments
- drop a file the moment after pressing send: it registers as `"new-chat"`, then joins the next message
- refresh mid-stream: the conversation loads from the API
- back to `/`, then forward
- send the same id twice from the console: the second create fails on the primary key and comes back as an error
- fail a create (bad id from the console): the chat stays unbound, and a retry reuses the id

---

## 7. Step one on its own: shallow navigation, no minting

**Status, 2026-12-14:** built in the working tree (four files) and run on dev against §7.8. Lint
and the web unit tests pass; the only type errors left in the web app come from the new required
`isNewChat` field, in files this step does not touch. Where the build differs from the first
sketch, the snippets below show what was built. The dev run found two problems, both fixed and
re-run: a stale tab title on `/` (§7.4) and one conversation's history landing in another's store
(§7.6).

A new chat touches the URL at three moments. Step one changes the first and removes the third. The
second, and the whole server, stay exactly as they are.

| moment | today | after step one |
|---|---|---|
| 1. you press send on `/` | a real route change to `/chat/new-chat`: the loader shows, the composer is rebuilt, and the prompt and attachments are carried across in `sessionStorage` | the URL changes to `/chat/new-chat` quietly, with `history.pushState`: no loader, the composer is untouched |
| 2. the first chunk arrives with the real id | the URL is swapped to `/chat/<realId>` quietly, and the chat's store moves from the key `new-chat` to the real id | the same |
| 3. the reply finishes | a real route change to `/chat/<realId>` so the router catches up: the loader shows again | nothing |

"Quietly" means the browser's own history call. The address bar and `usePathname()` change, Next's
router is not told, and so nothing reloads or remounts.

Never telling the router leaves two loose ends, and the rest of this section is mostly about tying
them off:

- The page's route param stays `home` for a chat started in this tab, so the chat surface has to
  take the conversation id from the URL instead of from that param (§7.6).
- Such a chat must not fetch its history, because the tab already holds every message (§7.5, §7.6).

Step two then changes moment 1 to use the real id, which makes moment 2 unnecessary.

**Untouched:** the server, the contract, the sentinel on the wire, the store's `"new-chat"` key, and
the rekey at the first chunk.

### 7.1 The flow

```mermaid
sequenceDiagram
    participant C as Composer on /
    participant S as Chat store registry
    participant W as ws-server

    C->>C: history.pushState("/chat/new-chat")
    Note over C: no navigation, no remount, the composer keeps its previews
    C->>W: ai_chat_request { conversationId: "new-chat" }
    W->>W: persist and title generation, as today
    W-->>S: first ai_chat_chunk { conversationId: realId, title }
    S->>S: rekeyBegin as today: move store, history.replaceState("/chat/realId")
    S->>S: realId joins the "born in this tab" set
    W-->>S: ai_chat_response (done)
    Note over C,S: the flag clears. No router.replace, so no loader.
```

The push at send is what keeps the back button right. The first chunk's `replaceState` then
replaces `/chat/new-chat`, leaving `/` and `/chat/<realId>` in history, the same two entries as
today.

### 7.2 What it delivers

| | today | after step one |
|---|---|---|
| loader at send | yes | no |
| composer remounts at send | yes | no |
| first bubble shows its attachments on a new chat | no | yes |
| `sessionStorage` handoff | three keys | gone |
| loader after the first response | yes | no |
| uploads on `/` after visiting a conversation | registered against that conversation | unbound |
| store changes key mid-stream | yes | yes (step two removes it) |
| URL is the real one | from the first chunk | from the first chunk (step two: from send) |

### 7.3 Composer

`ui/chat/chat-input/index.tsx`. The home branch of `handleSend` (lines 398 to 434) shrinks to one
line and stops returning, so home falls through to the same send as everywhere else.

```diff
       if (isHome) {
-        try {
-          sessionStorage.setItem("chat.initialPrompt", composed);
-          ... chat.initialAttachments, chat.initialAttachmentsBatchId ...
-        } catch (err) {
-          console.log(err);
-        }
-        router.push(`/chat/new-chat`, { scroll: false });
-        setIsSubmitting(false);
-        isLockedRef.current = false;
-        return;
+        // shallow: the URL and usePathname() move, the router does not
+        window.history.pushState(null, "", "/chat/new-chat");
       }
       try {
         const optimistic = attachmentsRef.current;
```

The initial-prompt effect (line 314) stops touching the URL. It submits the form, and `handleSend`
above does the one push:

```diff
     if (autoSubmitInitialPrompt) {
-      if (isHome) router.replace("/chat/new-chat", { scroll: false });
       requestAnimationFrame(() => formRef.current?.requestSubmit());
     }
```

Uploads keep taking their id from the façade's `activeConversationId`. After §7.4 that is `null` on
`/`, so they register as `"new-chat"` there with no change to these lines.

### 7.4 Façade

`context/ai-chat-context.tsx`. The rekey handler keeps its first half and loses the reconcile.

```diff
     chatStoreRegistry.setRekeyHandler(event => {
       if (event.phase === "decoupled") {
         setActiveConversationId(event.conversationId);
-      } else {
-        router.replace(`/chat/${event.conversationId}`, { scroll: false });
       }
     });
```

The title effect also changes. With no route change after a new chat, going back to `/` no longer
makes Next re-render the layout's `<title>`, so the tab kept the last conversation's title. The
effect now remembers the page's own title before its first override and puts it back on `/`.

Path-sync drops to "no conversation" on `/`, and only there. The lightbox and settings routes have
no id in their path either, but they sit over an open chat and must keep it. The bail stays as it
is, flag included.

```diff
     if (status.isStreaming || status.urlTransitionInFlight) return;
     const pathId = pathParser(pathname).conversationId ?? null;
-    if (pathId && pathId !== activeConversationId) {
-      setActiveConversationId(pathId);
+    const next = pathId ?? (pathname === "/" ? null : activeConversationId);
+    if (next !== activeConversationId) {
+      setActiveConversationId(next);
     }
```

### 7.5 Registry

`state/chat/store-registry.ts`. One set, filled at the rekey. It answers the question §4.8 later
answers with `wasMintedHere`.

```ts
  /** conversations that started in this tab: the store already holds every message */
  private readonly bornHere = new Set<string>();
  public readonly wasBornHere = (conversationId: string) =>
    this.bornHere.has(conversationId);
```

```diff
   private rekeyBegin(store: ChatStore, conversationId: string) {
     this.stores.delete("new-chat");
     this.lastAccess.delete("new-chat");
     this.stores.set(conversationId, store);
     this.touch(conversationId);
+    this.bornHere.add(conversationId);
```

### 7.6 The chat surface

`ui/chat/dynamic/index.tsx`. With no reconcile the route param stays `home` for a chat born here,
so hydration cannot follow the param. It reads the id off the store it is about to hydrate. A
conversation born in this tab never fetches: its store holds every message, and a fetch during a
later turn would bring in the real user row beside the optimistic one.

```diff
+  const storeConversationId = useChatStatus(store).conversationId;
   const historyConversationId =
-    conversationId === "new-chat" || conversationId === "home"
-      ? undefined
-      : conversationId;
+    storeConversationId === "new-chat" ||
+    chatStoreRegistry.wasBornHere(storeConversationId)
+      ? undefined
+      : storeConversationId;
```

The first build took the id from the façade's `activeConversationId`, and the dev run showed why
that is wrong. The façade swaps its store one commit after its active id. Going back from `/` to a
cached conversation paired that conversation's id with the idle `new-chat` store for one commit,
its cached pages were poured into that store, and the next new chat opened with the other
conversation's messages in it. Reading the id off the store makes the pair one object, so they
cannot disagree.

Left alone on purpose: the queued-prompt machinery. `_handlePromptClick` still does its real
navigation and its `sessionStorage` write, and the restore effect (lines 154 to 166) still reads
its keys. That path has no caller today and still works the old way, so it was not touched.

### 7.7 How step two builds on it

| step one | step two |
|---|---|
| `pushState("/chat/new-chat")` at send | the target becomes `/chat/<mintedId>` |
| `bornHere`, filled at the rekey | the `minted` map in the conversation id store, filled at the mint (§4.8) |
| the rekey at the first chunk | deleted, with the flag and the handler |
| the sentinel on the wire | the minted id plus `isNewChat: true` (§2, §3) |
| façade and surface changes | kept as they are |

Nothing in step one is thrown away except the set, which is renamed.

### 7.8 What to watch on dev

- send from `/` with an attachment: no loader, the composer keeps focus, the first bubble shows the chip
- the first response completes: no loader, the title stays
- back to `/`, forward again: the conversation is still there
- a second message in the same chat: one user bubble, not two
- New chat after that: the hero, an empty composer, and an upload there registers as `"new-chat"`
- refresh after the first chunk: the conversation loads from the API

This step has not been run. It uses the same `pushState` that was run on dev with no stream, and
the `replaceState` the live flow already makes mid-stream.

