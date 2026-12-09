import type { $Enums } from "@/client-node.ts";
import type {
  AudioFacts,
  DocumentFacts,
  ImageFacts,
  Specs
} from "@d0paminedriven/mimedown";
import { createHash } from "node:crypto";
import { statSync } from "node:fs";
import { BaseService } from "@/test/base.ts";
import { Fs } from "@d0paminedriven/fs";
import { createId } from "@paralleldrive/cuid2";
import * as dotenv from "dotenv";
import pg from "pg";

dotenv.config({ quiet: true });

type BackfillTarget = "dev" | "prod";

/** one row of an index file, as attachment-backfill.ts `coalesce` writes it */
interface IndexRow {
  userId: string;
  conversationId: string;
  messageId: string;
  attachmentId: string;
  filename: string | null;
  ordinal: number;
  kind: $Enums.AttachmentBlockKind;
  cdnUrl: string;
  ext: string;
  assetType: $Enums.AssetType;
  compatStatus: $Enums.CompatStatus | null;
}

/** one channel of a waveform after attachment-backfill.ts `read` spread the typed arrays */
interface WaveformChannelJson {
  min: number[];
  max: number[];
  peak: number[];
  rms: number[];
}

/**
 * Either form is read: `envelope` is the single array (audiodown's, and mimedown's once it has
 * one), `channels` is what mimedown 0.9 gives and the envelope is derived from.
 */
interface WaveformJson {
  envelope?: number[];
  channels?: WaveformChannelJson[];
}

/**
 * A specs file: mimedown's Specs, with the waveform beside it for audio. `read` has written the
 * outcome two ways (`waveformSuccess` + `waveform`, or `waveform` / `waveformWhyNot`); both parse.
 */
type SpecsFile = Specs & {
  waveformSuccess?: boolean;
  waveform?: WaveformJson;
  waveformWhyNot?: unknown;
};

/** one stored object on disk: its index row, its bytes, and what mimedown read from them */
interface TreeObject {
  row: IndexRow;
  assetPath: string;
  size: number;
  specs: SpecsFile;
  /**
   * The attachment is an image with a second, converted object. On those rows the compat pass
   * overwrote `checksumAlgo`, `checksumSha256` and `s3LastModified` with the converted object's;
   * `etag` stayed the upload's (dev, 2026-11-28: 34 of 34 on each count).
   */
  swapped: boolean;
}

interface BlockInput {
  id: string;
  attachmentId: string;
  kind: $Enums.AttachmentBlockKind;
  size: number;
  mime: string;
  /** base64 SHA-256 of the bytes on disk, only for an ORIGINAL whose own checksum the row no longer holds */
  sha256: string | null;
  swapped: boolean;
}

interface ImageInput {
  id: string;
  attachmentId: string;
  kind: $Enums.AttachmentBlockKind;
  format: string;
  width: number;
  height: number;
  aspectRatio: number | null;
  frames: number;
  hasAlpha: boolean | null;
  isAnimated: boolean;
  orientation: number | null;
  colorSpace: ImageFacts["colorSpace"];
  colorModel: ImageFacts["colorModel"];
  exifDateTimeOriginal: string | null;
  cameraMake: string | null;
  cameraModel: string | null;
  lensModel: string | null;
  gpsLat: number | null;
  gpsLon: number | null;
  iccProfile: string | null;
}

interface DocumentInput {
  id: string;
  attachmentId: string;
  kind: $Enums.AttachmentBlockKind;
  format: string;
  pageCount: number | null;
  wordCount: number | null;
  language: string | null;
  title: string | null;
  author: string | null;
  subject: string | null;
  keywords: string[];
  pdfVersion: string | null;
  isEncrypted: boolean;
  isSearchable: boolean;
  isLinearized: boolean | null;
  encoding: string | null;
  lineCount: number | null;
  textPreview: string | null;
  pageWidth: number | null;
  pageHeight: number | null;
  paperSize: string | null;
  pageSizeUniform: boolean | null;
  imageCount: number;
  annotCount: number;
  createdAt: string | null;
}

interface AudioInput {
  id: string;
  attachmentId: string;
  kind: $Enums.AttachmentBlockKind;
  format: string;
  duration: number;
  bitrate: number | null;
  sampleRate: number | null;
  channels: number | null;
  codec: string | null;
  title: string | null;
  artist: string | null;
  album: string | null;
  year: number | null;
  genre: string | null;
  waveformPeaks: number[];
}

/**
 * Fills `Attachment.ordinal`, `AttachmentBlock`, `Image`, `Document` and `Audio` from the tree
 * attachment-backfill.ts leaves under `src/test/__out__/att/<env>`: `coalesce` writes the index and
 * the bytes, `read` writes mimedown's specs (and waveforms) beside them. The bytes and the specs
 * are the source for every metadata row; the legacy tables are read only for audio tags.
 *
 * Block columns carried over after the inserts, for new and existing blocks alike: an ORIGINAL
 * block's `uploadDuration` (off its attachment), a COMPAT block's `sourceUrl` (its ORIGINAL's
 * cdnUrl), and an image block's display `width` / `height` (off its Image row; skipped on a
 * database that does not have those two columns yet). An ORIGINAL block's `sourceUrl` and every
 * block's `deletedAt` are left as they are.
 *
 * Everything runs in one transaction. `rehearse` rolls it back after the cross-checks, `exe` commits.
 * Every statement skips what already exists, so a second run only adds what is new.
 */
export class AttachmentBlockBackfill extends BaseService {
  constructor(protected fs: Fs) {
    super();
  }

  private async resolveDbUrl(target: BackfillTarget) {
    if (target === "dev") {
      if (process.env.DATABASE_URL) {
        return process.env.DATABASE_URL;
      } else {
        throw new Error("dev DATABASE_URL secret not found");
      }
    } else {
      const { Credentials } = await import("@slipstream/credentials");
      const cred = new Credentials();
      return await cred.get("DATABASE_URL");
    }
  }

  /**
   * One row per attachment: the ordinal it should carry.
   * draftId present -> its fourth segment; a generated image -> the number before its extension; anything else -> 0.
   *
   * `(batchId, ordinal)` has to be unique. The first week of drafts (2025-08-29 to 2025-09-05) gave
   * every file of a batch the same number, so a batch in which a derived ordinal repeats is numbered
   * 0..n-1 instead, by derived ordinal and then by creation time. Every other batch keeps what was derived.
   */
  private get ordinalPlanSql() {
    // prettier-ignore
    return `SELECT f."attachmentId", f."batchId", f."seriesId",
                   CASE WHEN f."repeats" THEN f."position" ELSE f."derived" END AS "ordinal"
            FROM (
              SELECT c.*,
                     bool_or(c."batchId" IS NOT NULL AND c."same" > 1) OVER (PARTITION BY c."batchId") AS "repeats",
                     (row_number() OVER (PARTITION BY c."batchId" ORDER BY c."derived", c."createdAt", c."attachmentId") - 1)::int AS "position"
              FROM (
                SELECT d.*, count(*) OVER (PARTITION BY d."batchId", d."derived") AS "same"
                FROM (
                  SELECT a."id" AS "attachmentId", a."batchId", a."seriesId", a."createdAt",
                         CASE
                           WHEN a."draftId" ~ '~[0-9]{1,6}$'
                             THEN substring(a."draftId" from '~([0-9]{1,6})$')::int
                           WHEN a."assetType" = 'IMAGE'::"AssetType"
                            AND a."cdnUrl" ~ '/generated/[^/]+/[^/]+-[0-9]{1,3}[.][^./]+$'
                             THEN substring(a."cdnUrl" from '-([0-9]{1,3})[.][^./]+$')::int
                           ELSE 0
                         END AS "derived"
                  FROM "Attachment" a
                ) d
              ) c
            ) f` as const;
  }

  /** how many `(key, ordinal)` pairs the plan would leave shared by more than one attachment; 0 means the unique key can be created */
  private repeatsUnderPlanSql(key: "batchId" | "seriesId") {
    // prettier-ignore
    return `SELECT count(*)::int AS n
            FROM (
              SELECT p."${key}", p."ordinal"
              FROM (${this.ordinalPlanSql}) p
              WHERE p."${key}" IS NOT NULL
              GROUP BY 1, 2
              HAVING count(*) > 1
            ) r` as const;
  }

  /** the same count over what the table holds now */
  private repeatsInTableSql(key: "batchId" | "seriesId") {
    // prettier-ignore
    return `SELECT count(*)::int AS n
            FROM (
              SELECT a."${key}", a."ordinal"
              FROM "Attachment" a
              WHERE a."${key}" IS NOT NULL
              GROUP BY 1, 2
              HAVING count(*) > 1
            ) r` as const;
  }

  /**
   * ORIGINAL rows of the payload: the upload's storage identity off the attachment row, the size off disk.
   * A last-modified before 2000 is the finalize bug (`new Date(Number.parseInt(isoString))` lands on
   * 1970-01-01T00:00:02.026Z), so it is read as absent.
   */
  private get originalBlockSql() {
    // prettier-ignore
    return `INSERT INTO "AttachmentBlock"
              ("id", "attachmentId", "kind", "bucket", "key", "versionId", "s3ObjectId", "region", "cdnUrl", "filename", "ext", "mime", "size", "etag",
               "checksumAlgo", "checksum", "cacheControl", "contentDisposition", "s3LastModified", "readyAt", "createdAt", "updatedAt")
            SELECT u."id", a."id", 'ORIGINAL'::"AttachmentBlockKind", a."bucket", a."key", a."versionId", a."s3ObjectId", a."region", a."cdnUrl",
                   a."filename", a."ext", coalesce(a."mime", u."mime"), u."size", a."etag",
                   CASE WHEN u."swapped" THEN 'SHA256'::"ChecksumAlgo" ELSE a."checksumAlgo" END,
                   CASE WHEN u."swapped" THEN u."sha256" ELSE a."checksumSha256" END,
                   a."cacheControl", a."contentDisposition",
                   CASE WHEN u."swapped" OR a."s3LastModified" < '2000-01-01' THEN NULL ELSE a."s3LastModified" END,
                   CASE WHEN u."swapped" OR a."s3LastModified" IS NULL OR a."s3LastModified" < '2000-01-01'
                     THEN a."createdAt" ELSE a."s3LastModified" END,
                   a."createdAt", now()
            FROM jsonb_to_recordset($1::jsonb)
              AS u("id" text, "attachmentId" text, "kind" text, "size" bigint, "mime" text, "sha256" text, "swapped" boolean)
            JOIN "Attachment" a ON a."id" = u."attachmentId"
            WHERE u."kind" = 'ORIGINAL'
            ON CONFLICT ("attachmentId", "kind") DO NOTHING` as const;
  }

  /** COMPAT rows of the payload: the compat* columns, plus the checksum and last-modified the pass left on the row */
  private get compatBlockSql() {
    // prettier-ignore
    return `INSERT INTO "AttachmentBlock"
              ("id", "attachmentId", "kind", "bucket", "key", "versionId", "s3ObjectId", "region", "cdnUrl", "filename", "ext", "mime", "size", "etag",
               "checksumAlgo", "checksum", "cacheControl", "contentDisposition", "s3LastModified", "readyAt", "createdAt", "updatedAt")
            SELECT u."id", a."id", 'COMPAT'::"AttachmentBlockKind",
                   coalesce(nullif(split_part(substring(a."compatS3ObjectId" from '^s3://(.*)$'), '/', 1), ''), a."bucket"),
                   coalesce(a."compatKey", regexp_replace(a."compatCdnUrl", '^https?://[^/]+/', '')),
                   a."compatVersionId",
                   CASE WHEN a."compatS3ObjectId" IS DISTINCT FROM a."s3ObjectId" THEN a."compatS3ObjectId" END,
                   a."region", a."compatCdnUrl",
                   coalesce(a."compatFilename", regexp_replace(a."compatCdnUrl", '^.*/', '')),
                   a."compatExt", coalesce(a."compatMime", u."mime"), u."size", NULL,
                   CASE WHEN u."swapped" THEN a."checksumAlgo" ELSE 'SHA256'::"ChecksumAlgo" END,
                   CASE WHEN u."swapped" THEN a."checksumSha256" END,
                   NULL, NULL,
                   CASE WHEN u."swapped" THEN a."s3LastModified" END,
                   coalesce(a."compatReadyAt", CASE WHEN u."swapped" THEN a."s3LastModified" END, a."createdAt"),
                   coalesce(a."compatReadyAt", a."createdAt"), now()
            FROM jsonb_to_recordset($1::jsonb)
              AS u("id" text, "attachmentId" text, "kind" text, "size" bigint, "mime" text, "sha256" text, "swapped" boolean)
            JOIN "Attachment" a ON a."id" = u."attachmentId"
            WHERE u."kind" = 'COMPAT'
            ON CONFLICT ("attachmentId", "kind") DO NOTHING` as const;
  }

  /** an ORIGINAL block takes the upload's duration off its attachment; a compat pass never recorded its own */
  private get uploadDurationSql() {
    // prettier-ignore
    return `UPDATE "AttachmentBlock" AS b
            SET "uploadDuration" = a."uploadDuration"
            FROM "Attachment" a
            WHERE a."id" = b."attachmentId"
              AND b."kind" = 'ORIGINAL'
              AND a."uploadDuration" IS NOT NULL
              AND b."uploadDuration" IS DISTINCT FROM a."uploadDuration"
              AND ($1::text[] IS NULL OR a."id" = ANY($1::text[]))` as const;
  }

  /** a COMPAT block was made from the original, so its source is the ORIGINAL block's cdnUrl */
  private get compatSourceSql() {
    // prettier-ignore
    return `UPDATE "AttachmentBlock" AS c
            SET "sourceUrl" = o."cdnUrl"
            FROM "AttachmentBlock" o
            WHERE o."attachmentId" = c."attachmentId"
              AND o."kind" = 'ORIGINAL'
              AND c."kind" = 'COMPAT'
              AND c."sourceUrl" IS DISTINCT FROM o."cdnUrl"
              AND ($1::text[] IS NULL OR c."attachmentId" = ANY($1::text[]))` as const;
  }

  /**
   * The size a picture is shown at, per image block. An Image row keeps the stored pixel size
   * (mimedown's), so a quarter-turn EXIF orientation (5 to 8) swaps the two.
   */
  private get displayDimsSql() {
    // prettier-ignore
    return `SELECT i."attBlockId",
                   CASE WHEN i."orientation" BETWEEN 5 AND 8 THEN i."height" ELSE i."width" END AS "width",
                   CASE WHEN i."orientation" BETWEEN 5 AND 8 THEN i."width" ELSE i."height" END AS "height"
            FROM "Image" i` as const;
  }

  /** an image block takes its display size off its Image row; runs after the Image inserts */
  private get blockDimsSql() {
    // prettier-ignore
    return `UPDATE "AttachmentBlock" AS b
            SET "width" = d."width",
                "height" = d."height"
            FROM (${this.displayDimsSql}) d
            WHERE d."attBlockId" = b."id"
              AND (b."width" IS DISTINCT FROM d."width" OR b."height" IS DISTINCT FROM d."height")
              AND ($1::text[] IS NULL OR b."attachmentId" = ANY($1::text[]))` as const;
  }

  /** `AttachmentBlock.width` / `height` arrive with a later migration than the blocks, so a database may not have them yet */
  private async hasBlockDims(client: pg.Client) {
    // prettier-ignore
    const res = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n
       FROM information_schema.columns
       WHERE table_schema = current_schema()
         AND table_name = 'AttachmentBlock'
         AND column_name IN ('width', 'height')`
    );
    return (res.rows[0]?.n ?? 0) === 2;
  }

  private get imageSql() {
    // prettier-ignore
    return `INSERT INTO "Image"
              ("id", "attBlockId", "attachmentId", "format", "cdnUrl", "width", "height", "aspectRatio", "frames", "hasAlpha", "isAnimated", "orientation",
               "colorSpace", "colorModel", "exifDateTimeOriginal", "cameraMake", "cameraModel", "lensModel", "gpsLat", "gpsLon", "iccProfile",
               "createdAt", "updatedAt")
            SELECT u."id", b."id", b."attachmentId", u."format", b."cdnUrl", u."width", u."height", u."aspectRatio", u."frames", u."hasAlpha", u."isAnimated",
                   u."orientation", u."colorSpace"::"ColorSpace", u."colorModel"::"ColorModel", u."exifDateTimeOriginal", u."cameraMake", u."cameraModel",
                   u."lensModel", u."gpsLat", u."gpsLon", u."iccProfile", b."createdAt", now()
            FROM jsonb_to_recordset($1::jsonb)
              AS u("id" text, "attachmentId" text, "kind" text, "format" text, "width" float8, "height" float8, "aspectRatio" float8, "frames" int,
                   "hasAlpha" boolean, "isAnimated" boolean, "orientation" smallint, "colorSpace" text, "colorModel" text,
                   "exifDateTimeOriginal" timestamp(3), "cameraMake" text, "cameraModel" text, "lensModel" text, "gpsLat" float8, "gpsLon" float8,
                   "iccProfile" text)
            JOIN "AttachmentBlock" b ON b."attachmentId" = u."attachmentId" AND b."kind" = u."kind"::"AttachmentBlockKind"
            ON CONFLICT ("attBlockId") DO NOTHING` as const;
  }

  private get documentSql() {
    // prettier-ignore
    return `INSERT INTO "Document"
              ("id", "attBlockId", "attachmentId", "format", "cdnUrl", "pageCount", "wordCount", "language", "title", "author", "subject", "keywords",
               "pdfVersion", "isEncrypted", "isSearchable", "isLinearized", "encoding", "lineCount", "textPreview", "pageWidth", "pageHeight", "paperSize",
               "pageSizeUniform", "imageCount", "annotCount", "createdAt", "updatedAt")
            SELECT u."id", b."id", b."attachmentId", u."format", b."cdnUrl", u."pageCount", u."wordCount", u."language", u."title", u."author", u."subject",
                   coalesce(u."keywords", '{}'), u."pdfVersion", u."isEncrypted", u."isSearchable", u."isLinearized", u."encoding", u."lineCount",
                   u."textPreview", u."pageWidth", u."pageHeight",
                   CASE WHEN u."paperSize" = ANY (enum_range(NULL::"DocumentPaperSize")::text[])
                     THEN u."paperSize"::"DocumentPaperSize" ELSE 'UNKNOWN'::"DocumentPaperSize" END,
                   u."pageSizeUniform", u."imageCount", u."annotCount", coalesce(u."createdAt", b."createdAt"), now()
            FROM jsonb_to_recordset($1::jsonb)
              AS u("id" text, "attachmentId" text, "kind" text, "format" text, "pageCount" int, "wordCount" int, "language" text, "title" text,
                   "author" text, "subject" text, "keywords" text[], "pdfVersion" text, "isEncrypted" boolean, "isSearchable" boolean,
                   "isLinearized" boolean, "encoding" text, "lineCount" int, "textPreview" text, "pageWidth" float8, "pageHeight" float8,
                   "paperSize" text, "pageSizeUniform" boolean, "imageCount" int, "annotCount" int, "createdAt" timestamp(3))
            JOIN "AttachmentBlock" b ON b."attachmentId" = u."attachmentId" AND b."kind" = u."kind"::"AttachmentBlockKind"
            ON CONFLICT ("attBlockId") DO NOTHING` as const;
  }

  /**
   * Tags: what a lane wrote wins, since a TTS title is not in the bytes.
   * Peaks: read from the file for every row, as floats; the legacy array (integers, rounded when
   * the lane wrote it) is only the fallback for a file that gave no waveform.
   */
  private get audioSql() {
    // prettier-ignore
    return `INSERT INTO "Audio"
              ("id", "attBlockId", "attachmentId", "format", "duration", "bitrate", "sampleRate", "channels", "codec", "cdnUrl", "title", "artist", "album",
               "year", "genre", "waveformPeaks", "createdAt", "updatedAt")
            SELECT u."id", b."id", b."attachmentId", u."format", u."duration", u."bitrate", u."sampleRate", u."channels", u."codec", b."cdnUrl",
                   coalesce(m."title", u."title"), coalesce(m."artist", u."artist"), coalesce(m."album", u."album"), coalesce(m."year", u."year"),
                   coalesce(m."genre", u."genre"),
                   CASE WHEN coalesce(array_length(u."waveformPeaks", 1), 0) > 0 THEN u."waveformPeaks" ELSE coalesce(m."waveformPeaks", '{}') END,
                   coalesce(m."createdAt", b."createdAt"), now()
            FROM jsonb_to_recordset($1::jsonb)
              AS u("id" text, "attachmentId" text, "kind" text, "format" text, "duration" float8, "bitrate" int, "sampleRate" int, "channels" int,
                   "codec" text, "title" text, "artist" text, "album" text, "year" smallint, "genre" text, "waveformPeaks" float8[])
            JOIN "AttachmentBlock" b ON b."attachmentId" = u."attachmentId" AND b."kind" = u."kind"::"AttachmentBlockKind"
            LEFT JOIN "AudioMetadata" m ON m."attachmentId" = b."attachmentId"
            ON CONFLICT ("attBlockId") DO NOTHING` as const;
  }

  /** an ISO string from mimedown as a UTC instant, or null with a note when it does not parse */
  private toIso(value: string | null | undefined, notes: string[]) {
    if (value == null) return null;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      notes.push(`unparseable date "${value}" dropped`);
      return null;
    }
    return date.toISOString();
  }

  /** text bound for a jsonb parameter: Postgres takes neither NUL nor a lone surrogate */
  private clean(value: string | null) {
    return value == null ? null : value.toWellFormed().replaceAll("\u0000", "");
  }

  /** `some_document-name.pdf` -> `Some Document Name`; the convention backfill-original-metadata.ts set */
  private titleFromFilename(filename: string | null) {
    if (filename == null) return null;
    const stem = filename.includes(".")
      ? filename.slice(0, filename.lastIndexOf("."))
      : filename;
    const words = stem.split(/[-_\s]+/u).filter(w => w.length > 0);
    if (words.length === 0) return null;
    return words
      .map(w => `${w.charAt(0).toUpperCase()}${w.slice(1)}`)
      .join(" ");
  }

  /**
   * One value per bucket, absolute, on the 0..100 scale the player divides by, to two decimals.
   * The single `envelope` is used as handed; from per-channel peaks each bucket takes its loudest
   * channel, which is what that envelope is. Clamped first: a decoded MP3 can peak above 1.
   */
  private envelope(specs: SpecsFile) {
    if (specs.waveformSuccess === false || !specs.waveform) {
      return Array.of<number>();
    }
    const channels = Array.isArray(specs.waveform.channels)
      ? specs.waveform.channels
      : Array.of<WaveformChannelJson>();
    const first = channels[0];
    const loudest = Array.isArray(specs.waveform.envelope)
      ? specs.waveform.envelope
      : first
        ? first.peak.map((_, i) => {
            let top = 0;
            for (const channel of channels) {
              top = Math.max(top, channel.peak[i] ?? 0);
            }
            return top;
          })
        : Array.of<number>();
    return loudest.map(
      v => Math.round(Math.min(1, Math.max(0, v)) * 10_000) / 100
    );
  }

  private imageInput(o: TreeObject, facts: ImageFacts, notes: string[]) {
    const ext = o.specs.ext;
    return {
      id: createId(),
      attachmentId: o.row.attachmentId,
      kind: o.row.kind,
      // the legacy enum's spellings, so `format` reads the same on old and new rows
      format: ext === "jpg" ? "jpeg" : ext === "heif" ? "heic" : ext,
      width: facts.width,
      height: facts.height,
      aspectRatio: facts.aspectRatio,
      frames: facts.frames,
      hasAlpha: facts.hasAlpha,
      isAnimated: facts.animated,
      orientation: facts.orientation,
      colorSpace: facts.colorSpace,
      colorModel: facts.colorModel,
      exifDateTimeOriginal: this.toIso(facts.exifDateTimeOriginal, notes),
      cameraMake: this.clean(facts.cameraMake),
      cameraModel: this.clean(facts.cameraModel),
      lensModel: this.clean(facts.lensModel),
      gpsLat: facts.gpsLat,
      gpsLon: facts.gpsLon,
      iccProfile: this.clean(facts.iccProfile)
    } satisfies ImageInput;
  }

  private documentInput(o: TreeObject, facts: DocumentFacts, notes: string[]) {
    const pdf = facts.detail.type === "pdf" ? facts.detail.pdf : null;
    const text = facts.detail.type === "text" ? facts.detail.text : null;
    return {
      id: createId(),
      attachmentId: o.row.attachmentId,
      kind: o.row.kind,
      // plain text cannot be told from markdown by its bytes; the url's extension says which it was
      format: o.specs.mime === "text/plain" ? o.row.ext : o.specs.ext,
      pageCount: facts.pageCount,
      wordCount: facts.wordCount,
      language: this.clean(facts.language),
      title: this.clean(this.titleFromFilename(o.row.filename)),
      author: this.clean(facts.author),
      subject: this.clean(facts.subject),
      keywords: facts.keywords.map(k => k.toWellFormed().replaceAll("\u0000", "")),
      pdfVersion: pdf?.version ?? null,
      isEncrypted: pdf?.isEncrypted ?? false,
      isSearchable: pdf?.isSearchable ?? true,
      isLinearized: pdf?.isLinearized ?? null,
      encoding: text?.encoding ?? null,
      lineCount: text?.lineCount ?? null,
      textPreview: this.clean(facts.textPreview),
      pageWidth: facts.pageWidth,
      pageHeight: facts.pageHeight,
      paperSize: facts.paperSize,
      pageSizeUniform: facts.pageSizeUniform,
      imageCount: facts.imageCount ?? 0,
      annotCount: facts.annotCount ?? 0,
      // the legacy finalize convention: the row is dated by the document, not by the insert
      createdAt: this.toIso(facts.createdDate ?? facts.modifiedDate, notes)
    } satisfies DocumentInput;
  }

  private audioInput(o: TreeObject, facts: AudioFacts, duration: number) {
    return {
      id: createId(),
      attachmentId: o.row.attachmentId,
      kind: o.row.kind,
      format: o.specs.ext,
      duration,
      bitrate:
        facts.bitrateKbps == null ? null : Math.round(facts.bitrateKbps),
      sampleRate: facts.sampleRate,
      channels: facts.channels,
      codec: facts.codec,
      title: this.clean(facts.title),
      artist: this.clean(facts.artist),
      album: this.clean(facts.album),
      year: facts.year,
      genre: this.clean(facts.genre),
      waveformPeaks: this.envelope(o.specs)
    } satisfies AudioInput;
  }

  /**
   * Every object the index names, paired with its file and its specs. An object with no file or
   * no specs on disk is listed in `missing` and left out: nothing is written for what was not read.
   */
  public loadTree(target: BackfillTarget, only?: Set<string>) {
    const root = `src/test/__out__/att/${target}` as const;
    const assets = new Map<string, string>();
    const specsFiles = new Map<string, string>();
    const indexFiles = Array.of<string>();

    for (const entry of this.fs.readDir(root, { recursive: true })) {
      const parts = entry.split("/");
      const name = parts.at(-1);
      if (!name || name.startsWith(".")) continue;
      if (parts.length === 4 && name.endsWith(".json")) {
        indexFiles.push(entry);
        continue;
      }
      const [, , , folder, kind] = parts;
      if (parts.length !== 6 || folder !== "assets" || !kind) continue;
      const key = `${name.slice(0, name.indexOf("."))}:${kind}`;
      if (name.endsWith(".json")) specsFiles.set(key, entry);
      else assets.set(key, entry);
    }

    const objects = Array.of<TreeObject>();
    const missing = Array.of<string>();
    for (const file of indexFiles) {
      const rows = JSON.parse<IndexRow[]>(
        this.fs.fileToBuffer(`${root}/${file}`).toString("utf-8")
      );
      for (const row of rows) {
        if (only && !only.has(row.attachmentId)) continue;
        const key = `${row.attachmentId}:${row.kind.toLowerCase()}`;
        const asset = assets.get(key);
        const specsFile = specsFiles.get(key);
        if (!asset || !specsFile) {
          missing.push(`${row.kind} ${row.attachmentId} ${row.cdnUrl}`);
          continue;
        }
        const assetPath = `${root}/${asset}`;
        const specs = JSON.parse<SpecsFile>(
          this.fs.fileToBuffer(`${root}/${specsFile}`).toString("utf-8")
        );
        objects.push({
          row,
          assetPath,
          size: statSync(assetPath).size,
          specs,
          swapped: rows.length === 2 && specs.facts.type === "image"
        });
      }
    }
    return { objects, missing };
  }

  /** read-only: what the tree holds, what the database already has, and where the two disagree */
  public async plan(target: BackfillTarget, only?: Set<string>) {
    const { objects, missing } = this.loadTree(target, only);
    const byShape = new Map<string, number>();
    for (const o of objects) {
      const shape = `${o.row.kind}\t${o.specs.facts.type}\t${o.specs.mime}`;
      byShape.set(shape, (byShape.get(shape) ?? 0) + 1);
    }
    console.log(`${objects.length}\tobjects on disk with specs`);
    for (const [shape, n] of byShape) console.log(`${n}\t${shape}`);
    console.log(`${missing.length}\tindex rows with no file or no specs`);
    for (const m of missing) console.log(`  ${m}`);

    const connectionString = await this.resolveDbUrl(target);
    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }
    const client = new pg.Client({ connectionString });
    await client.connect();
    try {
      const ids = Array.from(new Set(objects.map(o => o.row.attachmentId)));
      // prettier-ignore
      const absent = await client.query<{ id: string; cdnUrl: string }>(
        `SELECT a."id", a."cdnUrl"
         FROM "Attachment" a
         WHERE a."cdnUrl" IS NOT NULL
           AND a."id" <> ALL($1::text[])
           AND ($2::text[] IS NULL OR a."id" = ANY($2::text[]))
         ORDER BY a."createdAt" ASC`,
        [ids, only ? Array.from(only) : null]
      );
      console.log(
        `${absent.rows.length}\tfinalized attachments the tree does not hold (rebuild the tree first)`
      );
      for (const r of absent.rows) console.log(`  ${r.id} ${r.cdnUrl}`);

      // prettier-ignore
      const gone = await client.query<{ id: string }>(
        `SELECT u."id"
         FROM unnest($1::text[]) AS u("id")
         WHERE NOT EXISTS (SELECT 1 FROM "Attachment" a WHERE a."id" = u."id")`,
        [ids]
      );
      console.log(
        `${gone.rows.length}\tattachments in the tree that the database no longer has`
      );

      // prettier-ignore
      const ordinals = await client.query<{ n: number }>(
        `SELECT count(*)::int AS n
         FROM "Attachment" a
         JOIN (${this.ordinalPlanSql}) p ON p."attachmentId" = a."id"
         WHERE a."ordinal" IS DISTINCT FROM p."ordinal"`
      );
      console.log(`${ordinals.rows[0]?.n ?? 0}\tattachments whose ordinal would change`);
      for (const key of ["batchId", "seriesId"] as const) {
        const now = await client.query<{ n: number }>(this.repeatsInTableSql(key));
        const planned = await client.query<{ n: number }>(this.repeatsUnderPlanSql(key));
        console.log(`${now.rows[0]?.n ?? 0}\t(${key}, ordinal) pairs shared by more than one attachment now; ${planned.rows[0]?.n ?? 0} under the plan`);
      }

      // prettier-ignore
      const existing = await client.query<{ blocks: number; images: number; documents: number; audios: number; videos: number }>(
        `SELECT (SELECT count(*)::int FROM "AttachmentBlock") AS "blocks",
                (SELECT count(*)::int FROM "Image") AS "images",
                (SELECT count(*)::int FROM "Document") AS "documents",
                (SELECT count(*)::int FROM "Audio") AS "audios",
                (SELECT count(*)::int FROM "Video") AS "videos"`
      );
      const e = existing.rows[0];
      console.log(
        `already there: ${e?.blocks ?? 0} blocks, ${e?.images ?? 0} images, ${e?.documents ?? 0} documents, ${e?.audios ?? 0} audios, ${e?.videos ?? 0} videos`
      );

      // prettier-ignore
      const carried = await client.query<{ durations: number; sources: number; deleted: number }>(
        `SELECT (SELECT count(*)::int
                 FROM "AttachmentBlock" b
                 JOIN "Attachment" a ON a."id" = b."attachmentId"
                 WHERE b."kind" = 'ORIGINAL'
                   AND a."uploadDuration" IS NOT NULL
                   AND b."uploadDuration" IS DISTINCT FROM a."uploadDuration") AS "durations",
                (SELECT count(*)::int
                 FROM "AttachmentBlock" c
                 JOIN "AttachmentBlock" o ON o."attachmentId" = c."attachmentId" AND o."kind" = 'ORIGINAL'
                 WHERE c."kind" = 'COMPAT'
                   AND c."sourceUrl" IS DISTINCT FROM o."cdnUrl") AS "sources",
                (SELECT count(*)::int FROM "Attachment" a WHERE a."deletedAt" IS NOT NULL) AS "deleted"`
      );
      const c = carried.rows[0];
      console.log(`${c?.durations ?? 0}\texisting ORIGINAL blocks that would take their upload duration`);
      console.log(`${c?.sources ?? 0}\texisting COMPAT blocks that would take their ORIGINAL's cdnUrl as sourceUrl`);
      console.log(`${c?.deleted ?? 0}\tsoft-deleted attachments (deletedAt is not carried onto blocks by this script)`);

      if (await this.hasBlockDims(client)) {
        // prettier-ignore
        const dims = await client.query<{ n: number }>(
          `SELECT count(*)::int AS n
           FROM "AttachmentBlock" b
           JOIN (${this.displayDimsSql}) d ON d."attBlockId" = b."id"
           WHERE b."width" IS DISTINCT FROM d."width" OR b."height" IS DISTINCT FROM d."height"`
        );
        console.log(`${dims.rows[0]?.n ?? 0}\texisting image blocks that would take their display width and height`);
      } else {
        console.log("skipped\tblock width / height (the columns are not migrated on this database)");
      }
    } catch (err) {
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }

  /**
   * Ordinals, then blocks, then one metadata row per block, then the cross-checks, in one
   * transaction. `commit: false` rolls it back, which is the rehearsal.
   */
  public async run(
    target: BackfillTarget,
    commit: boolean,
    only?: Set<string>
  ) {
    const t0 = performance.now();
    const { objects, missing } = this.loadTree(target, only);
    const notes = Array.of<string>();
    for (const m of missing) notes.push(`skipped, not on disk: ${m}`);

    const blocks = Array.of<BlockInput>();
    const images = Array.of<ImageInput>();
    const documents = Array.of<DocumentInput>();
    const audios = Array.of<AudioInput>();
    for (const o of objects) {
      blocks.push({
        id: createId(),
        attachmentId: o.row.attachmentId,
        kind: o.row.kind,
        size: o.size,
        mime: o.specs.mime,
        sha256:
          o.swapped && o.row.kind === "ORIGINAL"
            ? createHash("sha256")
                .update(this.fs.fileToBuffer(o.assetPath))
                .digest("base64")
            : null,
        swapped: o.swapped
      });

      const facts = o.specs.facts;
      const rowNotes = Array.of<string>();
      if (facts.type === "image") {
        images.push(this.imageInput(o, facts.image, rowNotes));
      } else if (facts.type === "document") {
        documents.push(this.documentInput(o, facts.document, rowNotes));
      } else if (facts.type === "audio") {
        if (facts.audio.durationMs == null) {
          rowNotes.push("audio with no duration: no Audio row");
        } else {
          audios.push(this.audioInput(o, facts.audio, facts.audio.durationMs));
        }
      } else if (facts.type === "video") {
        rowNotes.push("video: block only, no Video row from this script");
      } else {
        rowNotes.push(`mimedown read no facts (${o.specs.mime}): block only`);
      }
      for (const n of rowNotes) {
        notes.push(`${o.row.kind} ${o.row.attachmentId}: ${n}`);
      }
    }

    const connectionString = await this.resolveDbUrl(target);
    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }
    const client = new pg.Client({ connectionString });
    await client.connect();

    try {
      await client.query("BEGIN");

      // prettier-ignore
      const ordinals = await client.query(
        `UPDATE "Attachment" AS a
         SET "ordinal" = p."ordinal"
         FROM (${this.ordinalPlanSql}) p
         WHERE a."id" = p."attachmentId"
           AND a."ordinal" IS DISTINCT FROM p."ordinal"
           AND ($1::text[] IS NULL OR a."id" = ANY($1::text[]))`,
        [only ? Array.from(only) : null]
      );
      console.log(`${ordinals.rowCount ?? 0}\tattachment ordinals set`);

      const blockPayload = JSON.stringify(blocks);
      const originals = await client.query(this.originalBlockSql, [blockPayload]);
      console.log(`${originals.rowCount ?? 0}\tORIGINAL blocks inserted`);
      const compats = await client.query(this.compatBlockSql, [blockPayload]);
      console.log(`${compats.rowCount ?? 0}\tCOMPAT blocks inserted`);

      // blocks written before the 1970 guard above existed carry the bad date; an insert skips them, so they are corrected here
      // prettier-ignore
      const redated = await client.query(
        `UPDATE "AttachmentBlock" AS b
         SET "s3LastModified" = NULL,
             "readyAt" = a."createdAt"
         FROM "Attachment" a
         WHERE a."id" = b."attachmentId"
           AND b."kind" = 'ORIGINAL'
           AND (b."s3LastModified" < '2000-01-01' OR b."readyAt" < '2000-01-01')
           AND ($1::text[] IS NULL OR a."id" = ANY($1::text[]))`,
        [only ? Array.from(only) : null]
      );
      console.log(`${redated.rowCount ?? 0}\tORIGINAL blocks with a 1970 date corrected`);

      const scope = [only ? Array.from(only) : null];
      const durations = await client.query(this.uploadDurationSql, scope);
      console.log(`${durations.rowCount ?? 0}\tORIGINAL blocks given their upload duration`);
      const sources = await client.query(this.compatSourceSql, scope);
      console.log(`${sources.rowCount ?? 0}\tCOMPAT blocks given their ORIGINAL's cdnUrl as sourceUrl`);

      const image = await client.query(this.imageSql, [JSON.stringify(images)]);
      console.log(`${image.rowCount ?? 0}\tImage rows inserted (of ${images.length} read)`);
      if (await this.hasBlockDims(client)) {
        const dims = await client.query(this.blockDimsSql, scope);
        console.log(`${dims.rowCount ?? 0}\timage blocks given their display width and height`);
      } else {
        console.log("skipped\tblock width / height (the columns are not migrated on this database)");
      }
      const document = await client.query(this.documentSql, [JSON.stringify(documents)]);
      console.log(`${document.rowCount ?? 0}\tDocument rows inserted (of ${documents.length} read)`);
      const audio = await client.query(this.audioSql, [JSON.stringify(audios)]);
      console.log(`${audio.rowCount ?? 0}\tAudio rows inserted (of ${audios.length} read)`);

      await this.crossCheck(client);

      this.fs.withWs(
        `src/test/__out__/backfill/attachment-block-backfill/${target}/notes.json`,
        JSON.stringify(notes, null, 2)
      );
      console.log(`${notes.length}\tnotes written`);

      if (commit) {
        await client.query("COMMIT");
        console.log(`committed to ${target}`);
      } else {
        await client.query("ROLLBACK");
        console.log(`rehearsal: rolled back, ${target} is unchanged`);
      }
    } catch (err) {
      await client.query("ROLLBACK");
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
    console.log(
      `took ${Math.round(performance.now() - t0)}ms across ${objects.length} ${target} objects`
    );
  }

  /** every line should read 0, apart from the three that list what this script does not fill */
  protected async crossCheck(client: pg.Client) {
    // prettier-ignore
    const durations = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n
       FROM "AttachmentBlock" b
       JOIN "Attachment" a ON a."id" = b."attachmentId"
       WHERE b."kind" = 'ORIGINAL'
         AND a."uploadDuration" IS NOT NULL
         AND b."uploadDuration" IS DISTINCT FROM a."uploadDuration"`
    );
    console.log(`${durations.rows[0]?.n ?? 0}\tORIGINAL blocks whose uploadDuration differs from the attachment's`);

    // prettier-ignore
    const sources = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n
       FROM "AttachmentBlock" c
       JOIN "AttachmentBlock" o ON o."attachmentId" = c."attachmentId" AND o."kind" = 'ORIGINAL'
       WHERE c."kind" = 'COMPAT'
         AND c."sourceUrl" IS DISTINCT FROM o."cdnUrl"`
    );
    console.log(`${sources.rows[0]?.n ?? 0}\tCOMPAT blocks whose sourceUrl is not their ORIGINAL's cdnUrl`);

    // prettier-ignore
    const deleted = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM "Attachment" a WHERE a."deletedAt" IS NOT NULL`
    );
    console.log(`${deleted.rows[0]?.n ?? 0}\tsoft-deleted attachments (deletedAt is not carried onto blocks by this script)`);

    if (await this.hasBlockDims(client)) {
      // prettier-ignore
      const dims = await client.query<{ n: number }>(
        `SELECT count(*)::int AS n
         FROM "AttachmentBlock" b
         JOIN (${this.displayDimsSql}) d ON d."attBlockId" = b."id"
         WHERE b."width" IS DISTINCT FROM d."width" OR b."height" IS DISTINCT FROM d."height"`
      );
      console.log(`${dims.rows[0]?.n ?? 0}\timage blocks whose width / height differ from their Image row's display size`);
    }

    // prettier-ignore
    const originals = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n
       FROM "Attachment" a
       WHERE a."cdnUrl" IS NOT NULL
         AND (SELECT count(*) FROM "AttachmentBlock" b WHERE b."attachmentId" = a."id" AND b."kind" = 'ORIGINAL') <> 1`
    );
    console.log(`${originals.rows[0]?.n ?? 0}\tfinalized attachments without exactly one ORIGINAL block`);

    // prettier-ignore
    const compats = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n
       FROM "Attachment" a
       WHERE (a."compatCdnUrl" IS NOT NULL AND a."compatCdnUrl" IS DISTINCT FROM a."cdnUrl")
          <> EXISTS (SELECT 1 FROM "AttachmentBlock" b WHERE b."attachmentId" = a."id" AND b."kind" = 'COMPAT')`
    );
    console.log(`${compats.rows[0]?.n ?? 0}\tattachments whose COMPAT block and compat url disagree`);

    // prettier-ignore
    const urls = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n
       FROM "AttachmentBlock" b
       JOIN "Attachment" a ON a."id" = b."attachmentId"
       WHERE b."cdnUrl" IS DISTINCT FROM (CASE WHEN b."kind" = 'COMPAT' THEN a."compatCdnUrl" ELSE a."cdnUrl" END)`
    );
    console.log(`${urls.rows[0]?.n ?? 0}\tblocks whose cdnUrl differs from the attachment's`);

    // prettier-ignore
    const twice = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n
       FROM "AttachmentBlock" b
       WHERE (SELECT count(*) FROM "Image" x WHERE x."attBlockId" = b."id")
           + (SELECT count(*) FROM "Document" x WHERE x."attBlockId" = b."id")
           + (SELECT count(*) FROM "Audio" x WHERE x."attBlockId" = b."id")
           + (SELECT count(*) FROM "Video" x WHERE x."attBlockId" = b."id") > 1`
    );
    console.log(`${twice.rows[0]?.n ?? 0}\tblocks with more than one metadata row`);

    // prettier-ignore
    const dated = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n
       FROM "AttachmentBlock" b
       WHERE b."s3LastModified" < '2000-01-01' OR b."readyAt" < '2000-01-01'`
    );
    console.log(`${dated.rows[0]?.n ?? 0}\tblocks dated before 2000`);

    // prettier-ignore
    const ordinals = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n
       FROM "Attachment" a
       JOIN (${this.ordinalPlanSql}) p ON p."attachmentId" = a."id"
       WHERE a."ordinal" IS DISTINCT FROM p."ordinal"`
    );
    console.log(`${ordinals.rows[0]?.n ?? 0}\tattachments whose ordinal differs from the plan`);
    for (const key of ["batchId", "seriesId"] as const) {
      const repeats = await client.query<{ n: number }>(this.repeatsInTableSql(key));
      console.log(`${repeats.rows[0]?.n ?? 0}\t(${key}, ordinal) pairs shared by more than one attachment`);
    }

    // prettier-ignore
    const bare = await client.query<{ kind: string; assetType: string; n: number }>(
      `SELECT b."kind"::text AS "kind", a."assetType"::text AS "assetType", count(*)::int AS n
       FROM "AttachmentBlock" b
       JOIN "Attachment" a ON a."id" = b."attachmentId"
       WHERE NOT EXISTS (SELECT 1 FROM "Image" x WHERE x."attBlockId" = b."id")
         AND NOT EXISTS (SELECT 1 FROM "Document" x WHERE x."attBlockId" = b."id")
         AND NOT EXISTS (SELECT 1 FROM "Audio" x WHERE x."attBlockId" = b."id")
         AND NOT EXISTS (SELECT 1 FROM "Video" x WHERE x."attBlockId" = b."id")
       GROUP BY 1, 2
       ORDER BY 1, 2`
    );
    if (bare.rows.length === 0) console.log("0\tblocks without a metadata row");
    for (const r of bare.rows) {
      console.log(`${r.n}\t${r.kind} blocks without a metadata row (${r.assetType})`);
    }

    // prettier-ignore
    const unknown = await client.query<{ n: number }>(
      `SELECT count(*)::int AS n
       FROM "Attachment" a
       WHERE a."assetType" = 'UNKNOWN'::"AssetType"
         AND EXISTS (SELECT 1 FROM "AttachmentBlock" b WHERE b."attachmentId" = a."id")`
    );
    console.log(`${unknown.rows[0]?.n ?? 0}\tattachments still typed UNKNOWN (the asset-types target sets them)`);
  }

  public async check(target: BackfillTarget) {
    const connectionString = await this.resolveDbUrl(target);
    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }
    const client = new pg.Client({ connectionString });
    await client.connect();
    try {
      await this.crossCheck(client);
    } catch (err) {
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }

  /**
   * Not part of `exe`: gives the attachments typed UNKNOWN the type mimedown read from their bytes.
   * It changes a column the app reads, so it runs only when asked for.
   */
  public async assetTypes(target: BackfillTarget, only?: Set<string>) {
    const { objects } = this.loadTree(target, only);
    const types = {
      image: "IMAGE",
      document: "DOCUMENT",
      audio: "AUDIO",
      video: "VIDEO"
    } as const satisfies Record<string, $Enums.AssetType>;
    const payload = Array.of<{ attachmentId: string; assetType: $Enums.AssetType }>();
    for (const o of objects) {
      if (o.row.kind !== "ORIGINAL" || o.row.assetType !== "UNKNOWN") continue;
      const facts = o.specs.facts;
      if (facts.type === "none") continue;
      payload.push({
        attachmentId: o.row.attachmentId,
        assetType: types[facts.type]
      });
    }

    const connectionString = await this.resolveDbUrl(target);
    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }
    const client = new pg.Client({ connectionString });
    await client.connect();
    try {
      await client.query("BEGIN");
      // prettier-ignore
      const res = await client.query(
        `UPDATE "Attachment" AS a
         SET "assetType" = u."assetType"::"AssetType"
         FROM jsonb_to_recordset($1::jsonb) AS u("attachmentId" text, "assetType" text)
         WHERE a."id" = u."attachmentId"
           AND a."assetType" = 'UNKNOWN'::"AssetType"`,
        [JSON.stringify(payload)]
      );
      await client.query("COMMIT");
      console.log(
        `${res.rowCount ?? 0}\tattachments retyped from UNKNOWN (of ${payload.length} read)`
      );
    } catch (err) {
      await client.query("ROLLBACK");
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }
}

/**
 * first, with attachment-backfill.ts: --target coalesce (index + bytes), then --target read (specs + waveforms)
 *
 * pnpm tsx src/test/attachment-block-backfill.ts --env dev --target plan
 * pnpm tsx src/test/attachment-block-backfill.ts --env dev --target rehearse
 * pnpm tsx src/test/attachment-block-backfill.ts --env dev --target exe
 * pnpm tsx src/test/attachment-block-backfill.ts --env prod --target exe --ids <attachmentId>,<attachmentId>
 * pnpm tsx src/test/attachment-block-backfill.ts --env dev --target cross-check
 * pnpm tsx src/test/attachment-block-backfill.ts --env dev --target asset-types
 */

const env = process.argv[3];
if (process.argv[2] === "--env" && (env === "dev" || env === "prod")) {
  const workup = new AttachmentBlockBackfill(new Fs(process.cwd()));
  const only =
    process.argv[6] === "--ids" && process.argv[7]
      ? new Set(process.argv[7].split(","))
      : undefined;
  if (process.argv[5] === "plan") {
    void workup.plan(env, only);
  }
  if (process.argv[5] === "rehearse") {
    void workup.run(env, false, only);
  }
  if (process.argv[5] === "exe") {
    void workup.run(env, true, only);
  }
  if (process.argv[5] === "cross-check") {
    void workup.check(env);
  }
  if (process.argv[5] === "asset-types") {
    void workup.assetTypes(env, only);
  }
}
