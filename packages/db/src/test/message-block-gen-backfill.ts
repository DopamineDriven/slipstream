import { BaseService } from "@/test/base.ts";
import { Fs } from "@d0paminedriven/fs";
import { createId } from "@paralleldrive/cuid2";
import * as dotenv from "dotenv";
import pg from "pg";
import type { $Enums } from "@/client-node.ts";

dotenv.config({ quiet: true });

type BackfillTarget = "dev" | "prod";

type ResolvedGenMode = $Enums.MessageBlockGenMode;

interface ClassifiedBlockProps {
  blockId: string;
  messageId: string;
  conversationId: string;
  ordinal: number;
  cdnUrl: string | null;
  currentGenMode: ResolvedGenMode | null;
  blockType: $Enums.MessageBlockType;
  parentMessageType: $Enums.MessageType;
  provider: $Enums.Provider;
  model: string | null;
  attachmentId: string | null;
  currentMessageBlockId: string | null;
  genMode: ResolvedGenMode | "UNRESOLVED";
}

/** a final job image with no IMAGE_GEN block, and the block it would get */
interface MissingJobBlockProps {
  attachmentId: string;
  messageId: string;
  conversationId: string;
  provider: $Enums.Provider;
  model: string | null;
  cdnUrl: string;
  width: number | null;
  height: number | null;
  content: string;
  promptAlreadyText: boolean;
  existingBlocks: number;
  ordinal: number;
}

interface PartialLinkProps {
  attachmentId: string;
  finalAttachmentId: string;
  blockId: string | null;
}

/** a final track or clip with no AUDIO_GEN / VIDEO_GEN block, and the block it would get */
interface MissingMediaBlockProps {
  blockType: Exclude<
    $Enums.MessageBlockType,
    "ENCRYPTED_THINKING" | "THINKING" | "TEXT" | "IMAGE_GEN"
  >;
  attachmentId: string;
  messageId: string;
  conversationId: string;
  provider: $Enums.Provider;
  model: string | null;
  cdnUrl: string;
  posterCdnUrl: string | null;
  width: number | null;
  height: number | null;
  existingBlocks: number;
  ordinal: number;
}

interface PosterLinkProps {
  attachmentId: string;
  clipAttachmentId: string;
  blockId: string | null;
}

/**
 * Generated media and their blocks, one transaction. Images first:
 *
 * 1. Every final job image with no IMAGE_GEN block gets one (genMode JOB),
 *    one ordinal past its message's last block. The block's url is the
 *    final's, its content the revised prompt unless a TEXT block of the same
 *    message already holds that text. A final with no dimensions is reported
 *    and left alone: formatters cannot send a block without them.
 * 2. Every IMAGE_GEN block gets its genMode from the attachment that holds
 *    its image: InlineImageGenOutput means the model made it on its own
 *    (INLINE), ImageGenOutput means an explicit job made it (JOB). The block's
 *    cdnUrl is the join; the same pass ties that attachment to the block.
 * 3. Every partial of a job image is tied to its final's block, by job and
 *    series.
 *
 * Then audio and video:
 *
 * 4. Every final track with no AUDIO_GEN block and every final clip with no
 *    VIDEO_GEN block gets one (genMode JOB, empty content), one ordinal past
 *    its message's last block. The url is the track's or the clip's, never
 *    the poster's; a clip's block carries the clip's size and, in
 *    posterCdnUrl, its poster's url.
 * 5. The track or clip is tied to that block by url, and a clip's poster
 *    takes the clip's block.
 *
 * A block whose image matches neither output table is UNRESOLVED: reported by
 * inspect, never written by exe.
 */
export class MessageBlockGenBackfill extends BaseService {
  protected genModeCounts = new Map<string, number>();
  protected missingCounts = new Map<string, number>();

  constructor(public fs: Fs) {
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

  // prettier-ignore
  private get classifySql() {
    return `SELECT DISTINCT ON (mb."id")
          mb."id" AS "blockId",
          mb."messageId",
          mb."conversationId",
          mb."ordinal",
          mb."cdnUrl",
          mb."genMode"::text AS "currentGenMode",
          mb."type"::text AS "blockType",
          m."messageType"::text AS "parentMessageType",
          m."provider"::text AS "provider",
          m."model",
          a."id" AS "attachmentId",
          a."messageBlockId" AS "currentMessageBlockId",
          CASE
            WHEN iio."attachmentId" IS NOT NULL THEN 'INLINE'
            WHEN igo."attachmentId" IS NOT NULL THEN 'JOB'
            ELSE 'UNRESOLVED'
          END AS "genMode"
        FROM "MessageBlock" mb
        JOIN "Message" m ON m."id" = mb."messageId"
        LEFT JOIN "AttachmentBlock" ab ON ab."cdnUrl" = mb."cdnUrl"
        LEFT JOIN "Attachment" a
          ON a."id" = ab."attachmentId"
          AND a."messageId" = mb."messageId"
        LEFT JOIN "InlineImageGenOutput" iio ON iio."attachmentId" = a."id"
        LEFT JOIN "ImageGenOutput" igo ON igo."attachmentId" = a."id"
        WHERE mb."type" = 'IMAGE_GEN'::"MessageBlockType"
        ORDER BY mb."id", a."id" NULLS LAST` as const;
  }

  // prettier-ignore
  private get missingJobBlockSql() {
    return `SELECT
          a."id" AS "attachmentId",
          a."messageId",
          m."conversationId",
          m."provider"::text AS "provider",
          m."model",
          ab."cdnUrl",
          coalesce(ab."width", igo."width") AS "width",
          coalesce(ab."height", igo."height") AS "height",
          CASE WHEN tb."messageId" IS NOT NULL THEN '' ELSE coalesce(igo."revisedPrompt", '') END AS "content",
          (tb."messageId" IS NOT NULL) AS "promptAlreadyText",
          coalesce(eb."n", 0)::int AS "existingBlocks",
          (coalesce(eb."last", -1)
            + row_number() OVER (PARTITION BY a."messageId" ORDER BY igo."seriesIndex", a."createdAt", a."id"))::int AS "ordinal"
        FROM "ImageGenOutput" igo
        JOIN "Attachment" a ON a."id" = igo."attachmentId"
        JOIN "Message" m ON m."id" = a."messageId"
        JOIN "AttachmentBlock" ab
          ON ab."attachmentId" = a."id"
          AND ab."kind" = 'ORIGINAL'::"AttachmentBlockKind"
        LEFT JOIN LATERAL (
          SELECT count(*) AS "n", max(b."ordinal") AS "last"
          FROM "MessageBlock" b
          WHERE b."messageId" = a."messageId"
        ) eb ON true
        LEFT JOIN LATERAL (
          SELECT b."messageId"
          FROM "MessageBlock" b
          WHERE b."messageId" = a."messageId"
            AND b."type" = 'TEXT'::"MessageBlockType"
            AND b."content" = igo."revisedPrompt"
          LIMIT 1
        ) tb ON true
        WHERE igo."kind" = 'FINAL'::"ImageGenOutputKind"
          AND NOT EXISTS (
            SELECT 1 FROM "MessageBlock" mb
            WHERE mb."messageId" = a."messageId"
              AND mb."type" = 'IMAGE_GEN'::"MessageBlockType"
              AND mb."cdnUrl" = ab."cdnUrl"
          )
        ORDER BY a."messageId", "ordinal"` as const;
  }

  /** createdAt is the image's, track's or clip's own; a block of that type for a url that has one by now is skipped */
  // prettier-ignore
  private get insertJobBlockSql() {
    return `INSERT INTO "MessageBlock"
          ("id", "conversationId", "messageId", "ordinal", "content", "type", "durationMs",
           "cdnUrl", "posterCdnUrl", "width", "height", "genMode", "createdAt", "updatedAt")
        SELECT u."id", u."conversationId", u."messageId", u."ordinal", u."content", u."type"::"MessageBlockType", 0,
               u."cdnUrl", u."posterCdnUrl", u."width", u."height", 'JOB'::"MessageBlockGenMode", a."createdAt", now()
        FROM jsonb_to_recordset($1::jsonb)
          AS u("id" text, "attachmentId" text, "type" text, "conversationId" text, "messageId" text, "ordinal" int,
               "content" text, "cdnUrl" text, "posterCdnUrl" text, "width" float8, "height" float8)
        JOIN "Attachment" a ON a."id" = u."attachmentId"
        WHERE NOT EXISTS (
          SELECT 1 FROM "MessageBlock" mb
          WHERE mb."messageId" = u."messageId"
            AND mb."type" = u."type"::"MessageBlockType"
            AND mb."cdnUrl" = u."cdnUrl"
        )
        ON CONFLICT ("messageId", "ordinal") DO NOTHING` as const;
  }

  /** a partial and the final it led to: same job, same series, same message. Where two finals share a series the first wins */
  // prettier-ignore
  private get partialLinkSql() {
    return `SELECT DISTINCT ON (p."id")
          p."id" AS "attachmentId",
          f."id" AS "finalAttachmentId",
          f."messageBlockId" AS "blockId"
        FROM "Attachment" p
        JOIN "ImageGenOutput" pio
          ON pio."attachmentId" = p."id"
          AND pio."kind" = 'PARTIAL'::"ImageGenOutputKind"
        JOIN "ImageGenOutput" fio
          ON fio."jobId" = pio."jobId"
          AND fio."seriesId" = pio."seriesId"
          AND fio."kind" = 'FINAL'::"ImageGenOutputKind"
        JOIN "Attachment" f
          ON f."id" = fio."attachmentId"
          AND f."messageId" = p."messageId"
        WHERE p."messageBlockId" IS NULL
        ORDER BY p."id", fio."seriesIndex", f."id"` as const;
  }

  /** a final track with no AUDIO_GEN block. The block has no size */
  // prettier-ignore
  private get missingAudioBlockSql() {
    return `SELECT
          'AUDIO_GEN' AS "blockType",
          a."id" AS "attachmentId",
          a."messageId",
          m."conversationId",
          m."provider"::text AS "provider",
          m."model",
          ab."cdnUrl",
          NULL::text AS "posterCdnUrl",
          NULL::float8 AS "width",
          NULL::float8 AS "height",
          coalesce(eb."n", 0)::int AS "existingBlocks",
          (coalesce(eb."last", -1)
            + row_number() OVER (PARTITION BY a."messageId" ORDER BY a."createdAt", a."id"))::int AS "ordinal"
        FROM "AudioGenOutput" ago
        JOIN "Attachment" a ON a."id" = ago."attachmentId"
        JOIN "Message" m ON m."id" = a."messageId"
        JOIN "AttachmentBlock" ab
          ON ab."attachmentId" = a."id"
          AND ab."kind" = 'ORIGINAL'::"AttachmentBlockKind"
        LEFT JOIN LATERAL (
          SELECT count(*) AS "n", max(b."ordinal") AS "last"
          FROM "MessageBlock" b
          WHERE b."messageId" = a."messageId"
        ) eb ON true
        WHERE ago."kind" = 'FINAL'::"AudioGenOutputKind"
          AND NOT EXISTS (
            SELECT 1 FROM "MessageBlock" mb
            WHERE mb."messageId" = a."messageId"
              AND mb."type" = 'AUDIO_GEN'::"MessageBlockType"
              AND mb."cdnUrl" = ab."cdnUrl"
          )
        ORDER BY a."messageId", "ordinal"` as const;
  }

  /** a final clip with no VIDEO_GEN block. The url and the size are the clip's, not the poster's */
  // prettier-ignore
  private get missingVideoBlockSql() {
    return `SELECT
          'VIDEO_GEN' AS "blockType",
          a."id" AS "attachmentId",
          a."messageId",
          m."conversationId",
          m."provider"::text AS "provider",
          m."model",
          ab."cdnUrl",
          vgo."posterCdnUrl",
          coalesce(ab."width", vgo."width") AS "width",
          coalesce(ab."height", vgo."height") AS "height",
          coalesce(eb."n", 0)::int AS "existingBlocks",
          (coalesce(eb."last", -1)
            + row_number() OVER (PARTITION BY a."messageId" ORDER BY a."createdAt", a."id"))::int AS "ordinal"
        FROM "VideoGenOutput" vgo
        JOIN "Attachment" a ON a."id" = vgo."attachmentId"
        JOIN "Message" m ON m."id" = a."messageId"
        JOIN "AttachmentBlock" ab
          ON ab."attachmentId" = a."id"
          AND ab."kind" = 'ORIGINAL'::"AttachmentBlockKind"
        LEFT JOIN LATERAL (
          SELECT count(*) AS "n", max(b."ordinal") AS "last"
          FROM "MessageBlock" b
          WHERE b."messageId" = a."messageId"
        ) eb ON true
        WHERE vgo."kind" = 'FINAL'::"VideoGenOutputKind"
          AND NOT EXISTS (
            SELECT 1 FROM "MessageBlock" mb
            WHERE mb."messageId" = a."messageId"
              AND mb."type" = 'VIDEO_GEN'::"MessageBlockType"
              AND mb."cdnUrl" = ab."cdnUrl"
          )
        ORDER BY a."messageId", "ordinal"` as const;
  }

  /** an untied track or clip and the AUDIO_GEN / VIDEO_GEN block of its message that holds its url */
  // prettier-ignore
  private get mediaLinkSql() {
    return `SELECT
          a."id" AS "attachmentId",
          mb."id" AS "blockId"
        FROM "MessageBlock" mb
        JOIN "AttachmentBlock" ab
          ON ab."cdnUrl" = mb."cdnUrl"
          AND ab."kind" = 'ORIGINAL'::"AttachmentBlockKind"
        JOIN "Attachment" a
          ON a."id" = ab."attachmentId"
          AND a."messageId" = mb."messageId"
        WHERE mb."type" IN ('AUDIO_GEN'::"MessageBlockType", 'VIDEO_GEN'::"MessageBlockType")
          AND a."messageBlockId" IS NULL` as const;
  }

  /** an untied poster and the clip it was cut from, same message: the poster takes the clip's block */
  // prettier-ignore
  private get posterLinkSql() {
    return `SELECT
          pa."id" AS "attachmentId",
          ca."id" AS "clipAttachmentId",
          ca."messageBlockId" AS "blockId"
        FROM "VideoGenOutput" vgo
        JOIN "Poster" p ON p."id" = vgo."posterId"
        JOIN "Attachment" pa ON pa."id" = p."attachmentId"
        JOIN "Attachment" ca
          ON ca."id" = vgo."attachmentId"
          AND ca."messageId" = pa."messageId"
        WHERE vgo."kind" = 'FINAL'::"VideoGenOutputKind"
          AND pa."messageBlockId" IS NULL` as const;
  }

  private countByGenMode(rows: ClassifiedBlockProps[]) {
    this.genModeCounts.clear();
    for (const row of rows) {
      const key = `${row.blockType}:${row.genMode}`;
      this.genModeCounts.set(key, (this.genModeCounts.get(key) ?? 0) + 1);
    }
    return this.fs.countsSorter(
      Object.fromEntries(Array.from(this.genModeCounts)),
      "ASC",
      "DESC"
    );
  }

  private countMissingByProvider(rows: MissingJobBlockProps[]) {
    this.missingCounts.clear();
    for (const row of rows) {
      this.missingCounts.set(
        row.provider,
        (this.missingCounts.get(row.provider) ?? 0) + 1
      );
    }
    return this.fs.countsSorter(
      Object.fromEntries(Array.from(this.missingCounts)),
      "ASC",
      "DESC"
    );
  }

  private hasDims(row: MissingJobBlockProps) {
    return (
      row.width !== null && row.height !== null && row.width > 0 && row.height > 0
    );
  }

  public async genRows(target: BackfillTarget) {
    const connectionString = await this.resolveDbUrl(target);

    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }

    const client = new pg.Client({ connectionString });
    await client.connect();

    try {
      const result = await client.query<ClassifiedBlockProps>(
        `${this.classifySql};`
      );
      const missingResult = await client.query<MissingJobBlockProps>(
        `${this.missingJobBlockSql};`
      );
      const partialResult = await client.query<PartialLinkProps>(
        `${this.partialLinkSql};`
      );
      const audioResult = await client.query<MissingMediaBlockProps>(
        `${this.missingAudioBlockSql};`
      );
      const videoResult = await client.query<MissingMediaBlockProps>(
        `${this.missingVideoBlockSql};`
      );
      const posterResult = await client.query<PosterLinkProps>(
        `${this.posterLinkSql};`
      );

      if (result.rows.length === 0) {
        console.log("No IMAGE_GEN blocks found");
      }

      const rows = result.rows;
      const pendingGenMode = rows.filter(
        r => r.genMode !== "UNRESOLVED" && r.currentGenMode === null
      );
      const pendingLink = rows.filter(
        r =>
          r.genMode !== "UNRESOLVED" &&
          r.attachmentId !== null &&
          r.currentMessageBlockId === null
      );
      const unresolved = rows.filter(r => r.genMode === "UNRESOLVED");

      const missing = missingResult.rows.filter(r => this.hasDims(r));
      const noDims = missingResult.rows.filter(r => !this.hasDims(r));
      // a message with no block at all paints from Message.content on the
      // web; its first block switches the bubble to blocks
      const firstBlockOfMessage = [
        ...missing,
        ...audioResult.rows,
        ...videoResult.rows
      ].filter(r => r.existingBlocks === 0);
      const promptAlreadyText = missing.filter(r => r.promptAlreadyText);

      this.fs.withWs(
        `src/test/__out__/backfill/message-block-gen/inspect/${target}/rows.json`,
        JSON.stringify(rows, null, 2)
      );
      this.fs.withWs(
        `src/test/__out__/backfill/message-block-gen/inspect/${target}/unresolved.json`,
        JSON.stringify(unresolved, null, 2)
      );
      this.fs.withWs(
        `src/test/__out__/backfill/message-block-gen/inspect/${target}/missing.json`,
        JSON.stringify(missing, null, 2)
      );
      this.fs.withWs(
        `src/test/__out__/backfill/message-block-gen/inspect/${target}/missing-audio.json`,
        JSON.stringify(audioResult.rows, null, 2)
      );
      this.fs.withWs(
        `src/test/__out__/backfill/message-block-gen/inspect/${target}/missing-video.json`,
        JSON.stringify(videoResult.rows, null, 2)
      );
      this.fs.withWs(
        `src/test/__out__/backfill/message-block-gen/inspect/${target}/no-dims.json`,
        JSON.stringify(noDims, null, 2)
      );
      this.fs.withWs(
        `src/test/__out__/backfill/message-block-gen/inspect/${target}/first-block-of-message.json`,
        JSON.stringify(firstBlockOfMessage, null, 2)
      );

      return {
        result: rows,
        counts: this.countByGenMode(rows),
        pendingGenMode: pendingGenMode.length,
        pendingLink: pendingLink.length,
        unresolved: unresolved.length,
        missingJobBlocks: missing.length,
        missingByProvider: this.countMissingByProvider(missing),
        noDims: noDims.length,
        firstBlockOfMessage: firstBlockOfMessage.length,
        promptAlreadyText: promptAlreadyText.length,
        pendingPartialLink: partialResult.rows.length,
        missingAudioBlocks: audioResult.rows.length,
        missingVideoBlocks: videoResult.rows.length,
        pendingPosterLink: posterResult.rows.length
      };
    } catch (err) {
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }

  /** commit false runs every write, counts what would be left, and rolls back */
  public async backfill(target: BackfillTarget, commit: boolean) {
    const connectionString = await this.resolveDbUrl(target);

    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }

    const client = new pg.Client({ connectionString });
    await client.connect();

    try {
      await client.query("BEGIN");

      // the plan is read inside the transaction that writes it
      const plan = await client.query<MissingJobBlockProps>(
        `${this.missingJobBlockSql};`
      );
      const payload = plan.rows
        .filter(r => this.hasDims(r))
        .map(r => ({
          id: createId(),
          type: "IMAGE_GEN",
          attachmentId: r.attachmentId,
          conversationId: r.conversationId,
          messageId: r.messageId,
          ordinal: r.ordinal,
          content: r.content,
          cdnUrl: r.cdnUrl,
          posterCdnUrl: null,
          width: r.width,
          height: r.height
        }));
      const created = await client.query(this.insertJobBlockSql, [
        JSON.stringify(payload)
      ]);

      // tracks, then clips. Each plan is read after the inserts before it,
      // so an ordinal is never handed out twice
      const audioPlan = await client.query<MissingMediaBlockProps>(
        `${this.missingAudioBlockSql};`
      );
      const audioCreated = await client.query(this.insertJobBlockSql, [
        JSON.stringify(
          audioPlan.rows.map(r => ({
            id: createId(),
            type: r.blockType,
            attachmentId: r.attachmentId,
            conversationId: r.conversationId,
            messageId: r.messageId,
            ordinal: r.ordinal,
            content: "",
            cdnUrl: r.cdnUrl,
            posterCdnUrl: r.posterCdnUrl,
            width: r.width,
            height: r.height
          }))
        )
      ]);
      const videoPlan = await client.query<MissingMediaBlockProps>(
        `${this.missingVideoBlockSql};`
      );
      const videoCreated = await client.query(this.insertJobBlockSql, [
        JSON.stringify(
          videoPlan.rows.map(r => ({
            id: createId(),
            type: r.blockType,
            attachmentId: r.attachmentId,
            conversationId: r.conversationId,
            messageId: r.messageId,
            ordinal: r.ordinal,
            content: "",
            cdnUrl: r.cdnUrl,
            posterCdnUrl: r.posterCdnUrl,
            width: r.width,
            height: r.height
          }))
        )
      ]);

      // prettier-ignore
      const blocks = await client.query(
        `WITH classified AS (${this.classifySql})
         UPDATE "MessageBlock" AS mb
         SET "genMode" = c."genMode"::"MessageBlockGenMode"
         FROM classified c
         WHERE mb."id" = c."blockId"
           AND c."genMode" <> 'UNRESOLVED'
           AND mb."genMode" IS NULL`
      );

      // prettier-ignore
      const links = await client.query(
        `WITH classified AS (${this.classifySql})
         UPDATE "Attachment" AS a
         SET "messageBlockId" = c."blockId"
         FROM classified c
         WHERE a."id" = c."attachmentId"
           AND c."genMode" <> 'UNRESOLVED'
           AND a."messageBlockId" IS NULL`
      );

      // after the finals: a partial takes the block its final was just given
      // prettier-ignore
      const partials = await client.query(
        `WITH pl AS (${this.partialLinkSql})
         UPDATE "Attachment" AS p
         SET "messageBlockId" = pl."blockId"
         FROM pl
         WHERE p."id" = pl."attachmentId"
           AND pl."blockId" IS NOT NULL
           AND p."messageBlockId" IS NULL`
      );

      // a track or clip takes the block that holds its url
      // prettier-ignore
      const media = await client.query(
        `WITH ml AS (${this.mediaLinkSql})
         UPDATE "Attachment" AS a
         SET "messageBlockId" = ml."blockId"
         FROM ml
         WHERE a."id" = ml."attachmentId"
           AND a."messageBlockId" IS NULL`
      );

      // after the clips: a poster takes the block its clip was just given
      // prettier-ignore
      const posters = await client.query(
        `WITH pl AS (${this.posterLinkSql})
         UPDATE "Attachment" AS p
         SET "messageBlockId" = pl."blockId"
         FROM pl
         WHERE p."id" = pl."attachmentId"
           AND pl."blockId" IS NOT NULL
           AND p."messageBlockId" IS NULL`
      );

      // read before the transaction ends, so a rehearsal sees its own writes
      // prettier-ignore
      const left = await client.query<{ missing: number; partials: number; audio: number; video: number; media: number; posters: number }>(
        `SELECT (SELECT count(*)::int FROM (${this.missingJobBlockSql}) q) AS "missing",
                (SELECT count(*)::int FROM (${this.partialLinkSql}) q) AS "partials",
                (SELECT count(*)::int FROM (${this.missingAudioBlockSql}) q) AS "audio",
                (SELECT count(*)::int FROM (${this.missingVideoBlockSql}) q) AS "video",
                (SELECT count(*)::int FROM (${this.mediaLinkSql}) q) AS "media",
                (SELECT count(*)::int FROM (${this.posterLinkSql}) q) AS "posters"`
      );

      await client.query(commit ? "COMMIT" : "ROLLBACK");

      return {
        committed: commit,
        blocksCreated: created.rowCount ?? 0,
        genModeSet: blocks.rowCount ?? 0,
        attachmentsLinked: links.rowCount ?? 0,
        partialsLinked: partials.rowCount ?? 0,
        audioBlocksCreated: audioCreated.rowCount ?? 0,
        videoBlocksCreated: videoCreated.rowCount ?? 0,
        tracksAndClipsLinked: media.rowCount ?? 0,
        postersLinked: posters.rowCount ?? 0,
        missingJobBlocksLeft: left.rows[0]?.missing ?? 0,
        pendingPartialLinkLeft: left.rows[0]?.partials ?? 0,
        missingAudioBlocksLeft: left.rows[0]?.audio ?? 0,
        missingVideoBlocksLeft: left.rows[0]?.video ?? 0,
        untiedTracksAndClipsLeft: left.rows[0]?.media ?? 0,
        pendingPosterLinkLeft: left.rows[0]?.posters ?? 0
      };
    } catch (err) {
      await client.query("ROLLBACK");
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }

  public async exe(target: BackfillTarget) {
    const before = await this.genRows(target);
    const t0 = performance.now();
    const applied = await this.backfill(target, true);
    const t1 = performance.now();
    const after = await this.genRows(target);

    const { result: _before, ...beforeSummary } = before;
    const { result: _after, ...afterSummary } = after;

    this.fs.withWs(
      `src/test/__out__/backfill/message-block-gen/exe/${target}/result.json`,
      JSON.stringify(
        { applied, before: beforeSummary, after: afterSummary },
        null,
        2
      )
    );

    console.log(
      `took ${t1 - t0}ms: ${applied.blocksCreated} image blocks created, genMode set on ${applied.genModeSet} blocks, ${applied.attachmentsLinked} finals linked, ${applied.partialsLinked} partials linked; ${applied.audioBlocksCreated} audio and ${applied.videoBlocksCreated} video blocks created, ${applied.tracksAndClipsLinked} tracks and clips linked, ${applied.postersLinked} posters linked (${target})`
    );
    return { applied, before, after };
  }
}

/**
 * pnpm tsx src/test/message-block-gen-backfill.ts --env dev --target inspect
 * pnpm tsx src/test/message-block-gen-backfill.ts --env dev --target rehearse
 * pnpm tsx src/test/message-block-gen-backfill.ts --env dev --target exe
 */

const arg = <const T extends number = number>(v: T) => process.argv[v];

const [arg2, arg3, arg4, arg5] = [arg(2), arg(3), arg(4), arg(5)];

if (arg2 === "--env" && arg3 && (arg3 === "dev" || arg3 === "prod")) {
  const fs = new Fs(process.cwd());
  const mb = new MessageBlockGenBackfill(fs);

  if (arg4 === "--target" && arg5 === "inspect") {
    const { result, ...summary } = await mb.genRows(arg3);
    console.log({ blocks: result.length, ...summary });
    fs.withWs(
      `src/test/__out__/backfill/message-block-gen/inspect/${arg3}/counts.json`,
      JSON.stringify(summary, null, 2)
    );
  }

  if (arg4 === "--target" && arg5 === "rehearse") {
    const applied = await mb.backfill(arg3, false);
    console.log(applied);
    fs.withWs(
      `src/test/__out__/backfill/message-block-gen/rehearse/${arg3}/result.json`,
      JSON.stringify(applied, null, 2)
    );
  }

  if (arg4 === "--target" && arg5 === "exe") {
    await mb.exe(arg3);
  }
}
