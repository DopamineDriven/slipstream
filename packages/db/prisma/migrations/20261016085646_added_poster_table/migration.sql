-- CreateEnum
CREATE TYPE "PosterSource" AS ENUM ('COVER_ART', 'FRAME', 'PROVIDER', 'USER');

-- CreateEnum
CREATE TYPE "PosterPurpose" AS ENUM ('VIDEO_GEN', 'AUDIO_GEN', 'IMAGE_GEN');

-- CreateTable
CREATE TABLE "Poster" (
    "id" TEXT NOT NULL,
    "attachmentId" TEXT NOT NULL,
    "refAttachmentId" TEXT NOT NULL,
    "purpose" "PosterPurpose" NOT NULL,
    "source" "PosterSource" NOT NULL DEFAULT 'COVER_ART',
    "timestampMs" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "cdnUrl" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "generatingModel" TEXT,
    "generatingProvider" "Provider",
    "facilitatingModel" TEXT,

    CONSTRAINT "Poster_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Poster_attachmentId_key" ON "Poster"("attachmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Poster_refAttachmentId_key" ON "Poster"("refAttachmentId");

-- CreateIndex
CREATE INDEX "Poster_purpose_source_idx" ON "Poster"("purpose", "source");

-- AddForeignKey
ALTER TABLE "Poster" ADD CONSTRAINT "Poster_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Poster" ADD CONSTRAINT "Poster_refAttachmentId_fkey" FOREIGN KEY ("refAttachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
