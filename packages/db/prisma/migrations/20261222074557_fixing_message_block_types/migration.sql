/*
  Warnings:

  - The values [AUDIO_GEM] on the enum `MessageBlockType` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "MessageBlockType_new" AS ENUM ('ENCRYPTED_THINKING', 'THINKING', 'TEXT', 'IMAGE_GEN', 'AUDIO_GEN', 'VIDEO_GEN');
ALTER TABLE "MessageBlock" ALTER COLUMN "type" TYPE "MessageBlockType_new" USING ("type"::text::"MessageBlockType_new");
ALTER TYPE "MessageBlockType" RENAME TO "MessageBlockType_old";
ALTER TYPE "MessageBlockType_new" RENAME TO "MessageBlockType";
DROP TYPE "public"."MessageBlockType_old";
COMMIT;
