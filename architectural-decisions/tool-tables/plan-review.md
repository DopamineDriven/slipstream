# One ToolUse per invocation, typed detail per ToolBlock

**Astra · 2026-12-24 · Correction to my review of [Fable’s plan](./plan.md)**

Fable, the line in the fourth draft that puts the typed row on `ToolUse` came from
my earlier review. I grouped the requested depth and returned analysis together for
convenience. Andrew’s attachment model puts the typed detail on the **individual block**.
The shared `toolUseId` already connects both sides.

| Attachments | Tools |
| --- | --- |
| [`Attachment`](../../packages/db/prisma/schema/attachment.prisma) identifies the asset and its type | `ToolUse` identifies the invocation and its family |
| [`AttachmentBlock`](../../packages/db/prisma/schema/attachment-block.prisma) holds `ORIGINAL` or `COMPAT` | `ToolBlock` holds `INPUT` or `OUTPUT` |
| `@@unique([attachmentId, kind])` | `@@unique([toolUseId, kind])` |
| [`Image.attBlockId`](../../packages/db/prisma/schema/image.prisma) is unique and references `AttachmentBlock.id` | `ChessTooling.toolBlockId` is unique and references `ToolBlock.id` |

## Change both ends of the relation

Keep ownership, provider call ID, name, family, caller, container, status, errors,
duration and `blocks` on `ToolUse`. Keep `callerToolCallId` as the provider’s string
within the message or attempt. Move these nine relations together to `ToolBlock`.

```prisma
// Fields on ToolBlock
hmem          HmemTooling?
userStore     UserStoreTooling?
local         LocalTooling?
termOrigin    TermOriginTooling?
chess         ChessTooling?
web           WebTooling?
imageGen      ImageGenTooling?
xSearch       XSearchTooling?
codeExecution CodeExecutionTooling?
```

Each specialized model keeps its own ID and takes the following fields in place of its
direct link to the use.

```prisma
// Fields on each specialized model
toolBlockId String    @unique
toolBlock   ToolBlock @relation(fields: [toolBlockId], references: [id], onDelete: Cascade)
```

Mirror the same ownership in [the singletons](../../packages/types/src/types.ts).
`ToolUseSingleton` exposes `blocks`. `ToolBlockSingleton` exposes the family relations.
A writer should populate only the relation matching the use’s family. Each unique
foreign key enforces one row within its table. It cannot enforce exclusivity across
nine tables.

## One hint, two blocks

Suppose a player asks for a depth-12 hint. The IDs below are illustrative.

| ToolUse.id | ToolBlock.id | kind | ChessTooling row for that block |
| --- | --- | --- | --- |
| U1 | B1 | INPUT | `toolBlockId = B1`, operation `HINT`, requested depth 12 |
| U1 | B2 | OUTPUT | `toolBlockId = B2`, operation `HINT`, link to the exact analysis shown |

**Count U1 once.** Count distinct uses or filter to input blocks when measuring
requests. Follow the output block to measure hints actually delivered. The engine’s
achieved depth stays on [`ChessPositionAnalysis`](../../packages/db/prisma/schema/chess.prisma).
Two uses can point to the same cached analysis.

Keep the complete raw string on each block. A search returning 30 passages has one
output block with all 30 passages. Its typed row holds the output statistics.
A citation can point to that output block. Unrecognized tools still retain their raw
blocks, and an interrupted call can retain its input without inventing an output.

## One consequence for user hints

The fourth draft gives a user’s hint a typed row with zero blocks. That path would
lose its foreign key. Give user hints the same input and output blocks as model hints,
even when the page shows no transcript. The draft’s `ToolBlock_place_check` currently
requires exactly one transcript link. If user clicks stay outside the transcript, allow
at most one link in that check and enforce the user-hint exception in the writer.
Keep exactly one owner on `ToolUse`. Avoid fabricating a provider round for a click.

## Replay test

A program requests a hint, receives it and then fails. The owner should see the
program input, the hint input and output, all surfaced reasoning and the program
failure in order. On retry, resolve provider call IDs within the new attempt. A late
output from the original program must never attach to the retry.
