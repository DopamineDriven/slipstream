/*
  Warnings:

  - Added the required column `cdnUrl` to the `VideoGenOutput` table without a default value. This is not possible if the table is not empty.
  - Added the required column `height` to the `VideoGenOutput` table without a default value. This is not possible if the table is not empty.
  - Added the required column `posterCdnUrl` to the `VideoGenOutput` table without a default value. This is not possible if the table is not empty.
  - Added the required column `posterHeight` to the `VideoGenOutput` table without a default value. This is not possible if the table is not empty.
  - Added the required column `posterWidth` to the `VideoGenOutput` table without a default value. This is not possible if the table is not empty.
  - Added the required column `width` to the `VideoGenOutput` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "VideoGenOutput" ADD COLUMN     "cdnUrl" TEXT NOT NULL,
ADD COLUMN     "height" INTEGER NOT NULL,
ADD COLUMN     "posterCdnUrl" TEXT NOT NULL,
ADD COLUMN     "posterHeight" INTEGER NOT NULL,
ADD COLUMN     "posterWidth" INTEGER NOT NULL,
ADD COLUMN     "width" INTEGER NOT NULL;
