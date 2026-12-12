import type http from "http";
import { timingSafeEqual } from "node:crypto";
import type { DocxPdf } from "@d0paminedriven/docx2pdf";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type { S3Storage } from "@slipstream/storage-s3";
import type { PrismaService } from "@/prisma/index.ts";

export type AccessTokenResProps = {
  access_token: string;
  token_type: string;
  expires_in: number;
};

export class PdfService {
  /**
   * key -> clientId
   */
  private bearerMap = new Map<
    string,
    { access_token: string; expiresAt: number }
  >();
  constructor(
    private clientId: string,
    private clientSecret: string,
    private webhookSecret: string,
    private s3: S3Storage,
    private prisma: PrismaService,
    private docxPdf: DocxPdf
  ) {}

  private async getAdobeAccessToken() {
    const cached = this.bearerMap.get(this.clientId);
    if (cached?.expiresAt && cached?.expiresAt - Date.now() >= 60000) {
      return cached.access_token;
    } else {
      const res = await fetch("https://ims-na1.adobelogin.com/ims/token/v3", {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        method: "POST",
        body: new URLSearchParams([
          ["grant_type", "client_credentials"],
          ["client_id", this.clientId],
          ["client_secret", this.clientSecret],
          ["scope", "openid,AdobeID,DCAPI"]
        ])
      });
      if (!res.ok) {
        throw new Error(`Adobe auth failed: ${res.status}`);
      }
      const payload = await res.json<AccessTokenResProps>();
      this.bearerMap.set(this.clientId, {
        access_token: payload.access_token,
        expiresAt: Date.now() + payload.expires_in * 1000
      });
      return payload.access_token;
    }
  }

  private handleTarget(assetType: $Enums.AssetType) {
    return assetType === "AUDIO"
      ? ("mp3" as const)
      : assetType === "DOCUMENT"
        ? ("pdf" as const)
        : assetType === "IMAGE"
          ? ("jpg" as const)
          : assetType === "VIDEO"
            ? ("mp4" as const)
            : ("pdf" as const);
  }

  private get webhookUrl() {
    return this.prisma.isProd
      ? "https://ws.aicoalesce.com/webhooks/adobe/pdf-created"
      : "http://localhost:4000/webhooks/adobe/pdf-created";
  }

  public async convertToPdf(attachment: {
    id: string;
    cdnUrl: string;
    bucket: string;
    origin: $Enums.AssetOrigin;
    assetType: $Enums.AssetType;
    key: string;
    mime: string | null;
    filename: string | null;
  }) {
    const target = this.handleTarget(attachment.assetType);

    const compatKey = this.s3.generateCompatKey({
      attachmentId: attachment.id,
      origin: attachment.origin,
      target
    });

    const inputUrl = await this.s3.generatePresignedDownloadCompat(
      attachment.bucket,
      attachment.key,
      3600
    );

    const outputUrl = await this.s3.generatePresignedUploadCompat(
      { attachmentId: attachment.id, origin: attachment.origin, target },
      3600
    );
    console.log("adobe-pdf-pipeline-init", {
      inputUrl: { url: inputUrl.url, expiresAt: inputUrl.expiresAt },
      outputUrl: {
        uploadUrl: outputUrl.uploadUrl,
        key: outputUrl.key,
        bucket: outputUrl.bucket,
        publicUrl: outputUrl.publicUrl,
        requiredHeaders: outputUrl.requiredHeaders,
        expiresAt: outputUrl.expiresAt,
        s3Uri: outputUrl.s3Uri
      }
    });
    // Call Adobe API
    const token = await this.getAdobeAccessToken();
    const response = await fetch(
      "https://pdf-services-ue1.adobe.io/operation/createpdf",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "x-api-key": this.clientId,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          input: {
            uri: inputUrl.url,
            storage: "S3"
          },
          output: {
            uri: outputUrl.uploadUrl,
            storage: "S3"
          },
          params: {
            documentLanguage: "en-US"
          },
          notifiers: [
            {
              type: "CALLBACK",
              data: {
                url: this.webhookUrl,
                headers: {
                  "x-adobe-pdf-hook": this.webhookSecret,
                  "x-attachment-id": attachment.id
                }
              }
            }
          ]
        })
      }
    );
    if (!response.ok) {
      console.log("error from create pdf", {
        status: response.status,
        statusText: response.statusText,
        responseUrl: response.url
      });
      const error = await response.text();
      console.log(`full error text: ` + error);
      throw new Error(`Adobe conversion failed: ${response.status} - ${error}`);
    }
    const compatCdnUrl = this.s3.getCfUrl(this.prisma.isProd, compatKey);

    console.log(compatCdnUrl);
    return { compatCdnUrl, compatKey };
  }

  /**
   * A Word document converted in this process, its PDF stored and recorded as
   * the compat block. `ok: false` is a document the converter did not finish:
   * nothing was stored, and the caller may hand it to Adobe instead. A throw is
   * a PDF that was made and could not be stored or recorded.
   */
  public async convertDocx(attachment: {
    id: string;
    cdnUrl: string;
    origin: $Enums.AssetOrigin;
    filename: string;
    userId: string;
    conversationId?: string;
  }) {
    const response = await fetch(attachment.cdnUrl, { method: "GET" });
    if (!response.ok) {
      return {
        ok: false,
        why: "FETCH",
        detail: `${response.status} ${response.statusText}`
      } as const;
    }
    const source = Buffer.from(await response.arrayBuffer());

    const outcome = await this.docxPdf.convertAsync(source).then(
      converted => ({ ok: true, converted }) as const,
      (error: unknown) =>
        ({ ok: false, message: this.prisma.safeErrMsg(error) }) as const
    );
    if (!outcome.ok) {
      return {
        ok: false,
        why: outcome.message.startsWith("refused:")
          ? "REFUSED"
          : outcome.message.startsWith("not a Word document:")
            ? "NOT_WORD"
            : "ENGINE",
        detail: outcome.message
      } as const;
    }
    const { pdf, pages, report } = outcome.converted;
    if (!report.complete) {
      return {
        ok: false,
        why: "INCOMPLETE",
        detail: report.reasons.join("; ")
      } as const;
    }

    const toS3 = await this.s3.uploadCompatGenerated(pdf, this.prisma.isProd, {
      attachmentId: attachment.id,
      target: "pdf",
      contentType: "application/pdf",
      filename: attachment.filename,
      origin: attachment.origin,
      userId: attachment.userId,
      conversationId: attachment.conversationId,
      messageId: undefined,
      size: pdf.byteLength
    });

    try {
      await this.prisma.updateAttachmentCompat({
        attachmentId: attachment.id,
        compatFilename: toS3.cdnUrl.slice(toS3.cdnUrl.lastIndexOf("/") + 1),
        compatKey: toS3.key,
        compatCdnUrl: toS3.cdnUrl,
        compatReadyAt: toS3.lastModified
          ? new Date(toS3.lastModified)
          : new Date(Date.now()),
        compatStatus: "ACTIVE",
        compatVersionId: toS3.versionId,
        image: null,
        compatSize: toS3.size ? BigInt(toS3.size) : null,
        compatS3ObjectId: toS3.s3ObjectId,
        compatExt: "pdf",
        compatMime: "application/pdf"
      });
    } catch (writeError) {
      // nothing recorded the PDF (the row may have been removed while it was
      // being made), so it does not stay in the bucket
      if (toS3.versionId && toS3.versionId !== "nov") {
        await this.s3.deleteObjectVersion(
          toS3.bucket,
          toS3.key,
          toS3.versionId
        );
      }
      throw writeError;
    }
    return { ok: true, pages, fonts: report.fonts } as const;
  }

  public async handleWebhook(
    req: http.IncomingMessage,
    res: http.ServerResponse<http.IncomingMessage> & {
      req: http.IncomingMessage;
    }
  ) {
    try {
      const sig = req.headers["x-adobe-pdf-hook"];
      const attachmentId = req.headers["x-attachment-id"];

      if (!attachmentId) {
        res
          .writeHead(401, { "Content-Type": "application/json" })
          .end(JSON.stringify({ ack: "unauthorized" }));
        return;
      }

      if (!sig) {
        res
          .writeHead(401, { "Content-Type": "application/json" })
          .end(JSON.stringify({ ack: "unauthorized" }));
        return;
      }
      if (!timingSafeEqual(Buffer.from(sig), Buffer.from(this.webhookSecret))) {
        res
          .writeHead(401, { "Content-Type": "application/json" })
          .end(JSON.stringify({ ack: "unauthorized" }));
        return;
      }
      const job = await this.prisma.findUniqueAttachment(attachmentId);
      if (!job) {
        // the attachment was removed while Adobe was converting it: the PDF
        // it just wrote has no row to belong to. Documents are uploads only
        try {
          const bucket = this.s3.selectBucket("UPLOAD");
          const compatKey = this.s3.generateCompatKey({
            attachmentId,
            origin: "UPLOAD",
            target: "pdf"
          });
          const stored = await this.s3.objectMetadata(bucket, compatKey);
          if (stored.exists) {
            await this.s3.deleteObjectVersion(
              bucket,
              compatKey,
              stored.versionId
            );
          }
        } catch {
          /* the cleanup must not change the webhook's answer */
        }
        res
          .writeHead(404, { "Content-Type": "application/json" })
          .end(JSON.stringify({ ack: "not_found" }));
        return;
      }

      await new Promise<void>((resolve, reject) => {
        req.on("data", () => {});
        req.on("end", () => resolve());
        req.on("error", reject);
      });

      res
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify({ ack: "done" }));

      // the caller finishes the conversion and tells the owner how it ended
      return {
        attachmentId,
        origin: job.origin,
        userId: job.userId
      } as const;
    } catch {
      res
        .writeHead(500, { "Content-Type": "application/json" })
        .end(JSON.stringify({ ack: "error" }));
    }
  }
  public async finalizeCompatAfterWebhook(
    attachmentId: string,
    origin: $Enums.AssetOrigin
  ) {
    const compatKey = this.s3.generateCompatKey({
      attachmentId,
      origin,
      target: "pdf"
    });

    const { s3ObjectId, cdnUrlCompat, versionId } =
      await this.s3.finalizeCompatObject({
        isProd: this.prisma.isProd,
        key: compatKey,
        origin
      });
    const s = await this.prisma.extractor.specs(cdnUrlCompat);

    // Idempotent DB update (single write)
    await this.prisma.updateAttachmentCompat({
      attachmentId,
      compatFilename: cdnUrlCompat
        .slice(cdnUrlCompat.lastIndexOf("/") + 1)
        .slice(1),
      compatKey: compatKey,
      compatCdnUrl: cdnUrlCompat,
      compatReadyAt: new Date(Date.now()),
      compatStatus: "ACTIVE",
      compatVersionId: versionId,
      image: null,
      compatSize: s.size ? BigInt(s.size) : null,
      compatS3ObjectId: s3ObjectId,
      compatExt: "pdf",
      compatMime: "application/pdf"
    });
  }
}
