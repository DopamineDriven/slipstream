/*
  Warnings:

  - You are about to drop the column `refAttachmentId` on the `Poster` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[posterId]` on the table `VideoGenOutput` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `posterId` to the `VideoGenOutput` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "Poster" DROP CONSTRAINT "Poster_refAttachmentId_fkey";

-- DropIndex
DROP INDEX "Poster_refAttachmentId_key";

-- AlterTable
ALTER TABLE "Poster" DROP COLUMN "refAttachmentId";

-- AlterTable
ALTER TABLE "VideoGenOutput" ADD COLUMN     "posterId" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "VideoGenOutput_posterId_key" ON "VideoGenOutput"("posterId");

-- AddForeignKey
ALTER TABLE "VideoGenOutput" ADD CONSTRAINT "VideoGenOutput_posterId_fkey" FOREIGN KEY ("posterId") REFERENCES "Poster"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
