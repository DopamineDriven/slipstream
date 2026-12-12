import type {
  AssetUploadInstructionsMethod,
  MetadataUnion,
  S3ObjectId
} from "@/contract/workup.ts";
import type { UTR } from "@/utils.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";

export type AssetReady = {
  type: "asset_ready";
  userId: string;
  conversationId: string;
  attachmentId: string;
  ordinal: number;
  bucket: string;
  key: string;
  compatStatus: Extract<$Enums.CompatStatus, "PENDING" | "ALIASED">;
  draftId?: string;
  batchId?: string;
  publicUrl?: string;
  cdnUrl: string;
  versionId?: string;
  /**
   * eg, "s3://bucket/key#<versionId|nov>"
   */
  s3ObjectId: S3ObjectId;
  etag?: string;
  /**
   * bytes
   */
  size: number;
  mime: string;
  origin: $Enums.AssetOrigin;
  status: $Enums.AssetStatus;
  metadata?: MetadataUnion;
  downloadUrl?: string;
  downloadUrlExpiresAt?: number;
  thumbnailUrl?: string | undefined;
  thumbnailUrlExpiresAt?: number | undefined;
};

export type AssetUploadProgress = {
  type: "asset_upload_progress";
  userId: string;
  draftId?: string;
  batchId?: string;
  conversationId: string;
  attachmentId: string;
  /**
   * 0-100
   */
  progress: number;
  bytesUploaded: number;
  totalBytes: number;
};

/**
 * C->S
 */
export type AssetPasteEvent = {
  type: "asset_paste";
  conversationId: string;
  draftId: string;
  batchId: string;
  ordinal: number;
  /**
   *  Usually "paste.png" or similar
   */
  filename: string;
  mime: string;
  size: number;
  width?: number;
  height?: number;
  metadata?: MetadataUnion;
};
/**
 * C->S
 */
export type AssetAttachedToMessage = {
  type: "asset_attached";
  conversationId: string;
  filename: string;
  mime: string;
  size: number;
  ordinal: number;
  draftId: string;
  batchId: string;
  width?: number;
  height?: number;
  metadata?: MetadataUnion;
};

/**
 * C->S
 */
export type AssetRemovedInFlight = {
  type: "asset_removed_in_flight";
  batchId: string;
  draftId: string;
  ordinal: number;
  attachmentId?: string;
};
export type AssetDeleteStatusUnion = "SUCCESS" | "FAILED" | "REFUSED";
export type AssetDeleteS3FailureReason =
  "ALREADY_SENT" | "INTERNAL_ERROR" | "NETWORK_ERROR";
export type AssetDeleteDatabaseFailureReason =
  "NOT_FOUND" | "ALREADY_SENT" | "INTERNAL_ERROR";
/**
 * S->C
 */
export type AssetRemovedInFlightAck = {
  type: "asset_removed_in_flight_ack";
  batchId: string;
  draftId: string;
  ordinal: number;
  attachmentId?: string;
  s3Deletion?: AssetDeleteStatusUnion;
  s3Reason?: AssetDeleteS3FailureReason;
  databaseReason?: AssetDeleteDatabaseFailureReason;
  databaseDeletion?: AssetDeleteStatusUnion;
};
/**
 * C->S
 */
export type AssetRemovedPostCompletion = {
  type: "asset_removed_post_completion";
  batchId: string;
  draftId: string;
  ordinal: number;
  attachmentId: string;
};
/**
 * S->C
 */
export type AssetRemovedPostCompletionAck = {
  type: "asset_removed_post_completion_ack";
  batchId: string;
  draftId: string;
  ordinal: number;
  attachmentId: string;
  s3Deletion?: AssetDeleteStatusUnion;
  s3Reason?: AssetDeleteS3FailureReason;
  databaseReason?: AssetDeleteDatabaseFailureReason;
  databaseDeletion?: AssetDeleteStatusUnion;
};
/**
 * S->C
 */
export type AssetCompatReady = {
  type: "asset_compat_ready";
  attachmentId: string;
  ordinal: number;
  batchId: string;
  draftId: string;
  originalUrl: string;
  originalMime: string;
  compatUrl: string;
  compatMime: string;
  compatStatus: Extract<$Enums.CompatStatus, "ACTIVE" | "FAILED">;
};
/**
 * S->C
 */
export type AssetCompatError = {
  type: "asset_compat_error";
  attachmentId: string;
  ordinal: number;
  batchId: string;
  draftId: string;
  compatStatus: Extract<$Enums.CompatStatus, "FAILED">;
  error: string;
};

/**
 * S->C
 */
export type AssetUploadInstructionsError = {
  type: "asset_upload_instructions_error";
  batchId: string;
  draftId: string;
  ordinal: number;
  error: string;
};

export type AssetUploadPrepare = {
  type: "asset_upload_prepare";
  conversationId: string;
  filename: string;
  mime: string;
  size: number;
  origin: Exclude<
    $Enums.AssetOrigin,
    "REMOTE" | "GENERATED" | "IMPORTED" | "SCRAPED"
  >;
  draftId?: string;
  batchId?: string;
};

// S->C
export type AssetUploadInstructions = {
  type: "asset_upload_instructions";
  userId: string;
  conversationId: string;
  draftId: string;
  mimeType: string;
  batchId: string;
  attachmentId: string;
  method: AssetUploadInstructionsMethod;
  uploadUrl: string;
  /**
   *  { "Content-Type": mime }
   */
  requiredHeaders?: Record<string, string>;
  /**
   * seconds
   */
  expiresIn: number;
  bucket: string;
  key: string;
};

/**
 * C->S
 */
export type AssetUploadComplete = {
  type: "asset_upload_complete";
  conversationId: string;
  userId: string;
  bucket: string;
  key: string;
  attachmentId: string;
  versionId: string;
  draftId?: string;
  batchId?: string;
  publicUrl: string;
  width?: number;
  height?: number;
  metadata?: MetadataUnion;
  etag?: string;
  success: boolean;
  /**
   * milliseconds
   */
  duration: number;
  bytesUploaded?: number;
};

/**
 * C->S
 */
export type AssetUploadCompleteError = {
  type: "asset_upload_complete_error";
  conversationId: string;
  bucket: string;
  key: string;
  userId: string;
  attachmentId: string;
  draftId?: string;
  batchId?: string;
  versionId?: string;
  publicUrl?: string;
  etag?: string;
  /**
   * milliseconds
   */
  duration?: number;
  bytesUploaded?: number;
  width?: number;
  height?: number;
  metadata?: MetadataUnion;
  error: string;
  success: false;
  code?: number;
};

export type AssetEventUnion =
  | AssetAttachedToMessage
  | AssetCompatError
  | AssetCompatReady
  | AssetPasteEvent
  | AssetReady
  | AssetRemovedInFlight
  | AssetRemovedInFlightAck
  | AssetRemovedPostCompletion
  | AssetRemovedPostCompletionAck
  | AssetUploadComplete
  | AssetUploadCompleteError
  | AssetUploadInstructionsError
  | AssetUploadInstructions
  | AssetUploadPrepare
  | AssetUploadProgress;

export type AssetEventTypeUnion = AssetEventUnion["type"];
export type AssetEventRecord<T extends boolean = false> = UTR<
  AssetEventUnion,
  "type",
  T
>;
