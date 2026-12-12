import type { ImageCompatService } from "@/image/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ProviderService } from "@/providers/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { TTSService } from "@/tts/index.ts";
import type { UserData } from "@/types/index.ts";
import type { WSServer } from "@/ws-server/index.ts";
import type { WebSocket } from "ws";
import { ResolverAssetCompleteService } from "@/resolver/asset-complete.ts";
import type { S3Storage } from "@slipstream/storage-s3";
import type { AssetDeleteStatusUnion, EventTypeMap } from "@slipstream/types";

export class ResolverAssetRemovedInFlightService extends ResolverAssetCompleteService {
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
   * a person removed an attachment whose upload they still saw as in flight.
   * That is the client's view: the row may have no block yet, or the upload
   * may have finished a moment ago. Object first, then the row, and only
   * while the row belongs to no message
   */
  protected async handleAssetRemovedInFlight(
    event: EventTypeMap["asset_removed_in_flight"],
    ws: WebSocket,
    userId: string,
    _userData?: UserData
  ) {
    const { batchId, draftId, ordinal } = event;
    let attachmentId = event.attachmentId;
    let stage: "LOOKUP" | "S3" | "DATABASE" = "LOOKUP";
    let s3Deletion: AssetDeleteStatusUnion | undefined = undefined;
    try {
      const row = event.attachmentId
        ? await this.wsServer.prisma.findRemovableAttachmentById(
            userId,
            event.attachmentId
          )
        : await this.wsServer.prisma.findRemovableAttachmentByDraftId(
            userId,
            draftId
          );

      if (!row) {
        const notFound = {
          type: "asset_removed_in_flight_ack",
          batchId,
          draftId,
          ordinal,
          attachmentId,
          databaseDeletion: "FAILED",
          databaseReason: "NOT_FOUND"
        } satisfies EventTypeMap["asset_removed_in_flight_ack"];
        ws.send(JSON.stringify(notFound));
        return;
      }
      attachmentId = row.id;

      if (row.messageId) {
        const alreadySent = {
          type: "asset_removed_in_flight_ack",
          batchId,
          draftId,
          ordinal,
          attachmentId,
          s3Deletion: "REFUSED",
          s3Reason: "ALREADY_SENT",
          databaseDeletion: "REFUSED",
          databaseReason: "ALREADY_SENT"
        } satisfies EventTypeMap["asset_removed_in_flight_ack"];
        ws.send(JSON.stringify(alreadySent));
        return;
      }

      stage = "S3";
      if (row.attBlocks.length > 0) {
        // the upload finished before this frame arrived: the same
        // object-then-row sequence as a post-completion removal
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
              "[Asset Removed In Flight] block has no version id or is not this attachment's; nothing deleted"
            );
            const unsafe = {
              type: "asset_removed_in_flight_ack",
              batchId,
              draftId,
              ordinal,
              attachmentId,
              s3Deletion: "FAILED",
              s3Reason: "INTERNAL_ERROR"
            } satisfies EventTypeMap["asset_removed_in_flight_ack"];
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
              "[Asset Removed In Flight] object delete failed; row left in place"
            );
            const s3Failed = {
              type: "asset_removed_in_flight_ack",
              batchId,
              draftId,
              ordinal,
              attachmentId,
              s3Deletion: "FAILED",
              s3Reason: deleted.reason
            } satisfies EventTypeMap["asset_removed_in_flight_ack"];
            ws.send(JSON.stringify(s3Failed));
            return;
          }
          s3Deletion = "SUCCESS";
        }
      } else {
        // no block yet. The key handed out at INIT lives only in the draft
        // cache; without an entry (a restart since INIT) there is nothing to
        // look up here, and no s3Deletion is reported
        const draft = row.draftId
          ? this.assetDraftCacheByDraftId.get(row.draftId)
          : undefined;

        if (draft && draft.attachmentId === row.id) {
          const stored = await this.s3Service.objectMetadata(
            draft.bucket,
            draft.key
          );

          if (stored.exists) {
            if (
              stored.metadata.draft !== row.draftId ||
              stored.metadata.u !== userId
            ) {
              this.logger.warn(
                { userId, attachmentId, key: draft.key },
                "[Asset Removed In Flight] stored object does not carry this draft; nothing deleted"
              );
              const foreign = {
                type: "asset_removed_in_flight_ack",
                batchId,
                draftId,
                ordinal,
                attachmentId,
                s3Deletion: "FAILED",
                s3Reason: "INTERNAL_ERROR"
              } satisfies EventTypeMap["asset_removed_in_flight_ack"];
              ws.send(JSON.stringify(foreign));
              return;
            }

            const deleted = await this.s3Service.deleteObjectVersion(
              draft.bucket,
              draft.key,
              stored.versionId
            );

            if (!deleted.ok) {
              this.logger.warn(
                {
                  userId,
                  attachmentId,
                  key: draft.key,
                  reason: deleted.reason,
                  err: deleted.error
                },
                "[Asset Removed In Flight] object delete failed; row left in place"
              );
              const s3Failed = {
                type: "asset_removed_in_flight_ack",
                batchId,
                draftId,
                ordinal,
                attachmentId,
                s3Deletion: "FAILED",
                s3Reason: deleted.reason
              } satisfies EventTypeMap["asset_removed_in_flight_ack"];
              ws.send(JSON.stringify(s3Failed));
              return;
            }
            s3Deletion = "SUCCESS";
          }
        }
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
            "[Asset Removed In Flight] row was sent after its object was deleted"
          );
          const sentMeanwhile = {
            type: "asset_removed_in_flight_ack",
            batchId,
            draftId,
            ordinal,
            attachmentId,
            s3Deletion,
            databaseDeletion: "REFUSED",
            databaseReason: "ALREADY_SENT"
          } satisfies EventTypeMap["asset_removed_in_flight_ack"];
          ws.send(JSON.stringify(sentMeanwhile));
          return;
        }
        if (current) {
          const notDeleted = {
            type: "asset_removed_in_flight_ack",
            batchId,
            draftId,
            ordinal,
            attachmentId,
            s3Deletion,
            databaseDeletion: "FAILED",
            databaseReason: "INTERNAL_ERROR"
          } satisfies EventTypeMap["asset_removed_in_flight_ack"];
          ws.send(JSON.stringify(notDeleted));
          return;
        }
      }

      if (row.draftId) this.assetDraftCacheByDraftId.delete(row.draftId);
      this.documentCompatSocketRegistry.delete(row.id);

      const removed = {
        type: "asset_removed_in_flight_ack",
        batchId,
        draftId,
        ordinal,
        attachmentId,
        s3Deletion,
        databaseDeletion: "SUCCESS"
      } satisfies EventTypeMap["asset_removed_in_flight_ack"];
      ws.send(JSON.stringify(removed));
    } catch (error) {
      this.logger.error(
        { userId, attachmentId, draftId, stage, err: error },
        "[Asset Removed In Flight] Error"
      );
      if (stage === "S3") {
        const s3Threw = {
          type: "asset_removed_in_flight_ack",
          batchId,
          draftId,
          ordinal,
          attachmentId,
          s3Deletion: "FAILED",
          s3Reason: "INTERNAL_ERROR"
        } satisfies EventTypeMap["asset_removed_in_flight_ack"];
        ws.send(JSON.stringify(s3Threw));
        return;
      }
      const databaseThrew = {
        type: "asset_removed_in_flight_ack",
        batchId,
        draftId,
        ordinal,
        attachmentId,
        s3Deletion,
        databaseDeletion: "FAILED",
        databaseReason: "INTERNAL_ERROR"
      } satisfies EventTypeMap["asset_removed_in_flight_ack"];
      ws.send(JSON.stringify(databaseThrew));
    }
  }
}
