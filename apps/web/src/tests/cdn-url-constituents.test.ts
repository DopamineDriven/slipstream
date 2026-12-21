import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  cdnUrlHandler,
  fileDownloadName,
  getCdnUrlBase,
  isImage,
  isUserImage,
  isVideo
} from "@/lib/helpers";
import devUrls from "./__fixtures__/dev/att-urls.json" with { type: "json" };
import prodUrls from "./__fixtures__/prod/att-urls.json" with { type: "json" };

/**
 * Every url the CDN has ever served, pulled straight from the Attachment
 * table (ws-server `src/test/bulk-attachments.ts`), sent through the one
 * entry point — `cdnUrlHandler`. Two contracts are asserted:
 *
 *   1. routing — a `generated/…` path comes back as the AI shape, an
 *      `upload/…` or `pasted/…` path as the USER shape;
 *   2. "the constituents rebuild the url" — the only property that proves
 *      nothing was sliced off-by-one.
 *
 * `isProd` is the handler's second argument. IS_PROD is a LOCAL marker: set
 * means dev, unset means prod. `undefined` does not force prod — a default
 * parameter treats it as absent and falls back to `process.env.IS_PROD` — so
 * the prod fixture relies on the test runner not loading `.env`, which it
 * does not.
 */
const FIXTURES = {
  dev: { host: getCdnUrlBase("abc123"), isProd: "abc123", urls: devUrls },
  prod: { host: getCdnUrlBase(undefined), isProd: undefined, urls: prodUrls }
} as const;

/** the series-id shapes the generated lanes mint today */
const CUID2 = /^[a-z0-9]{24}$/;
const OPENAI_FACILITATOR = /^ig_[a-f0-9]{50}$/;
const NANOID = /^[A-Za-z0-9_-]{21}$/;

/** `<ms>-<seriesId>-<ordinal>.<ext>` — the current generated anatomy */
const GENERATED_BASENAME = /^(\d{13})-(.+)-(\d+)\.([A-Za-z0-9]+)$/;
/** `<ms>-<filename>.<ext>` — an ALIASED user asset (filename may hold dots and dashes) */
const ALIASED_BASENAME = /^(\d{13})-(.+)\.([A-Za-z0-9]+)$/;
/** `att_<attachmentId>.<ext>` — an ACTIVE (compat-converted) user asset */
const ACTIVE_BASENAME = /^att_([a-z0-9]+)\.([A-Za-z0-9]+)$/;

function segments(url: string) {
  const { pathname } = new URL(url);
  // `/<origin>/<userId | converted>/<basename>` — defaults keep the tuple
  // members `string` under noUncheckedIndexedAccess; a short path fails the
  // host/shape assertions downstream rather than throwing here
  const [, origin = "", second = "", basename = ""] = pathname.split("/");
  return { origin, second, basename } as const;
}

function isCurrentSeriesId(sId: string) {
  return CUID2.test(sId) || OPENAI_FACILITATOR.test(sId) || NANOID.test(sId);
}

describe("getCdnUrlBase", () => {
  it("IS_PROD is a LOCAL marker: set → the dev host, unset → the prod host", () => {
    assert.equal(getCdnUrlBase("abc123"), FIXTURES.dev.host);
    assert.equal(getCdnUrlBase(undefined), FIXTURES.prod.host);
  });
});

/**
 * No clip is in the fixtures yet (they predate the first one), so the video
 * arm is pinned here on a url of the lane's own shape: the clip is ordinal 0
 * of its series and its poster is ordinal 1, exactly as an image series is.
 */
describe("cdnUrlHandler — generated video", () => {
  const userId = "u1v2w3x4y5z6a7b8c9d0e1f2";
  const seriesId = "a1b2c3d4e5f6g7h8i9j0k1l2";
  const basename = `1797823053129-${seriesId}-0.mp4`;

  it("reads <ms>-<seriesId>-<ordinal>.mp4 as a VIDEO with its series and ordinal", () => {
    const { host, isProd } = FIXTURES.dev;
    const c = cdnUrlHandler(`${host}/generated/${userId}/${basename}`, isProd);
    if (c.senderType !== "AI" || c.assetType !== "VIDEO") {
      assert.fail(`parsed as ${c.senderType} ${c.assetType}`);
    }
    assert.equal(c.type, "VideoGenOutput");
    assert.equal(c.ext, "mp4");
    assert.equal(c.sId, seriesId);
    assert.equal(c.sOrdinal, 0);
    assert.equal(c.timestampMs, 1797823053129);
    assert.equal(c.userId, userId);
  });

  it("downloads under <seriesId>-<ordinal>.mp4", () => {
    // fileDownloadName takes no isProd, and the runner loads no .env, so the
    // host it expects is prod's
    assert.equal(
      fileDownloadName(`${FIXTURES.prod.host}/generated/${userId}/${basename}`),
      `${seriesId}-0.mp4`
    );
  });
});

for (const [env, { host, isProd, urls }] of Object.entries(FIXTURES)) {
  describe(`${env} fixture — ${urls.length} urls on ${host}`, () => {
    const generated = urls.filter(u => segments(u).origin === "generated");
    const user = urls.filter(u => {
      const { origin } = segments(u);
      return origin === "upload" || origin === "pasted";
    });

    it("every url is either generated or a user asset, on this env's host", () => {
      assert.equal(generated.length + user.length, urls.length);
      for (const u of urls) assert.ok(u.startsWith(`${host}/`), u);
    });

    describe("cdnUrlHandler — routing", () => {
      it(`every generated url comes back as the AI shape (${generated.length})`, () => {
        const misrouted = generated.filter(
          u => cdnUrlHandler(u, isProd).senderType !== "AI"
        );
        assert.equal(
          misrouted.length,
          0,
          `${misrouted.length} generated urls routed to the user parser:\n${misrouted.slice(0, 8).join("\n")}`
        );
      });

      it(`every user url comes back as the USER shape (${user.length})`, () => {
        const misrouted = user.filter(
          u => cdnUrlHandler(u, isProd).senderType !== "USER"
        );
        assert.equal(
          misrouted.length,
          0,
          `${misrouted.length} user urls routed to the generated parser:\n${misrouted.slice(0, 8).join("\n")}`
        );
      });
    });

    describe("cdnUrlHandler — generated assets", () => {
      const current = generated.filter(u => {
        const m = GENERATED_BASENAME.exec(segments(u).basename);
        return typeof m?.[2] !== "undefined" && isCurrentSeriesId(m[2]);
      });
      const legacy = generated.filter(u => !current.includes(u));

      it(`rebuilds every current-anatomy url from its constituents (${current.length})`, t => {
        const failures = Array.of<string>();
        const byType = {
          InlineImageGenOutput: 0,
          ImageGenOutput: 0,
          AudioGenOutput: 0,
          TTSJob: 0,
          VideoGenOutput: 0
        };

        for (const u of current) {
          const { second: userId, basename } = segments(u);
          const m = GENERATED_BASENAME.exec(basename);
          if (!m?.[1] || !m?.[2] || !m?.[3] || !m?.[4]) {
            failures.push(`${u}\n    basename did not match the anatomy`);
            continue;
          }
          const [, ms, sId, ordinal, urlExt] = m;
          const c = cdnUrlHandler(u, isProd);
          if (c.senderType !== "AI") {
            failures.push(`${u}\n    routed to the user parser`);
            continue;
          }
          byType[c.type] += 1;

          // assetOrigin ("GENERATED") and compatStatus ("ALIASED") are literal
          // on this arm, so there is nothing to compare; the rebuilt url covers
          // the origin (its path segment is the lowercase of the enum value)
          const rebuilt = `${host}/${c.assetOrigin.toLowerCase()}/${c.userId}/${c.timestampMs}-${c.sId}-${c.sOrdinal}.${urlExt}`;
          const problems = Array.of<string>();
          if (rebuilt !== u) problems.push(`rebuilt ${rebuilt}`);
          if (c.userId !== userId)
            problems.push(`userId ${c.userId} ≠ ${userId}`);
          if (c.timestampMs !== Number.parseInt(ms, 10))
            problems.push(`timestampMs ${c.timestampMs}`);
          if (c.sId !== sId) problems.push(`sId ${c.sId} ≠ ${sId}`);
          if (c.sOrdinal !== Number.parseInt(ordinal, 10))
            problems.push(`sOrdinal ${c.sOrdinal}`);
          const expectedType = isVideo(urlExt)
            ? "VideoGenOutput"
            : CUID2.test(sId)
              ? "InlineImageGenOutput"
              : "ImageGenOutput";
          if (c.type !== expectedType)
            problems.push(`type ${c.type} for ${sId}`);
          // images and clips keep their extension; anything else is reported as pdf by contract
          const expectedExt =
            isImage(urlExt) || isVideo(urlExt) ? urlExt : "pdf";
          if (c.ext !== expectedExt)
            problems.push(`ext ${c.ext} ≠ ${expectedExt}`);
          const expectedAssetType = isImage(urlExt)
            ? "IMAGE"
            : isVideo(urlExt)
              ? "VIDEO"
              : "DOCUMENT";
          if (c.assetType !== expectedAssetType)
            problems.push(`assetType ${c.assetType}`);
          if (problems.length > 0)
            failures.push(`${u}\n    ${problems.join(" · ")}`);
        }

        t.diagnostic(
          `${env}: ${byType.InlineImageGenOutput} inline (cuid2) · ${byType.ImageGenOutput} job (ig_ / nanoid)`
        );
        assert.equal(
          failures.length,
          0,
          `${failures.length} failures:\n${failures.slice(0, 8).join("\n")}`
        );
      });

      it(`census: legacy generated urls without a series ordinal (${legacy.length}) — not a contract`, t => {
        // `<ms>-<id>.<ext>` with no `-<ordinal>`: audio-gen / TTS outputs and
        // pre-series image outputs (cuid2, nanoid, resp_-prefixed response ids).
        // The generated parser assumes the ordinal exists, so on these it slices
        // the id's last char into sOrdinal. Counted here so the population is
        // visible; a lane that needs them parsed gets its own parser.
        const shapes = new Map<string, number>();
        for (const u of legacy) {
          const { basename } = segments(u);
          const ext = basename.slice(basename.lastIndexOf(".") + 1);
          const stem = basename.slice(14, basename.lastIndexOf("."));
          const shape = CUID2.test(stem)
            ? "cuid2"
            : NANOID.test(stem)
              ? "nanoid"
              : stem.startsWith("resp_")
                ? "resp_"
                : `other(${stem.length})`;
          const key = `${shape}.${ext}`;
          shapes.set(key, (shapes.get(key) ?? 0) + 1);
          // slicing never throws; the census only proves that
          assert.doesNotThrow(() => cdnUrlHandler(u, isProd));
        }
        for (const [shape, count] of [...shapes].sort((a, b) => b[1] - a[1])) {
          t.diagnostic(`${env}: ${count} × ${shape}`);
        }
      });
    });

    describe("cdnUrlHandler — user assets", () => {
      const active = user.filter(u => segments(u).second === "converted");
      const aliased = user.filter(u => segments(u).second !== "converted");

      it(`rebuilds every ACTIVE (compat-converted) url (${active.length})`, t => {
        const failures = Array.of<string>();
        const byOrigin = { UPLOAD: 0, PASTED: 0 };
        for (const u of active) {
          const { origin, basename } = segments(u);
          const m = ACTIVE_BASENAME.exec(basename);
          if (!m?.[1] || !m?.[2]) {
            failures.push(`${u}\n    basename did not match att_<id>.<ext>`);
            continue;
          }
          const [, attachmentId, urlExt] = m;
          const c = cdnUrlHandler(u, isProd);
          const problems = Array.of<string>();
          if (c.senderType !== "USER") {
            problems.push("routed to the generated parser");
          } else if (c.compatStatus !== "ACTIVE") {
            problems.push(`compatStatus ${c.compatStatus}`);
          } else {
            byOrigin[c.assetOrigin] += 1;
            if (c.assetOrigin.toLowerCase() !== origin)
              problems.push(`assetOrigin ${c.assetOrigin} ≠ ${origin}`);
            if (c.attachmentId !== attachmentId)
              problems.push(`attachmentId ${c.attachmentId}`);
            if (c.filename !== `att_${attachmentId}`)
              problems.push(`filename ${c.filename}`);
            const expectedExt = isImage(urlExt) ? urlExt : "pdf";
            if (c.ext !== expectedExt)
              problems.push(`ext ${c.ext} ≠ ${expectedExt}`);
            if (c.assetType !== (isImage(urlExt) ? "IMAGE" : "DOCUMENT"))
              problems.push(`assetType ${c.assetType}`);
            const rebuilt = `${host}/${c.assetOrigin.toLowerCase()}/converted/att_${c.attachmentId}.${urlExt}`;
            if (rebuilt !== u) problems.push(`rebuilt ${rebuilt}`);
          }
          if (problems.length > 0)
            failures.push(`${u}\n    ${problems.join(" · ")}`);
        }
        t.diagnostic(
          `${env}: ${byOrigin.UPLOAD} upload · ${byOrigin.PASTED} pasted (ACTIVE)`
        );
        assert.equal(
          failures.length,
          0,
          `${failures.length} failures:\n${failures.slice(0, 8).join("\n")}`
        );
      });

      it(`rebuilds every ALIASED (original) url (${aliased.length})`, t => {
        const failures = Array.of<string>();
        const byExt = new Map<string, number>();
        for (const u of aliased) {
          const { origin, second: userId, basename } = segments(u);
          const m = ALIASED_BASENAME.exec(basename);
          if (!m?.[1] || !m?.[2] || !m?.[3]) {
            failures.push(
              `${u}\n    basename did not match <ms>-<filename>.<ext>`
            );
            continue;
          }
          const [, ms, filename, urlExt] = m;
          byExt.set(urlExt, (byExt.get(urlExt) ?? 0) + 1);
          const c = cdnUrlHandler(u, isProd);
          const problems = Array.of<string>();
          if (c.senderType !== "USER") {
            problems.push("routed to the generated parser");
          } else if (c.compatStatus !== "ALIASED") {
            problems.push(`compatStatus ${c.compatStatus}`);
          } else {
            if (c.assetOrigin.toLowerCase() !== origin)
              problems.push(`assetOrigin ${c.assetOrigin} ≠ ${origin}`);
            if (c.userId !== userId)
              problems.push(`userId ${c.userId} ≠ ${userId}`);
            if (c.timestampMs !== Number.parseInt(ms, 10))
              problems.push(`timestampMs ${c.timestampMs}`);
            if (c.filename !== filename)
              problems.push(`filename ${c.filename} ≠ ${filename}`);
            // an ALIASED original keeps whatever image extension the user
            // uploaded (isUserImage); only the compat-converted lanes are
            // narrowed to png/webp/jpg/jpeg (isImage)
            const expectedExt = isUserImage(urlExt) ? urlExt : "pdf";
            if (c.ext !== expectedExt)
              problems.push(`ext ${c.ext} ≠ ${expectedExt}`);
            if (c.assetType !== (isUserImage(urlExt) ? "IMAGE" : "DOCUMENT"))
              problems.push(`assetType ${c.assetType}`);
            const rebuilt = `${host}/${c.assetOrigin.toLowerCase()}/${c.userId}/${c.timestampMs}-${c.filename}.${urlExt}`;
            if (rebuilt !== u) problems.push(`rebuilt ${rebuilt}`);
          }
          if (problems.length > 0)
            failures.push(`${u}\n    ${problems.join(" · ")}`);
        }
        t.diagnostic(
          `${env}: ALIASED extensions → ${[...byExt]
            .sort((a, b) => b[1] - a[1])
            .map(([e, n]) => `${e}:${n}`)
            .join(" ")}`
        );
        assert.equal(
          failures.length,
          0,
          `${failures.length} failures:\n${failures.slice(0, 8).join("\n")}`
        );
      });
    });
  });
}
