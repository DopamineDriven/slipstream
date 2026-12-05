/*
  Warnings:

  - The values [VIDEO_GEN,AUDIO_GEN,IMAGE_GEN] on the enum `PosterPurpose` will be removed. If these variants are still used in the database, this will fail.
  - The values [COVER_ART] on the enum `PosterSource` will be removed. If these variants are still used in the database, this will fail.
  - Added the required column `driver` to the `Poster` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "AttachmentBlockKind" AS ENUM ('ORIGINAL', 'COMPAT');

-- CreateEnum
CREATE TYPE "DocumentPaperSize" AS ENUM ('A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'LETTER', 'LEGAL', 'TABLOID', 'EXECUTIVE', 'STATEMENT', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "PosterDriver" AS ENUM ('IMAGE_GEN', 'VIDEO_GEN', 'AUDIO_GEN', 'UPLOAD');

-- AlterEnum
BEGIN;
CREATE TYPE "PosterPurpose_new" AS ENUM ('VIDEO_THUMBNAIL', 'ALBUM_ART', 'PROFILE_COVER');
ALTER TABLE "Poster" ALTER COLUMN "purpose" TYPE "PosterPurpose_new" USING ("purpose"::text::"PosterPurpose_new");
ALTER TYPE "PosterPurpose" RENAME TO "PosterPurpose_old";
ALTER TYPE "PosterPurpose_new" RENAME TO "PosterPurpose";
DROP TYPE "public"."PosterPurpose_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "PosterSource_new" AS ENUM ('EMBEDDED', 'FRAME', 'PROVIDER', 'USER');
ALTER TABLE "public"."Poster" ALTER COLUMN "source" DROP DEFAULT;
ALTER TABLE "Poster" ALTER COLUMN "source" TYPE "PosterSource_new" USING ("source"::text::"PosterSource_new");
ALTER TYPE "PosterSource" RENAME TO "PosterSource_old";
ALTER TYPE "PosterSource_new" RENAME TO "PosterSource";
DROP TYPE "public"."PosterSource_old";
ALTER TABLE "Poster" ALTER COLUMN "source" SET DEFAULT 'FRAME';
COMMIT;

-- AlterTable
ALTER TABLE "Attachment" ADD COLUMN     "ordinal" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Poster" ADD COLUMN     "audioId" TEXT,
ADD COLUMN     "driver" "PosterDriver" NOT NULL,
ADD COLUMN     "videoId" TEXT,
ALTER COLUMN "source" SET DEFAULT 'FRAME';

-- CreateTable
CREATE TABLE "AttachmentBlock" (
    "id" TEXT NOT NULL,
    "attachmentId" TEXT NOT NULL,
    "kind" "AttachmentBlockKind" NOT NULL,
    "bucket" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "versionId" TEXT,
    "s3ObjectId" TEXT,
    "region" TEXT NOT NULL DEFAULT 'us-east-1',
    "cdnUrl" TEXT NOT NULL,
    "filename" TEXT,
    "ext" TEXT,
    "mime" TEXT,
    "size" BIGINT,
    "etag" TEXT,
    "checksumAlgo" "ChecksumAlgo" NOT NULL DEFAULT 'SHA256',
    "checksum" TEXT,
    "cacheControl" TEXT,
    "contentDisposition" TEXT,
    "s3LastModified" TIMESTAMP(3),
    "readyAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AttachmentBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Audio" (
    "id" TEXT NOT NULL,
    "attBlockId" TEXT NOT NULL,
    "posterId" TEXT,
    "attachmentId" TEXT,
    "format" TEXT NOT NULL,
    "duration" DOUBLE PRECISION NOT NULL,
    "bitrate" INTEGER,
    "sampleRate" INTEGER,
    "channels" INTEGER,
    "codec" TEXT,
    "cdnUrl" TEXT NOT NULL,
    "title" TEXT,
    "artist" TEXT,
    "album" TEXT,
    "year" SMALLINT,
    "genre" TEXT,
    "waveformPeaks" DOUBLE PRECISION[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Audio_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "attBlockId" TEXT NOT NULL,
    "attachmentId" TEXT,
    "format" TEXT NOT NULL,
    "cdnUrl" TEXT NOT NULL,
    "pageCount" INTEGER,
    "wordCount" INTEGER,
    "language" TEXT,
    "title" TEXT,
    "author" TEXT,
    "subject" TEXT,
    "keywords" TEXT[],
    "pdfVersion" TEXT,
    "isEncrypted" BOOLEAN NOT NULL DEFAULT false,
    "isSearchable" BOOLEAN NOT NULL DEFAULT true,
    "isLinearized" BOOLEAN,
    "encoding" TEXT,
    "lineCount" INTEGER,
    "textPreview" TEXT,
    "pageWidth" DOUBLE PRECISION,
    "pageHeight" DOUBLE PRECISION,
    "paperSize" "DocumentPaperSize" NOT NULL DEFAULT 'UNKNOWN',
    "pageSizeUniform" BOOLEAN,
    "imageCount" INTEGER NOT NULL DEFAULT 0,
    "annotCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Image" (
    "id" TEXT NOT NULL,
    "attBlockId" TEXT NOT NULL,
    "attachmentId" TEXT,
    "format" TEXT NOT NULL,
    "cdnUrl" TEXT NOT NULL,
    "width" DOUBLE PRECISION NOT NULL,
    "height" DOUBLE PRECISION NOT NULL,
    "aspectRatio" DOUBLE PRECISION DEFAULT 1.0,
    "frames" INTEGER NOT NULL DEFAULT 1,
    "hasAlpha" BOOLEAN,
    "isAnimated" BOOLEAN NOT NULL DEFAULT false,
    "orientation" SMALLINT,
    "colorSpace" "ColorSpace",
    "colorModel" "ColorModel",
    "exifDateTimeOriginal" TIMESTAMP(3),
    "cameraMake" TEXT,
    "cameraModel" TEXT,
    "lensModel" TEXT,
    "gpsLat" DOUBLE PRECISION,
    "gpsLon" DOUBLE PRECISION,
    "dominantColorHex" VARCHAR(7),
    "iccProfile" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Image_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Video" (
    "id" TEXT NOT NULL,
    "attBlockId" TEXT NOT NULL,
    "attachmentId" TEXT,
    "format" TEXT NOT NULL,
    "cdnUrl" TEXT NOT NULL,
    "width" DOUBLE PRECISION NOT NULL,
    "height" DOUBLE PRECISION NOT NULL,
    "aspectRatio" DOUBLE PRECISION DEFAULT 1.0,
    "duration" DOUBLE PRECISION NOT NULL,
    "frameRate" DOUBLE PRECISION,
    "bitrate" INTEGER,
    "codec" TEXT,
    "hasAudio" BOOLEAN NOT NULL DEFAULT false,
    "resolution" TEXT,
    "orientation" SMALLINT,
    "rotation" INTEGER,
    "waveformPeaks" DOUBLE PRECISION[],
    "thumbnailCount" INTEGER DEFAULT 0,
    "keyframeTimes" DOUBLE PRECISION[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "posterId" TEXT,

    CONSTRAINT "Video_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AttachmentBlock_s3ObjectId_key" ON "AttachmentBlock"("s3ObjectId");

-- CreateIndex
CREATE INDEX "AttachmentBlock_cdnUrl_idx" ON "AttachmentBlock"("cdnUrl");

-- CreateIndex
CREATE INDEX "AttachmentBlock_checksum_idx" ON "AttachmentBlock"("checksum");

-- CreateIndex
CREATE UNIQUE INDEX "AttachmentBlock_attachmentId_kind_key" ON "AttachmentBlock"("attachmentId", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "Audio_attBlockId_key" ON "Audio"("attBlockId");

-- CreateIndex
CREATE UNIQUE INDEX "Audio_posterId_key" ON "Audio"("posterId");

-- CreateIndex
CREATE INDEX "Audio_duration_idx" ON "Audio"("duration");

-- CreateIndex
CREATE INDEX "Audio_artist_album_idx" ON "Audio"("artist", "album");

-- CreateIndex
CREATE INDEX "Audio_format_idx" ON "Audio"("format");

-- CreateIndex
CREATE UNIQUE INDEX "Document_attBlockId_key" ON "Document"("attBlockId");

-- CreateIndex
CREATE INDEX "Document_pageCount_idx" ON "Document"("pageCount");

-- CreateIndex
CREATE INDEX "Document_language_idx" ON "Document"("language");

-- CreateIndex
CREATE INDEX "Document_format_idx" ON "Document"("format");

-- CreateIndex
CREATE UNIQUE INDEX "Image_attBlockId_key" ON "Image"("attBlockId");

-- CreateIndex
CREATE INDEX "Image_format_idx" ON "Image"("format");

-- CreateIndex
CREATE INDEX "Image_width_height_idx" ON "Image"("width", "height");

-- CreateIndex
CREATE INDEX "Image_isAnimated_idx" ON "Image"("isAnimated");

-- CreateIndex
CREATE UNIQUE INDEX "Video_attBlockId_key" ON "Video"("attBlockId");

-- CreateIndex
CREATE UNIQUE INDEX "Video_posterId_key" ON "Video"("posterId");

-- CreateIndex
CREATE INDEX "Video_duration_idx" ON "Video"("duration");

-- CreateIndex
CREATE INDEX "Video_resolution_idx" ON "Video"("resolution");

-- CreateIndex
CREATE INDEX "Video_format_idx" ON "Video"("format");

-- AddForeignKey
ALTER TABLE "AttachmentBlock" ADD CONSTRAINT "AttachmentBlock_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Audio" ADD CONSTRAINT "Audio_attBlockId_fkey" FOREIGN KEY ("attBlockId") REFERENCES "AttachmentBlock"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Audio" ADD CONSTRAINT "Audio_posterId_fkey" FOREIGN KEY ("posterId") REFERENCES "Poster"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_attBlockId_fkey" FOREIGN KEY ("attBlockId") REFERENCES "AttachmentBlock"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Image" ADD CONSTRAINT "Image_attBlockId_fkey" FOREIGN KEY ("attBlockId") REFERENCES "AttachmentBlock"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Video" ADD CONSTRAINT "Video_attBlockId_fkey" FOREIGN KEY ("attBlockId") REFERENCES "AttachmentBlock"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Video" ADD CONSTRAINT "Video_posterId_fkey" FOREIGN KEY ("posterId") REFERENCES "Poster"("id") ON DELETE SET NULL ON UPDATE CASCADE;
