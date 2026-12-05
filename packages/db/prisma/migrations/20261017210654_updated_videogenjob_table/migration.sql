/*
  Warnings:

  - You are about to drop the column `aspectRatio` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `durationMs` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `durationSeconds` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `etaSeconds` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `mode` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `model` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `resolution` on the `VideoGenJob` table. All the data in the column will be lost.
  - You are about to drop the column `sourceAttachmentId` on the `VideoGenJob` table. All the data in the column will be lost.
  - Added the required column `requestedModel` to the `VideoGenJob` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "VideoGenJob_provider_model_createdAt_idx";

-- AlterTable
ALTER TABLE "VideoGenJob" DROP COLUMN "aspectRatio",
DROP COLUMN "durationMs",
DROP COLUMN "durationSeconds",
DROP COLUMN "etaSeconds",
DROP COLUMN "mode",
DROP COLUMN "model",
DROP COLUMN "resolution",
DROP COLUMN "sourceAttachmentId",
ADD COLUMN     "actualAspectRatio" DOUBLE PRECISION,
ADD COLUMN     "actualMode" "VideoGenMode",
ADD COLUMN     "actualModel" TEXT,
ADD COLUMN     "actualResolution" TEXT,
ADD COLUMN     "audioRefs" TEXT[],
ADD COLUMN     "firstFrameAttachmentId" TEXT,
ADD COLUMN     "generationDurationMs" INTEGER,
ADD COLUMN     "imageRefs" TEXT[],
ADD COLUMN     "keyframes" TEXT,
ADD COLUMN     "lastFrameAttachmentId" TEXT,
ADD COLUMN     "playbackDurationMs" INTEGER,
ADD COLUMN     "requestedAspectRatio" DOUBLE PRECISION,
ADD COLUMN     "requestedDurationSeconds" INTEGER,
ADD COLUMN     "requestedMode" "VideoGenMode",
ADD COLUMN     "requestedModel" TEXT NOT NULL,
ADD COLUMN     "requestedResolution" TEXT,
ADD COLUMN     "sourceBatchId" TEXT,
ADD COLUMN     "sourceVideoAttachmentId" TEXT,
ADD COLUMN     "uploadDurationMs" INTEGER,
ADD COLUMN     "videoRefs" TEXT[];

-- CreateIndex
CREATE INDEX "VideoGenJob_provider_requestedModel_createdAt_idx" ON "VideoGenJob"("provider", "requestedModel", "createdAt");

-- CreateIndex
CREATE INDEX "VideoGenJob_sourceVideoAttachmentId_idx" ON "VideoGenJob"("sourceVideoAttachmentId");

-- CreateIndex
CREATE INDEX "VideoGenJob_sourceBatchId_userId_idx" ON "VideoGenJob"("sourceBatchId", "userId");
