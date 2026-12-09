import type {
  AIChatResponseImgGenFieldsFinal,
  AIChatResponseImgGenSubFields,
  AttachmentSingleton,
  ImageGenOutputSingleton
} from "@slipstream/types";

function imgGenToAttachment(t: AIChatResponseImgGenSubFields) {
  if (!t.cdnUrl) return;
  const id = `attachment-${t.itemId ?? t.seriesId}-${t.index}`;
  const attBlockId = `${id}-original`;
  const now = new Date();
  let imageGenOutput: ImageGenOutputSingleton<true> | null;
  if (t.imageGenOutput) {
    const { job: _job, ...out } = t.imageGenOutput;
    imageGenOutput = {
      ...out,
      attachmentId: id,
      createdAt: now,
      id: `image-gen-output-${t.itemId ?? t.seriesId}-${t.index}`,
      jobId: t.jobId,
      isPartial: true,
      jobIndex: 0,
      kind: t.kind,
      seriesId: out.seriesId,
      seriesIndex: out.seriesIndex,
      updatedAt: now
    };
  } else {
    imageGenOutput = null;
  }
  return {
    id,
    ordinal: t.index,
    conversationId: null,
    draftId: null,
    batchId: null,
    generationGroupId: t.generationGroupId,
    seriesId: t.seriesId,
    userId: t.userId,
    messageId: t.requestMessageId ?? "",
    origin: "GENERATED",
    status: t.status,
    uploadMethod: "GENERATED",
    assetType: "IMAGE",
    compatStatus: "ALIASED",
    allBlocksDeletedAt: null,
    createdAt: now,
    updatedAt: now,
    messageBlockId: null,
    parentAttachmentId: null,
    rootAttachmentId: null,
    audioGenOutput: null,
    videoGenOutput: null,
    imageGenOutput,
    attBlocks: [
      {
        id: attBlockId,
        attachmentId: id,
        kind: "ORIGINAL",
        bucket: t.bucket,
        key: t.key,
        versionId: t.versionId,
        s3ObjectId: t.s3ObjectId,
        region: t.region,
        cdnUrl: t.cdnUrl,
        filename: t.filename,
        width: t.image?.width ?? t.width,
        height: t.image?.height ?? t.height,
        ext: t.ext,
        mime: t.mime,
        size: t.size,
        etag: t.etag,
        checksumAlgo: t.checksumAlgo,
        checksum: t.checksumSha256,
        cacheControl: t.cacheControl,
        contentDisposition: t.contentDisposition,
        s3LastModified: t.s3LastModified,
        readyAt: now,
        sourceUrl: t.sourceUrl,
        uploadDuration: t.uploadDuration,
        deletedAt: null,
        createdAt: now,
        updatedAt: now,
        image: t.image
          ? {
              ...t.image,
              id: `${id}-image`,
              attBlockId,
              attachmentId: id,
              createdAt: now,
              updatedAt: now
            }
          : undefined
      }
    ]
  } satisfies AttachmentSingleton<true>;
}

export function normalizeImgGenFields(
  r: AIChatResponseImgGenFieldsFinal | null
) {
  if (!r) return undefined;
  const { partialImages, activeImage, images, ...rest } = r;
  return {
    activeImage: activeImage ? imgGenToAttachment(activeImage) : undefined,
    partialImages: partialImages?.map(t => imgGenToAttachment(t)),
    images: images?.map(t => imgGenToAttachment(t)),
    ...rest
  };
}
