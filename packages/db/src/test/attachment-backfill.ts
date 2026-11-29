import type { Waveform } from "@d0paminedriven/mimedown";
import type { Repeater } from "@d0paminedriven/type-utils";
import { BaseService } from "@/test/base.ts";
import { Fs } from "@d0paminedriven/fs";
import { MimeDown } from "@d0paminedriven/mimedown";
import * as dotenv from "dotenv";
import pg from "pg";

dotenv.config({ quiet: true });

interface InspectProps {
  attachmentId: string;
  draftId: string;
  batchId: string;
  messageId: string;
  ext: string;
  ordinal: number;
  createdAt: string;
}

interface CoalesceProps {
  userId: string;
  conversationId: string;
  messageId: string;
  attachmentId: string;
  filename: string | null;
  ordinal: number;
  kind: string;
  cdnUrl: string;
  ext: string;
  assetType: string;
  compatStatus: string | null;
}
type AttachmentRows = Repeater<CoalesceProps, false, 1, 2>;
type ByAttachment = Map<string, AttachmentRows>;
type ByMessage = Map<string, ByAttachment>;
type ByConversation = Map<string, ByMessage>;
export class AttachmentBackfill extends BaseService {
  protected inspectMap = new Map<string, number>();

  protected convoMap = new Map<string, ByConversation>();

  protectedDataMap(rows: CoalesceProps[]) {
    const byUser = new Map<string, ByConversation>();

    for (const row of rows) {
      const byConversation = byUser.getOrInsertComputed(
        row.userId,
        () => new Map()
      );
      const byMessage = byConversation.getOrInsertComputed(
        row.conversationId,
        () => new Map()
      );
      const byAttachment = byMessage.getOrInsertComputed(
        row.messageId,
        () => new Map()
      );

      const existing = byAttachment.get(row.attachmentId);

      byAttachment.set(row.attachmentId, existing ? [existing[0], row] : [row]);
    }

    this.convoMap = byUser;
    return this.convoMap;
  }

  constructor(public fs: Fs) {
    super();
  }
  private async resolveDbUrl(target: "dev" | "prod") {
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

  public async genRowsCoalesce(target: "dev" | "prod") {
    const connectionString = await this.resolveDbUrl(target);

    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }

    const client = new pg.Client({ connectionString });
    await client.connect();

    try {
      // prettier-ignore
      const result = await client.query<CoalesceProps>(
        `SELECT a."userId",
          coalesce(a."conversationId", 'no-conversation') AS "conversationId",
          coalesce(a."messageId", 'no-message') AS "messageId",
          a."id" AS "attachmentId",
          o."ordinal",
          k."kind",
          k."cdnUrl",
          coalesce(a."conversationId", 'no-conversation') AS "conversationId",
          coalesce(a."messageId", 'no-message') AS "messageId",
          a."id" AS "attachmentId",
          o."ordinal",
          k."kind",
          k."cdnUrl",
          substring(k."cdnUrl" from '[.]([^./]+)$') AS "ext",
          a."filename",
          a."assetType",
          a."compatStatus"
        FROM "Attachment" a
        CROSS JOIN LATERAL (
          SELECT CASE
            WHEN a."draftId" ~ '~[0-9]{1,6}$' THEN substring(a."draftId" from '~([0-9]{1,6})$')::int
            WHEN a."assetType" = 'IMAGE'::"AssetType"
            AND a."cdnUrl" ~ '/generated/[^/]+/[^/]+-[0-9]{1,3}[.][^./]+$'
              THEN substring(a."cdnUrl" from '-([0-9]{1,3})[.][^./]+$')::int
            ELSE 0
          END AS "ordinal"
        ) o
        CROSS JOIN LATERAL (
          VALUES ('ORIGINAL', a."cdnUrl"),
                ('COMPAT', CASE WHEN a."compatCdnUrl" IS DISTINCT FROM a."cdnUrl" THEN a."compatCdnUrl" END)
        ) AS k("kind", "cdnUrl")
        WHERE k."cdnUrl" IS NOT NULL
        ORDER BY a."userId", 2, 3, o."ordinal", a."id", k."kind" DESC;`
      );

      if (result.rows.length === 0) {
        console.log("No lyria tracks without an envelope");
      }

      this.fs.withWs(
        `src/test/__out__/backfill/attachment-backfill/coalesce/${target}/rows.json`,
        JSON.stringify(result.rows, null, 2)
      );

      for (const s of Object.entries(
        Array.from(this.protectedDataMap(result.rows).entries())
      )) {
        const userId = s[1][0];
        console.log(`user: ${s[0]} with id ${userId}`);

        for (const v of Object.entries(Array.from(s[1][1].entries()))) {
          let convoId = v[1][0];
          console.log(convoId);
          for (const m of Object.entries(Array.from(v[1][1]))) {
            let messageId = m[1][0];
            for (const a of Object.entries(Array.from(m[1][1]))) {
              let attachmentId = a[1][0];

              let atts = a[1][1];
              this.fs.withWs(
                `src/test/__out__/att/${target}/${userId}/${convoId}/${messageId}/${attachmentId}.json`,
                JSON.stringify(atts, null, 2)
              );

              if (atts.length === 2) {
                const [aa, bb] = atts;
                await this.fs.fetchRemoteWriteLocalLargeFiles(
                  aa.cdnUrl,
                  `src/test/__out__/att/${target}/${userId}/${convoId}/${messageId}/assets/${aa.kind.toLowerCase()}/${attachmentId}`,
                  true,
                  true
                );
                await this.fs.fetchRemoteWriteLocalLargeFiles(
                  bb.cdnUrl,
                  `src/test/__out__/att/${target}/${userId}/${convoId}/${messageId}/assets/${bb.kind.toLowerCase()}/${attachmentId}`,
                  true,
                  true
                );
              } else {
                const aa = atts[0];
                await this.fs.fetchRemoteWriteLocalLargeFiles(
                  aa.cdnUrl,
                  `src/test/__out__/att/${target}/${userId}/${convoId}/${messageId}/assets/${aa.kind.toLowerCase()}/${attachmentId}`,
                  true,
                  true
                );
              }
            }
          }
        }
      }
      return {
        result: this.protectedDataMap(result.rows)
      };
    } catch (err) {
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }

  public async genRows(target: "dev" | "prod") {
    const connectionString = await this.resolveDbUrl(target);

    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }

    const client = new pg.Client({ connectionString });
    await client.connect();

    try {
      // prettier-ignore
      const result = await client.query<InspectProps>(
        `select
          a.id as "attachmentId",
          a."draftId",
          a."messageId",
          a."batchId",
          a."ext",
          nullif(split_part(a."draftId", '~', 4), '')::int as ordinal,
          a."createdAt"
        from "Attachment" a
        join "Message" m on m.id = a."messageId"
        where m."senderType" = 'USER'
        order by a."messageId", ordinal, a."createdAt";`
      );

      if (result.rows.length === 0) {
        console.log("No lyria tracks without an envelope");
      }
      for (const s of result.rows) {
        this.inspectMap.set(
          s.messageId,
          (this.inspectMap.get(s.messageId) ?? 0) + 1
        );
      }

      this.fs.withWs(
        `src/test/__out__/backfill/attachment-backfill/inspect/${target}/rows.json`,
        JSON.stringify(result.rows, null, 2)
      );
      return {
        result: result.rows,
        counts: this.fs.countsSorter(
          Object.fromEntries(
            Array.from(this.inspectMap)
              .entries()
              .map(([_t, [k, v]]) => {
                return [k, v] as const;
              })
          ),
          "ASC",
          "DESC"
        )
      };
    } catch (err) {
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }

  public waveformToJson({ boundaries, channels, ...rest }: Waveform) {
    return {
      ...rest,
      boundaries: Array.from(boundaries),
      channels: channels.map(({ min, max, peak, rms }) => ({
        min: Array.from(min),
        max: Array.from(max),
        peak: Array.from(peak),
        rms: Array.from(rms)
      }))
    };
  }
}

const arg = <const T extends number = number>(v: T) => process.argv[v];

const [arg2, arg3, arg4, arg5] = [arg(2), arg(3), arg(4), arg(5)];

if (arg2 === "--env" && arg3 && (arg3 === "dev" || arg3 === "prod")) {
  const fs = new Fs(process.cwd());
  const ab = new AttachmentBackfill(fs);
  const mapper = new Map<string, number>();

  if (arg4 === "--target" && arg5 === "inspect") {
    const data = await ab.genRows(arg3);
    for (const [_, val] of Object.entries<number>(data.counts)) {
      const s = val.toString(10);
      mapper.set(s, (mapper.get(s) ?? 0) + 1);
    }
    console.log(
      fs.countsSorter(Object.fromEntries(Array.from(mapper)), "ASC", "DESC")
    );
    fs.withWs(
      `src/test/__out__/att/${arg5}/${arg3}/counts.json`,
      JSON.stringify(data.counts, null, 2)
    );
    fs.withWs(
      `src/test/__out__/att/${arg5}/${arg3}/index.json`,
      JSON.stringify(data.result, null, 2)
    );
  }
  if (arg4 === "--target" && arg5 === "coalesce") {
    await ab.genRowsCoalesce(arg3);
  }

  if (arg4 === "--target" && arg5 === "read") {
    const files = fs
      .readDir("src/test/__out__/att/dev", { recursive: true })
      .filter(t => t.lastIndexOf(".") !== -1)
      .filter(v => !v.endsWith(".json"))
      .map(v => `src/test/__out__/att/dev/${v}`);

    for (const x of files) {
      const buf = new Uint8Array(fs.fileToBuffer(x));
      const m = new MimeDown(buf, { retryOnUnknown: true });

      const [sansExt, ext] = [
        x.slice(0, x.lastIndexOf(".")),
        x.slice(x.lastIndexOf(".") + 1)
      ];

      console.log(ext)
      if (ext === "mp3" || ext === "wav") {

        const [specs, waveform] = await Promise.all([
          m.specsAsync(),
          m.waveformAsync()
        ]);
            const out =
      waveform.type === "made"
        ? { ...specs, waveformSuccess: true, waveform: ab.waveformToJson(waveform.waveform) } as const
        : { ...specs, waveformSuccess: false, waveform: waveform.why } as const;
        fs.withWs(`${sansExt}.json`, JSON.stringify(out, null, 2));
      } else {
      const [specs] = await Promise.all([m.specsAsync()]);

      fs.withWs(`${sansExt}.json`, JSON.stringify(specs, null, 2));
      }}
    fs.withWs(
      `src/test/__out__/att/read/${arg3}.json`,
      JSON.stringify(files, null, 2)
    );
  }
}
