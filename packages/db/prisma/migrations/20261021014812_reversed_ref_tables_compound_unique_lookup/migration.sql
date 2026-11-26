/*
  Warnings:

  - A unique constraint covering the columns `[videoGenJobId,designation,ordinal]` on the table `AudioRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[audioGenJobId,designation,ordinal]` on the table `DocumentRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[imageGenJobId,designation,ordinal]` on the table `DocumentRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[videoGenJobId,designation,ordinal]` on the table `DocumentRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[audioGenJobId,designation,ordinal]` on the table `ImageRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[imageGenJobId,designation,ordinal]` on the table `ImageRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[videoGenJobId,designation,ordinal]` on the table `ImageRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[imageGenJobId,designation,ordinal]` on the table `VideoRef` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[videoGenJobId,designation,ordinal]` on the table `VideoRef` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "AudioRef_ordinal_designation_videoGenJobId_key";

-- DropIndex
DROP INDEX "DocumentRef_ordinal_designation_audioGenJobId_key";

-- DropIndex
DROP INDEX "DocumentRef_ordinal_designation_imageGenJobId_key";

-- DropIndex
DROP INDEX "DocumentRef_ordinal_designation_videoGenJobId_key";

-- DropIndex
DROP INDEX "ImageRef_ordinal_designation_audioGenJobId_key";

-- DropIndex
DROP INDEX "ImageRef_ordinal_designation_imageGenJobId_key";

-- DropIndex
DROP INDEX "ImageRef_ordinal_designation_videoGenJobId_key";

-- DropIndex
DROP INDEX "VideoRef_ordinal_designation_imageGenJobId_key";

-- DropIndex
DROP INDEX "VideoRef_ordinal_designation_videoGenJobId_key";

-- CreateIndex
CREATE UNIQUE INDEX "AudioRef_videoGenJobId_designation_ordinal_key" ON "AudioRef"("videoGenJobId", "designation", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentRef_audioGenJobId_designation_ordinal_key" ON "DocumentRef"("audioGenJobId", "designation", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentRef_imageGenJobId_designation_ordinal_key" ON "DocumentRef"("imageGenJobId", "designation", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentRef_videoGenJobId_designation_ordinal_key" ON "DocumentRef"("videoGenJobId", "designation", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "ImageRef_audioGenJobId_designation_ordinal_key" ON "ImageRef"("audioGenJobId", "designation", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "ImageRef_imageGenJobId_designation_ordinal_key" ON "ImageRef"("imageGenJobId", "designation", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "ImageRef_videoGenJobId_designation_ordinal_key" ON "ImageRef"("videoGenJobId", "designation", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "VideoRef_imageGenJobId_designation_ordinal_key" ON "VideoRef"("imageGenJobId", "designation", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "VideoRef_videoGenJobId_designation_ordinal_key" ON "VideoRef"("videoGenJobId", "designation", "ordinal");
