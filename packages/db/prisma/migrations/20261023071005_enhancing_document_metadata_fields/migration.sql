-- CreateEnum
CREATE TYPE "PaperSize" AS ENUM ('A0', 'A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'A10', 'B0', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B8', 'B9', 'B10', 'LETTER', 'LEGAL', 'TABLOID', 'EXECUTIVE', 'STATEMENT', 'UNKNOWN');

-- AlterTable
ALTER TABLE "DocumentMetadata" ADD COLUMN     "annotCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "imageCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pageHeight" DOUBLE PRECISION,
ADD COLUMN     "pageSizeUniform" BOOLEAN,
ADD COLUMN     "pageWidth" DOUBLE PRECISION,
ADD COLUMN     "paperSize" "PaperSize" NOT NULL DEFAULT 'UNKNOWN';

-- AlterTable
ALTER TABLE "OriginalDocumentMetadata" ADD COLUMN     "annotCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "imageCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pageHeight" DOUBLE PRECISION,
ADD COLUMN     "pageSizeUniform" BOOLEAN,
ADD COLUMN     "pageWidth" DOUBLE PRECISION,
ADD COLUMN     "paperSize" "PaperSize" NOT NULL DEFAULT 'UNKNOWN';
