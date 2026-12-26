-- AlterTable
ALTER TABLE "ChessEngineSearch" ALTER COLUMN "principalVarUci" DROP NOT NULL,
ALTER COLUMN "principalVarUci" DROP DEFAULT,
ALTER COLUMN "principalVarUci" SET DATA TYPE TEXT;

-- AlterTable
ALTER TABLE "ChessPositionAnalysis" ALTER COLUMN "principalVarUci" DROP NOT NULL,
ALTER COLUMN "principalVarUci" DROP DEFAULT,
ALTER COLUMN "principalVarUci" SET DATA TYPE TEXT,
ALTER COLUMN "principalVarSan" DROP NOT NULL,
ALTER COLUMN "principalVarSan" DROP DEFAULT,
ALTER COLUMN "principalVarSan" SET DATA TYPE TEXT;
