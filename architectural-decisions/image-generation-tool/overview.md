# Hosted image generation across six providers

**2026-12-28 · Review draft.** [ToolKind.IMAGE_GEN](../../packages/db/prisma/schema/tool.prisma)
already exists. `ToolUse.imageGen` is commented out. The [proposed model](#proposed-storage)
extends the [tool storage plan](../tool-tables/plan.md). No schema or lane changes.

**OpenAI and xAI are the two providers with image generation facilitating models
in Slipstream's current roster.** A tool row requires a facilitating model to
actually invoke the provider's image tool. Model role determines eligibility.
`JOB` and `INLINE` describe who initiated image generation.

For each invocation, keep the [settings sent to the provider](#what-went-into-the-call),
the [input attachments](#starting-images-and-masks) and the returned fields.
An edit can start from an ordinary upload or paste. Its result gets a new attachment.

## Which calls count

**Does the selected model need another model to generate the image?** Apply
this test to the capabilities the provider exposes to Slipstream.

- **Generator.** The model can generate images itself. In Slipstream, “pure
  image generation model” describes that capability even when the model can
  also perform other tasks.
  [`isPureImageGenModel`](../../packages/img-gen/src/provider-validation/index.ts#L170-L177)
  covers GPT Image, Grok Imagine, Muse Image and Gemini's image models. Keep
  their own image outputs in the existing media tables. They produce no
  `ToolUse` or `ImageGenTool` for the image generation itself.
- **Facilitator.** The model needs a separate image generation model and invokes
  it through a provider-hosted tool. In the OpenAI and xAI Responses lanes,
  count each distinct `image_generation_call` from that model. Enabling a tool
  alone creates no use.
  A failed invocation still counts. The top-level chat model is the facilitator.
  When the tool settings name an image model, that model is the generator.

Both Muse Image versions are generators, as are
[Nano Banana 2, 2.1 and 3](../../packages/types/src/providers/gemini.ts#L24-L32).
Reasoning, search, iterative refinement and text output can
coexist with native image generation. For example, when Nano Banana 3 weaves
its own illustrations into a story, the illustrations are model output. If it
also calls Google Search, that search is a separate tool use.

| Provider | Facilitating model or other path | Decision for `IMAGE_GEN` tooling |
| --- | --- | --- |
| OpenAI | [Facilitators](../../packages/types/src/providers/openai.ts#L571-L603) such as `gpt-6.2-sol` can invoke the [image tool](https://developers.openai.com/api/docs/guides/tools-image-generation). | Count those calls. Exclude the [pure GPT Image route](../../apps/ws-server/src/openai/index.ts#L33-L49). |
| xAI | [Grok 4.6 and 4.7](../../packages/types/src/providers/xai.ts#L305-L311) can invoke [image generation](https://docs.grok.com/developers/tools/image-generation). | Count those calls. Exclude [direct Grok Imagine requests](../../apps/ws-server/src/xai/index.ts#L35-L52). |
| Meta | [Muse Image](../../packages/types/src/providers/meta.ts#L194-L196) is a pure model. Muse Image 1 also emits `image_generation_call`. | Exclude its own image output. See [the Meta comparison](#meta). |
| Google | [Gemini Interactions](../../apps/ws-server/src/gemini/interactions.ts#L773-L799) requests [native image output](https://ai.google.dev/gemini-api/docs/image-generation) via `response_format`. | Exclude the pure model's image content. |
| Anthropic | No corresponding facilitator in the [lane](../../apps/ws-server/src/anthropic/vector-store.ts#L304-L325) or [server tool reference](https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-reference). | A plot produced by code execution belongs to that execution. |
| Sakana | No corresponding facilitator in the [Fugu lane](../../apps/ws-server/src/sakana/workup.ts#L272-L300) or [model guide](https://console.sakana.ai/models). | No verified mapping. |

### Who initiated image generation

| Facilitating model | `JOB` · the user explicitly requested image generation | `INLINE` · the model decided to generate an image |
| --- | --- | --- |
| OpenAI facilitators | [Wired today](../../apps/ws-server/src/openai/index.ts#L40-L48) | Possible, not wired yet |
| Grok 4.6 and 4.7 | Possible, not wired yet | [Wired today](../../apps/ws-server/src/xai/responses-api-linear.ts#L447-L461) |

The proposed tool mapping works for all four combinations. A pure model can
also produce a job. Neither the provider nor the mode determines whether the
model facilitated a tool call.

**Keep mode in the existing records.** For a saved image, follow
`ImageGenTool.attachmentId` to the [attachment](../../packages/db/prisma/schema/attachment.prisma)
and its [image block](../../packages/db/prisma/schema/messageblock.prisma).
Read `genMode` there. The attachment also links to `ImageGenOutput` for a job
or `InlineImageGenOutput` for a spontaneous image. Keep `action` separate.
It describes generating versus editing, irrespective of who initiated the call.

Without a final attachment, that path may be unavailable. A known
[`ImageGenJob` on the request message](../../packages/db/prisma/schema/message.prisma#L44-L46)
can still establish an explicit job. Never infer `INLINE` from a missing link.
Only consider recording mode on the call if reporting needs to distinguish
failed or interrupted attempts independently of the message and media records.

## What the saved streams establish

The 14 saved streams each contain one image item. Twelve came from facilitating
models and two from a pure model. Historical captures use the role of the model
in the original request. No new requests were made.

| Captures | Count | Item and event evidence | Proposed final links |
| --- | ---: | --- | ---: |
| OpenAI · Sol with `gpt-image-2` or `gpt-image-2.6-sunburst` | 2 | Both requested three previews and emitted zero. Done and final output agree on `completed`, `action: "generate"`, and a 1536×2304 PNG. | 2 |
| OpenAI · older successful runs | 4 | One or four partial events, then a done item and a completed response. The item still said `generating` in both places. One explicit `edit`. | 4 |
| OpenAI · older blocked run | 1 | Two previews, then `response.failed` with `moderation_blocked`. The response still contained an image item and a nonempty `result`. | 0 |
| xAI · Grok 4.6 and 4.7 | 5 | A completed item with `prompt` and `result`. Five distinct calls across the five responses, no partial frames. | 5 |
| Meta · Muse Image 1.0 (comparison) | 2 | Both completed with an image item at index 2. These are pure image jobs. | 0 tool links |

Applying the proposal gives **12 facilitated calls, 11 eligible final attachment
links and 15 preview events**. The remaining facilitated call was blocked.
Both Meta images stay in the job path. These counts describe the proposed mapping.
The streams alone cannot show whether a database write succeeded.

**Three previews requested, zero received.** Andrew first observed this around
the end of November 2026. The [Bash probe](../../apps/ws-server/probe-openai-image-gen.sh#L121-L134)
writes the raw `curl` stream before parsing. Both Sol requests sent
`partial_images: 3`. Both raw streams contain a completed PNG and zero
`response.image_generation_call.partial_image` events. Neither contains
`partial_image_b64`. This reproduces outside the SDK. The cause is unconfirmed.
For both calls record 3 requested, 0 received and `COMPLETED`.

**The last preview matched the returned image string in all five older OpenAI
streams, including the failed one.** Byte equality, a nonempty `result`, the last
partial index and the item's `generating` status each fail to distinguish success
from a blocked response. Check the terminal event and the matching item together.

## Proposed storage

Keep **one typed row per facilitated image call** on the INPUT `ToolUse`, following
[LocalTooling](../../packages/db/prisma/schema/local-tooling.prisma). Record the
settings sent in that round when a call appears. Fill in the returned fields on
the same row as the stream progresses. Two calls can share request settings and
still have different actions, prompts and images. The existing media tables own
the previews and final, so the draft needs no separate result table.

```prisma
enum ImageGenAction {
  GENERATE
  EDIT
}

model ImageGenTool {
  id        String @id @default(cuid(2))
  toolUseId String @unique

  // Input from the image_generation tool definition sent in this round.
  requestedModel         String?
  requestedAction        String?
  requestedBackground    String?
  requestedOutputFormat  String?
  requestedQuality       String?
  requestedSize          String?
  complexity             String?
  moderation             String?
  outputCompression      Int?
  partialImagesRequested Int?
  inputFidelity          String?
  frameCount             Int?
  frameDurationMs        Int?
  svgModel               String?
  svgReasoningEffort     String?

  // Input images
  /// Local IDs of supplied images in request order, joined with `::`.
  inputAttachmentIds String?
  /// Starting image when identifiable. Several edits can share a source.
  sourceAttachmentId String?
  /// Keys supplied in input_image_mask, without their values.
  maskInputType      String?
  maskAttachmentId   String?

  /// Prompt supplied to the image model, when returned.
  prompt String?

  // Output
  action                ImageGenAction?
  background            String?
  outputFormat          String?
  quality               String?
  size                  String?
  /// Distinct preview indices seen by the end of the stream for this item.
  partialImagesReceived Int?
  /// The committed FINAL attachment for this call.
  attachmentId          String?         @unique
  createdAt             DateTime        @default(now())
  updatedAt             DateTime        @updatedAt

  toolUse          ToolUse     @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  sourceAttachment Attachment? @relation("ImageGenToolSource", fields: [sourceAttachmentId], references: [id], onDelete: SetNull)
  maskAttachment   Attachment? @relation("ImageGenToolMask", fields: [maskAttachmentId], references: [id], onDelete: SetNull)
  attachment       Attachment? @relation("ImageGenToolToAttachment", fields: [attachmentId], references: [id], onDelete: SetNull)

  @@index([sourceAttachmentId])
  @@index([maskAttachmentId])
}
```

The inverse on `ToolUse` would be `imageGen ImageGenTool?`. On `Attachment`,
the inverses would be `imageGenEdits ImageGenTool[] @relation("ImageGenToolSource")`,
`imageGenMasks ImageGenTool[] @relation("ImageGenToolMask")` and
`imageGenTool ImageGenTool? @relation("ImageGenToolToAttachment")`.
Of the three attachment links, only the final is unique. Deleting a linked attachment clears that foreign
key. The ordered input ID list is a historical record and can contain deleted IDs.
Deleting a call leaves the assets in the existing media tables.

### What went into the call

Read the serialized `tools[]` entry for `image_generation` on the request that
produced the item. Preserve explicit `auto` and zero values. Leave omitted fields
null. An [ImageGenJob](../../packages/db/prisma/schema/imagegen.prisma) describes
the user's job. The lane can override its options, and inline calls have no job.
Only persist these settings when the model actually invokes the tool.

| Sent field | Proposed column | Meaning and evidence |
| --- | --- | --- |
| `type` | `ToolUse.name` | `image_generation` for both providers. |
| `action` | `requestedAction` | `auto`, `generate` or `edit` for both providers. The returned operation goes in `action`. |
| `model` | `requestedModel` | Image model selected on the tool. The top-level model is the facilitator. |
| `background`, `output_format`, `quality`, `size` | `requestedBackground`, `requestedOutputFormat`, `requestedQuality`, `requestedSize` | Preserve each sent value even when the returned image differs. |
| `complexity` | `complexity` | Image planning effort. The Sunburst request sent `high` alongside `quality: "xhigh"`. |
| `moderation`, `output_compression` | `moderation`, `outputCompression` | Moderation level and requested compression. Both Sol requests sent `low` moderation and omitted compression. |
| `partial_images` | `partialImagesRequested` | Preview count. Both Sol requests sent 3. |
| `input_fidelity` | `inputFidelity` | Legacy option. Omit for GPT Image 2 and later. |
| `input_image_mask` | `maskInputType`, `maskAttachmentId` | Record the supplied key names and the local mask if known. |
| `frame_count`, `frame_duration_ms` | `frameCount`, `frameDurationMs` | GIF animation settings. Each frame belongs to the finished animation. |
| `svg.model`, `svg.reasoning.effort` | `svgModel`, `svgReasoningEffort` | Requested SVG author and its own reasoning effort. |

Only `type` and `action` appear in the [Grok tool definition](../../apps/ws-server/src/xai/responses-types.ts#L89-L96).
The remaining options above come from the [OpenAI Responses tool contract](https://github.com/openai/openai-node/blob/v7.82.1/src/resources/responses/responses.ts#L15088-L15272).
The [OpenAI lane](../../apps/ws-server/src/openai/responses-img-gen.ts#L339-L356)
sets `complexity: "high"` and `quality: "xhigh"` independently.

**Why the request body matters.** The [two Sol requests](../../apps/ws-server/probe-openai-image-gen.sh#L85-L107)
sent `background: "auto"` and `partial_images: 3`. The terminal `response.tools`
entries omit `partial_images`
and include `n: 1`, `output_compression: 100` and `output_format: "png"`, all absent
from those requests. The image items report `background: "opaque"`. Reading only
the item would lose the requested settings. Reading the echoed tool definition
would turn provider defaults into apparent user choices.

### Starting images and masks

An uploaded or pasted starting image already has an [Attachment](../../packages/db/prisma/schema/attachment.prisma)
with `assetType = IMAGE` and origin `UPLOAD` or `PASTED`. Both [new chats](../../apps/ws-server/src/prisma/chat-request-workup-img-gen.ts#L34-L63)
and [follow-ups](../../apps/ws-server/src/prisma/chat-request-workup-img-gen.ts#L134-L158)
connect it to the user message. Keep the original there. An edit of attachment
`A` that produces `B` keeps `sourceAttachmentId = A` and `attachmentId = B`.
If a later edit starts from `B`, that call's source is `B`.

- **Supplied images.** Capture the local IDs when [OpenAI](../../apps/ws-server/src/openai/workup.ts#L72-L101)
  or [Grok](../../apps/ws-server/src/xai/stream-workup.ts#L169-L183) builds the
  current request's `input_image` blocks. Retain their order in `inputAttachmentIds`.
  This records what was available to the facilitator. Exclude unrelated history,
  links rendered as text and the mask. Never copy the bytes, data URL or signed URL.
- **Starting image.** Set `sourceAttachmentId` when the call can be tied to a
  specific base image. A user can supply a base plus style references, or edit a
  [previously generated image](https://docs.grok.com/developers/tools/image-generation).
  If the choice is unclear, keep the supplied IDs and leave the source null.
  The captured OpenAI edit identifies the operation but carries no source ID.
  Preserve a known source even when the call fails before creating an output.
- **Mask.** Record `file_id` or `image_url` in `maskInputType` when supplied
  (join keys with `::` if both occur). Link an existing local attachment when
  available. The mask identifies the area to edit and has its own role.

### What came back

| Column | OpenAI facilitator | xAI facilitator |
| --- | --- | --- |
| `ToolUse.toolCallId` | Item `id` | Item `id` |
| `prompt` | `revised_prompt` | `prompt` |
| `action` | Explicit `generate` → `GENERATE`, `edit` → `EDIT` | No returned action field in the captures |
| `background`, `outputFormat`, `quality`, `size` | `background`, `output_format`, `quality`, `size` from the returned item | Null |
| `partialImagesReceived` | Count distinct `partial_image_index` values for the item | Zero in all five complete captures |
| `attachmentId` | Matching final attachment in either mode | Matching final attachment in either mode |

- The human request stays on the message and, for jobs, `ImageGenJob.prompt`.
  The tool prompt is what the provider reports sending to the image model. It
  may first arrive with the result. Do not substitute the user's text when absent.
- The action represents an explicit operation. A requested `auto` leaves the
  choice to the model. An absent, null or `auto` result leaves the column null.
  Preserve the provider's spelling in the sanitized payload.
- Finalize the preview count at a terminal event, including failure. Zero means
  the complete stream had no previews. Leave it null for an interrupted stream
  or a summary without event history. Count received events independently of
  how many previews were saved. A GIF frame is never a preview event.
- A successful tool result can precede a failed upload. Keep the provider's status
  independent of upload or job status. A missing link alone cannot identify failure.

### How the attachment fits

| Existing record | Responsibility |
| --- | --- |
| [ImageGenJob and ImageGenOutput](../../packages/db/prisma/schema/imagegen.prisma) | One job per request message. Outputs carry `kind`, `seriesId`, `seriesIndex` and a unique attachment. A job can have several frames. |
| [InlineImageGenOutput](../../packages/db/prisma/schema/inline-image-gen-output.prisma) | An image generated inside chat. Its sequence uses `seriesId` and `seriesOrdinal` and each frame has its own attachment. |
| [ImageRef](../../packages/db/prisma/schema/image-ref.prisma) | Can designate a job's `SOURCE` and `REFERENCE` attachments. [Image job creation](../../apps/ws-server/src/prisma/dto.ts#L481-L520) currently leaves this collection empty. It cannot identify an inline call's starting image. |
| [MessageBlock](../../packages/db/prisma/schema/messageblock.prisma) | The `IMAGE_GEN` block displays the final image with `genMode = JOB` or `INLINE`. Tool events belong on `TOOL_USE` blocks. Preserve the existing image block and its attachment links. |

Carry the association from the provider item through upload to the local ID allocated
by [inline attachment creation](../../apps/ws-server/src/prisma/chat-response.ts#L34-L73)
or [job attachment creation](../../apps/ws-server/src/prisma/chat-response.ts#L218-L247).
The [job writer](../../apps/ws-server/src/prisma/chat-response.ts#L718-L748) links a
final and its previews to the same display block. Select `kind = FINAL` for the
specific call. The convenience [first final ID](../../apps/ws-server/src/prisma/chat-response.ts#L670-L676)
cannot disambiguate multiple images. Neither can the response ID, which groups items.

## How to read a stream

Apply these steps only to image tool calls made by facilitating models.

1. Retain the round's [image tool settings](#what-went-into-the-call) and local
   image IDs while streaming. Associate them with each new image call in that
   round. Track an item within the provider turn and round by its transient `id`.
   Progress events refer to it as `item_id`. Keep `output_index` for ordering and
   for reconciliation with `response.output`. Indices can skip over messages,
   reasoning and unrelated tool calls. Several items can be in flight at once.
2. An added item can open an INPUT use. Progress events and previews update the
   same call. Reconcile the done item with the terminal response by ID, preserving
   the most complete fields. A terminal array alone can supply both sides.
   Replayed history, usage counters and repeated final items add no calls.
3. Use the [ToolUse contract](../../packages/db/prisma/schema/tool.prisma).
   Set `toolKind = IMAGE_GEN` on both uses and attach the typed row to the INPUT.
   Record the OUTPUT where the provider supplies the outcome. An interrupted
   stream without an outcome has only the INPUT. If the provider omitted a tool
   prompt, retain that absence in the sanitized input. Keep application-supplied
   tool settings in the typed columns, separate from the model-authored payload.
4. Keep the provider status in the sanitized payload. Remove `result`,
   `partial_image_b64`, input image data, signed tokens, signatures and encrypted
   material from both sides. In the service, upload decoded images to S3 and
   keep the object key, `cdnUrl`, MIME type and byte size on the existing
   [AttachmentBlock](../../packages/db/prisma/schema/attachment-block.prisma).
   Local probes can save decoded images alongside their captures for inspection.
5. A call's status and its final attachment are separate decisions. In the
   single-call cases below, evaluate the terminal response before committing
   a final link.

| Evidence | Proposed outcome |
| --- | --- |
| Added, generating or partial events only | `IN_PROGRESS` while streaming. No final link. |
| Item `completed` with a result and successful response | `COMPLETED`. Link the matching committed final once. |
| Older OpenAI item still `generating` in a successful response | In the four captures the item also had a matching done event and a result. Treat that combination as `COMPLETED`. |
| Explicit failed item | `FAILED`. Preserve the available error code and message on the use. No final link. |
| Single blocked image in the failed OpenAI response | `FAILED` with `moderation_blocked`. No final link even though the item contains data. |
| Interrupted or incomplete response | Preserve explicit completed or failed outcomes. Mark unfinished calls `INCOMPLETE` when the interruption is known. Never promote a preview. |

The blocked example contained one image call. An error on a response with multiple
items needs attribution before assigning it to a specific call. A completed status
without a usable result does not justify fabricating an attachment.

## Provider request and return types

The types describe the wire, including strings that must be omitted from storage.
OpenAI and xAI shared the following progress events. The [Meta example](#meta)
is included to show why the response item type alone is insufficient.

```ts
type ImageProgress = {
  type:
    | "response.image_generation_call.in_progress"
    | "response.image_generation_call.generating"
    | "response.image_generation_call.completed"
  item_id: string
  output_index: number
  sequence_number: number
}
```

### OpenAI

The [Responses image lane](../../apps/ws-server/src/openai/responses-img-gen.ts#L339-L356)
passes the image model, `action: "auto"`, quality, background, size, format,
moderation, complexity and partial count. The facilitating model is the top-level
request model. The configured image model comes from the [tool builder's default](../../apps/ws-server/src/openai/base.ts#L23).
The item itself does not carry either model ID in the captures.

**OpenAI-specific options.** The [Responses SDK](https://github.com/openai/openai-node/blob/v7.82.1/src/resources/responses/responses.ts#L15088-L15272)
exposes the following controls. Neither Sol request exercised GIF, SVG or a mask.

- **Planning.** `complexity` overrides the outer reasoning effort for image
  planning. `quality` controls rendering. If complexity is omitted, leave the
  column null even when a reasoning effort was sent on the outer request.
- **SVG.** With `output_format: "svg"`, complexity applies to the reference
  image. The SVG author has a separate model (where selection is enabled) and
  reasoning effort. The optional result `svg_usage` reports `model`,
  `input_tokens`, `output_tokens`, `reasoning_tokens` and `total_tokens`.
  Keep the author's reported usage distinct from the requested settings.
- **GIF.** With `output_format: "gif"`, the SDK documents defaults of 9 frames
  and 200 ms per frame, with duration rounded to 10 ms. Store only the values
  sent. Responses lifecycle events can still stream. Omit the mask and custom
  compression and omit `partial_images` or set it to zero. Slipstream's
  [format validator](../../packages/img-gen/src/provider-validation/index.ts#L350-L354)
  accepts GIF, but the [lane defaults to three previews](../../apps/ws-server/src/openai/responses-img-gen.ts#L346-L356).
  That combination conflicts with the GIF contract. Both missing-preview
  captures returned PNG, so this restriction does not explain them.

```ts
import type { ResponseOutputItem } from "openai/resources/responses/responses"

// Request tool definition in openai@7.82.1. Input images travel in input[].
type OpenAIImageTool = {
  type: "image_generation"
  model?: string
  action?: "generate" | "edit" | "auto"
  background?: "transparent" | "opaque" | "auto"
  complexity?: "low" | "medium" | "high"
  frame_count?: number
  frame_duration_ms?: number
  input_fidelity?: "high" | "low" | null
  input_image_mask?: {
    file_id?: string
    image_url?: string
  }
  moderation?: "auto" | "low"
  output_compression?: number
  output_format?: "png" | "webp" | "jpeg" | "gif" | "svg"
  partial_images?: number
  quality?: "low" | "medium" | "high" | "xhigh" | "max" | "auto"
  size?: string
  svg?: {
    model?: string
    reasoning?: {
      effort?: "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max"
    } | null
  }
}

// Captured on output_item.added, before result exists.
type OpenAIImageAdded = {
  type: "image_generation_call"
  id: string
  status: "in_progress"
}

// Output item contract from openai@7.82.1, including SDK-only branches.
type OpenAIImageItem = {
  type: "image_generation_call"
  id: string
  status: "in_progress" | "generating" | "completed" | "failed"
  result: string | null
  action?: "generate" | "edit" | "auto" | null
  revised_prompt?: string | null
  background?: "transparent" | "opaque" | "auto" | null
  output_format?: "png" | "webp" | "jpeg" | "gif" | "svg" | null
  quality?: "low" | "medium" | "high" | "xhigh" | "max" | "auto" | null
  size?: string | null
  error?: ResponseOutputItem.ImageGenerationCall.Error
  svg_usage?: ResponseOutputItem.ImageGenerationCall.SvgUsage
}

type OpenAIImagePartial = {
  type: "response.image_generation_call.partial_image"
  sequence_number: number
  item_id: string
  output_index: number
  partial_image_index: number
  partial_image_b64: string
  background?: string
  output_format?: string
  quality?: string
  size?: string
}
```

- The lane reads [streaming previews](https://developers.openai.com/api/docs/guides/tools-image-generation#streaming)
  [by item and preview index](../../apps/ws-server/src/openai/responses-img-gen.ts#L422-L445).
  The older edit emitted indices 0 through 3. Count distinct indices without
  capping them at the requested count.
- The older edit's ID starts with `ig_`. Its explicit `action: "edit"` is the
  evidence for the operation. Do not apply Grok's ID convention to OpenAI.
- The [terminal handler](../../apps/ws-server/src/openai/responses-img-gen.ts#L463-L499)
  visits all output items but assigns to a single `finalImgObj`. A later result can
  overwrite an earlier one. The [final upload](../../apps/ws-server/src/openai/responses-img-gen.ts#L841-L881)
  uses the item ID as the series key. Keep the item-to-attachment mapping per call
  if a future response returns multiple images.
- The failed fixture supplied `response.error.code` and `message`. The SDK also
  allows item-level `error` with optional moderation details and `svg_usage` for
  SVG generation. Neither optional object appeared. Defer extra columns until
  there is a capture.

### xAI

The [Grok request](../../apps/ws-server/src/xai/stream-workup.ts#L284-L289)
offers `{ type: "image_generation", action: "auto" }` on eligible models. The
[xAI guide](https://docs.grok.com/developers/tools/image-generation) documents
`ig_` for generated images and `ie_` for edits. All five saved calls used `ig_`.
The returned item had no explicit `action`, quality, size or format.

```ts
type GrokImageTool = {
  type: "image_generation"
  action?: "auto" | "generate" | "edit"
}

type GrokImageItem = {
  type: "image_generation_call"
  id: string
} & (
  | { status: "in_progress"; result: null }
  | { status: "completed"; prompt: string; result: string }
  | { status: "failed"; prompt: string; result: null }
)
```

The [added type](../../apps/ws-server/src/xai/event-types.ts#L302-L310) has a
null result. The [done type](../../apps/ws-server/src/xai/event-types.ts#L407-L423)
also allows a failed call with a null result. Only successful image calls were
observed. In these streams some file searches and MCP calls failed, so match the
item type and ID before attributing an error.

The [inline lane](../../apps/ws-server/src/xai/responses-api-linear.ts#L306-L357)
opens a thinking block on added. It reads `prompt` and `result` on done and assigns
a new local series ID. The [upload metadata](../../apps/ws-server/src/xai/responses-api-linear.ts#L403-L424)
maps `prompt` to `revisedPrompt` and supplies a configured generating model.
The [display block](../../apps/ws-server/src/xai/responses-api-linear.ts#L447-L461)
also uses the prompt as its caption. Preserve the association with the original
item ID before it is replaced by the local series ID.

Four saved done items equal the final output items. In `grok-4.7.txt` the saved
done result is abbreviated while the final array retains the full string. Treat
this as a fixture difference. Both copies refer to one item. See also the
[earlier Grok inline study](../grok-img-tool/overview.md).

### Meta

**Pure model comparison.** The [Meta router](../../apps/ws-server/src/meta/index.ts#L34-L44)
selects Muse Image directly. [Meta's Responses example](https://dev.meta.ai/docs/muse-image)
sends `model: "muse-image-1.0"` and `input` alone and still returns an
`image_generation_call`. Slipstream's [request](../../apps/ws-server/src/meta/responses-image.ts#L277-L290)
uses an `image_generation` entry in `tools` for
[settings](../../apps/ws-server/src/meta/workup.ts#L50-L65) such as size, output
format and reasoning strength. Here `image_generation_call` is how Meta
returns the selected model's image. It establishes neither self-invocation
nor delegation to Muse Image 2. Neither capture involves Spark or Wonder.

```ts
type MuseImageItem = {
  type: "image_generation_call"
  id: string
  status: "completed"
  result: string
}
```

Both saved request bodies specified the tool and requested two previews. The
response did not echo a tool definition. In both cases the only events were
`response.created` and `response.completed`. The latter contained reasoning, a
message, then the image item. Follow [Meta's example](https://dev.meta.ai/docs/cookbook/image-generation-basics)
and filter by type. An empty assistant message is not an empty image response.

The [upload path](../../apps/ws-server/src/meta/responses-image.ts#L375-L392)
passes the same model as both `facilitatingModel` and `generatingModel`.
Those field names alone cannot classify the request either. The
[persistence code](../../apps/ws-server/src/meta/responses-image.ts#L61-L89)
keeps the signed image item ID out of the series ID by minting a local one.
The job and attachment already describe this output. No image-tool rows or
special rules for pairing Meta tool IDs are proposed.

## Evidence and open decisions

The following files are local, ignored fixtures under `apps/ws-server/src/test/`.
No image data, user prompts or signed IDs are reproduced here.

| Directory | Files used |
| --- | --- |
| `openai/__out__/` | `events-gpt-6.2-sol-gpt-image-2-redacted.ndjson`, `events-gpt-6.2-sol-gpt-image-2.6-sunburst-redacted.ndjson` and matching `request-*-stream.json` bodies and raw `response-*-stream-sse.txt` streams |
| `openai/` | `sse-responses-api-image-gen.txt` (edit), `sse-chunks-2-responses.txt` (blocked), `sse-chunks-responses.txt`, `sse-chunks-3-responses.txt`, `out.sse` |
| `xai/tooling/` | `grok-4-6-1.txt`, `grok-4-7-3.txt`, `grok-4-7-4.txt`, `grok-4.7-2.txt`, `grok-4.7.txt` |
| `meta/__out__/` | `events-muse-image-1.0-high-redacted.ndjson`, `events-muse-image-1.0-low-redacted.ndjson` and matching `request-*-stream.json` bodies |

**Remaining evidence gaps**

- Trace an upload or paste through an edit with a known source and an additional
  reference. Verify the local input IDs, source and new final attachment separately.
- Check several image calls in one response through persistence. Each successful
  call should reach its own attachment, and a failed call should have no final link.
- Verify GIF and SVG request settings, a mask and any returned SVG usage against
  actual Responses traffic. These options currently have SDK evidence only.
