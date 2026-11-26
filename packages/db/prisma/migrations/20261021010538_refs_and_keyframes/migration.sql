/*
  Warnings:

  - You are about to drop the column `audioRefs` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `firstFrameAttachmentId` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `keyframes` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `lastFrameAttachmentId` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `sourceImageAttachmentId` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `sourceVideoAttachmentId` on the `VideoGenJob` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[ordinal,designation,audioGenJobId]` on the table `ImageRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[ordinal,designation,imageGenJobId]` on the table `ImageRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[ordinal,designation,videoGenJobId]` on the table `ImageRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[sourceVideoRefId]` on the table `VideoGenJob` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[sourceImageRefId]` on the table `VideoGenJob` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[firstFrameRefId]` on the table `VideoGenJob` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[lastFrameRefId]` on the table `VideoGenJob` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[ordinal,designation,imageGenJobId]` on the table `VideoRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[ordinal,designation,videoGenJobId]` on the table `VideoRef` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "AudioRefDesignation" AS ENUM ('SOURCE', 'REFERENCE');

-- CreateEnum
CREATE TYPE "AudioRefType" AS ENUM ('VOICE_ID', 'ATTACHMENT');

-- CreateEnum
CREATE TYPE "DocumentRefDesignation" AS ENUM ('SOURCE', 'REFERENCE');

-- CreateEnum
CREATE TYPE "ImageRefDesignation" AS ENUM ('SOURCE', 'REFERENCE', 'FIRST_FRAME', 'LAST_FRAME');

-- CreateEnum
CREATE TYPE "VideoRefDesignation" AS ENUM ('SOURCE', 'REFERENCE');

-- AlterEnum
ALTER TYPE "AssetOrigin" ADD VALUE 'USER_EDITED';

-- DropForeignKey
ALTER TABLE "ImageRef" DROP CONSTRAINT "ImageRef_audioGenJobId_fkey";

-- DropIndex
DROP INDEX "ImageRef_ordinal_audioGenJobId_key";

-- DropIndex
DROP INDEX "ImageRef_ordinal_imageGenJobId_key";

-- DropIndex
DROP INDEX "ImageRef_ordinal_videoGenJobId_key";

-- DropIndex
DROP INDEX "VideoGenJob_sourceVideoAttachmentId_idx";

-- DropIndex
DROP INDEX "VideoRef_ordinal_imageGenJobId_key";

-- DropIndex
DROP INDEX "VideoRef_ordinal_videoGenJobId_key";

-- AlterTable
ALTER TABLE "Attachment" ADD COLUMN     "parentAttachmentId" TEXT,
ADD COLUMN     "rootAttachmentId" TEXT;

-- AlterTable
ALTER TABLE "ImageRef" ADD COLUMN     "compatAspectRatio" DOUBLE PRECISION,
ADD COLUMN     "compatCdnUrl" TEXT,
ADD COLUMN     "compatHeight" DOUBLE PRECISION,
ADD COLUMN     "compatMime" TEXT,
ADD COLUMN     "compatWidth" DOUBLE PRECISION,
ADD COLUMN     "designation" "ImageRefDesignation" NOT NULL DEFAULT 'REFERENCE';

-- AlterTable
ALTER TABLE "VideoGenJob" DROP COLUMN "audioRefs",
DROP COLUMN "firstFrameAttachmentId",
DROP COLUMN "keyframes",
DROP COLUMN "lastFrameAttachmentId",
DROP COLUMN "sourceImageAttachmentId",
DROP COLUMN "sourceVideoAttachmentId",
ADD COLUMN     "firstFrameRefId" TEXT,
ADD COLUMN     "lastFrameRefId" TEXT,
ADD COLUMN     "sourceImageRefId" TEXT,
ADD COLUMN     "sourceVideoRefId" TEXT;

-- AlterTable
ALTER TABLE "VideoRef" ADD COLUMN     "compatAspectRatio" DOUBLE PRECISION,
ADD COLUMN     "compatCdnUrl" TEXT,
ADD COLUMN     "compatHeight" DOUBLE PRECISION,
ADD COLUMN     "compatMime" TEXT,
ADD COLUMN     "compatWidth" DOUBLE PRECISION,
ADD COLUMN     "designation" "VideoRefDesignation" NOT NULL DEFAULT 'REFERENCE';

-- CreateTable
CREATE TABLE "AudioRef" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "videoGenJobId" TEXT,
    "ordinal" INTEGER NOT NULL,
    "cdnUrl" TEXT,
    "compatCdnUrl" TEXT,
    "compatMime" TEXT,
    "designation" "AudioRefDesignation" NOT NULL DEFAULT 'REFERENCE',
    "type" "AudioRefType" NOT NULL,
    "attachmentId" TEXT,
    "sourceBatchId" TEXT,
    "name" TEXT,
    "mime" TEXT,
    "generatingModel" TEXT,
    "generatingProvider" "Provider",
    "facilitatingProvider" "Provider",
    "facilitatingModel" TEXT,
    "voiceId" TEXT,
    "playbackDuration" DOUBLE PRECISION,

    CONSTRAINT "AudioRef_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentRef" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "videoGenJobId" TEXT,
    "audioGenJobId" TEXT,
    "imageGenJobId" TEXT,
    "ordinal" INTEGER NOT NULL,
    "cdnUrl" TEXT NOT NULL,
    "compatCdnUrl" TEXT,
    "compatMime" TEXT,
    "designation" "DocumentRefDesignation" NOT NULL DEFAULT 'REFERENCE',
    "attachmentId" TEXT,
    "sourceBatchId" TEXT,
    "name" TEXT,
    "mime" TEXT,
    "generatingModel" TEXT,
    "generatingProvider" "Provider",
    "facilitatingProvider" "Provider",
    "facilitatingModel" TEXT,

    CONSTRAINT "DocumentRef_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Keyframe" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "videoGenJobId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "tick" INTEGER NOT NULL,
    "cdnUrl" TEXT NOT NULL,
    "compatCdnUrl" TEXT,
    "width" DOUBLE PRECISION NOT NULL,
    "height" DOUBLE PRECISION NOT NULL,
    "compatWidth" DOUBLE PRECISION,
    "compatHeight" DOUBLE PRECISION,
    "aspectRatio" DOUBLE PRECISION,
    "compatAspectRatio" DOUBLE PRECISION,
    "mime" TEXT,
    "compatMime" TEXT,
    "attachmentId" TEXT,
    "sourceBatchId" TEXT,
    "name" TEXT,

    CONSTRAINT "Keyframe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoTrim" (
    "id" TEXT NOT NULL,
    "attachmentId" TEXT NOT NULL,
    "startOffsetUs" INTEGER NOT NULL,
    "endOffsetUs" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoTrim_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AudioRef_attachmentId_idx" ON "AudioRef"("attachmentId");

-- CreateIndex
CREATE UNIQUE INDEX "AudioRef_ordinal_designation_videoGenJobId_key" ON "AudioRef"("ordinal", "designation", "videoGenJobId");

-- CreateIndex
CREATE INDEX "DocumentRef_attachmentId_idx" ON "DocumentRef"("attachmentId");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentRef_ordinal_designation_audioGenJobId_key" ON "DocumentRef"("ordinal", "designation", "audioGenJobId");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentRef_ordinal_designation_imageGenJobId_key" ON "DocumentRef"("ordinal", "designation", "imageGenJobId");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentRef_ordinal_designation_videoGenJobId_key" ON "DocumentRef"("ordinal", "designation", "videoGenJobId");

-- CreateIndex
CREATE INDEX "Keyframe_attachmentId_idx" ON "Keyframe"("attachmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Keyframe_videoGenJobId_ordinal_key" ON "Keyframe"("videoGenJobId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "Keyframe_videoGenJobId_tick_key" ON "Keyframe"("videoGenJobId", "tick");

-- CreateIndex
CREATE UNIQUE INDEX "VideoTrim_attachmentId_key" ON "VideoTrim"("attachmentId");

-- CreateIndex
CREATE INDEX "Attachment_parentAttachmentId_idx" ON "Attachment"("parentAttachmentId");

-- CreateIndex
CREATE INDEX "Attachment_rootAttachmentId_idx" ON "Attachment"("rootAttachmentId");

-- CreateIndex
CREATE UNIQUE INDEX "ImageRef_ordinal_designation_audioGenJobId_key" ON "ImageRef"("ordinal", "designation", "audioGenJobId");

-- CreateIndex
CREATE UNIQUE INDEX "ImageRef_ordinal_designation_imageGenJobId_key" ON "ImageRef"("ordinal", "designation", "imageGenJobId");

-- CreateIndex
CREATE UNIQUE INDEX "ImageRef_ordinal_designation_videoGenJobId_key" ON "ImageRef"("ordinal", "designation", "videoGenJobId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoGenJob_sourceVideoRefId_key" ON "VideoGenJob"("sourceVideoRefId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoGenJob_sourceImageRefId_key" ON "VideoGenJob"("sourceImageRefId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoGenJob_firstFrameRefId_key" ON "VideoGenJob"("firstFrameRefId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoGenJob_lastFrameRefId_key" ON "VideoGenJob"("lastFrameRefId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoRef_ordinal_designation_imageGenJobId_key" ON "VideoRef"("ordinal", "designation", "imageGenJobId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoRef_ordinal_designation_videoGenJobId_key" ON "VideoRef"("ordinal", "designation", "videoGenJobId");

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_parentAttachmentId_fkey" FOREIGN KEY ("parentAttachmentId") REFERENCES "Attachment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_rootAttachmentId_fkey" FOREIGN KEY ("rootAttachmentId") REFERENCES "Attachment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AudioRef" ADD CONSTRAINT "AudioRef_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AudioRef" ADD CONSTRAINT "AudioRef_videoGenJobId_fkey" FOREIGN KEY ("videoGenJobId") REFERENCES "VideoGenJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentRef" ADD CONSTRAINT "DocumentRef_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentRef" ADD CONSTRAINT "DocumentRef_audioGenJobId_fkey" FOREIGN KEY ("audioGenJobId") REFERENCES "AudioGenJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentRef" ADD CONSTRAINT "DocumentRef_imageGenJobId_fkey" FOREIGN KEY ("imageGenJobId") REFERENCES "ImageGenJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentRef" ADD CONSTRAINT "DocumentRef_videoGenJobId_fkey" FOREIGN KEY ("videoGenJobId") REFERENCES "VideoGenJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ImageRef" ADD CONSTRAINT "ImageRef_audioGenJobId_fkey" FOREIGN KEY ("audioGenJobId") REFERENCES "AudioGenJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Keyframe" ADD CONSTRAINT "Keyframe_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Keyframe" ADD CONSTRAINT "Keyframe_videoGenJobId_fkey" FOREIGN KEY ("videoGenJobId") REFERENCES "VideoGenJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoTrim" ADD CONSTRAINT "VideoTrim_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoGenJob" ADD CONSTRAINT "VideoGenJob_sourceImageRefId_fkey" FOREIGN KEY ("sourceImageRefId") REFERENCES "ImageRef"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoGenJob" ADD CONSTRAINT "VideoGenJob_firstFrameRefId_fkey" FOREIGN KEY ("firstFrameRefId") REFERENCES "ImageRef"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoGenJob" ADD CONSTRAINT "VideoGenJob_lastFrameRefId_fkey" FOREIGN KEY ("lastFrameRefId") REFERENCES "ImageRef"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoGenJob" ADD CONSTRAINT "VideoGenJob_sourceVideoRefId_fkey" FOREIGN KEY ("sourceVideoRefId") REFERENCES "VideoRef"("id") ON DELETE SET NULL ON UPDATE CASCADE;

