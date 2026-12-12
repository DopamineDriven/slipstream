import type {
  AudioSingleton,
  DocumentSingleton,
  ImageSingleton,
  VideoSingleton
} from "@/types.ts";
import type { Rm, RTC, UTR } from "@/utils.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";

export type UploadMethod = $Enums.UploadMethod;

export type AssetOrigin = $Enums.AssetOrigin;

export type AssetUploadInstructionsMethod = "PUT" | "POST";
export type AssetReadyPayload = {
  publicUrl: string | null;
  bucket: string;
  cacheControl: string | null;
  contentDisposition: string | null;
  etag: string | null;
  s3ObjectId: string | null;
  key: string;
  cdnUrl: string | null;
  versionId: string | null;
  size: bigint | null;
  storageClass: string | null;
  id: string;
  conversationId: string | null;
  draftId: string | null;
  batchId: string | null;
  userId: string;
  messageId: string | null;
  origin: $Enums.AssetOrigin;
  status: $Enums.AssetStatus;
  uploadMethod: $Enums.UploadMethod;
  assetType: $Enums.AssetType;
  uploadDuration: number | null;
  sourceUrl: string | null;
  thumbnailKey: string | null;
  region: string;
  contentEncoding: string | null;
  expiresAt: Date | null;
  filename: string | null;
  ext: string | null;
  mime: string | null;
  checksumAlgo: $Enums.ChecksumAlgo;
  checksumSha256: string | null;
  sseAlgorithm: string | null;
  sseKmsKeyId: string | null;
  s3LastModified: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * Asset status lifecycle
 *
 * ```ts
 * "REQUESTED" // Presigned URL requested (legacy)
 * "PLANNED" // Generation job created
 * "UPLOADING" // Currently uploading
 * "STORED" // In S3, not verified
 * "SCANNING" // Security/virus scan
 * "READY" // Available for use, verified
 * "FAILED" // Upload/generation failed
 * "QUARANTINED" // Failed security scan
 * "ATTACHED" // Attached to a message
 * "DELETE" // Soft deleted
 * ```
 */
export type AssetStatus = $Enums.AssetStatus;

export type AssetUploadAbortReason =
  "SERVER" | "USER" | "NETWORK" | "TIMEOUT" | "UNKNOWN";

export type UserRxnAction = "like" | "dislike";

export type ImgColorSpace = $Enums.ColorSpace;

export type ImgColorModel = $Enums.ColorModel;

export interface ImageSpecs extends ImageSingleton<true> {
  type: "IMAGE";
}

export interface DocSpecs extends DocumentSingleton<true> {
  type: "DOCUMENT";
}

export interface VideoSpecs extends VideoSingleton<true> {
  type: "VIDEO";
}

export interface AudioSpecs extends AudioSingleton<true> {
  type: "AUDIO";
}

export type UnknownSpecs = {
  type: "UNKNOWN";
  [record: string | number | symbol]: unknown;
};
export type RTCFieldsSToC =
  "createdAt" | "updatedAt" | "attachmentId" | "attBlockId" | "id";

export type RmFieldsCToS = RTCFieldsSToC | "cdnUrl" | "attBlock";

export type MetadataUnionSToC =
  | RTC<ImageSpecs, RTCFieldsSToC>
  | RTC<DocSpecs, RTCFieldsSToC>
  | RTC<VideoSpecs, RTCFieldsSToC>
  | RTC<AudioSpecs, RTCFieldsSToC>;

export type MetadataUnionCToS =
  | Rm<ImageSpecs, RmFieldsCToS>
  | Rm<DocSpecs, RmFieldsCToS>
  | Rm<VideoSpecs, RmFieldsCToS | "poster" | "posterId">
  | Rm<AudioSpecs, RmFieldsCToS | "poster" | "posterId">;

export type MetadataUnion<D extends "C->S" | "S->C" = "S->C"> = D extends "C->S"
  ? MetadataUnionCToS
  : MetadataUnionSToC;

export type MetadataTypeUnion = MetadataUnion["type"];

export type MetadataMapper<T extends boolean = false> = UTR<
  MetadataUnion,
  "type",
  T
>;

export type MetadataUnioned<T extends boolean = false> =
  MetadataMapper<T>[keyof MetadataMapper<T>];

export type MetadataTypeMap = {
  image_specs: ImageSpecs;
  doc_specs: DocSpecs;
};

export type MetadataMap<
  T extends boolean = false,
  S extends keyof MetadataMapper<T> = keyof MetadataMapper<T>
> = {
  [P in S]: MetadataMapper<T>[P];
}[S];

export type UserMetadata = {
  providerContext?: ClientContextWorkupProps;
  ip?: string;
  ua?: string;
  email?: string;
  city?: string;
  country?: string;
  region?: string;
  latlng?: string;
  postalCode?: string;
  tz?: string;
  locale?: string;
  browserName?: string;
  browserVersion?: string;
  viewport?: string;
  via?: "web" | "cli";
  "client-tz"?: string;
};

export type AIChatEventTypeUnion =
  "chunk" | "error" | "inline_data" | "response";

export type S3ObjectId = `s3://${string}/${string}#${string}`;

export type AssetDraftId = `${string}~${string}~${string}~${number}`;

export type WithExpiry<K extends string> = {
  [P in K | `${K}ExpiresAt`]: P extends K ? string : number; // epoch ms
};

/**
 * BYOK handling
 */
export type RecordCountsProps = {
  isSet: Record<Lowercase<$Enums.Provider>, number>;
  isDefault: Record<Lowercase<$Enums.Provider>, number>;
};

export type ClientContextWorkupProps = {
  isSet: Record<Lowercase<$Enums.Provider>, boolean>;
  isDefault: Record<Lowercase<$Enums.Provider>, boolean>;
};
