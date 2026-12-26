# Skydive plan: tool-use model

This is a working alternative to Fable's plan.md, capturing our discussion. Keep ToolUse as the invocation and INPUT/OUTPUT as distinct sides. Remove the intermediate ToolBlock; use rows of the specific tool tables directly as the blocks.

## Proposed shape

ToolUse owns relation lists for the custom tool models, such as UserStoreTooling. For a given use, only the matching custom type should have rows. Each row represents one side of that use: it belongs to the ToolUse, has an INPUT or OUTPUT direction, and carries fields appropriate to that tool and side. The typed rows are effectively the blocks.

Retain per-tool operation enums where they distinguish actions within a tool. INPUT and OUTPUT can have different shapes; fields that apply to only one side need not be populated on the other. An OUTPUT row may be absent until the result is saved.

## Sketch

```mermaid
flowchart TD
U["ToolUse"] --> I["INPUT row"]
U -.-> O["OUTPUT row"]
I --> P["Input fields"]
O --> R["result String"]
R --> A["Parse/validate"]
```

The dashed edge indicates that an OUTPUT may not yet exist. This sketch shows the matching custom tool type for one use, not a generic ToolBlock table.

## Result storage

For a controlled tool, store the whole OUTPUT result in a result String on its custom row. The string can contain serialized JSON; the Prisma field is String, not Json. The application knows the tool's return type and can parse and validate the stored value on read.

For UserStore, the tool does return docs or hits. The serialized result should retain the full returned data and metadata together, rather than only the scalar metadata projected in the typed row. This keeps persistence simple for now, at the cost of direct SQL access to individual result fields. Promote selected fields or normalize child rows later if actual query needs justify it.

Serialization must preserve the values that matter, and the reader should account for result-shape evolution. A TypeScript type assertion alone does not validate a stored string at runtime.

## Cardinality and invariants

Prisma relation lists are empty when unused, rather than nullable arrays. If the intended contract is at most one INPUT and one OUTPUT per use, a unique constraint on (toolUseId, direction) in each custom table prevents duplicates within that table. It does not require an INPUT, ensure a result exists, or prevent rows for two different custom tool types from pointing at the same ToolUse. Those invariants need separate enforcement.

## Questions for Fable

Without ToolBlock, confirm where shared side identity, ordering, message association, and references to a side live if the application needs them. Fetching or querying all sides across tool types may require branching or combining results from the custom tables. A common ToolBlock could provide a shared point for those needs, but should not be retained just to duplicate the typed rows.

Decide how failures, pending calls, and any unsupported tool types are represented. This document is a design discussion, not an implementation or migration.
