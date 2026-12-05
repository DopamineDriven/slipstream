-- AlterTable
ALTER TABLE "Attachment" ADD COLUMN     "allBlocksDeletedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "AttachmentBlock" ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "sourceUrl" TEXT,
ADD COLUMN     "uploadDuration" DOUBLE PRECISION;
