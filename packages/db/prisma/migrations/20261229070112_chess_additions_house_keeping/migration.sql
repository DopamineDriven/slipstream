-- CreateEnum
CREATE TYPE "ChessWordingVersion" AS ENUM ('v1_0');

-- CreateEnum
CREATE TYPE "ChessToolUseIO" AS ENUM ('INPUT', 'OUTPUT');

-- CreateEnum
CREATE TYPE "ChessToolUseStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ChessToolCaller" AS ENUM ('DIRECT', 'PROGRAMMATIC');

-- CreateEnum
CREATE TYPE "ChessToolType" AS ENUM ('SUBMIT_ACTION', 'INSPECT_POSITION', 'EXPLORE_LINE', 'HINT');

-- AlterTable
ALTER TABLE "ChessMatch" ADD COLUMN     "wordingVersion" "ChessWordingVersion" NOT NULL DEFAULT 'v1_0';

-- CreateTable
CREATE TABLE "ChessPlayerCapabilities" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "exploreLine" BOOLEAN NOT NULL DEFAULT false,
    "hint" BOOLEAN NOT NULL DEFAULT false,
    "hintDepth" INTEGER,
    "hintMaxDepth" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChessPlayerCapabilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessToolUse" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "turnBlockId" TEXT,
    "ordinal" INTEGER NOT NULL DEFAULT 0,
    "side" "ChessToolUseIO" NOT NULL,
    "toolCallId" TEXT,
    "name" TEXT NOT NULL,
    "caller" "ChessToolCaller" NOT NULL DEFAULT 'DIRECT',
    "callerToolCallId" TEXT,
    "containerId" TEXT,
    "status" "ChessToolUseStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "payload" TEXT NOT NULL,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "durationMs" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChessToolUse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessTool" (
    "id" TEXT NOT NULL,
    "toolUseId" TEXT NOT NULL,
    "type" "ChessToolType" NOT NULL,
    "turnId" TEXT NOT NULL,
    "elapsedMs" DOUBLE PRECISION,
    "move" TEXT,
    "ply" INTEGER,
    "lineUci" TEXT,
    "requestedDepth" INTEGER,
    "analysisId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChessTool_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChessPlayerCapabilities_playerId_key" ON "ChessPlayerCapabilities"("playerId");

-- CreateIndex
CREATE INDEX "ChessToolUse_containerId_idx" ON "ChessToolUse"("containerId");

-- CreateIndex
CREATE UNIQUE INDEX "ChessToolUse_attemptId_toolCallId_side_key" ON "ChessToolUse"("attemptId", "toolCallId", "side");

-- CreateIndex
CREATE UNIQUE INDEX "ChessToolUse_turnBlockId_ordinal_key" ON "ChessToolUse"("turnBlockId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "ChessTool_toolUseId_key" ON "ChessTool"("toolUseId");

-- CreateIndex
CREATE INDEX "ChessTool_turnId_type_idx" ON "ChessTool"("turnId", "type");

-- CreateIndex
CREATE INDEX "ChessTool_type_createdAt_idx" ON "ChessTool"("type", "createdAt");

-- CreateIndex
CREATE INDEX "ChessTool_analysisId_idx" ON "ChessTool"("analysisId");

-- AddForeignKey
ALTER TABLE "ChessPlayerCapabilities" ADD CONSTRAINT "ChessPlayerCapabilities_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "ChessMatchPlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessToolUse" ADD CONSTRAINT "ChessToolUse_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ChessTurnAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessToolUse" ADD CONSTRAINT "ChessToolUse_turnBlockId_fkey" FOREIGN KEY ("turnBlockId") REFERENCES "ChessTurnBlock"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessTool" ADD CONSTRAINT "ChessTool_toolUseId_fkey" FOREIGN KEY ("toolUseId") REFERENCES "ChessToolUse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessTool" ADD CONSTRAINT "ChessTool_turnId_fkey" FOREIGN KEY ("turnId") REFERENCES "ChessTurn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessTool" ADD CONSTRAINT "ChessTool_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "ChessPositionAnalysis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ChessPlayerCapabilities"
  ADD CONSTRAINT "ChessPlayerCapabilities_hintDepth_check" CHECK ("hintDepth" BETWEEN 1 AND 20),
  ADD CONSTRAINT "ChessPlayerCapabilities_hintMaxDepth_check" CHECK ("hintMaxDepth" BETWEEN 1 AND 20),
  ADD CONSTRAINT "ChessPlayerCapabilities_hint_depths_check" CHECK (
    NOT "hint" OR ("hintDepth" IS NOT NULL AND "hintMaxDepth" IS NOT NULL AND "hintDepth" <= "hintMaxDepth")
  );
