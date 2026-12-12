import * as dotenv from "dotenv";
import { Credentials } from "@slipstream/credentials";
import { S3Storage } from "@slipstream/storage-s3";

dotenv.config({ quiet: true });

const DEV_ASSETS_BUCKET = "ws-server-assets-dev";
const PROBE_USER_ID = "s3deleteversionprobe0000";

/**
 * Exercises `deleteObjectVersion` and `objectMetadata` against the dev assets
 * bucket. It uploads one small object through the same presigned PUT an
 * upload uses, and deletes only that object.
 */
class S3DeleteVersionProbe {
  private line(n: number, pass: boolean, detail: string) {
    console.log(`${n}\t${pass ? "PASS" : "FAIL"}\t${detail}`);
  }

  public async exe() {
    const cfg = await new Credentials().getAll();
    const wsAssets = process.env.ASSETS_BUCKET ?? cfg.ASSETS_BUCKET;
    const pyGenAssets = process.env.GEN_BUCKET ?? cfg.GEN_BUCKET;
    if (wsAssets !== DEV_ASSETS_BUCKET) {
      throw new Error(
        `refusing to run: the assets bucket resolves to "${wsAssets}", not "${DEV_ASSETS_BUCKET}"`
      );
    }

    const s3 = S3Storage.getInstance({
      credentials: {
        accessKeyId: cfg.AWS_ACCESS_KEY_S3,
        secretAccessKey: cfg.AWS_SECRET_ACCESS_KEY_S3
      },
      isProd: false,
      accessKeyId: cfg.AWS_ACCESS_KEY_S3,
      secretAccessKey: cfg.AWS_SECRET_ACCESS_KEY_S3,
      buckets: { pyGenAssets, wsAssets },
      region: cfg.AWS_REGION
    });

    const batchId = `batch_probe${Date.now().toString(36)}`;
    const draftId = `${PROBE_USER_ID}~new-chat~${batchId}~0`;
    const presigned = await s3.generatePresignedUpload({
      userId: PROBE_USER_ID,
      conversationId: "new-chat",
      batchId,
      draftId,
      filename: "s3-delete-version-probe.txt",
      contentType: "text/plain",
      origin: "UPLOAD"
    });

    const put = await fetch(presigned.uploadUrl, {
      method: "PUT",
      headers: presigned.requiredHeaders,
      body: "delete-me-probe!"
    });
    if (!put.ok) {
      throw new Error(`probe upload failed: ${put.status} ${put.statusText}`);
    }
    console.log(`uploaded\t${presigned.bucket}/${presigned.key}`);

    const before = await s3.objectMetadata(presigned.bucket, presigned.key);
    this.line(
      1,
      before.exists && before.metadata.draft === draftId,
      before.exists
        ? `exists, version ${before.versionId}, draft metadata ${before.metadata.draft === draftId ? "matches" : `is "${before.metadata.draft}"`}`
        : "object not found after upload"
    );
    if (!before.exists) return;

    const first = await s3.deleteObjectVersion(
      presigned.bucket,
      presigned.key,
      before.versionId
    );
    this.line(
      2,
      first.ok,
      first.ok ? "version deleted" : `${first.reason}: ${first.error}`
    );

    const after = await s3.objectMetadata(presigned.bucket, presigned.key);
    this.line(
      3,
      !after.exists,
      after.exists
        ? `still exists as version ${after.versionId}`
        : "object is gone"
    );

    const second = await s3.deleteObjectVersion(
      presigned.bucket,
      presigned.key,
      before.versionId
    );
    this.line(
      4,
      second.ok,
      second.ok
        ? "deleting the same version again is ok"
        : `${second.reason}: ${second.error}`
    );

    const missingBucket = await s3.deleteObjectVersion(
      `${DEV_ASSETS_BUCKET}-probe-no-such-bucket`,
      presigned.key,
      before.versionId
    );
    this.line(
      5,
      !missingBucket.ok && missingBucket.reason === "INTERNAL_ERROR",
      missingBucket.ok
        ? "a missing bucket was reported as deleted"
        : `${missingBucket.reason}: ${missingBucket.error}`
    );
  }
}

/**
 * pnpm tsx src/test/s3-delete-version.ts --env dev --target exe
 */
if (
  process.argv[2] === "--env" &&
  process.argv[3] === "dev" &&
  process.argv[4] === "--target" &&
  process.argv[5] === "exe"
) {
  void new S3DeleteVersionProbe().exe();
}
