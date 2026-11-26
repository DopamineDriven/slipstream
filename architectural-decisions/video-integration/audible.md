# Audible: `AttachmentBlock`

Status: design, 2026-10-25, revised after Astra's read (`notes/claude-read.md`). Supersedes the `Original*Metadata` twins (migrated 2026-10-20, empty in dev and prod). Companion to `patch-client-metadata-extraction.md`, whose §5 and §6 change as noted in §10 below.

## 0. The call

`Attachment` becomes a parent that owns identity, ownership and lifecycle. Every stored file becomes an `AttachmentBlock` that owns its storage identity. The four media metadata tables key to the block. The `compat*` column set and the twin tables both go, because each existed only to hold a second representation on a row built for one.

Same move as `Message` → `MessageBlock`, for the same reason, with the same rollout.

```
Message                             Attachment
  content, thinkingText,  ───►        cdnUrl, key, size, checksum…
  thinkingDuration                    + compatCdnUrl, compatKey, compatSize…
       │                                   │
       ▼                                   ▼
MessageBlock                        AttachmentBlock
  type: THINKING | TEXT | …           kind: ORIGINAL | COMPAT
  content                             cdnUrl, key, size, checksum… (once)
  @@unique([messageId, ordinal])      @@unique([attachmentId, kind])
```

The compound unique is the whole relationship model: an attachment has at most one block of each kind, and `kind` is the address. No block-to-block link, no selection pointers on the parent. Regenerating a compat replaces the COMPAT row; retained compat history is not a requirement (§11 has the escape hatch if it ever becomes one).

## 1. Why now

- **The twins are empty.** Dropping them moves no data. The moment the extraction route ships and finalize starts writing `original*`, that stops being true.
- **The writers are unwritten.** Finalize's `original*` arm, the compat passes' second row, the extraction route's output shape, the video and poster DTOs: all about to be authored. Authoring against blocks costs the same as authoring against twins.
- **The read surface doesn't have to move.** `compatCdnUrl` is read in 61 source files, `compatStatus` in 64, `AttachmentSingleton` or `attachmentInclude` in 43. All keep reading the legacy columns until the gallery pass, because the legacy columns stay as write-through mirrors. Add, dual-write, backfill, swap readers, prune.
- **`compatStatus` survives unchanged.** It keeps its four values and its meaning; §3 shows each as rows.

## 2. Schema

### 2.1 The block

```prisma
enum AttachmentBlockKind {
  ORIGINAL
  COMPAT
}

model AttachmentBlock {
  id           String              @id @default(cuid(2))
  attachmentId String
  kind         AttachmentBlockKind

  // storage identity — the columns Attachment carries today, once per block
  bucket             String
  key                String
  versionId          String?
  s3ObjectId         String?      @unique // "s3://bucket/key#<versionId|nov>"
  region             String       @default("us-east-1")
  cdnUrl             String?
  publicUrl          String?
  filename           String?
  ext                String?
  mime               String?
  size               BigInt?
  etag               String?
  checksumAlgo       ChecksumAlgo @default(SHA256)
  checksumSha256     String?
  storageClass       String?
  cacheControl       String?
  contentDisposition String?
  contentEncoding    String?
  sseAlgorithm       String?
  sseKmsKeyId        String?
  expiresAt          DateTime?
  s3LastModified     DateTime?
  /// finalize for ORIGINAL; end of the compat pass for COMPAT
  readyAt            DateTime?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  attachment Attachment @relation("AttachmentBlocks", fields: [attachmentId], references: [id], onDelete: Cascade)

  image    MetadataImage?
  video    MetadataVideo?
  audio    MetadataAudio?
  document MetadataDocument?

  @@unique([attachmentId, kind])
  @@index([cdnUrl])
  @@index([checksumSha256])
}
```

`uploadDuration`, `sourceUrl`, `thumbnailKey`, `deletedAt`, `status` stay on `Attachment`: they describe the upload event or the logical asset, not bytes in a bucket.

### 2.2 Metadata keyed to the block

Four tables, own cuid2, `blockId @unique`, the legacy table's columns otherwise. Shown for image; video, audio and document follow the same pattern with their own columns, `MetadataDocument` carrying the `PaperSize` six.

```prisma
model MetadataImage {
  id      String          @id @default(cuid(2))
  blockId String          @unique
  block   AttachmentBlock @relation(fields: [blockId], references: [id], onDelete: Cascade)

  format      ImageFormat @default(unknown)
  width       Float
  height      Float
  aspectRatio Float?      @default(1.0)
  frames      Int         @default(1)
  hasAlpha    Boolean?
  animated    Boolean     @default(false)
  orientation Int?        @db.SmallInt
  colorSpace  ColorSpace?
  colorModel  ColorModel?
  exifDateTimeOriginal DateTime?
  cameraMake           String?
  cameraModel          String?
  lensModel            String?
  gpsLat Float?
  gpsLon Float?
  dominantColorHex String? @db.VarChar(7)
  iccProfile       String?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([format])
  @@index([width, height])
  @@index([animated])
}
```

No `kind` column on the metadata: the block carries it. One metadata row per block.

### 2.3 What `Attachment` gains, and what it keeps for now

```prisma
model Attachment {
  // … every existing column stays, as a write-through mirror, until the prune (§9)

  blocks AttachmentBlock[] @relation("AttachmentBlocks")

  // dropped in the same migration (empty, read from one file, written only by undeployed DTOs):
  //   originalImage, originalVideo, originalAudio, originalDocument
}
```

One relation. Which block fills which role is answered by `kind` plus `compatStatus` (§3), so nothing else is added to the parent.

### 2.4 End state of `Attachment`

After the prune, the parent holds no storage column at all:

```prisma
model Attachment {
  id                String       @id @default(cuid(2))
  conversationId    String?
  messageId         String?
  messageBlockId    String?
  userId            String
  draftId           String?
  batchId           String?
  generationGroupId String?
  seriesId          String?

  origin         AssetOrigin   @default(UPLOAD)
  status         AssetStatus   @default(REQUESTED)
  uploadMethod   UploadMethod  @default(SERVER)
  assetType      AssetType     @default(UNKNOWN)
  compatStatus   CompatStatus?
  uploadDuration Float?
  sourceUrl      String?
  thumbnailKey   String?
  deletedAt      DateTime?

  parentAttachmentId String?
  rootAttachmentId   String?

  blocks AttachmentBlock[] @relation("AttachmentBlocks")
  // other relations unchanged, minus image/video/audio/document and the four original*
}
```

`Message` with no `content` column.

## 3. The four states as rows

```ts
// null — attached or pasted, not yet finalized. No blocks.
attachment = { compatStatus: null }
blocks     = []

// ALIASED — one block fills both roles. No copy, nothing to drift.
attachment = { compatStatus: "ALIASED" }
blocks     = [{ id: "blk_a", kind: "ORIGINAL", cdnUrl: ".../1762-photo.jpg", mime: "image/jpeg" }]

// PENDING — the compat role unfilled while the pass runs.
attachment = { compatStatus: "PENDING" }
blocks     = [{ id: "blk_b", kind: "ORIGINAL", cdnUrl: ".../1762-scan.heic", mime: "image/heic" }]

// ACTIVE — two blocks.
attachment = { compatStatus: "ACTIVE" }
blocks     = [
  { id: "blk_b", kind: "ORIGINAL", cdnUrl: ".../1762-scan.heic",       mime: "image/heic" },
  { id: "blk_c", kind: "COMPAT",   cdnUrl: ".../converted/att_….webp", mime: "image/webp" }
]

// FAILED — the pass failed. ORIGINAL only; the compat role is unresolvable, not aliased.
attachment = { compatStatus: "FAILED" }
blocks     = [{ id: "blk_d", kind: "ORIGINAL", cdnUrl: ".../1762-broken.tiff", mime: "image/tiff" }]
```

The invariant, stated to cover all four values and the pre-finalize null: **`ALIASED` or `ACTIVE` means the compat role resolves to a block**, the ORIGINAL for ALIASED, the COMPAT for ACTIVE. `PENDING` and `FAILED` mean it does not, and the writer that sets `ALIASED` or `ACTIVE` is the one that guarantees the row exists first.

Resolution lives in one function per side, server and `toAssetView`:

```ts
function compatBlockOf(a: AttachmentSingleton<true>) {
  if (a.compatStatus === "ALIASED") return a.blocks.find(b => b.kind === "ORIGINAL");
  if (a.compatStatus === "ACTIVE")  return a.blocks.find(b => b.kind === "COMPAT");
  return undefined; // null | PENDING | FAILED
}
function originalBlockOf(a: AttachmentSingleton<true>) {
  return a.blocks.find(b => b.kind === "ORIGINAL");
}
```

That is the branch the `compat*` dupes avoided, moved from every reader into one resolver. `ALIASED` is an identity statement, the same block in both roles; it says nothing about whether a given provider endpoint will accept the file, which stays a separate concern.

**`COMPAT` is the chat compat and nothing else.** Its rule (`handleCompatStatus`: supported extension, under 2000 px for images) is the intersection of the chat providers' content-block constraints, so that one object satisfies all of them. Generation providers are not in that set and are usually more permissive on input, so a generation job's refs read the **ORIGINAL** block by default and the target provider's own input rules decide whether it passes; those rules live in `@slipstream/video-gen` beside the per-model output constraints. If a specific provider ever needs a transformed input, that is a stored file and therefore a block, with its own kind (`COMPAT_GROK`, say) under the same `@@unique([attachmentId, kind])`, one per kind, same storage columns. Not an `AttachmentProvider` row: that table holds provider file-store references (`providerUri`, expiry, key fingerprint) to a block, not objects in our buckets. Gemini and Grok both accept large inputs in pixel dimensions and bytes, so the expected outcome is that no such kind is ever added and generation refs read ORIGINAL. Generated assets are `ALIASED` by construction, get the second shape, and stay that way; nothing about being used as a ref input adds a COMPAT row.

## 4. Writers during the transition

Every writer does two things: the block with its metadata, and the legacy mirror it writes today. The mirror lines disappear at the prune.

### 4.1 Finalize (`handleAssetUploadComplete`)

One statement, since nothing on the parent needs the block's id:

```ts
const attachment = await tx.attachment.update({
  where: { id: attachmentId },
  include: { ...this.attachmentInclude },
  data: {
    compatStatus,
    blocks: {
      create: {
        kind: "ORIGINAL",
        bucket: finalBucket,
        key: finalKey,
        versionId: finalVersion,
        s3ObjectId: finalS3ObjectId,
        cdnUrl,
        publicUrl,
        filename,
        ext,
        mime: contentType,
        size: this.toBigInt(size, bytesUploaded),
        etag: finalEtag ?? etag,
        checksumAlgo: checksum?.algo,
        checksumSha256: checksum?.value,
        storageClass,
        cacheControl,
        contentDisposition,
        expiresAt: expires,
        s3LastModified: s3ModDate,
        readyAt: s3ModDate,
        // exactly one of the four, by assetType; `metadata` is the relayed MetadataUnion arm
        image: metadata.__type === "IMAGE" ? { create: metadata } : undefined,
        document: metadata.__type === "DOCUMENT" ? { create: metadata } : undefined,
        audio: metadata.__type === "AUDIO" ? { create: metadata } : undefined,
        video: metadata.__type === "VIDEO" ? { create: metadata } : undefined
      }
    },
    // ── legacy mirror, until the prune: today's updateAttachment body, unchanged ──
    bucket: finalBucket, key: finalKey, versionId: finalVersion, s3ObjectId: finalS3ObjectId,
    cdnUrl, publicUrl, filename, ext, mime: contentType, size: this.toBigInt(size, bytesUploaded),
    etag: finalEtag ?? etag, checksumAlgo: checksum?.algo, checksumSha256: checksum?.value,
    storageClass, cacheControl, contentDisposition, expiresAt: expires, s3LastModified: s3ModDate,
    ...(compatStatus === "ALIASED"
      ? { compatCdnUrl: cdnUrl, compatKey: finalKey, compatMime: contentType, compatExt: ext,
          compatS3ObjectId: finalS3ObjectId, compatVersionId: finalVersion, compatReadyAt: s3ModDate,
          compatFilename: filename, compatSize: this.toBigInt(size, bytesUploaded) }
      : {}),
    image: metadata.__type === "IMAGE" ? { upsert: { where: { attachmentId }, create: metadata, update: metadata } } : undefined
    // document / audio / video upserts likewise
  }
});
```

### 4.2 Compat pass (`convertImage` → `updateImgAttachmentCompat`, and the document pass)

```ts
const row = await tx.attachment.update({
  where: { id },
  include: { ...this.attachmentInclude },
  data: {
    compatStatus: "ACTIVE",
    blocks: {
      create: {
        kind: "COMPAT",
        bucket: toS3.bucket, key: toS3.key, versionId: toS3.versionId, s3ObjectId: toS3.s3ObjectId,
        cdnUrl: toS3.cdnUrl, filename: compatFilename, ext: target, mime: `image/${target}`,
        size: BigInt(toS3.size), etag: toS3.etag,
        checksumAlgo: toS3.checksum?.algo, checksumSha256: toS3.checksum?.value,
        cacheControl: toS3.cacheControl, contentDisposition: toS3.contentDisposition,
        s3LastModified: toS3.lastModified ? new Date(toS3.lastModified) : null,
        readyAt: new Date(),
        image: { create: convertedSpecsRow }   // pdfdown on the converted PDF for documents (route doc §6.1)
      }
    },
    // ── legacy mirror, until the prune ──
    compatCdnUrl: toS3.cdnUrl, compatKey: toS3.key, compatMime: `image/${target}`, compatExt: target,
    compatS3ObjectId: toS3.s3ObjectId, compatVersionId: toS3.versionId, compatReadyAt: new Date(),
    compatFilename, compatSize: BigInt(toS3.size),
    image: { upsert: { where: { attachmentId: id }, create: convertedSpecsRow, update: convertedSpecsRow } }
    // NOTE: the pass stops writing the unprefixed cacheControl / contentDisposition / s3LastModified /
    // checksumAlgo / checksumSha256 it writes today. Those belong to the COMPAT block now, and on the
    // parent they described the original. See §6 for what that overwrite did to historical rows.
  }
});

// registry write-through + push, the third site (route doc §4.1 / §6.1)
this.prisma.setRegistryAttachment(userId, registryRow(row));
ws.send(JSON.stringify({ type: "hydrate_attachment_by_id_ack", conversationId: key, attachment: registryRow(row) }));
```

A regenerated compat is `blocks: { update: { where: { attachmentId_kind: { attachmentId, kind: "COMPAT" } }, data: … } }` or a delete-and-create, not a second COMPAT row; the unique forbids two. One storage fact to respect when regenerating: the buckets are versioned but CDN URLs carry no version, so a regeneration that reuses the compat key (`att_<id>.<ext>`, same ext) changes the bytes every holder of that `cdnUrl` sees, including a ref's snapshot. A regeneration that should not affect earlier consumers writes a new key.

### 4.3 Generated assets (video, poster, inline image DTOs)

One ORIGINAL block, `ALIASED`. The DTO's nested metadata create moves from `attachment.video` to `block.video`; the legacy `video` create stays beside it as the mirror.

```ts
compatStatus: "ALIASED",
blocks: {
  create: {
    kind: "ORIGINAL",
    bucket: s3RTHelper.bucket, key: s3RTHelper.key, versionId: s3RTHelper.versionId,
    s3ObjectId: s3RTHelper.s3ObjectId, cdnUrl: s3RTHelper.cdnUrl, publicUrl: s3RTHelper.publicUrl,
    filename, ext, mime, size, etag: s3RTHelper.etag ?? null,
    checksumAlgo: s3RTHelper.checksum?.algo ?? "CRC32", checksumSha256: s3RTHelper.checksum?.value ?? null,
    readyAt: new Date(),
    video: { create: videoRow }
  }
},
video: { create: videoRow }   // legacy mirror
```

`inlineImagePostUploadObj` is live and keeps its current shape; the backfill covers its rows.

## 5. Readers

Nothing moves in v1. The include grows by one relation:

```ts
public get attachmentInclude() {
  return {
    // …everything that is there today…
    blocks: { include: { image: true, video: true, audio: true, document: true } }
  } as const satisfies AttachmentInclude;
}
```

`AttachmentSingleton` grows one array and no existing field changes, so the 43 sites compile as they are. Astra suggests loading blocks only where consumed until readers move; the standing rule here is one include shape everywhere, so this is Andrew's call, and the cost either way is small.

At the gallery pass the reads move through the two resolvers in §3:

```ts
// before                              // after
attachment.cdnUrl                      originalBlockOf(attachment)?.cdnUrl
attachment.compatCdnUrl                compatBlockOf(attachment)?.cdnUrl
attachment.image                       originalBlockOf(attachment)?.image   // or compatBlockOf, by caller
urlExtWorkup: ACTIVE ? compat* : base  compatBlockOf(attachment)            // the branch lives here now
```

## 6. Backfill

Historical rows have a wrinkle Astra caught and the code confirms. `UpdateAttachmentCompatProps` lets the image compat pass write **unprefixed** `cacheControl`, `contentDisposition`, `s3LastModified`, `checksumAlgo` and `checksumSha256`, and `convertImage` does. So on an ACTIVE image row those five main columns describe the **converted** object; only `size` and `filename` were prefixed. The backfill reconciles per field rather than copying "main columns = original".

```ts
// pass 1: ORIGINAL block per attachment. Field sources depend on compatStatus.
for (const a of await prisma.attachment.findMany({ where: { cdnUrl: { not: null }, blocks: { none: {} } } })) {
  const overwritten = a.compatStatus === "ACTIVE" && a.assetType === "IMAGE";
  // the original object's own facts, when the pass overwrote the parent's copy of them
  const head = overwritten ? await s3.headObject({ Bucket: a.bucket, Key: a.key, VersionId: a.versionId ?? undefined, ChecksumMode: "ENABLED" }) : null;

  await prisma.attachmentBlock.create({
    data: {
      attachmentId: a.id, kind: "ORIGINAL",
      bucket: a.bucket, key: a.key, versionId: a.versionId, s3ObjectId: a.s3ObjectId, region: a.region,
      cdnUrl: a.cdnUrl, publicUrl: a.publicUrl, filename: a.filename, ext: a.ext, mime: a.mime, size: a.size,
      etag: head?.ETag?.replace(/"/g, "") ?? a.etag,
      checksumAlgo: overwritten ? "SHA256" : a.checksumAlgo,
      checksumSha256: overwritten ? (head?.ChecksumSHA256 ?? null) : a.checksumSha256,
      cacheControl: overwritten ? (head?.CacheControl ?? null) : a.cacheControl,
      contentDisposition: overwritten ? (head?.ContentDisposition ?? null) : a.contentDisposition,
      s3LastModified: overwritten ? (head?.LastModified ?? null) : a.s3LastModified,
      storageClass: a.storageClass, contentEncoding: a.contentEncoding,
      sseAlgorithm: a.sseAlgorithm, sseKmsKeyId: a.sseKmsKeyId, expiresAt: a.expiresAt,
      readyAt: a.createdAt
    }
  });
}

// pass 2: COMPAT block per ACTIVE row. The compat* columns plus the five unprefixed ones the pass wrote.
for (const a of await prisma.attachment.findMany({ where: { compatStatus: "ACTIVE", blocks: { none: { kind: "COMPAT" } } } })) {
  await prisma.attachmentBlock.create({
    data: {
      attachmentId: a.id, kind: "COMPAT",
      // bucket parsed from compatS3ObjectId ("s3://bucket/key#version"), not assumed equal to the original's:
      // four buckets exist (dev/prod × generated/uploaded), all private + versioned behind per-env CloudFront
      bucket: bucketOf(a.compatS3ObjectId), key: a.compatKey, versionId: a.compatVersionId, s3ObjectId: a.compatS3ObjectId,
      cdnUrl: a.compatCdnUrl, filename: a.compatFilename, ext: a.compatExt, mime: a.compatMime, size: a.compatSize,
      checksumAlgo: a.checksumAlgo, checksumSha256: a.checksumSha256,
      cacheControl: a.cacheControl, contentDisposition: a.contentDisposition, s3LastModified: a.s3LastModified,
      readyAt: a.compatReadyAt
    }
  });
}

// pass 3: legacy metadata rows attach to the block they actually describe
//   ALIASED  → the ORIGINAL block (the row describes the original, which is also the compat)
//   ACTIVE   → the COMPAT block (convertImage upserted the converted asset's specs into this row)
//   ACTIVE originals → re-extract from the original object; this is backfill-original-metadata.ts
//                      pointed at MetadataImage/… on the ORIGINAL block instead of the twin
```

Document ACTIVE rows (Adobe path) didn't take the unprefixed overwrite, so `overwritten` is image-only, but the `HeadObject` is cheap enough that running it for every ACTIVE row and trusting S3 over the column is also fine. Pass 3's third line is the script that already exists, with the write target changed; its prod runbook still applies.

Cross-checks after each environment:

```sql
-- every finalized attachment has exactly one ORIGINAL block
select count(*) from "Attachment" a where a."cdnUrl" is not null
  and (select count(*) from "AttachmentBlock" b where b."attachmentId" = a.id and b.kind = 'ORIGINAL') <> 1;
-- every ACTIVE has a COMPAT block, nothing else does
select count(*) from "Attachment" a where (a."compatStatus" = 'ACTIVE')
  <> exists(select 1 from "AttachmentBlock" b where b."attachmentId" = a.id and b.kind = 'COMPAT');
-- every ORIGINAL block has exactly one metadata row of its attachment's type
```

## 7. Rollout

1. **Migration A (dev):** `AttachmentBlockKind`, `AttachmentBlock`, the four `Metadata*`, `Attachment.blocks`, drop the four `Original*` tables and their relations. No data moves.
2. **Writers dual-write** (§4). Readers untouched. Typecheck, lint, probe one upload per asset type and one compat pass.
3. **Backfill dev** (§6), cross-checks.
4. **Deploy.** `migrate deploy` runs A on prod. Prod dual-writes, zero blocks for old rows.
5. **Backfill prod**, same script, gated the way the Original* runbook gates it. Cross-checks.
6. **Gallery pass:** move the 43 read sites through the §3 resolvers, thin the ref tables (§8), then author **Migration B**: drop the legacy storage and `compat*` columns, drop `ImageMetadata` / `VideoMetadata` / `AudioMetadata` / `DocumentMetadata`. Dev first, verified, then deploy.

Two rules that make a rollback a code revert rather than a data recovery:

- **Dual-write until B, not until step 6.** Between the reader swap and B, prod serves from blocks while the legacy rows keep receiving writes.
- **Author B only after step 5 is verified.** Migrations deploy in file order; a B written early would run on the next prod deploy regardless of prod's backfill state.

## 8. Untouched through v1

- **Ref tables** (`ImageRef`, `VideoRef`, `AudioRef`, `DocumentRef`, `Keyframe`) keep their snapshot columns, including the `compat*` set. They are the provenance of what a job received. Thinning them to `blockId` plus usage columns (`designation`, `ordinal`, `start_offset`, `end_offset`, `fps`, the voice arm) is a gallery-pass item. With at most one COMPAT per attachment and replacement on regeneration, a ref that must pin the exact object it received keeps `cdnUrl` as its snapshot even after thinning; that is the one column the thinning should not remove.
- **`VideoGenOutput`, `Poster`** keep their denormalized `cdnUrl` / `width` / `height` / `poster*`. Whether they later point at a block or keep the snapshot is Andrew's call.
- **`AttachmentProvider`** stays as is. It is our attachment as hosted by a third party, one of the providers that offers file hosting, keyed per provider and per key fingerprint, carrying the provider's URI, expiry and state. The copy lives on their side; the row is our record of it. Not a block, not where derivatives live (§3). It should gain `blockId` at the gallery pass so it records which block was uploaded.
- **`compatStatus`** stays as the lifecycle flag, unchanged meaning and values.

## 9. Prune list (Migration B)

```
Attachment:  bucket key versionId region s3ObjectId cdnUrl publicUrl filename ext mime size etag
             checksumAlgo checksumSha256 storageClass cacheControl contentDisposition contentEncoding
             sseAlgorithm sseKmsKeyId expiresAt s3LastModified
             compatMime compatExt compatVersionId compatKey compatS3ObjectId compatReadyAt compatCdnUrl
             compatFilename compatSize
             relations image video document audio
tables:      ImageMetadata VideoMetadata AudioMetadata DocumentMetadata
indexes:     @@index([cdnUrl]) @@index([compatCdnUrl]) @@index([checksumSha256]) on Attachment (they live on the block)
refs:        width height mime aspectRatio compat* on ImageRef/VideoRef; compat* on AudioRef/DocumentRef → blockId (cdnUrl stays as the snapshot)
types:       AttachmentExcludeUnion loses the storage + compat members; *WireProps exclusions shrink to match
```

## 10. Effects on the extraction-route doc

- **§5 `MetadataUnion`** arms become the block-metadata row shapes: `Rm<MetadataImageSingleton, "id" | "blockId" | "createdAt" | "updatedAt"> & { __type: "IMAGE" }` and likewise for the other three. Same fields as today's arms minus the keys, so the route's output doesn't change shape, only its type's origin.
- **§6 finalize** writes the ORIGINAL block (§4.1 here) instead of an `original*` upsert. The ALIASED "copy into the compat twin" step disappears: ALIASED is a status, not a copy.
- **§3.1.1** the `PaperSize` six live on `MetadataDocument`; the legacy `DocumentMetadata` keeps them too as the mirror until B.
- **§4.1 / §6.1** registry push sites unchanged; the pushed row carries `blocks` once the include grows.

## 11. Open

- **Table names.** `MetadataImage`, `MetadataDocument`, `MetadataVideo`, `MetadataAudio` as proposed, or `ImageBlockMetadata` et al.
- **Include growth timing.** One shape everywhere (the standing rule) versus Astra's load-where-consumed. Andrew's call.
- **If addressable compat history ever becomes a requirement.** The bytes are already retained: the buckets are versioned, so a same-key regeneration leaves the previous object at `(key, versionId)`. What the one-row model drops is the address, the replaced row's `versionId` in the database and the version-less CDN URL serving only the current bytes. The cheap fix for a consumer that must pin the exact object it received is to snapshot `versionId` beside `cdnUrl` on the ref. The full fix, only if several compats must be first-class rows: relax the unique to `@@unique([attachmentId, kind, ordinal])` or similar, add `originalVariantId String?` (non-unique, FK on the derived row) with `compatVariants AttachmentBlock[]` as the back-relation, add a selection pointer on `Attachment` for the current compat, and change the compat key from the attachment-scoped `converted/att_<attachmentId>.<ext>` to a block-scoped one, since the current key admits one object per attachment and extension. None of that is needed while an attachment owns one original and at most one compat, and nothing in this design makes it harder later.
- **A permanent display mirror on `Attachment`.** `MessageBlock` kept `cdnUrl` / `width` / `height` on the FINAL image block for the hot path. If a single `cdnUrl` on the parent is wanted after B for the same reason, it is one column kept rather than twenty, and it is the original's.
