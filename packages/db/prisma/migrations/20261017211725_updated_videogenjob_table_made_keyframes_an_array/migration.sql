/*
  Warnings:

  - The `keyframes` column on the `VideoGenJob` table would be dropped and recreated. This will lead to data loss if there is data in the column.

*/
-- AlterTable
ALTER TABLE "VideoGenJob" DROP COLUMN "keyframes",
ADD COLUMN     "keyframes" TEXT[];
