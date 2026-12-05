import type { $Enums } from "@/client-node.ts";
import type {
  OriginalDocumentMetadataModel,
  OriginalImageMetadataModel
} from "@/models-node.ts";
import type { ExpandedDocSpecs, ExpandedImgSpecs } from "@d0paminedriven/fs";
import { BaseService } from "@/test/base.ts";
import { Fs } from "@d0paminedriven/fs";
import { PdfDown } from "@d0paminedriven/pdfdown";
import * as dotenv from "dotenv";
import pg from "pg";

dotenv.config({ quiet: true });

type BackfillTarget = "dev" | "prod";

/** an attachment whose compat rendition is a different object from the upload */
interface ActiveCompatRow {
  attachmentId: string;
  assetType: $Enums.AssetType;
  /** the upload — still served, never rewritten under its key */
  cdnUrl: string;
  /** the rendition models consume */
  compatCdnUrl: string;
  compatExt: string | null;
  compatMime: string | null;
  ext: string | null;
  mime: string | null;
  filename: string | null;
  /** ImageMetadata.width — the rendition's, the finalize upsert overwrote the upload's */
  imageWidth: number | null;
  /** ImageMetadata.height — the rendition's, same reason */
  imageHeight: number | null;
  /** DocumentMetadata.pageCount — the rendition's, the document finalize upsert overwrote the upload's */
  docPageCount: number | null;
  /** a."createdAt" rendered as a UTC instant */
  createdAtUtc: string;
}
type OutputComparison = {
  readonly original: ExpandedDocSpecs | ExpandedImgSpecs;
  readonly compat: ExpandedDocSpecs | ExpandedImgSpecs;
  readonly row: ActiveCompatRow;
};

/** the columns the image finalize upsert writes, from the upload's specs; the rest stay create-path nulls */
type OriginalImageRow = Pick<
  OriginalImageMetadataModel,
  | "attachmentId"
  | "format"
  | "width"
  | "height"
  | "aspectRatio"
  | "frames"
  | "animated"
  | "hasAlpha"
  | "orientation"
  | "colorSpace"
  | "colorModel"
  | "exifDateTimeOriginal"
  | "iccProfile"
>;

/** the columns the document finalize upsert writes, from the upload's specs */
type OriginalDocumentRow = Pick<
  OriginalDocumentMetadataModel,
  | "attachmentId"
  | "format"
  | "pageCount"
  | "wordCount"
  | "language"
  | "title"
  | "author"
  | "subject"
  | "keywords"
  | "pdfVersion"
  | "isEncrypted"
  | "isSearchable"
  | "isLinearized"
  | "encoding"
  | "lineCount"
  | "textPreview"
  | "createdAt"
>;

/** Attachment twins: `size` back to the upload, the rendition's on `compatSize` */
interface AttachmentTwins {
  attachmentId: string;
  size: number;
  compatSize: number;
  compatFilename: string;
}

interface AnalyzedAttachment {
  attachmentId: string;
  assetType: $Enums.AssetType;
  originalImage: OriginalImageRow | null;
  originalDocument: OriginalDocumentRow | null;
  attachment: AttachmentTwins | null;
  /** the stored metadata row against the rendition re-read (dims for images, page count for documents) — they must agree */
  compatCheck: { stored: string; extracted: string; agree: boolean } | null;
  notes: string[];
  error: string | null;
}
class BackfillOriginalMetadataWorkup extends BaseService {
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

  /** read-only: every ACTIVE attachment, with the rendition's dims when it is an image, written out for review */
  public async genRows(target: BackfillTarget) {
    const connectionString = await this.resolveDbUrl(target);

    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }

    const client = new pg.Client({ connectionString });
    await client.connect();

    try {
      // prettier-ignore
      const result = await client.query<ActiveCompatRow>(
        `SELECT a."id" AS "attachmentId",
                a."assetType",
                a."cdnUrl",
                a."compatCdnUrl",
                a."compatExt",
                a."compatMime",
                a."ext",
                a."mime",
                a."filename",
                im."width" AS "imageWidth",
                im."height" AS "imageHeight",
                dm."pageCount" AS "docPageCount",
                to_char(a."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAtUtc"
         FROM "Attachment" a
         LEFT JOIN "ImageMetadata" im
           ON im."attachmentId" = a."id"
          AND a."assetType" = 'IMAGE'::"AssetType"
         LEFT JOIN "DocumentMetadata" dm
           ON dm."attachmentId" = a."id"
          AND a."assetType" = 'DOCUMENT'::"AssetType"
         WHERE a."compatStatus" = 'ACTIVE'::"CompatStatus"
           AND a."cdnUrl" IS NOT NULL
           AND a."compatCdnUrl" IS NOT NULL
           AND a."deletedAt" IS NULL
         ORDER BY a."createdAt" ASC`
      );

      if (result.rows.length === 0) {
        console.log("No ACTIVE attachments");
      }

      const byType = new Map<$Enums.AssetType, number>();
      const byConversion = new Map<string, number>();
      let urlShapeMismatches = 0;
      for (const r of result.rows) {
        byType.set(r.assetType, (byType.get(r.assetType) ?? 0) + 1);
        const conversion = `${r.ext ?? "?"} -> ${r.compatExt ?? "?"}`;
        byConversion.set(conversion, (byConversion.get(conversion) ?? 0) + 1);
        // the rendition url carries the attachment id, the upload url carries the user's filename
        const compat = this.cdnUrlHandler(r.compatCdnUrl, target);
        const upload = this.cdnUrlHandler(r.cdnUrl, target);
        if (compat.compatStatus === "ACTIVE") {
          if (compat.attachmentId !== r.attachmentId) {
            urlShapeMismatches++;
            console.warn(
              `[${r.attachmentId}] compatCdnUrl names ${compat.attachmentId}`
            );
          }
        } else {
          urlShapeMismatches++;
          console.warn(
            `[${r.attachmentId}] compatCdnUrl is not converted-shaped`
          );
        }
        if (upload.compatStatus !== "ALIASED") {
          urlShapeMismatches++;
          console.warn(`[${r.attachmentId}] cdnUrl is not upload-shaped`);
        }
      }
      for (const [assetType, count] of byType)
        console.log(`${count}\t${assetType}`);
      for (const [conversion, count] of byConversion)
        console.log(`${count}\t${conversion}`);
      console.log(`${urlShapeMismatches}\turl shape mismatches`);
      for (const r of result.rows) {
        this.fs.withWs(
          `src/test/__out__/backfill/original-metadata/${target}/gen-rows/${r.attachmentId}.json`,
          JSON.stringify(r, null, 2)
        );
      }
      // this.fs.withWs(
      //   `src/test/__out__/backfill/original-metadata/${target}/rows.json`,
      //   JSON.stringify(result.rows, null, 2)
      // );
      return result.rows;
    } catch (err) {
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }

  /**
   * Stream every original to disk for inspection, named by attachment id
   * plus `getFileNameWithExt` on the upload url, with detection off so the
   * analyze step rebuilds the path from rows.json; the id prefix keeps
   * repeated basenames (`image.png`, `wow-many-duck.jpeg`) from colliding.
   * The method creates the directory itself. Sequential — the CDN is not
   * in a hurry.
   */

  public async getFileData(target: BackfillTarget, attachmentId: string) {
    return JSON.parse<ActiveCompatRow>(
      (
        await this.fs.fileToBufferAsync(
          `src/test/__out__/backfill/original-metadata/${target}/gen-rows/${attachmentId}.json`
        )
      ).toString("utf-8")
    );
  }

  public getFileNameWithExtFromUrl(cdnUrl: string) {
    const name = this.getFileNameWithExt(cdnUrl);
    const [filename, ext] = [
      name.slice(0, name.lastIndexOf(".")),
      name.slice(name.lastIndexOf(".") + 1)
    ];

    return { filename, ext };
  }
  public getAttIds(target: BackfillTarget, withExt = false) {
    const attachmentIds = this.fs.readDir(
      `src/test/__out__/backfill/original-metadata/${target}/gen-rows`,
      { recursive: true }
    );

    if (withExt === false) {
      return attachmentIds.map(t => t.slice(0, t.lastIndexOf(".")));
    } else {
      return attachmentIds;
    }
  }

  public async getGenRowsData(target: BackfillTarget) {
    const attachmentIds = this.getAttIds(target, false);
    for (const attachmentId of attachmentIds) {
      const file = await this.getFileData(target, attachmentId);
      const { ext } = this.getFileNameWithExtFromUrl(file.cdnUrl);
      const { ext: compatExt } = this.getFileNameWithExtFromUrl(
        file.compatCdnUrl
      );
      await this.fs.fetchRemoteWriteLocalLargeFiles(
        file.cdnUrl,
        `src/test/__out__/backfill/original-metadata/${target}/assets-by-id/original/${attachmentId}.${ext}`,
        false
      );
      await this.fs.fetchRemoteWriteLocalLargeFiles(
        file.compatCdnUrl,
        `src/test/__out__/backfill/original-metadata/${target}/assets-by-id/compat/${attachmentId}.${compatExt}`,
        false
      );
    }

    for (const attachmentId of attachmentIds) {
      const file = await this.getFileData(target, attachmentId);
      const [original, compat] = await Promise.all([
        this.fs.extractRemote(file.cdnUrl, 4096 * 96),
        this.fs.extractRemote(file.compatCdnUrl, 4096 * 96)
      ]);
      const outputObj = {
        original,
        compat,
        row: file
      } as const satisfies OutputComparison;

      this.fs.withWs(
        `src/test/__out__/backfill/original-metadata/${target}/asset-comparison/${attachmentId}.json`,
        JSON.stringify(outputObj, null, 2)
      );
    }

    return attachmentIds;
  }

  /** the twelve fields `updateImgAttachmentCompat` upserts, from the upload's specs instead of the rendition's */
  private imageRow(
    attachmentId: string,
    specs: ExpandedImgSpecs,
    notes: string[]
  ) {
    // svg reports viewBox units; the columns are Float so they are stored as read
    const width = specs.width;
    const height = specs.height;
    if (!Number.isInteger(width) || !Number.isInteger(height)) {
      notes.push(`fractional dims ${width}x${height} stored as read`);
    }
    if (specs.orientation != null && specs.orientation > 1) {
      notes.push(
        `exif orientation ${specs.orientation} on the upload; the rendition was auto-rotated`
      );
    }
    return {
      attachmentId,
      format: specs.format,
      width,
      height,
      aspectRatio: specs.aspectRatio,
      frames: specs.frames,
      animated: specs.animated,
      hasAlpha: specs.hasAlpha,
      orientation: specs.orientation,
      colorSpace: specs.colorSpace,
      colorModel:
        specs.colorModel === "grayscale-alpha"
          ? "grayscale_alpha"
          : specs.colorModel,
      exifDateTimeOriginal: this.toDate(specs.exifDateTimeOriginal, notes),
      iccProfile: specs.iccProfile
    } satisfies OriginalImageRow;
  }

  /** the fields `updateAttachmentCompat` upserts; the format fallback is the upload's ext, not pdf */
  private documentRow(
    attachmentId: string,
    specs: ExpandedDocSpecs,
    ext: string | null,
    filename: string | null,
    notes: string[]
  ) {
    if (specs.format == null) {
      notes.push(`document format missing; fell back to ext ${ext ?? "?"}`);
    }
    return {
      attachmentId,
      format: specs.format ?? ext ?? "unknown",
      pageCount: specs.pageCount,
      wordCount: specs.wordCount,
      language: specs.language,
      title: this.titleFromFilename(filename),
      author: specs.author,
      subject: specs.subject,
      keywords: specs.keywords ?? [],
      pdfVersion: specs.pdfVersion,
      isEncrypted: specs.isEncrypted ?? false,
      isSearchable: specs.isSearchable ?? true,
      isLinearized: specs.isLinearized,
      encoding: specs.encoding,
      lineCount: specs.lineCount,
      textPreview: specs.textPreview,
      createdAt: this.toDate(specs.createdDate, notes) ?? new Date()
    } satisfies OriginalDocumentRow;
  }

  /** an ISO-like string from an extractor, or null with a note when it does not parse */
  private toDate(value: string | null | undefined, notes: string[]) {
    if (value == null) return null;
    // pdfdown always emits +00:00; slice it and pin Z so Date reads UTC, not host-local
    const iso = value.endsWith("+00:00")
      ? `${value.slice(0, value.lastIndexOf("+"))}Z`
      : value;
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) {
      notes.push(`unparseable date "${value}" dropped`);
      return null;
    }
    return date;
  }

  /** `some_document-name.pdf` -> `Some Document Name`; caps already in the name (AI, XIV) are kept */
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
   * pdfdown over the whole pdf: exact page count, version, linearization and
   * the text-derived fields from page bodies only (headers and footers out);
   * the prefix read's bibliographic fields, which pdfdown does not expose,
   * ride along from `base`.
   */
  private async pdfRow(
    attachmentId: string,
    bytes: Buffer,
    base: ExpandedDocSpecs | null,
    filename: string | null,
    notes: string[]
  ) {
    const pdf = new PdfDown(bytes);
    const [meta, pages] = await Promise.all([
      pdf.metadataAsync(),
      pdf.structuredTextAsync()
    ]);
    const bodies = pages.map(p => p.body);
    const text = bodies.join("\n");
    const firstBody = pages.find((p) => p.page===1)?.body?.slice(0,500);
    return {
      attachmentId,
      format: "pdf",
      pageCount: meta.pageCount,
      wordCount: text.trim().match(/[\p{L}\p{N}_]+/gu)?.length ?? 0,
      language: base?.language ?? null,
      title: this.titleFromFilename(filename),
      author: base?.author ?? null,
      subject: base?.subject ?? null,
      keywords: base?.keywords ?? [],
      pdfVersion: meta.version,
      isEncrypted: base?.isEncrypted ?? false,
      isSearchable: text.trim().length > 0,
      isLinearized: meta.isLinearized,
      encoding: base?.encoding ?? null,
      lineCount: text.length > 0 ? text.split("\n").length : 0,
      textPreview: firstBody ?? null,
      createdAt:
        this.toDate(meta.creationDate ?? base?.createdDate, notes) ??
        new Date()
    } satisfies OriginalDocumentRow;
  }

  /**
   * Re-read both objects from the CDN the way the finalize methods do and map
   * the upload's specs onto the Original* row finalize would have written had
   * it not overwritten them, paired with the Attachment twins (`size` back to
   * the upload, `compatSize` + `compatFilename` for the rendition). Written per
   * attachment id for review; nothing touches the database. Documents also
   * need `inspect-gen` to have run first: pdfdown reads the whole pdf from
   * assets-by-id. Sequential — the CDN is not in a hurry.
   */
  public async analyze(target: BackfillTarget, rows: ActiveCompatRow[]) {
    const analyzed = Array.of<AnalyzedAttachment>();
    for (const row of rows) {
      const notes = Array.of<string>();
      try {
        const [original, compat] = await Promise.all([
          this.fs.extractRemote(row.cdnUrl, 4096 * 96),
          this.fs.extractRemote(row.compatCdnUrl, 4096 * 96)
        ]);
        let originalImage: OriginalImageRow | null = null;
        let originalDocument: OriginalDocumentRow | null = null;
        let compatCheck: AnalyzedAttachment["compatCheck"] = null;
        if (row.assetType === "IMAGE" && original.type === "IMAGE") {
          originalImage = this.imageRow(row.attachmentId, original, notes);
          if (compat.type === "IMAGE") {
            const stored = `${row.imageWidth ?? "?"}x${row.imageHeight ?? "?"}`;
            const extracted = `${compat.width}x${compat.height}`;
            compatCheck = { stored, extracted, agree: stored === extracted };
          } else {
            notes.push(`rendition read as ${compat.type}`);
          }
        } else if (
          row.assetType === "DOCUMENT" &&
          original.type === "DOCUMENT"
        ) {
          // pdfdown reads the whole object, from the files `inspect-gen` wrote under assets-by-id
          // an upload that is itself a pdf (the aliased pass) gets the exact read; anything else only has the prefix read
          if (row.ext === "pdf") {
            originalDocument = await this.pdfRow(
              row.attachmentId,
              await this.fs.fileToBufferAsync(
                `src/test/__out__/backfill/original-metadata/${target}/assets-by-id/original/${row.attachmentId}.${this.getFileNameWithExtFromUrl(row.cdnUrl).ext}`
              ),
              original,
              row.filename,
              notes
            );
          } else {
            originalDocument = this.documentRow(
              row.attachmentId,
              original,
              row.ext,
              row.filename,
              notes
            );
          }
          // the rendition is always the pdf: exact page count against the stored row
          const rendition = await this.pdfRow(
            row.attachmentId,
            await this.fs.fileToBufferAsync(
              `src/test/__out__/backfill/original-metadata/${target}/assets-by-id/compat/${row.attachmentId}.${this.getFileNameWithExtFromUrl(row.compatCdnUrl).ext}`
            ),
            compat.type === "DOCUMENT" ? compat : null,
            row.filename,
            notes
          );
          const stored = `${row.docPageCount ?? "?"} pages`;
          const extracted = `${rendition.pageCount} pages`;
          compatCheck = { stored, extracted, agree: stored === extracted };
        } else {
          notes.push(
            `no mapping for ${row.assetType} with ${original.type} specs`
          );
        }
        let attachment: AttachmentTwins | null = null;
        if (original.byteSize != null && compat.byteSize != null) {
          attachment = {
            attachmentId: row.attachmentId,
            size: original.byteSize,
            compatSize: compat.byteSize,
            compatFilename: this.getFileNameWithExt(row.compatCdnUrl)
          };
        } else {
          notes.push("byteSize missing on a remote read; twins skipped");
        }
        analyzed.push({
          attachmentId: row.attachmentId,
          assetType: row.assetType,
          originalImage,
          originalDocument,
          attachment,
          compatCheck,
          notes,
          error: null
        });
        console.log(
          `[${row.attachmentId}] ${row.filename ?? "?"} · ${originalImage ? `${originalImage.width}x${originalImage.height}` : (originalDocument?.format ?? "no row")} · ${attachment ? `${attachment.size} -> ${attachment.compatSize} bytes` : "no twins"}${notes.length > 0 ? ` · ${notes.join("; ")}` : ""}`
        );
      } catch (err) {
        analyzed.push({
          attachmentId: row.attachmentId,
          assetType: row.assetType,
          originalImage: null,
          originalDocument: null,
          attachment: null,
          compatCheck: null,
          notes,
          error: this.safeErrMsg(err)
        });
        console.warn(`[${row.attachmentId}] skipped: ${this.safeErrMsg(err)}`);
      }
    }

    const disagree = analyzed.filter(t => t.compatCheck?.agree === false);
    console.log(
      `${analyzed.filter(t => t.originalImage != null).length}\toriginal image rows`
    );
    console.log(
      `${analyzed.filter(t => t.originalDocument != null).length}\toriginal document rows`
    );
    console.log(
      `${analyzed.filter(t => t.attachment != null).length}\tattachment twins`
    );
    console.log(`${disagree.length}\tstored rows disagreeing with the rendition`);
    for (const t of disagree)
      console.warn(
        `[${t.attachmentId}] stored ${t.compatCheck?.stored} vs rendition ${t.compatCheck?.extracted}`
      );
    console.log(`${analyzed.filter(t => t.error != null).length}\terrors`);
    for (const t of analyzed) {
      this.fs.withWs(
        `src/test/__out__/backfill/original-metadata/${target}/analyze/${t.attachmentId}.json`,
        JSON.stringify(t, null, 2)
      );
    }
    return analyzed;
  }

  /**
   * One transaction. Original rows insert-or-skip on the primary key; the twins
   * update only while `compatSize` is still null, so a rerun is a no-op.
   * `updatedAt` on Attachment is left alone — the ack reads it as uploadedAt.
   * `only` gates the write to an explicit id list for the first prod run.
   */
  public async backfill(
    target: BackfillTarget,
    analyzed: AnalyzedAttachment[],
    only?: Set<string>
  ) {
    const connectionString = await this.resolveDbUrl(target);
    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }

    const client = new pg.Client({ connectionString });
    await client.connect();

    try {
      let images = 0;
      let documents = 0;
      let twins = 0;
      let skipped = 0;
      await client.query("BEGIN");
      for (const t of analyzed) {
        if (t.error != null || (only && !only.has(t.attachmentId))) {
          skipped++;
          continue;
        }
        if (t.originalImage) {
          const o = t.originalImage;
          // prettier-ignore
          const res = await client.query(
            `INSERT INTO "OriginalImageMetadata"
               ("attachmentId", "format", "width", "height", "aspectRatio", "frames", "hasAlpha", "animated",
                "orientation", "colorSpace", "colorModel", "exifDateTimeOriginal", "iccProfile", "createdAt", "updatedAt")
             VALUES ($1, $2::"ImageFormat", $3, $4, $5, $6, $7, $8, $9, $10::"ColorSpace", $11::"ColorModel", $12::timestamptz, $13, now(), now())
             ON CONFLICT ("attachmentId") DO NOTHING`,
            [o.attachmentId, o.format, o.width, o.height, o.aspectRatio, o.frames, o.hasAlpha, o.animated,
             o.orientation, o.colorSpace, o.colorModel, o.exifDateTimeOriginal, o.iccProfile]
          );
          images += res.rowCount ?? 0;
        }
        if (t.originalDocument) {
          const o = t.originalDocument;
          // prettier-ignore
          const res = await client.query(
            `INSERT INTO "OriginalDocumentMetadata"
               ("attachmentId", "format", "pageCount", "wordCount", "language", "title", "author", "subject", "keywords",
                "pdfVersion", "isEncrypted", "isSearchable", "isLinearized", "encoding", "lineCount", "textPreview", "createdAt", "updatedAt")
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::text[], $10, $11, $12, $13, $14, $15, $16, $17::timestamptz, now())
             ON CONFLICT ("attachmentId") DO NOTHING`,
            [o.attachmentId, o.format, o.pageCount, o.wordCount, o.language, o.title, o.author, o.subject, o.keywords,
             o.pdfVersion, o.isEncrypted, o.isSearchable, o.isLinearized, o.encoding, o.lineCount, o.textPreview, o.createdAt]
          );
          documents += res.rowCount ?? 0;
        }
        if (t.attachment) {
          const a = t.attachment;
          // prettier-ignore
          const res = await client.query(
            `UPDATE "Attachment"
             SET "size" = $2::bigint,
                 "compatSize" = $3::bigint,
                 "compatFilename" = $4
             WHERE "id" = $1
               AND "compatStatus" = 'ACTIVE'::"CompatStatus"
               AND "compatSize" IS NULL`,
            [a.attachmentId, a.size, a.compatSize, a.compatFilename]
          );
          twins += res.rowCount ?? 0;
        }
      }
      await client.query("COMMIT");
      console.log(
        `wrote ${images} original image rows, ${documents} original document rows, ${twins} attachment twins; skipped ${skipped} of ${analyzed.length} ${target} attachments`
      );
    } catch (err) {
      await client.query("ROLLBACK");
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }

  /** source table -> its Original twin */
  private get metadataPairs() {
    return [
      ["ImageMetadata", "OriginalImageMetadata"],
      ["DocumentMetadata", "OriginalDocumentMetadata"],
      ["AudioMetadata", "OriginalAudioMetadata"],
      ["VideoMetadata", "OriginalVideoMetadata"]
    ] as const;
  }

  /**
   * Parity for everything that is not ACTIVE. The stored row was written from
   * the upload itself (ALIASED serves the same object; PENDING and null never
   * finalized), so the Original row is a verbatim copy, and an ALIASED
   * attachment's twins are its own size and filename. Columns are matched by
   * name through information_schema because the live tables' physical order
   * drifted from the schema (`colorModel`, `isLinearized` and `waveformPeaks`
   * were appended by later migrations). Insert-or-skip on the key and twins
   * only while null, so a rerun is a no-op. No network.
   */
  public async copy(target: BackfillTarget) {
    const connectionString = await this.resolveDbUrl(target);
    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }

    const client = new pg.Client({ connectionString });
    await client.connect();

    try {
      await client.query("BEGIN");
      for (const [source, original] of this.metadataPairs) {
        // prettier-ignore
        const shared = await client.query<{ column_name: string }>(
          `SELECT s.column_name
           FROM information_schema.columns s
           JOIN information_schema.columns o
             ON o.column_name = s.column_name
            AND o.table_name = $2
            AND o.table_schema = s.table_schema
           WHERE s.table_schema = current_schema()
             AND s.table_name = $1
           ORDER BY s.ordinal_position`,
          [source, original]
        );
        if (shared.rows.length === 0) {
          throw new Error(`${source} and ${original} share no columns`);
        }
        const columns = shared.rows.map(r => `"${r.column_name}"`).join(", ");
        const selected = shared.rows.map(r => `s."${r.column_name}"`).join(", ");
        // prettier-ignore
        const res = await client.query(
          `INSERT INTO "${original}" (${columns})
           SELECT ${selected}
           FROM "${source}" s
           JOIN "Attachment" a ON a."id" = s."attachmentId"
           WHERE a."compatStatus" IS DISTINCT FROM 'ACTIVE'::"CompatStatus"
             AND a."deletedAt" IS NULL
             AND NOT EXISTS (SELECT 1 FROM "${original}" o WHERE o."attachmentId" = s."attachmentId")`
        );
        console.log(
          `${res.rowCount ?? 0}\t${original} rows copied from ${source} (${shared.rows.length} columns)`
        );
      }
      // prettier-ignore
      const twins = await client.query(
        `UPDATE "Attachment"
         SET "compatSize" = "size",
             "compatFilename" = "filename"
         WHERE "compatStatus" = 'ALIASED'::"CompatStatus"
           AND "deletedAt" IS NULL
           AND "compatSize" IS NULL`
      );
      console.log(`${twins.rowCount ?? 0}\tALIASED attachments given twins`);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }

  public async exe(target: BackfillTarget, only?: Set<string>) {
    const rows = await this.genRows(target);
    const t0 = performance.now();
    if (rows.length > 0) {
      const analyzed = await this.analyze(target, rows);
      await this.backfill(target, analyzed, only);
    }
    await this.copy(target);
    const t1 = performance.now();
    console.log(
      `took ${t1 - t0}ms to backfill original metadata across ${rows.length} ${target} attachments`
    );
    await this.crossCheck(target);
  }

  /** ACTIVE attachments still lacking their Original row or their twins */
  public async crossCheck(target: BackfillTarget) {
    const connectionString = await this.resolveDbUrl(target);
    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }

    const client = new pg.Client({ connectionString });
    await client.connect();
    try {
      // prettier-ignore
      const test = await client.query<{ attachmentId: string; assetType: $Enums.AssetType; missingOriginal: boolean; missingTwins: boolean }>(
        `SELECT a."id" AS "attachmentId",
                a."assetType",
                (oim."attachmentId" IS NULL AND odm."attachmentId" IS NULL) AS "missingOriginal",
                (a."compatSize" IS NULL OR a."compatFilename" IS NULL) AS "missingTwins"
         FROM "Attachment" a
         LEFT JOIN "OriginalImageMetadata" oim ON oim."attachmentId" = a."id"
         LEFT JOIN "OriginalDocumentMetadata" odm ON odm."attachmentId" = a."id"
         WHERE a."compatStatus" = 'ACTIVE'::"CompatStatus"
           AND a."cdnUrl" IS NOT NULL
           AND a."compatCdnUrl" IS NOT NULL
           AND a."deletedAt" IS NULL
           AND ((oim."attachmentId" IS NULL AND odm."attachmentId" IS NULL)
                OR a."compatSize" IS NULL
                OR a."compatFilename" IS NULL)
         ORDER BY a."createdAt" ASC`
      );

      if (test.rows.length === 0) {
        console.log(`no remaining rows for ${target}`);
      } else {
        console.log(
          `${test.rows.length} records not yet backfilled for ${target}`
        );
        for (const r of test.rows)
          console.log(
            `[${r.attachmentId}] ${r.assetType}${r.missingOriginal ? " · no original row" : ""}${r.missingTwins ? " · no twins" : ""}`
          );
      }

      // parity: every non-ACTIVE metadata row has its Original twin, every ALIASED attachment has its twins
      for (const [source, original] of this.metadataPairs) {
        // prettier-ignore
        const gap = await client.query<{ n: number }>(
          `SELECT count(*)::int AS n
           FROM "${source}" s
           JOIN "Attachment" a ON a."id" = s."attachmentId"
           LEFT JOIN "${original}" o ON o."attachmentId" = s."attachmentId"
           WHERE a."compatStatus" IS DISTINCT FROM 'ACTIVE'::"CompatStatus"
             AND a."deletedAt" IS NULL
             AND o."attachmentId" IS NULL`
        );
        console.log(`${gap.rows[0]?.n ?? 0}\t${source} rows without an ${original} twin`);
      }
      // prettier-ignore
      const aliased = await client.query<{ n: number }>(
        `SELECT count(*)::int AS n
         FROM "Attachment"
         WHERE "compatStatus" = 'ALIASED'::"CompatStatus"
           AND "deletedAt" IS NULL
           AND ("compatSize" IS NULL OR "compatFilename" IS NULL)`
      );
      console.log(`${aliased.rows[0]?.n ?? 0}\tALIASED attachments without twins`);
    } catch (err) {
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }

  public async fetchAssets(target: BackfillTarget, rows: ActiveCompatRow[]) {
    let fetched = 0;
    for (const row of rows) {
      const name = this.getFileNameWithExt(row.cdnUrl);
      const ext = name.slice(name.lastIndexOf(".") + 1);
      const outputPath = `src/test/__out__/backfill/original-metadata/${target}/assets/${row.attachmentId}.${ext}`;
      console.log(`[${row.attachmentId}] ${row.cdnUrl} -> ${outputPath}`);
      await this.fs.fetchRemoteWriteLocalLargeFiles(
        row.cdnUrl,
        outputPath,
        false
      );
      fetched++;
    }
    console.log(`fetched ${fetched} of ${rows.length} ${target} originals`);
  }
}

/**
 * pnpm tsx src/test/backfill-original-metadata.ts --env dev --target gen-rows
 * pnpm tsx src/test/backfill-original-metadata.ts --env dev --target fetch-assets
 * pnpm tsx src/test/backfill-original-metadata.ts --env dev --target inspect-gen
 * pnpm tsx src/test/backfill-original-metadata.ts --env dev --target analyze
 * pnpm tsx src/test/backfill-original-metadata.ts --env dev --target exe
 * pnpm tsx src/test/backfill-original-metadata.ts --env prod --target exe --ids <attachmentId>,<attachmentId>
 * pnpm tsx src/test/backfill-original-metadata.ts --env dev --target copy
 * pnpm tsx src/test/backfill-original-metadata.ts --env dev --target cross-check
 */

const env = process.argv[3];
if (env === "dev" || env === "prod") {
  const backfillWorkup = new BackfillOriginalMetadataWorkup(
    new Fs(process.cwd())
  );
  const only =
    process.argv[6] === "--ids" && process.argv[7]
      ? new Set(process.argv[7].split(","))
      : undefined;
  if (process.argv[5] === "gen-rows") {
    void backfillWorkup.genRows(env);
  }
  if (process.argv[5] === "fetch-assets") {
    void backfillWorkup
      .genRows(env)
      .then(rows => backfillWorkup.fetchAssets(env, rows));
  }
  if (process.argv[5] === "inspect-gen") {
    void backfillWorkup.getGenRowsData(env);
  }
  if (process.argv[5] === "analyze") {
    void backfillWorkup
      .genRows(env)
      .then(rows => backfillWorkup.analyze(env, rows));
  }
  if (process.argv[5] === "exe") {
    void backfillWorkup.exe(env, only);
  }
  if (process.argv[5] === "copy") {
    void backfillWorkup.copy(env).then(() => backfillWorkup.crossCheck(env));
  }
  if (process.argv[5] === "cross-check") {
    void backfillWorkup.crossCheck(env);
  }
}

/**
 * PROD RUNBOOK — after the deploy and after `migrate deploy` has completed remotely.
 * Prod resolves DATABASE_URL through @slipstream/credentials; every step below is
 * idempotent, so a rerun after a failure is safe. Documents only exist on prod
 * (Adobe's webhook is https-only), so steps 2 and 3 are the first look at the
 * document mapper on real rows — read the preview before anything writes.
 *
 * 1. pnpm tsx src/test/backfill-original-metadata.ts --env prod --target gen-rows
 *    read-only census of ACTIVE rows -> __out__/backfill/original-metadata/prod/gen-rows/<id>.json
 *    expect IMAGE and DOCUMENT counts and `0 url shape mismatches`
 *
 * 2. pnpm tsx src/test/backfill-original-metadata.ts --env prod --target inspect-gen
 *    downloads both objects per id -> prod/assets-by-id/{original,compat}/<id>.<ext>
 *    and writes prod/asset-comparison/<id>.json
 *    REQUIRED before step 3: pdfdown reads the rendition pdf (and a pdf upload) from assets-by-id
 *
 * 3. pnpm tsx src/test/backfill-original-metadata.ts --env prod --target analyze
 *    read-only -> prod/analyze/<id>.json; nothing touches the database
 *    check: `0 errors`, `0 stored rows disagreeing with the rendition`, then open a few
 *    DOCUMENT files: format (should be the upload's ext, not pdf), title, pageCount, textPreview
 *
 * 4. pnpm tsx src/test/backfill-original-metadata.ts --env prod --target exe --ids <imageId>,<documentId>
 *    first write, gated: ONLY the ACTIVE lane (Original inserts + twins) honours --ids;
 *    the copy lane (verbatim Original rows for every non-ACTIVE row + ALIASED twins) runs
 *    in full on every exe — it is the safe lane and is not gated.
 *    ends with cross-check; the two gated ids must be absent from "not yet backfilled"
 *
 * 5. read the two rows back (Attachment.size / compatSize / compatFilename, the Original row,
 *    the stored compat row) before widening
 *
 * 6. pnpm tsx src/test/backfill-original-metadata.ts --env prod --target exe
 *    the remaining ACTIVE rows; the copy lane reports all zeros (already done in step 4)
 *
 * 7. pnpm tsx src/test/backfill-original-metadata.ts --env prod --target cross-check
 *    expect `no remaining rows for prod` and every parity line at 0
 *
 * Not covered here: attachments with no metadata row at all (nothing to copy) need a
 * fresh-extraction fill lane, and the live write path (create writes both rows, finalize
 * rewrites `image` only) is a separate change.
 */
