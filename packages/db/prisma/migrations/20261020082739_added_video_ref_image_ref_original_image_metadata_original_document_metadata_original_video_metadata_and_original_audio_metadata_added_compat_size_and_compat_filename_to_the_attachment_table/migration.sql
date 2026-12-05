/*
  Warnings:

  - You are about to drop the column `imageRefs` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `videoRefs` on the `VideoGenJob` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Attachment" ADD COLUMN     "compatFilename" TEXT,
ADD COLUMN     "compatSize" BIGINT;

-- AlterTable
ALTER TABLE "VideoGenJob" DROP COLUMN "imageRefs",
DROP COLUMN "videoRefs";

-- CreateTable
CREATE TABLE "OriginalImageMetadata" (
    "attachmentId" TEXT NOT NULL,
    "format" "ImageFormat" NOT NULL DEFAULT 'unknown',
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "aspectRatio" DOUBLE PRECISION DEFAULT 1.0,
    "frames" INTEGER NOT NULL DEFAULT 1,
    "hasAlpha" BOOLEAN,
    "animated" BOOLEAN NOT NULL DEFAULT false,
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

    CONSTRAINT "OriginalImageMetadata_pkey" PRIMARY KEY ("attachmentId")
);

-- CreateTable
CREATE TABLE "OriginalVideoMetadata" (
    "attachmentId" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "aspectRatio" DOUBLE PRECISION DEFAULT 1.0,
    "duration" INTEGER NOT NULL,
    "frameRate" DOUBLE PRECISION,
    "bitrate" INTEGER,
    "codec" TEXT,
    "hasAudio" BOOLEAN NOT NULL DEFAULT false,
    "resolution" TEXT,
    "orientation" SMALLINT,
    "rotation" INTEGER,
    "waveformPeaks" INTEGER[],
    "thumbnailCount" INTEGER DEFAULT 0,
    "keyframeTimes" INTEGER[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OriginalVideoMetadata_pkey" PRIMARY KEY ("attachmentId")
);

-- CreateTable
CREATE TABLE "OriginalAudioMetadata" (
    "attachmentId" TEXT NOT NULL,
    "format" TEXT NOT NULL,
    "duration" INTEGER NOT NULL,
    "bitrate" INTEGER,
    "sampleRate" INTEGER,
    "channels" INTEGER,
    "codec" TEXT,
    "title" TEXT,
    "artist" TEXT,
    "album" TEXT,
    "year" SMALLINT,
    "genre" TEXT,
    "waveformPeaks" INTEGER[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OriginalAudioMetadata_pkey" PRIMARY KEY ("attachmentId")
);

-- CreateTable
CREATE TABLE "OriginalDocumentMetadata" (
    "attachmentId" TEXT NOT NULL,
    "format" TEXT NOT NULL,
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
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OriginalDocumentMetadata_pkey" PRIMARY KEY ("attachmentId")
);

-- CreateTable
CREATE TABLE "ImageRef" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "videoGenJobId" TEXT,
    "imageGenJobId" TEXT,
    "audioGenJobId" TEXT,
    "ordinal" INTEGER NOT NULL,
    "cdnUrl" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "attachmentId" TEXT,
    "sourceBatchId" TEXT,
    "name" TEXT,
    "aspectRatio" DOUBLE PRECISION,
    "resolution" TEXT,
    "mime" TEXT,
    "generatingModel" TEXT,
    "generatingProvider" "Provider",
    "facilitatingProvider" "Provider",
    "facilitatingModel" TEXT,

    CONSTRAINT "ImageRef_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoRef" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "videoGenJobId" TEXT,
    "imageGenJobId" TEXT,
    "ordinal" INTEGER NOT NULL,
    "start_offset" DOUBLE PRECISION,
    "end_offset" DOUBLE PRECISION,
    "cdnUrl" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "attachmentId" TEXT,
    "sourceBatchId" TEXT,
    "name" TEXT,
    "aspectRatio" DOUBLE PRECISION,
    "resolution" TEXT,
    "mime" TEXT,
    "uri" TEXT,
    "playbackDuration" DOUBLE PRECISION,
    "fps" DOUBLE PRECISION,
    "generatingModel" TEXT,
    "generatingProvider" "Provider",
    "facilitatingProvider" "Provider",
    "facilitatingModel" TEXT,

    CONSTRAINT "VideoRef_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OriginalImageMetadata_format_idx" ON "OriginalImageMetadata"("format");

-- CreateIndex
CREATE INDEX "OriginalImageMetadata_width_height_idx" ON "OriginalImageMetadata"("width", "height");

-- CreateIndex
CREATE INDEX "OriginalImageMetadata_animated_idx" ON "OriginalImageMetadata"("animated");

-- CreateIndex
CREATE INDEX "OriginalVideoMetadata_duration_idx" ON "OriginalVideoMetadata"("duration");

-- CreateIndex
CREATE INDEX "OriginalVideoMetadata_resolution_idx" ON "OriginalVideoMetadata"("resolution");

-- CreateIndex
CREATE INDEX "OriginalVideoMetadata_format_idx" ON "OriginalVideoMetadata"("format");

-- CreateIndex
CREATE INDEX "OriginalAudioMetadata_duration_idx" ON "OriginalAudioMetadata"("duration");

-- CreateIndex
CREATE INDEX "OriginalAudioMetadata_artist_album_idx" ON "OriginalAudioMetadata"("artist", "album");

-- CreateIndex
CREATE INDEX "OriginalAudioMetadata_format_idx" ON "OriginalAudioMetadata"("format");

-- CreateIndex
CREATE INDEX "OriginalDocumentMetadata_pageCount_idx" ON "OriginalDocumentMetadata"("pageCount");

-- CreateIndex
CREATE INDEX "OriginalDocumentMetadata_language_idx" ON "OriginalDocumentMetadata"("language");

-- CreateIndex
CREATE INDEX "OriginalDocumentMetadata_format_idx" ON "OriginalDocumentMetadata"("format");

-- CreateIndex
CREATE INDEX "ImageRef_attachmentId_idx" ON "ImageRef"("attachmentId");

-- CreateIndex
CREATE UNIQUE INDEX "ImageRef_ordinal_audioGenJobId_key" ON "ImageRef"("ordinal", "audioGenJobId");

-- CreateIndex
CREATE UNIQUE INDEX "ImageRef_ordinal_imageGenJobId_key" ON "ImageRef"("ordinal", "imageGenJobId");

-- CreateIndex
CREATE UNIQUE INDEX "ImageRef_ordinal_videoGenJobId_key" ON "ImageRef"("ordinal", "videoGenJobId");

-- CreateIndex
CREATE INDEX "VideoRef_attachmentId_idx" ON "VideoRef"("attachmentId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoRef_ordinal_imageGenJobId_key" ON "VideoRef"("ordinal", "imageGenJobId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoRef_ordinal_videoGenJobId_key" ON "VideoRef"("ordinal", "videoGenJobId");

-- AddForeignKey
ALTER TABLE "OriginalImageMetadata" ADD CONSTRAINT "OriginalImageMetadata_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OriginalVideoMetadata" ADD CONSTRAINT "OriginalVideoMetadata_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OriginalAudioMetadata" ADD CONSTRAINT "OriginalAudioMetadata_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OriginalDocumentMetadata" ADD CONSTRAINT "OriginalDocumentMetadata_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImageRef" ADD CONSTRAINT "ImageRef_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImageRef" ADD CONSTRAINT "ImageRef_audioGenJobId_fkey" FOREIGN KEY ("audioGenJobId") REFERENCES "AudioGenJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImageRef" ADD CONSTRAINT "ImageRef_imageGenJobId_fkey" FOREIGN KEY ("imageGenJobId") REFERENCES "ImageGenJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImageRef" ADD CONSTRAINT "ImageRef_videoGenJobId_fkey" FOREIGN KEY ("videoGenJobId") REFERENCES "VideoGenJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoRef" ADD CONSTRAINT "VideoRef_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoRef" ADD CONSTRAINT "VideoRef_videoGenJobId_fkey" FOREIGN KEY ("videoGenJobId") REFERENCES "VideoGenJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoRef" ADD CONSTRAINT "VideoRef_imageGenJobId_fkey" FOREIGN KEY ("imageGenJobId") REFERENCES "ImageGenJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;
