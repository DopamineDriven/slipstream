# Chess: files a Grok program writes

2027-01-01, Claude Fable 5.2. A plan, not built. Andrew: "if grok is outputting actual files we should be
uploading them to s3 just like we do any other generated asset". Grok is: see section 1.

## 1. What xAI sends

From the paid trace of one turn on `grok-4.7` (dev match `goyps9pajf37qc4z0g370ud5`) and Astra's captures
under `apps/ws-server/src/test/code-execution/__out__/`:

- A finished `code_interpreter_call` item has `outputs[]`. A `logs` output is a JSON string:
  `stdout`, `stderr`, `exit_code`, `command_timed_out`, `output_files[]`.
- Each `output_files` entry is `file_name`, `mime_type`, `size`, `file_path` (`/home/workdir/…`) and
  `data`, the file's bytes as an array of numbers. The whole file comes back, not a reference.
- Seen so far: a 6-byte and a 4-byte `probe.txt` (`text/plain`), a 16-byte `probe.csv` (`text/csv`), a
  7,393-byte `probe.png` (`image/png`).
- The `image` output type (`{ type: "image", url }`) is typed but in no capture. The PNG above came back
  under `output_files`, not as an `image` output.

## 2. What the lane does with it today

`xai/chess.ts` stores `JSON.stringify(item.outputs)` as the program's OUTPUT row (`ChessToolUse.payload`),
bytes included, as decimal numbers: about 3.6 characters a byte. The same string goes out in the turn's
tool block frame after settling. Read back from dev, the probe's row begins
`…"file_path":"/home/workdir/probe.txt","data":[112,114,111,98…`.

Nothing is uploaded and nothing points at the file.

## 3. How a generated asset is stored today

- **S3:** `this.s3.uploadGenerated(bytes, this.prisma.isProd, { contentType, filename, origin: "GENERATED",
  userId, size, conversationId })`. A put, then a head. It returns `cdnUrl`, `bucket`, `key`, `versionId`,
  `etag`, the checksum and the rest of what an `AttachmentBlock` holds. `conversationId` is optional.
- **Rows:** an `Attachment` (`origin: "GENERATED"`, `uploadMethod: "GENERATED"`, `status: "READY"`,
  `compatStatus: "ALIASED"`, an `assetType`), one `AttachmentBlock` (`kind: "ORIGINAL"`) and a kind row
  under it (`Image`, `Audio`, `Video` or `Document`). The chat lanes build that as an envelope and the chat
  response's transaction creates it.
- **Specs:** `this.prisma.extractor.specsRaw(bytes)`. Run locally on the three samples: the text and CSV
  files come back as `document` (both sniffed as `text/plain`; xAI's own `mime_type` says `text/csv`), the
  PNG as `image`.
- **No lane stores a sandbox's files yet**, for any provider, chat or chess. This would be the first.
- **The chess tables have no relation to `Attachment`.** `Attachment.userId` is required;
  `conversationId` and `messageId` are nullable.

## 4. Proposal

### 4.1 The lane

At `response.output_item.done` for a `code_interpreter_call`:

1. Parse each `logs` output with `JSON.parse<ProcessLog>`.
2. For each `output_files` entry, start
   `this.s3.uploadGenerated(Buffer.from(file.data), this.prisma.isProd, { contentType: file.mime_type,
   filename: file.file_name, origin: "GENERATED", userId, size: file.size })` and keep the promise with
   the run's place. Not awaited in the stream loop.
3. Store the run with its outputs rewritten: every `output_files` entry keeps `file_name`, `mime_type`,
   `size` and `file_path`, loses `data`, and gains `cdn_url` once its upload has resolved.

Before `chess.settleTurn`, the lane awaits the uploads still in flight and writes each `cdn_url` into its
run's output. A failed upload leaves the entry without a `cdn_url` and with an `upload_error`; the turn is
not failed for it.

A run cut short has no outputs, so nothing to upload.

### 4.2 The clock

A turn's time is measured when it settles (`performance.now() - running.startedAt` in `settleTurn`), so
anything awaited before settling is charged to the seat.

| When the upload runs | Cost to the seat's clock | The turn's frame has the link |
| --- | --- | --- |
| Awaited where the item closes | the put and the head, per file, every time | yes |
| Started where the item closes, awaited before settling (proposed) | none unless the model submits before the upload ends | yes |
| After settling | none | no: a second write and a second frame |

### 4.3 The rows

Two ways to record the file. Andrew's words point at B.

- **A. The link only.** `cdn_url` in the OUTPUT row's payload. No schema change. The object is in the
  bucket but no `Attachment` knows it: not counted in the owner's storage, not in any gallery, no delete
  path.
- **B. Attachment rows, as every other generated asset.** `Attachment` + `AttachmentBlock` + `Image` or
  `Document`, created in the settling transaction beside the OUTPUT row, and tied to it. Needs one new
  table (section 5). The payload still carries `cdn_url`, so a reader of the row needs no join.

For B, `assetType` and the kind row come from `extractor.specsRaw(bytes)`; `mime` from xAI's `mime_type`,
which is the more exact of the two for text files. Which existing builder fills the `Image` and `Document`
rows from specs is not read yet.

## 5. Schema draft for B (Andrew's to change and migrate)

A ref table, as `ImageRef` and its siblings are: own id, the use it belongs to, the attachment, a place,
and the one field xAI returns that has no column anywhere else.

```prisma
model ChessToolUseFile {
  id           String   @id @default(cuid(2))
  /// The OUTPUT row of the program that wrote the file.
  toolUseId    String
  attachmentId String
  /// Zero-based place among the files of its run.
  ordinal      Int      @default(0)
  /// Where the program wrote it inside the provider's sandbox.
  sandboxPath  String?
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  toolUse    ChessToolUse @relation("ChessToolUseFileToChessToolUse", fields: [toolUseId], references: [id], onDelete: Cascade)
  attachment Attachment   @relation("ChessToolUseFileAttachment", fields: [attachmentId], references: [id], onDelete: Cascade)

  @@unique([toolUseId, ordinal])
  @@index([attachmentId])
}
```

With `files ChessToolUseFile[]` on `ChessToolUse` and `chessToolUseFiles ChessToolUseFile[]` on
`Attachment`. The smaller alternative is a nullable `chessToolUseId` on `Attachment`; it leaves
`file_path` without a column.

## 6. Outside this plan

- **The Grok chat lane.** `code_interpreter_call.outputs` is now in its `include` too, and the chat
  handler does not read `code_interpreter_call` items at all, so the same bytes arrive there and are
  dropped. Andrew's file; not touched.
- **The client.** Nothing changes until files are to be shown. The tool block already carries the
  output, and would carry `cdn_url`.
- **Other providers' sandboxes.** OpenAI, Anthropic and Gemini return references or inline parts, not
  this shape. Not looked at here.

## 7. Not known

- Whether xAI ever sends the `image` output type, and what its `url` points at.
- How large a file it will return inline.
- Whether `output_files` lists every file in the working directory or only what the run wrote, and
  whether the directory outlives one request. Both traced runs listed one file.

## 8. How often this would matter, from prod

Read 2027-01-01 evening (aggregates, read-only): 36 programs across 21 of 501 turns on OpenAI, Gemini and
Anthropic seats. None of the 36 sources writes a file. So a file from a chess program has not happened
yet on any lane; this plan covers the day a Grok seat does it.

Sending programs back between a turn's requests (xAI accepts the item; see the lane's as-built notes)
meets this plan in one place: a replayed item carries its `outputs`, bytes included. If files are
uploaded and their bytes dropped from what is stored, the same should hold for what is sent back, and
whether xAI accepts the item with the bytes removed is not known.

## 9. Decisions for Andrew

1. Rows: A (link only) or B (attachment rows and the new table).
2. If B: the ref table of section 5, or the nullable key on `Attachment`.
3. Timing: started where the item closes and awaited before settling, or another row of the table in 4.2.
4. Whether a match's `conversationId`, when it has one, goes on the `Attachment`.
