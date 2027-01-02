# xAI memory tool definitions

Review draft for [`xai/responses-types.ts`](../../apps/ws-server/src/xai/responses-types.ts#L203). Each tool name determines its entire parameter schema. For example, a definition named `term_origin` must declare `term` and require it. The current `MemoryFunctionTool` accepts a search schema under that name.

## What xAI receives

| Function | TypeScript definition | Required arguments |
| --- | --- | --- |
| [`conversation_memory_search`](../../apps/ws-server/src/xai/user-store.ts#L77) | `ConversationMemorySearchTool` | `query` |
| [`conversation_memory_get_chunk`](../../apps/ws-server/src/xai/user-store.ts#L131) | `ConversationMemoryGetChunkTool` | The parser accepts `chunk_id` or the pair `conversation_id` and `ordinal`. |
| [`term_origin`](../../apps/ws-server/src/xai/user-store.ts#L168) | `TermOriginTool` | `term` |

The types below describe the tool declarations sent to xAI. Every entry in `properties` belongs in the declaration, even when a model may omit that argument from a call. All three builders currently send `strict: null` and omit `additionalProperties`. The optional `strict` field follows [`SlatherUserStoreTool`](../../apps/ws-server/src/xai/responses-types.ts#L98). The proposed change strengthens TypeScript checks and preserves the outgoing JSON.

## Replacement for `MemoryFunctionTool`

```ts
export type ConversationMemorySearchTool = {
  type: "function";
  name: "conversation_memory_search";
  description: string;
  parameters: {
    type: "object";
    properties: {
      query: {
        type: "string";
        description: string;
      };
      search_terms: {
        type: "string";
        description: string;
      };
      scope: {
        type: "string";
        enum: readonly ["current_conversation", "all_conversations"];
        description: string;
      };
      conversation_title: {
        type: "string";
        description: string;
      };
      max_results: {
        type: "number";
        description: string;
      };
      threshold: {
        type: "number";
        description: string;
      };
    };
    required: readonly ["query"];
  };
  strict?: boolean | null;
};

export type ConversationMemoryGetChunkTool = {
  type: "function";
  name: "conversation_memory_get_chunk";
  description: string;
  parameters: {
    type: "object";
    properties: {
      chunk_id: {
        type: "string";
        description: string;
      };
      conversation_id: {
        type: "string";
        description: string;
      };
      ordinal: {
        type: "number";
        description: string;
      };
      direction: {
        type: "string";
        enum: readonly ["previous", "next"];
        description: string;
      };
    };
    /** The parser accepts either chunk_id or conversation_id with ordinal. */
    required?: never;
  };
  strict?: boolean | null;
};

export type TermOriginTool = {
  type: "function";
  name: "term_origin";
  description: string;
  parameters: {
    type: "object";
    properties: {
      term: {
        type: "string";
        description: string;
      };
      case_sensitive: {
        type: "boolean";
        description: string;
      };
      whole_word: {
        type: "boolean";
        description: string;
      };
      max_results: {
        type: "number";
        description: string;
      };
    };
    required: readonly ["term"];
  };
  strict?: boolean | null;
};
```

## Why the required fields differ

- **Search.** [`parseMemorySearchInput`](../../apps/ws-server/src/memory/workup.ts#L620) trims the query and rejects an empty result. A nonempty conversation title implies `all_conversations`. The parsed input already has its own [`ConversationMemorySearchToolInput`](../../apps/ws-server/src/memory/types.ts#L119).
- **Get chunk.** No single field is mandatory across both lookup forms. The xAI builder omits `required`, which `required?: never` preserves. [`parseMemoryGetChunkInput`](../../apps/ws-server/src/memory/workup.ts#L654) checks `chunk_id` first, then the conversation and ordinal pair. It returns [`ConversationMemoryGetChunkTarget`](../../apps/ws-server/src/memory/types.ts#L183). The optional direction applies to either lookup.
- **Term origin.** The xAI builder takes the name, description, properties and required tuple from [`findTermOriginOpenAI(false)`](../../apps/ws-server/src/models/tool-defs.ts#L61). [`parseTermOriginInput`](../../apps/ws-server/src/memory/workup.ts#L684) preserves the exact term, including whitespace. Both matching options are booleans.

## Call sites

In [`xai/user-store.ts`](../../apps/ws-server/src/xai/user-store.ts#L6), replace the `MemoryFunctionTool` type import with the three named types. Check each builder directly so swapping two complete declarations also fails at compile time.

| Builder | Return expression suffix |
| --- | --- |
| `memorySearchFunctionTool()` | `as const satisfies ConversationMemorySearchTool` |
| `memoryGetChunkFunctionTool()` | `as const satisfies ConversationMemoryGetChunkTool` |
| `termOriginFunctionTool()` | `as const satisfies TermOriginTool` |

In [`ToolUnion`](../../apps/ws-server/src/xai/responses-types.ts#L297), [`ToolUnionGrok4_6_Grok4_7`](../../apps/ws-server/src/xai/responses-types.ts#L310) and [`ToolRequestInput`](../../apps/ws-server/src/xai/responses-types.ts#L454), replace each `| MemoryFunctionTool` member with these three members.

```ts
  | ConversationMemorySearchTool
  | ConversationMemoryGetChunkTool
  | TermOriginTool
```

[`handleTooling`](../../apps/ws-server/src/xai/stream-workup.ts#L385) already registers each builder independently. The [streamed function call](../../apps/ws-server/src/xai/event-types.ts#L253) carries JSON text in `arguments`. [`executeFunctionToolCall`](../../apps/ws-server/src/xai/user-store.ts#L185) routes it to the corresponding parser. Both paths stay unchanged.
