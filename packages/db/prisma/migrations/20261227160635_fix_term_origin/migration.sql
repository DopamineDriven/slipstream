-- DropForeignKey
ALTER TABLE "TermOriginToolResult" DROP CONSTRAINT "TermOriginToolResult_messageId_fkey";

-- DropIndex
DROP INDEX "TermOriginToolResult_messageId_idx";

-- AlterTable
ALTER TABLE "TermOriginToolResult" ADD COLUMN     "messageBlockOrdinal" INTEGER;

-- CreateIndex
CREATE INDEX "TermOriginToolResult_messageId_messageBlockOrdinal_idx" ON "TermOriginToolResult"("messageId", "messageBlockOrdinal");

-- AddForeignKey
ALTER TABLE "TermOriginToolResult" ADD CONSTRAINT "TermOriginToolResult_messageId_messageBlockOrdinal_fkey" FOREIGN KEY ("messageId", "messageBlockOrdinal") REFERENCES "MessageBlock"("messageId", "ordinal") ON DELETE SET NULL ON UPDATE CASCADE;
