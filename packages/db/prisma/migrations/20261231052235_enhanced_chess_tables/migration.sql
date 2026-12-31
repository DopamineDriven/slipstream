-- CreateEnum
CREATE TYPE "ChessTimeControl" AS ENUM ('BULLET_1_0', 'BLITZ_3_0', 'BLITZ_5_0', 'RAPID_10_0', 'UNLIMITED');

-- AlterEnum
ALTER TYPE "ChessEnding" ADD VALUE 'TIMEOUT';

-- AlterEnum
ALTER TYPE "ChessRoundEnding" ADD VALUE 'TIMED_OUT';

-- AlterEnum
ALTER TYPE "ChessToolType" ADD VALUE 'CLOCK';

-- AlterTable
ALTER TABLE "ChessMatch" ADD COLUMN     "baseMs" DOUBLE PRECISION,
ADD COLUMN     "incrementMs" DOUBLE PRECISION,
ADD COLUMN     "timeControl" "ChessTimeControl" NOT NULL DEFAULT 'UNLIMITED';

-- AlterTable
ALTER TABLE "ChessMatchPlayer" ADD COLUMN     "clockMs" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "ChessTool" ADD COLUMN     "clockMs" DOUBLE PRECISION;

-- AlterTable
ALTER TABLE "ChessTurn" ADD COLUMN     "clockMs" DOUBLE PRECISION;
