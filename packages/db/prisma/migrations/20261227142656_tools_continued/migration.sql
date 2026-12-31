/*
  Warnings:

  - The values [WEB] on the enum `ToolKind` will be removed. If these variants are still used in the database, this will fail.

*/
-- CreateEnum
CREATE TYPE "WebFetchAction" AS ENUM ('FETCH', 'FIND_IN_PAGE');

-- AlterEnum
BEGIN;
CREATE TYPE "ToolKind_new" AS ENUM ('HMEM_SEARCH', 'HMEM_GET_CHUNK', 'USER_STORE', 'LOCAL_TOOLING', 'TERM_ORIGIN', 'WEB_SEARCH', 'WEB_FETCH', 'IMAGE_GEN', 'X_SEARCH', 'CODE_EXECUTION');
ALTER TABLE "ToolUse" ALTER COLUMN "toolKind" TYPE "ToolKind_new" USING ("toolKind"::text::"ToolKind_new");
ALTER TYPE "ToolKind" RENAME TO "ToolKind_old";
ALTER TYPE "ToolKind_new" RENAME TO "ToolKind";
DROP TYPE "public"."ToolKind_old";
COMMIT;

-- AlterEnum
ALTER TYPE "ToolStatus" ADD VALUE 'INCOMPLETE';

-- CreateTable
CREATE TABLE "WebFetchTool" (
    "id" TEXT NOT NULL,
    "toolUseId" TEXT NOT NULL,
    "action" "WebFetchAction" NOT NULL,
    "urls" TEXT,
    "pattern" TEXT,
    "resultCount" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebFetchTool_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebFetchToolResult" (
    "id" TEXT NOT NULL,
    "webFetchToolId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "url" TEXT,
    "status" TEXT,
    "title" TEXT,
    "snippet" TEXT,
    "content" TEXT,
    "contentMediaType" TEXT,
    "retrievedAt" TIMESTAMP(3),
    "citationsEnabled" BOOLEAN,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebFetchToolResult_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebSearchTool" (
    "id" TEXT NOT NULL,
    "toolUseId" TEXT NOT NULL,
    "queries" TEXT,
    "searchType" TEXT,
    "city" TEXT,
    "region" TEXT,
    "country" TEXT,
    "timezone" TEXT,
    "searchContextSize" TEXT,
    "imageUnderstanding" BOOLEAN,
    "resultCount" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebSearchTool_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebSearchToolResult" (
    "id" TEXT NOT NULL,
    "webSearchToolId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "url" TEXT,
    "title" TEXT,
    "snippet" TEXT,
    "pageAge" TEXT,
    "encryptedContentBytes" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebSearchToolResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WebFetchTool_toolUseId_key" ON "WebFetchTool"("toolUseId");

-- CreateIndex
CREATE INDEX "WebFetchToolResult_url_idx" ON "WebFetchToolResult"("url");

-- CreateIndex
CREATE UNIQUE INDEX "WebFetchToolResult_webFetchToolId_ordinal_key" ON "WebFetchToolResult"("webFetchToolId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "WebSearchTool_toolUseId_key" ON "WebSearchTool"("toolUseId");

-- CreateIndex
CREATE INDEX "WebSearchToolResult_url_idx" ON "WebSearchToolResult"("url");

-- CreateIndex
CREATE UNIQUE INDEX "WebSearchToolResult_webSearchToolId_ordinal_key" ON "WebSearchToolResult"("webSearchToolId", "ordinal");

-- AddForeignKey
ALTER TABLE "WebFetchTool" ADD CONSTRAINT "WebFetchTool_toolUseId_fkey" FOREIGN KEY ("toolUseId") REFERENCES "ToolUse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebFetchToolResult" ADD CONSTRAINT "WebFetchToolResult_webFetchToolId_fkey" FOREIGN KEY ("webFetchToolId") REFERENCES "WebFetchTool"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebSearchTool" ADD CONSTRAINT "WebSearchTool_toolUseId_fkey" FOREIGN KEY ("toolUseId") REFERENCES "ToolUse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebSearchToolResult" ADD CONSTRAINT "WebSearchToolResult_webSearchToolId_fkey" FOREIGN KEY ("webSearchToolId") REFERENCES "WebSearchTool"("id") ON DELETE CASCADE ON UPDATE CASCADE;
