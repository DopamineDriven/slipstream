-- CreateEnum
CREATE TYPE "HmemSearchScope" AS ENUM ('CURRENT_CONVERSATION', 'ALL_CONVERSATIONS');

-- CreateEnum
CREATE TYPE "HmemGetChunkMode" AS ENUM ('BY_ID', 'BY_ORDINAL');

-- CreateEnum
CREATE TYPE "HmemGetChunkDirection" AS ENUM ('PREVIOUS', 'NEXT');

-- CreateEnum
CREATE TYPE "LocalToolingType" AS ENUM ('REPO_SEARCH', 'READ_FILE', 'LIST_DIRECTORY');

-- CreateEnum
CREATE TYPE "LocalToolingEntryKind" AS ENUM ('FILE', 'DIRECTORY', 'SYMLINK', 'OTHER');

-- CreateEnum
CREATE TYPE "MessageCitationKind" AS ENUM ('URL_CITATION', 'WEB_SEARCH_RESULT_LOCATION', 'CHAR_LOCATION', 'PAGE_LOCATION', 'CONTENT_BLOCK_LOCATION', 'SEARCH_RESULT_LOCATION');

-- CreateEnum
CREATE TYPE "ToolKind" AS ENUM ('HMEM_SEARCH', 'HMEM_GET_CHUNK', 'USER_STORE', 'LOCAL_TOOLING', 'TERM_ORIGIN', 'WEB', 'IMAGE_GEN', 'X_SEARCH', 'CODE_EXECUTION');

-- CreateEnum
CREATE TYPE "ToolIO" AS ENUM ('INPUT', 'OUTPUT');

-- CreateEnum
CREATE TYPE "ToolStatus" AS ENUM ('IN_PROGRESS', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "ToolCaller" AS ENUM ('DIRECT', 'PROGRAMMATIC');

-- CreateEnum
CREATE TYPE "SearchStrategy" AS ENUM ('FULLTEXT', 'SEMANTIC', 'DUAL');

-- AlterEnum
ALTER TYPE "MessageBlockType" ADD VALUE 'TOOL_USE';

-- CreateTable
CREATE TABLE "HmemSearchTool" (
    "id" TEXT NOT NULL,
    "toolUseId" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "searchTerms" TEXT,
    "scope" "HmemSearchScope" NOT NULL DEFAULT 'CURRENT_CONVERSATION',
    "conversationTitle" TEXT,
    "maxResults" INTEGER NOT NULL DEFAULT 5,
    "threshold" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "semanticCount" INTEGER,
    "fulltextCount" INTEGER,
    "overlapCount" INTEGER,
    "jaccardSimilarity" DOUBLE PRECISION,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HmemSearchTool_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HmemSearchToolResult" (
    "id" TEXT NOT NULL,
    "hmemSearchToolId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "strategy" "SearchStrategy" NOT NULL,
    "semanticScore" DOUBLE PRECISION,
    "semanticRank" INTEGER,
    "fulltextScore" DOUBLE PRECISION,
    "fulltextRank" INTEGER,
    "chunkId" TEXT,
    "provenanceId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "messageIdStart" TEXT,
    "messageIdEnd" TEXT,
    "chunkIndex" INTEGER NOT NULL,
    "ordinalStart" INTEGER NOT NULL,
    "ordinalEndExclusive" INTEGER NOT NULL,
    "conversationTitle" TEXT,
    "excerpt" TEXT NOT NULL,
    "tokenCount" INTEGER NOT NULL,
    "messageTimestampStart" TIMESTAMP(3) NOT NULL,
    "messageTimestampEnd" TIMESTAMP(3) NOT NULL,
    "providerModelsRaw" TEXT NOT NULL,
    "hasAttachments" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HmemSearchToolResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HmemGetChunkTool" (
    "id" TEXT NOT NULL,
    "toolUseId" TEXT NOT NULL,
    "mode" "HmemGetChunkMode" NOT NULL,
    "requestedChunkId" TEXT,
    "conversationId" TEXT,
    "ordinal" INTEGER,
    "direction" "HmemGetChunkDirection",
    "found" BOOLEAN,
    "reason" TEXT,
    "chunkId" TEXT,
    "chunkConversationId" TEXT,
    "conversationTitle" TEXT,
    "chunkIndex" INTEGER,
    "ordinalStart" INTEGER,
    "ordinalEndExclusive" INTEGER,
    "chunkedMessagesCount" INTEGER,
    "tokenCount" INTEGER,
    "chunkingState" "MemoryChunkingState",
    "providerModelsRaw" TEXT,
    "hasAttachments" BOOLEAN,
    "attachmentProvenanceIdsRaw" TEXT,
    "messageTimestampStart" TIMESTAMP(3),
    "messageTimestampEnd" TIMESTAMP(3),
    "transcript" TEXT,
    "previousChunkId" TEXT,
    "previousOrdinalStart" INTEGER,
    "previousOrdinalEndExclusive" INTEGER,
    "nextChunkId" TEXT,
    "nextOrdinalStart" INTEGER,
    "nextOrdinalEndExclusive" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HmemGetChunkTool_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LocalTooling" (
    "id" TEXT NOT NULL,
    "toolUseId" TEXT NOT NULL,
    "type" "LocalToolingType" NOT NULL,
    "path" TEXT,
    "query" TEXT,
    "literal" BOOLEAN,
    "maxResults" INTEGER,
    "startLine" INTEGER,
    "endLine" INTEGER,
    "maxDepth" INTEGER,
    "resolvedPath" TEXT,
    "content" TEXT,
    "truncated" BOOLEAN,
    "readStartLine" INTEGER,
    "readEndLine" INTEGER,
    "totalLines" INTEGER,
    "matchCount" INTEGER,
    "entryCount" INTEGER,
    "retryable" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LocalTooling_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LocalToolingResult" (
    "id" TEXT NOT NULL,
    "localToolingId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "path" TEXT NOT NULL,
    "line" INTEGER,
    "column" INTEGER,
    "text" TEXT,
    "kind" "LocalToolingEntryKind",
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LocalToolingResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessageCitation" (
    "id" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "messageBlockId" TEXT NOT NULL,
    "toolUseId" TEXT,
    "ordinal" INTEGER NOT NULL,
    "kind" "MessageCitationKind" NOT NULL,
    "offsetStart" INTEGER,
    "offsetEndExclusive" INTEGER,
    "citedText" TEXT,
    "title" TEXT,
    "url" TEXT,
    "attachmentId" TEXT,
    "sourceStart" INTEGER,
    "sourceEndExclusive" INTEGER,
    "sourceIndex" INTEGER,
    "providerFileId" TEXT,
    "source" TEXT,
    "encryptedIndex" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MessageCitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TermOriginTool" (
    "id" TEXT NOT NULL,
    "toolUseId" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "caseSensitive" BOOLEAN NOT NULL DEFAULT true,
    "wholeWord" BOOLEAN NOT NULL DEFAULT true,
    "maxResults" INTEGER NOT NULL DEFAULT 1,
    "matchCount" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TermOriginTool_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TermOriginToolResult" (
    "id" TEXT NOT NULL,
    "termOriginToolId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "firstUsedAt" TIMESTAMP(3) NOT NULL,
    "senderType" "SenderType" NOT NULL,
    "speaker" TEXT NOT NULL,
    "model" TEXT,
    "conversationId" TEXT NOT NULL,
    "messageOrdinal" INTEGER NOT NULL,
    "messageId" TEXT,
    "messageText" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TermOriginToolResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ToolUse" (
    "id" TEXT NOT NULL,
    "messageBlockId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL DEFAULT 0,
    "side" "ToolIO" NOT NULL,
    "toolKind" "ToolKind",
    "toolCallId" TEXT,
    "turnId" TEXT,
    "round" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "caller" "ToolCaller" NOT NULL DEFAULT 'DIRECT',
    "callerToolCallId" TEXT,
    "containerId" TEXT,
    "status" "ToolStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "payload" TEXT NOT NULL,
    "outputBytes" INTEGER,
    "errorCode" TEXT,
    "errorMessage" TEXT,
    "durationMs" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ToolUse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserStoreTool" (
    "id" TEXT NOT NULL,
    "toolUseId" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "maxResults" INTEGER NOT NULL DEFAULT 5,
    "filename" TEXT,
    "searchTerms" TEXT,
    "semanticThreshold" DOUBLE PRECISION,
    "semanticCount" INTEGER,
    "fulltextCount" INTEGER,
    "overlapCount" INTEGER,
    "jaccardSimilarity" DOUBLE PRECISION,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserStoreTool_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserStoreToolResult" (
    "id" TEXT NOT NULL,
    "userStoreToolId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "strategy" "SearchStrategy" NOT NULL,
    "semanticScore" DOUBLE PRECISION,
    "semanticRank" INTEGER,
    "fulltextScore" DOUBLE PRECISION,
    "fulltextRank" INTEGER,
    "matchedTerms" TEXT,
    "matchedSpans" TEXT,
    "chunkId" TEXT,
    "docId" TEXT,
    "chunkProvenanceId" TEXT,
    "provenanceId" TEXT,
    "chunkIndex" INTEGER,
    "content" TEXT,
    "tokenCount" INTEGER,
    "startOffset" INTEGER,
    "endOffset" INTEGER,
    "pageStartOffset" INTEGER,
    "pageEndOffset" INTEGER,
    "hasImages" BOOLEAN,
    "hasAnnots" BOOLEAN,
    "embeddingModel" TEXT,
    "attachmentId" TEXT,
    "conversationId" TEXT,
    "messageId" TEXT,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "docEmbeddingModel" TEXT NOT NULL,
    "originatingModel" TEXT,
    "originatingProvider" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserStoreToolResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "HmemSearchTool_toolUseId_key" ON "HmemSearchTool"("toolUseId");

-- CreateIndex
CREATE INDEX "HmemSearchToolResult_chunkId_idx" ON "HmemSearchToolResult"("chunkId");

-- CreateIndex
CREATE UNIQUE INDEX "HmemSearchToolResult_hmemSearchToolId_ordinal_key" ON "HmemSearchToolResult"("hmemSearchToolId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "HmemGetChunkTool_toolUseId_key" ON "HmemGetChunkTool"("toolUseId");

-- CreateIndex
CREATE INDEX "HmemGetChunkTool_chunkId_idx" ON "HmemGetChunkTool"("chunkId");

-- CreateIndex
CREATE UNIQUE INDEX "LocalTooling_toolUseId_key" ON "LocalTooling"("toolUseId");

-- CreateIndex
CREATE UNIQUE INDEX "LocalToolingResult_localToolingId_ordinal_key" ON "LocalToolingResult"("localToolingId", "ordinal");

-- CreateIndex
CREATE INDEX "MessageCitation_messageBlockId_ordinal_idx" ON "MessageCitation"("messageBlockId", "ordinal");

-- CreateIndex
CREATE INDEX "MessageCitation_toolUseId_idx" ON "MessageCitation"("toolUseId");

-- CreateIndex
CREATE INDEX "MessageCitation_attachmentId_idx" ON "MessageCitation"("attachmentId");

-- CreateIndex
CREATE UNIQUE INDEX "MessageCitation_messageId_ordinal_key" ON "MessageCitation"("messageId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "TermOriginTool_toolUseId_key" ON "TermOriginTool"("toolUseId");

-- CreateIndex
CREATE INDEX "TermOriginToolResult_messageId_idx" ON "TermOriginToolResult"("messageId");

-- CreateIndex
CREATE UNIQUE INDEX "TermOriginToolResult_termOriginToolId_ordinal_key" ON "TermOriginToolResult"("termOriginToolId", "ordinal");

-- CreateIndex
CREATE INDEX "ToolUse_toolCallId_side_idx" ON "ToolUse"("toolCallId", "side");

-- CreateIndex
CREATE INDEX "ToolUse_toolKind_createdAt_idx" ON "ToolUse"("toolKind", "createdAt");

-- CreateIndex
CREATE INDEX "ToolUse_turnId_round_idx" ON "ToolUse"("turnId", "round");

-- CreateIndex
CREATE INDEX "ToolUse_containerId_idx" ON "ToolUse"("containerId");

-- CreateIndex
CREATE UNIQUE INDEX "ToolUse_messageBlockId_ordinal_key" ON "ToolUse"("messageBlockId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "UserStoreTool_toolUseId_key" ON "UserStoreTool"("toolUseId");

-- CreateIndex
CREATE INDEX "UserStoreToolResult_chunkId_idx" ON "UserStoreToolResult"("chunkId");

-- CreateIndex
CREATE INDEX "UserStoreToolResult_docId_idx" ON "UserStoreToolResult"("docId");

-- CreateIndex
CREATE UNIQUE INDEX "UserStoreToolResult_userStoreToolId_ordinal_key" ON "UserStoreToolResult"("userStoreToolId", "ordinal");

-- AddForeignKey
ALTER TABLE "HmemSearchTool" ADD CONSTRAINT "HmemSearchTool_toolUseId_fkey" FOREIGN KEY ("toolUseId") REFERENCES "ToolUse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HmemSearchToolResult" ADD CONSTRAINT "HmemSearchToolResult_hmemSearchToolId_fkey" FOREIGN KEY ("hmemSearchToolId") REFERENCES "HmemSearchTool"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HmemSearchToolResult" ADD CONSTRAINT "HmemSearchToolResult_chunkId_fkey" FOREIGN KEY ("chunkId") REFERENCES "ConversationMemoryChunk"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HmemGetChunkTool" ADD CONSTRAINT "HmemGetChunkTool_toolUseId_fkey" FOREIGN KEY ("toolUseId") REFERENCES "ToolUse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HmemGetChunkTool" ADD CONSTRAINT "HmemGetChunkTool_chunkId_fkey" FOREIGN KEY ("chunkId") REFERENCES "ConversationMemoryChunk"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocalTooling" ADD CONSTRAINT "LocalTooling_toolUseId_fkey" FOREIGN KEY ("toolUseId") REFERENCES "ToolUse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocalToolingResult" ADD CONSTRAINT "LocalToolingResult_localToolingId_fkey" FOREIGN KEY ("localToolingId") REFERENCES "LocalTooling"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageCitation" ADD CONSTRAINT "MessageCitation_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageCitation" ADD CONSTRAINT "MessageCitation_messageBlockId_fkey" FOREIGN KEY ("messageBlockId") REFERENCES "MessageBlock"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageCitation" ADD CONSTRAINT "MessageCitation_toolUseId_fkey" FOREIGN KEY ("toolUseId") REFERENCES "ToolUse"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessageCitation" ADD CONSTRAINT "MessageCitation_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TermOriginTool" ADD CONSTRAINT "TermOriginTool_toolUseId_fkey" FOREIGN KEY ("toolUseId") REFERENCES "ToolUse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TermOriginToolResult" ADD CONSTRAINT "TermOriginToolResult_termOriginToolId_fkey" FOREIGN KEY ("termOriginToolId") REFERENCES "TermOriginTool"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TermOriginToolResult" ADD CONSTRAINT "TermOriginToolResult_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ToolUse" ADD CONSTRAINT "ToolUse_messageBlockId_fkey" FOREIGN KEY ("messageBlockId") REFERENCES "MessageBlock"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStoreTool" ADD CONSTRAINT "UserStoreTool_toolUseId_fkey" FOREIGN KEY ("toolUseId") REFERENCES "ToolUse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStoreToolResult" ADD CONSTRAINT "UserStoreToolResult_userStoreToolId_fkey" FOREIGN KEY ("userStoreToolId") REFERENCES "UserStoreTool"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserStoreToolResult" ADD CONSTRAINT "UserStoreToolResult_chunkId_fkey" FOREIGN KEY ("chunkId") REFERENCES "UserStoreDocChunk"("id") ON DELETE SET NULL ON UPDATE CASCADE;
