import { Fs } from "@d0paminedriven/fs";
import * as dotenv from "dotenv";
import pg from "pg";

dotenv.config({ quiet: true });

type BackfillTarget = "dev" | "prod";

interface GeneratedAttachmentRow {
  id: string;
  assetType: string;
  messageId: string;
  /** Message.conversationId — the value the join would write */
  conversationId: string;
  createdAt: Date;
}

/**
 * Fills Attachment.conversationId on generated rows persisted before the
 * generation lanes set it. A generated attachment hangs on the AI message
 * that produced it, so the id is that message's conversationId. One set-based
 * join guarded on IS NULL, so the script is safe to rerun. Rows with no
 * message have nothing to derive from and are left as they are.
 *
 * The write runs in one transaction. `rehearse` rolls it back after the
 * cross-check, `exe` commits.
 */
class BackfillAttachmentConversationIdsWorkup {
  constructor(protected fs: Fs) {}

  public safeErrMsg(err: unknown) {
    if (err instanceof Error) {
      return err.message;
    } else if (typeof err === "object" && err != null) {
      return JSON.stringify(err, Object.getOwnPropertyNames(err), 2);
    } else if (typeof err === "string") {
      return err;
    } else if (typeof err === "number") {
      return err.toPrecision(5);
    } else if (typeof err === "boolean") {
      return `${err}`;
    } else return String(err);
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

  /** read-only: every generated row the join would write, for review */
  public async plan(target: BackfillTarget) {
    const connectionString = await this.resolveDbUrl(target);

    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }

    const client = new pg.Client({ connectionString });
    await client.connect();

    try {
      // prettier-ignore
      const result = await client.query<GeneratedAttachmentRow>(
        `SELECT a."id",
                a."assetType",
                a."messageId",
                m."conversationId",
                a."createdAt"
         FROM "Attachment" a
         JOIN "Message" m ON m."id" = a."messageId"
         WHERE a."conversationId" IS NULL
           AND a."origin" = 'GENERATED'
         ORDER BY a."createdAt" ASC`
      );

      if (result.rows.length === 0) {
        console.log("No generated attachments lacking a conversationId found");
      }

      const tally = new Map<string, number>();
      for (const r of result.rows) {
        const key = `${r.assetType} · ${r.createdAt.toISOString().slice(0, 7)}`;
        tally.set(key, (tally.get(key) ?? 0) + 1);
      }
      for (const [key, count] of tally) console.log(`${count}\t${key}`);
      console.log(
        `${target}: ${result.rows.length} rows across ${new Set(result.rows.map(r => r.conversationId)).size} conversations`
      );

      this.fs.withWs(
        `src/test/__out__/backfill/attachment-conversation-ids/${target}/rows.json`,
        JSON.stringify(result.rows, null, 2)
      );
      return result.rows;
    } catch (err) {
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }

  public async run(target: BackfillTarget, commit: boolean) {
    const rows = await this.plan(target);
    const connectionString = await this.resolveDbUrl(target);
    if (!connectionString) {
      console.error("DATABASE_URL is not set");
      process.exit(1);
    }

    const client = new pg.Client({ connectionString });
    await client.connect();
    const t0 = performance.now();

    try {
      await client.query("BEGIN");
      // prettier-ignore
      const written = await client.query(
        `UPDATE "Attachment" a
         SET "conversationId" = m."conversationId"
         FROM "Message" m
         WHERE m."id" = a."messageId"
           AND a."conversationId" IS NULL
           AND a."origin" = 'GENERATED'`
      );
      const count = written.rowCount ?? 0;
      if (count !== rows.length) {
        throw new Error(
          `planned ${rows.length} rows, the update touched ${count} — rolled back`
        );
      }
      const left = await this.remaining(client);
      if (left.onMessage !== 0 || left.disagree !== 0) {
        throw new Error(
          `${left.onMessage} rows on a message still lack a conversationId, ${left.disagree} disagree with their message — rolled back`
        );
      }
      if (commit) {
        await client.query("COMMIT");
        console.log(`${target}: conversationId written on ${count} rows`);
      } else {
        await client.query("ROLLBACK");
        console.log(
          `${target}: rehearsal clean, ${count} rows would be written — rolled back`
        );
      }
    } catch (err) {
      await client.query("ROLLBACK");
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
    console.log(
      `took ${performance.now() - t0}ms across ${rows.length} ${target} generated attachments`
    );
  }

  /** generated rows still unset or out of step with their message, as the open client sees them */
  protected async remaining(client: pg.Client) {
    // prettier-ignore
    const test = await client.query<{ onMessage: number; noMessage: number; disagree: number }>(
      `SELECT count(*) FILTER (WHERE a."conversationId" IS NULL AND a."messageId" IS NOT NULL)::int AS "onMessage",
              count(*) FILTER (WHERE a."conversationId" IS NULL AND a."messageId" IS NULL)::int AS "noMessage",
              count(*) FILTER (WHERE m."id" IS NOT NULL AND a."conversationId" IS DISTINCT FROM m."conversationId")::int AS "disagree"
       FROM "Attachment" a
       LEFT JOIN "Message" m ON m."id" = a."messageId"
       WHERE a."origin" = 'GENERATED'`
    );
    return test.rows[0] ?? { onMessage: 0, noMessage: 0, disagree: 0 };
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
      const row = await this.remaining(client);
      if (row.onMessage === 0 && row.disagree === 0) {
        console.log(
          `no remaining rows for ${target} (${row.noMessage} generated rows have no message and stay unset)`
        );
      } else {
        console.log(
          `${target}: ${row.onMessage} rows on a message still lack a conversationId, ${row.disagree} disagree with their message, ${row.noMessage} have no message`
        );
      }
    } catch (err) {
      throw new Error(this.safeErrMsg(err));
    } finally {
      await client.end();
    }
  }
}

/**
 * pnpm tsx src/test/backfill-attachment-conversation-ids.ts --env dev --target plan
 * pnpm tsx src/test/backfill-attachment-conversation-ids.ts --env dev --target rehearse
 * pnpm tsx src/test/backfill-attachment-conversation-ids.ts --env dev --target exe
 * pnpm tsx src/test/backfill-attachment-conversation-ids.ts --env dev --target cross-check
 */

const env = process.argv[3];
if (process.argv[2] === "--env" && (env === "dev" || env === "prod")) {
  const backfillWorkup = new BackfillAttachmentConversationIdsWorkup(
    new Fs(process.cwd())
  );
  if (process.argv[5] === "plan") {
    void backfillWorkup.plan(env);
  }
  if (process.argv[5] === "rehearse") {
    void backfillWorkup.run(env, false);
  }
  if (process.argv[5] === "exe") {
    void backfillWorkup.run(env, true);
  }
  if (process.argv[5] === "cross-check") {
    void backfillWorkup.check(env);
  }
}
