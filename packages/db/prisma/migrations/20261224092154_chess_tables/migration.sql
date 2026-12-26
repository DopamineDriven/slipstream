-- CreateEnum
CREATE TYPE "ChessMatchStatus" AS ENUM ('QUEUED', 'IN_PROGRESS', 'PAUSED', 'FINISHED', 'STOPPED');

-- CreateEnum
CREATE TYPE "ChessPausedReason" AS ENUM ('USER_DRIVEN', 'SESSION_ENDED', 'ERROR');

-- CreateEnum
CREATE TYPE "ChessColor" AS ENUM ('WHITE', 'BLACK');

-- CreateEnum
CREATE TYPE "ChessPlayerType" AS ENUM ('USER', 'MODEL', 'ENGINE');

-- CreateEnum
CREATE TYPE "ChessEngine" AS ENUM ('STOCKFISH');

-- CreateEnum
CREATE TYPE "ChessEnding" AS ENUM ('CHECKMATE', 'STALEMATE', 'INSUFFICIENT_MATERIAL', 'FIVEFOLD_REPETITION', 'SEVENTY_FIVE_MOVES', 'RESIGNATION');

-- CreateEnum
CREATE TYPE "ChessAttemptOutcome" AS ENUM ('MOVE', 'RESIGN', 'NO_ACTION', 'MULTIPLE_ACTIONS', 'REJECTED', 'REFUSED', 'INTERRUPTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ChessRejection" AS ENUM ('MALFORMED', 'ILLEGAL', 'GAME_OVER');

-- CreateEnum
CREATE TYPE "ChessBlockType" AS ENUM ('ENCRYPTED_THINKING', 'THINKING', 'TEXT', 'FUNCTION_CALLED', 'FUNCTION_OUTPUT');

-- CreateEnum
CREATE TYPE "ChessAnalysisPurpose" AS ENUM ('EVALUATION', 'HINT', 'POST_GAME');

-- CreateEnum
CREATE TYPE "ChessMatchComposition" AS ENUM ('MODEL_USER', 'MODEL_MODEL', 'MODEL_ENGINE', 'USER_ENGINE', 'USER_USER');

-- CreateTable
CREATE TABLE "ChessMatchContext" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "matchCount" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChessMatchContext_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessMatch" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "contextId" TEXT NOT NULL,
    "conversationId" TEXT,
    "ordinal" INTEGER NOT NULL,
    "status" "ChessMatchStatus" NOT NULL DEFAULT 'QUEUED',
    "composition" "ChessMatchComposition" NOT NULL,
    "startId" INTEGER NOT NULL,
    "startFen" TEXT NOT NULL,
    "currentFen" TEXT NOT NULL,
    "ply" INTEGER NOT NULL DEFAULT 0,
    "ending" "ChessEnding",
    "winner" "ChessColor",
    "pgn" TEXT,
    "pausedReason" "ChessPausedReason",
    "pausedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChessMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessEngineConfig" (
    "id" TEXT NOT NULL,
    "engine" "ChessEngine" NOT NULL,
    "engineVersion" TEXT NOT NULL,
    "threads" INTEGER NOT NULL,
    "hashMb" INTEGER NOT NULL,
    "multiPv" INTEGER NOT NULL DEFAULT 1,
    "uciChess960" BOOLEAN NOT NULL DEFAULT true,
    "uciShowWdl" BOOLEAN NOT NULL DEFAULT false,
    "syzygyEnabled" BOOLEAN NOT NULL DEFAULT false,
    "skillLevel" INTEGER,
    "uciElo" INTEGER,
    "maxDepth" INTEGER,
    "maxNodes" BIGINT,
    "moveTimeMs" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChessEngineConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessMatchPlayer" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "color" "ChessColor" NOT NULL,
    "type" "ChessPlayerType" NOT NULL,
    "userId" TEXT,
    "hintsAllowed" BOOLEAN,
    "provider" "Provider",
    "model" TEXT,
    "effort" TEXT,
    "difficulty" INTEGER,
    "engineConfigId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChessMatchPlayer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessTurn" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "ply" INTEGER NOT NULL,
    "color" "ChessColor" NOT NULL,
    "fenBefore" TEXT NOT NULL,
    "fenAfter" TEXT,
    "uci" TEXT,
    "san" TEXT,
    "elapsedMs" DOUBLE PRECISION,
    "activeMs" DOUBLE PRECISION,
    "hintUsedAt" TIMESTAMP(3),
    "hintElapsedMs" DOUBLE PRECISION,
    "hintUci" TEXT,
    "hintSan" TEXT,
    "hintDepth" INTEGER,
    "hintAnalysisId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChessTurn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessTurnAttempt" (
    "id" TEXT NOT NULL,
    "turnId" TEXT NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 0,
    "outcome" "ChessAttemptOutcome",
    "rejection" "ChessRejection",
    "reason" TEXT,
    "submittedMove" TEXT,
    "elapsedMs" DOUBLE PRECISION,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "reasoningTokens" INTEGER,
    "cachedTokens" INTEGER,
    "totalTokens" INTEGER,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChessTurnAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessTurnRound" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "round" INTEGER NOT NULL,
    "requestId" TEXT,
    "containerId" TEXT,
    "record" TEXT,
    "elapsedMs" DOUBLE PRECISION,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "reasoningTokens" INTEGER,
    "cachedTokens" INTEGER,
    "totalTokens" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChessTurnRound_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessTurnBlock" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "roundId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "type" "ChessBlockType" NOT NULL,
    "content" TEXT NOT NULL,
    "name" TEXT,
    "callId" TEXT,
    "durationMs" DOUBLE PRECISION,
    "startedAt" TIMESTAMP(3),
    "endedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChessTurnBlock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessEngineSearch" (
    "id" TEXT NOT NULL,
    "attemptId" TEXT NOT NULL,
    "engineConfigId" TEXT NOT NULL,
    "depth" INTEGER,
    "selDepth" INTEGER,
    "nodes" BIGINT,
    "nodesPerSec" DOUBLE PRECISION,
    "hashFull" DOUBLE PRECISION,
    "tbHits" BIGINT,
    "scoreCp" DOUBLE PRECISION,
    "scoreMate" INTEGER,
    "wdlWin" DOUBLE PRECISION,
    "wdlDraw" DOUBLE PRECISION,
    "wdlLoss" DOUBLE PRECISION,
    "principalVarUci" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "elapsedMs" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChessEngineSearch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChessPositionAnalysis" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "ply" INTEGER NOT NULL,
    "fen" TEXT NOT NULL,
    "purpose" "ChessAnalysisPurpose" NOT NULL,
    "engineConfigId" TEXT NOT NULL,
    "depth" INTEGER,
    "selDepth" INTEGER,
    "nodes" BIGINT,
    "elapsedMs" DOUBLE PRECISION,
    "scoreCp" DOUBLE PRECISION,
    "scoreMate" INTEGER,
    "wdlWin" DOUBLE PRECISION,
    "wdlDraw" DOUBLE PRECISION,
    "wdlLoss" DOUBLE PRECISION,
    "bestMoveUci" TEXT,
    "bestMoveSan" TEXT,
    "principalVarUci" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "principalVarSan" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChessPositionAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChessMatchContext_userId_key" ON "ChessMatchContext"("userId");

-- CreateIndex
CREATE INDEX "ChessMatch_userId_status_ordinal_idx" ON "ChessMatch"("userId", "status", "ordinal");

-- CreateIndex
CREATE INDEX "ChessMatch_userId_composition_ordinal_idx" ON "ChessMatch"("userId", "composition", "ordinal");

-- CreateIndex
CREATE INDEX "ChessMatch_conversationId_ordinal_idx" ON "ChessMatch"("conversationId", "ordinal");

-- CreateIndex
CREATE INDEX "ChessMatch_status_createdAt_idx" ON "ChessMatch"("status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChessMatch_contextId_ordinal_key" ON "ChessMatch"("contextId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "ChessMatch_userId_ordinal_key" ON "ChessMatch"("userId", "ordinal");

-- CreateIndex
CREATE INDEX "ChessEngineConfig_engine_engineVersion_idx" ON "ChessEngineConfig"("engine", "engineVersion");

-- CreateIndex
CREATE INDEX "ChessMatchPlayer_userId_color_createdAt_idx" ON "ChessMatchPlayer"("userId", "color", "createdAt");

-- CreateIndex
CREATE INDEX "ChessMatchPlayer_provider_model_color_createdAt_idx" ON "ChessMatchPlayer"("provider", "model", "color", "createdAt");

-- CreateIndex
CREATE INDEX "ChessMatchPlayer_provider_model_effort_createdAt_idx" ON "ChessMatchPlayer"("provider", "model", "effort", "createdAt");

-- CreateIndex
CREATE INDEX "ChessMatchPlayer_engineConfigId_color_createdAt_idx" ON "ChessMatchPlayer"("engineConfigId", "color", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ChessMatchPlayer_matchId_color_key" ON "ChessMatchPlayer"("matchId", "color");

-- CreateIndex
CREATE INDEX "ChessTurn_matchId_color_ordinal_idx" ON "ChessTurn"("matchId", "color", "ordinal");

-- CreateIndex
CREATE INDEX "ChessTurn_matchId_ply_idx" ON "ChessTurn"("matchId", "ply");

-- CreateIndex
CREATE INDEX "ChessTurn_playerId_ordinal_idx" ON "ChessTurn"("playerId", "ordinal");

-- CreateIndex
CREATE INDEX "ChessTurn_hintAnalysisId_idx" ON "ChessTurn"("hintAnalysisId");

-- CreateIndex
CREATE UNIQUE INDEX "ChessTurn_matchId_ordinal_key" ON "ChessTurn"("matchId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "ChessTurnAttempt_turnId_attempt_key" ON "ChessTurnAttempt"("turnId", "attempt");

-- CreateIndex
CREATE UNIQUE INDEX "ChessTurnRound_attemptId_round_key" ON "ChessTurnRound"("attemptId", "round");

-- CreateIndex
CREATE INDEX "ChessTurnBlock_roundId_idx" ON "ChessTurnBlock"("roundId");

-- CreateIndex
CREATE INDEX "ChessTurnBlock_attemptId_callId_idx" ON "ChessTurnBlock"("attemptId", "callId");

-- CreateIndex
CREATE UNIQUE INDEX "ChessTurnBlock_attemptId_ordinal_key" ON "ChessTurnBlock"("attemptId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "ChessEngineSearch_attemptId_key" ON "ChessEngineSearch"("attemptId");

-- CreateIndex
CREATE INDEX "ChessEngineSearch_engineConfigId_idx" ON "ChessEngineSearch"("engineConfigId");

-- CreateIndex
CREATE INDEX "ChessPositionAnalysis_matchId_ply_purpose_idx" ON "ChessPositionAnalysis"("matchId", "ply", "purpose");

-- CreateIndex
CREATE INDEX "ChessPositionAnalysis_engineConfigId_depth_idx" ON "ChessPositionAnalysis"("engineConfigId", "depth");

-- AddForeignKey
ALTER TABLE "ChessMatchContext" ADD CONSTRAINT "ChessMatchContext_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessMatch" ADD CONSTRAINT "ChessMatch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessMatch" ADD CONSTRAINT "ChessMatch_contextId_fkey" FOREIGN KEY ("contextId") REFERENCES "ChessMatchContext"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessMatch" ADD CONSTRAINT "ChessMatch_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessMatchPlayer" ADD CONSTRAINT "ChessMatchPlayer_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "ChessMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessMatchPlayer" ADD CONSTRAINT "ChessMatchPlayer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessMatchPlayer" ADD CONSTRAINT "ChessMatchPlayer_engineConfigId_fkey" FOREIGN KEY ("engineConfigId") REFERENCES "ChessEngineConfig"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessTurn" ADD CONSTRAINT "ChessTurn_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "ChessMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessTurn" ADD CONSTRAINT "ChessTurn_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "ChessMatchPlayer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessTurn" ADD CONSTRAINT "ChessTurn_hintAnalysisId_fkey" FOREIGN KEY ("hintAnalysisId") REFERENCES "ChessPositionAnalysis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessTurnAttempt" ADD CONSTRAINT "ChessTurnAttempt_turnId_fkey" FOREIGN KEY ("turnId") REFERENCES "ChessTurn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessTurnRound" ADD CONSTRAINT "ChessTurnRound_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ChessTurnAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessTurnBlock" ADD CONSTRAINT "ChessTurnBlock_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ChessTurnAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessTurnBlock" ADD CONSTRAINT "ChessTurnBlock_roundId_fkey" FOREIGN KEY ("roundId") REFERENCES "ChessTurnRound"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessEngineSearch" ADD CONSTRAINT "ChessEngineSearch_engineConfigId_fkey" FOREIGN KEY ("engineConfigId") REFERENCES "ChessEngineConfig"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessEngineSearch" ADD CONSTRAINT "ChessEngineSearch_attemptId_fkey" FOREIGN KEY ("attemptId") REFERENCES "ChessTurnAttempt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessPositionAnalysis" ADD CONSTRAINT "ChessPositionAnalysis_engineConfigId_fkey" FOREIGN KEY ("engineConfigId") REFERENCES "ChessEngineConfig"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChessPositionAnalysis" ADD CONSTRAINT "ChessPositionAnalysis_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "ChessMatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
