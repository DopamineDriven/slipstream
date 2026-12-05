/*
  Warnings:

  - Made the column `requestedMode` on table `VideoGenJob` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "VideoGenJob" ADD COLUMN     "setIntent" BOOLEAN NOT NULL DEFAULT false,
ALTER COLUMN "requestedMode" SET NOT NULL,
ALTER COLUMN "requestedMode" SET DEFAULT 'TEXT_TO_VIDEO';
