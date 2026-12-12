import type { ImageCompatService } from "@/image/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ProviderService } from "@/providers/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { TTSService } from "@/tts/index.ts";
import type { UserData } from "@/types/index.ts";
import type { WSServer } from "@/ws-server/index.ts";
import type { WebSocket } from "ws";
import { ResolverAssetRemovedInFlightService } from "@/resolver/asset-removed-in-flight.ts";
import type { S3Storage } from "@slipstream/storage-s3";
import type { AssetDeleteStatusUnion, EventTypeMap } from "@slipstream/types";

export class ResolverAssetRemovedPostCompletionService extends ResolverAssetRemovedInFlightService {
  constructor(
    wsServer: WSServer,
    providers: ProviderService,
    s3Service: S3Storage,
    region: string,
    imgCompatService: ImageCompatService,
    userVectorStore: UserStoreVectorService,
    xaiManagementApikey: string,
    logger: LoggerService,
    ttsService: TTSService
  ) {
    super(
      wsServer,
      providers,
      s3Service,
      region,
      imgCompatService,
      userVectorStore,
      xaiManagementApikey,
      logger,
      ttsService
    );
  }

  /**
   * a person removed an uploaded asset from the composer: object(s) first,
   * then the row, and only while the row belongs to no message
   */
  protected async handleAssetRemovedPostCompletion(
    event: EventTypeMap["asset_removed_post_completion"],
    ws: WebSocket,
    userId: string,
    _userData?: UserData
  ) {
    const { attachmentId, batchId, draftId, ordinal } = event;
    let stage: "LOOKUP" | "S3" | "DATABASE" = "LOOKUP";
    let s3Deletion: AssetDeleteStatusUnion | undefined = undefined;
    try {
      const row = await this.wsServer.prisma.findRemovableAttachmentById(
        userId,
        attachmentId
      );

      if (!row) {
        const notFound = {
          type: "asset_removed_post_completion_ack",
          batchId,
          draftId,
          ordinal,
          attachmentId,
          databaseDeletion: "FAILED",
          databaseReason: "NOT_FOUND"
        } satisfies EventTypeMap["asset_removed_post_completion_ack"];
        ws.send(JSON.stringify(notFound));
        return;
      }

      if (row.messageId) {
        const alreadySent = {
          type: "asset_removed_post_completion_ack",
          batchId,
          draftId,
          ordinal,
          attachmentId,
          s3Deletion: "REFUSED",
          s3Reason: "ALREADY_SENT",
          databaseDeletion: "REFUSED",
          databaseReason: "ALREADY_SENT"
        } satisfies EventTypeMap["asset_removed_post_completion_ack"];
        ws.send(JSON.stringify(alreadySent));
        return;
      }

      stage = "S3";
      const original = row.attBlocks.find(block => block.kind === "ORIGINAL");
      const compat = row.attBlocks.find(block => block.kind === "COMPAT");
      const blocks = Array.of<(typeof row.attBlocks)[number]>();
      if (original) blocks.push(original);
      if (compat) blocks.push(compat);

      for (const block of blocks) {
        const owned =
          block.kind === "ORIGINAL"
            ? this.wsServer.prisma.urlParseNonCompat(block.cdnUrl).userId ===
              userId
            : this.wsServer.prisma.urlParseCompat(block.cdnUrl)
                .attachmentId === row.id;

        if (!block.versionId || !owned) {
          this.logger.warn(
            { userId, attachmentId, blockId: block.id, kind: block.kind },
            "[Asset Removed Post Completion] block has no version id or is not this attachment's; nothing deleted"
          );
          const unsafe = {
            type: "asset_removed_post_completion_ack",
            batchId,
            draftId,
            ordinal,
            attachmentId,
            s3Deletion: "FAILED",
            s3Reason: "INTERNAL_ERROR"
          } satisfies EventTypeMap["asset_removed_post_completion_ack"];
          ws.send(JSON.stringify(unsafe));
          return;
        }

        const deleted = await this.s3Service.deleteObjectVersion(
          block.bucket,
          block.key,
          block.versionId
        );

        if (!deleted.ok) {
          this.logger.warn(
            {
              userId,
              attachmentId,
              blockId: block.id,
              kind: block.kind,
              reason: deleted.reason,
              err: deleted.error
            },
            "[Asset Removed Post Completion] object delete failed; row left in place"
          );
          const s3Failed = {
            type: "asset_removed_post_completion_ack",
            batchId,
            draftId,
            ordinal,
            attachmentId,
            s3Deletion: "FAILED",
            s3Reason: deleted.reason
          } satisfies EventTypeMap["asset_removed_post_completion_ack"];
          ws.send(JSON.stringify(s3Failed));
          return;
        }
        s3Deletion = "SUCCESS";
      }

      stage = "DATABASE";
      const count = await this.wsServer.prisma.deleteUnsentAttachment(
        userId,
        row.id
      );

      if (count === 0) {
        // the guarded delete matched nothing: either the row was sent in the
        // meantime, or something else already removed it
        const current = await this.wsServer.prisma.findRemovableAttachmentById(
          userId,
          row.id
        );
        if (current?.messageId) {
          this.logger.error(
            { userId, attachmentId, messageId: current.messageId },
            "[Asset Removed Post Completion] row was sent after its object was deleted"
          );
          const sentMeanwhile = {
            type: "asset_removed_post_completion_ack",
            batchId,
            draftId,
            ordinal,
            attachmentId,
            s3Deletion,
            databaseDeletion: "REFUSED",
            databaseReason: "ALREADY_SENT"
          } satisfies EventTypeMap["asset_removed_post_completion_ack"];
          ws.send(JSON.stringify(sentMeanwhile));
          return;
        }
        if (current) {
          const notDeleted = {
            type: "asset_removed_post_completion_ack",
            batchId,
            draftId,
            ordinal,
            attachmentId,
            s3Deletion,
            databaseDeletion: "FAILED",
            databaseReason: "INTERNAL_ERROR"
          } satisfies EventTypeMap["asset_removed_post_completion_ack"];
          ws.send(JSON.stringify(notDeleted));
          return;
        }
      }

      if (row.draftId) this.assetDraftCacheByDraftId.delete(row.draftId);
      this.documentCompatSocketRegistry.delete(row.id);

      const removed = {
        type: "asset_removed_post_completion_ack",
        batchId,
        draftId,
        ordinal,
        attachmentId,
        s3Deletion,
        databaseDeletion: "SUCCESS"
      } satisfies EventTypeMap["asset_removed_post_completion_ack"];
      ws.send(JSON.stringify(removed));
    } catch (error) {
      this.logger.error(
        { userId, attachmentId, stage, err: error },
        "[Asset Removed Post Completion] Error"
      );
      if (stage === "S3") {
        const s3Threw = {
          type: "asset_removed_post_completion_ack",
          batchId,
          draftId,
          ordinal,
          attachmentId,
          s3Deletion: "FAILED",
          s3Reason: "INTERNAL_ERROR"
        } satisfies EventTypeMap["asset_removed_post_completion_ack"];
        ws.send(JSON.stringify(s3Threw));
        return;
      }
      const databaseThrew = {
        type: "asset_removed_post_completion_ack",
        batchId,
        draftId,
        ordinal,
        attachmentId,
        s3Deletion,
        databaseDeletion: "FAILED",
        databaseReason: "INTERNAL_ERROR"
      } satisfies EventTypeMap["asset_removed_post_completion_ack"];
      ws.send(JSON.stringify(databaseThrew));
    }
  }
}
