/*
  Warnings:

  - You are about to drop the column `bucket` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `cacheControl` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `cdnUrl` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `checksumAlgo` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `checksumSha256` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `compatCdnUrl` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `compatExt` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `compatFilename` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `compatKey` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `compatMime` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `compatReadyAt` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `compatS3ObjectId` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `compatSize` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `compatVersionId` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `contentDisposition` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `contentEncoding` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `deletedAt` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `etag` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `expiresAt` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `ext` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `filename` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `key` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `mime` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `publicUrl` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `region` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `s3LastModified` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `s3ObjectId` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `size` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `sourceUrl` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `sseAlgorithm` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `sseKmsKeyId` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `storageClass` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `thumbnailKey` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `uploadDuration` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the column `versionId` on the `Attachment` table. All the data in the column will be lost.
  - You are about to drop the `AudioMetadata` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `DocumentMetadata` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `ImageMetadata` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `OriginalAudioMetadata` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `OriginalDocumentMetadata` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `OriginalImageMetadata` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `OriginalVideoMetadata` table. If the table is not empty, all the data it contains will be lost.
  - You are about to drop the `VideoMetadata` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[batchId,ordinal]` on the table `Attachment` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[seriesId,ordinal]` on the table `Attachment` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "AudioMetadata" DROP CONSTRAINT "AudioMetadata_attachmentId_fkey";

-- DropForeignKey
ALTER TABLE "DocumentMetadata" DROP CONSTRAINT "DocumentMetadata_attachmentId_fkey";

-- DropForeignKey
ALTER TABLE "ImageMetadata" DROP CONSTRAINT "ImageMetadata_attachmentId_fkey";

-- DropForeignKey
ALTER TABLE "OriginalAudioMetadata" DROP CONSTRAINT "OriginalAudioMetadata_attachmentId_fkey";

-- DropForeignKey
ALTER TABLE "OriginalDocumentMetadata" DROP CONSTRAINT "OriginalDocumentMetadata_attachmentId_fkey";

-- DropForeignKey
ALTER TABLE "OriginalImageMetadata" DROP CONSTRAINT "OriginalImageMetadata_attachmentId_fkey";

-- DropForeignKey
ALTER TABLE "OriginalVideoMetadata" DROP CONSTRAINT "OriginalVideoMetadata_attachmentId_fkey";

-- DropForeignKey
ALTER TABLE "VideoMetadata" DROP CONSTRAINT "VideoMetadata_attachmentId_fkey";

-- DropIndex
DROP INDEX "Attachment_cdnUrl_idx";

-- DropIndex
DROP INDEX "Attachment_checksumSha256_idx";

-- DropIndex
DROP INDEX "Attachment_compatCdnUrl_idx";

-- DropIndex
DROP INDEX "Attachment_s3ObjectId_key";

-- AlterTable
ALTER TABLE "Attachment" DROP COLUMN "bucket",
DROP COLUMN "cacheControl",
DROP COLUMN "cdnUrl",
DROP COLUMN "checksumAlgo",
DROP COLUMN "checksumSha256",
DROP COLUMN "compatCdnUrl",
DROP COLUMN "compatExt",
DROP COLUMN "compatFilename",
DROP COLUMN "compatKey",
DROP COLUMN "compatMime",
DROP COLUMN "compatReadyAt",
DROP COLUMN "compatS3ObjectId",
DROP COLUMN "compatSize",
DROP COLUMN "compatVersionId",
DROP COLUMN "contentDisposition",
DROP COLUMN "contentEncoding",
DROP COLUMN "deletedAt",
DROP COLUMN "etag",
DROP COLUMN "expiresAt",
DROP COLUMN "ext",
DROP COLUMN "filename",
DROP COLUMN "key",
DROP COLUMN "mime",
DROP COLUMN "publicUrl",
DROP COLUMN "region",
DROP COLUMN "s3LastModified",
DROP COLUMN "s3ObjectId",
DROP COLUMN "size",
DROP COLUMN "sourceUrl",
DROP COLUMN "sseAlgorithm",
DROP COLUMN "sseKmsKeyId",
DROP COLUMN "storageClass",
DROP COLUMN "thumbnailKey",
DROP COLUMN "uploadDuration",
DROP COLUMN "versionId";

-- DropTable
DROP TABLE "AudioMetadata";

-- DropTable
DROP TABLE "DocumentMetadata";

-- DropTable
DROP TABLE "ImageMetadata";

-- DropTable
DROP TABLE "OriginalAudioMetadata";

-- DropTable
DROP TABLE "OriginalDocumentMetadata";

-- DropTable
DROP TABLE "OriginalImageMetadata";

-- DropTable
DROP TABLE "OriginalVideoMetadata";

-- DropTable
DROP TABLE "VideoMetadata";

-- DropEnum
DROP TYPE "ImageFormat";

-- DropEnum
DROP TYPE "PaperSize";

-- CreateIndex
CREATE UNIQUE INDEX "Attachment_batchId_ordinal_key" ON "Attachment"("batchId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "Attachment_seriesId_ordinal_key" ON "Attachment"("seriesId", "ordinal");
