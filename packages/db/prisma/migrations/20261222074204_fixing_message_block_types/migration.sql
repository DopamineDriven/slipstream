-- CreateEnum
CREATE TYPE "MessageBlockGenMode" AS ENUM ('JOB', 'INLINE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MessageBlockType" ADD VALUE 'AUDIO_GEM';
ALTER TYPE "MessageBlockType" ADD VALUE 'VIDEO_GEN';

-- AlterTable
ALTER TABLE "MessageBlock" ADD COLUMN     "genMode" "MessageBlockGenMode";
