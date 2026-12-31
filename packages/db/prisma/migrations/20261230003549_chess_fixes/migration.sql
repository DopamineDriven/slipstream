-- CreateEnum
CREATE TYPE "ChessRoundEnding" AS ENUM ('COMPLETED', 'NO_ACTION', 'REFUSED', 'INTERRUPTED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "ChessAnalysisPurpose" ADD VALUE 'ENGINE_MOVE';

-- AlterEnum
BEGIN;
CREATE TYPE "ChessBlockType_new" AS ENUM ('ENCRYPTED_THINKING', 'THINKING', 'TEXT', 'TOOL_USE');
ALTER TABLE "ChessTurnBlock" ALTER COLUMN "type" TYPE "ChessBlockType_new" USING ("type"::text::"ChessBlockType_new");
ALTER TYPE "ChessBlockType" RENAME TO "ChessBlockType_old";
ALTER TYPE "ChessBlockType_new" RENAME TO "ChessBlockType";
DROP TYPE "public"."ChessBlockType_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "ChessEngineSearch" DROP CONSTRAINT "ChessEngineSearch_attemptId_fkey";

-- DropForeignKey
ALTER TABLE "ChessEngineSearch" DROP CONSTRAINT "ChessEngineSearch_engineConfigId_fkey";

-- DropForeignKey
ALTER TABLE "ChessToolUse" DROP CONSTRAINT "ChessToolUse_attemptId_fkey";

-- DropForeignKey
ALTER TABLE "ChessTurnAttempt" DROP CONSTRAINT "ChessTurnAttempt_turnId_fkey";

-- DropForeignKey
ALTER TABLE "ChessTurnBlock" DROP CONSTRAINT "ChessTurnBlock_attemptId_fkey";

-- DropForeignKey
ALTER TABLE "ChessTurnBlock" DROP CONSTRAINT "ChessTurnBlock_roundId_fkey";

-- DropForeignKey
ALTER TABLE "ChessTurnRound" DROP CONSTRAINT "ChessTurnRound_attemptId_fkey";

-- DropIndex
DROP INDEX "ChessToolUse_attemptId_toolCallId_side_key";

-- DropIndex
DROP INDEX "ChessTurnBlock_attemptId_callId_idx";

-- DropIndex
DROP INDEX "ChessTurnBlock_attemptId_ordinal_key";

-- DropIndex
DROP INDEX "ChessTurnBlock_roundId_idx";

-- DropIndex
DROP INDEX "ChessTurnRound_attemptId_round_key";

-- AlterTable
ALTER TABLE "ChessPositionAnalysis" ADD COLUMN     "hashFull" DOUBLE PRECISION,
ADD COLUMN     "nodesPerSec" DOUBLE PRECISION,
ADD COLUMN     "tbHits" BIGINT;

-- AlterTable
ALTER TABLE "ChessToolUse" DROP COLUMN "attemptId",
ALTER COLUMN "turnBlockId" SET NOT NULL;

-- AlterTable
ALTER TABLE "ChessTurnBlock" DROP COLUMN "attemptId",
DROP COLUMN "callId",
DROP COLUMN "name",
DROP COLUMN "roundId",
ADD COLUMN     "round" INTEGER,
ADD COLUMN     "turnId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "ChessTurnRound" DROP COLUMN "attemptId",
DROP COLUMN "containerId",
DROP COLUMN "record",
ADD COLUMN     "ending" "ChessRoundEnding",
ADD COLUMN     "errorMessage" TEXT,
ADD COLUMN     "turnId" TEXT NOT NULL;

-- DropTable
DROP TABLE "ChessEngineSearch";

-- DropTable
DROP TABLE "ChessTurnAttempt";

-- DropEnum
DROP TYPE "ChessAttemptOutcome";

-- DropEnum
DROP TYPE "ChessRejection";

-- CreateIndex
CREATE INDEX "ChessToolUse_toolCallId_side_idx" ON "ChessToolUse"("toolCallId", "side");

-- CreateIndex
CREATE INDEX "ChessTurnBlock_turnId_round_idx" ON "ChessTurnBlock"("turnId", "round");

-- CreateIndex
CREATE UNIQUE INDEX "ChessTurnBlock_turnId_ordinal_key" ON "ChessTurnBlock"("turnId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "ChessTurnRound_turnId_round_key" ON "ChessTurnRound"("turnId", "round");

-- AddForeignKey
ALTER TABLE "ChessTurnBlock" ADD CONSTRAINT "ChessTurnBlock_turnId_fkey" FOREIGN KEY ("turnId") REFERENCES "ChessTurn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessTurnRound" ADD CONSTRAINT "ChessTurnRound_turnId_fkey" FOREIGN KEY ("turnId") REFERENCES "ChessTurn"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Value checks for the columns moved from ChessEngineSearch (hand-written)
ALTER TABLE "ChessPositionAnalysis"
  ADD CONSTRAINT "ChessPositionAnalysis_nodesPerSec_check" CHECK ("nodesPerSec" >= 0 AND "nodesPerSec" < 'Infinity'::float8),
  ADD CONSTRAINT "ChessPositionAnalysis_hashFull_check" CHECK ("hashFull" BETWEEN 0 AND 1000);
