-- CreateEnum
CREATE TYPE "VideoGenOutputKind" AS ENUM ('PARTIAL', 'FINAL');

-- CreateEnum
CREATE TYPE "VideoGenStage" AS ENUM ('QUEUED', 'PROCESSING', 'PERSISTING', 'FINALIZING', 'COMPLETED', 'REFUSAL', 'FAILED', 'ABORTED');

-- CreateEnum
CREATE TYPE "VideoGenMode" AS ENUM ('TEXT_TO_VIDEO', 'IMAGE_TO_VIDEO', 'REFERENCE_TO_VIDEO', 'EDIT', 'EXTENSION');

-- AlterTable
ALTER TABLE "VideoMetadata" ADD COLUMN     "waveformPeaks" INTEGER[];

-- CreateTable
CREATE TABLE "VideoGenJob" (
    "id" TEXT NOT NULL,
    "requestMessageId" TEXT NOT NULL,
    "provider" "Provider" NOT NULL,
    "model" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "userKeyId" TEXT,
    "keyFingerprint" TEXT,
    "prompt" TEXT NOT NULL,
    "systemPrompt" TEXT,
    "mode" "VideoGenMode" NOT NULL DEFAULT 'TEXT_TO_VIDEO',
    "sourceAttachmentId" TEXT,
    "aspectRatio" TEXT,
    "resolution" TEXT,
    "durationSeconds" INTEGER,
    "stage" "VideoGenStage" NOT NULL DEFAULT 'QUEUED',
    "progress" INTEGER NOT NULL DEFAULT 0,
    "etaSeconds" INTEGER,
    "durationMs" INTEGER,
    "usage" INTEGER,
    "costUsdTicks" BIGINT,
    "providerJobId" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoGenJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VideoGenOutput" (
    "id" TEXT NOT NULL,
    "jobId" TEXT NOT NULL,
    "attachmentId" TEXT NOT NULL,
    "kind" "VideoGenOutputKind" NOT NULL DEFAULT 'FINAL',
    "mime" TEXT,
    "ext" TEXT,
    "content" TEXT,
    "provider" "Provider",
    "generatingModel" TEXT,
    "facilitatingModel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VideoGenOutput_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VideoGenJob_requestMessageId_key" ON "VideoGenJob"("requestMessageId");

-- CreateIndex
CREATE INDEX "VideoGenJob_requestMessageId_createdAt_idx" ON "VideoGenJob"("requestMessageId", "createdAt");

-- CreateIndex
CREATE INDEX "VideoGenJob_provider_model_createdAt_idx" ON "VideoGenJob"("provider", "model", "createdAt");

-- CreateIndex
CREATE INDEX "VideoGenJob_stage_createdAt_idx" ON "VideoGenJob"("stage", "createdAt");

-- CreateIndex
CREATE INDEX "VideoGenJob_userId_createdAt_idx" ON "VideoGenJob"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "VideoGenJob_userKeyId_idx" ON "VideoGenJob"("userKeyId");

-- CreateIndex
CREATE INDEX "VideoGenJob_providerJobId_idx" ON "VideoGenJob"("providerJobId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoGenOutput_jobId_key" ON "VideoGenOutput"("jobId");

-- CreateIndex
CREATE UNIQUE INDEX "VideoGenOutput_attachmentId_key" ON "VideoGenOutput"("attachmentId");

-- AddForeignKey
ALTER TABLE "VideoGenJob" ADD CONSTRAINT "VideoGenJob_requestMessageId_fkey" FOREIGN KEY ("requestMessageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoGenJob" ADD CONSTRAINT "VideoGenJob_userKeyId_fkey" FOREIGN KEY ("userKeyId") REFERENCES "UserApiKey"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoGenOutput" ADD CONSTRAINT "VideoGenOutput_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "VideoGenJob"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VideoGenOutput" ADD CONSTRAINT "VideoGenOutput_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
