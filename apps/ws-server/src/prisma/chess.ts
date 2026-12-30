import type { PrismaDbService } from "@slipstream/db/factory";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  ChessEngineConfigUncheckedCreateInput,
  ChessMatchPlayerUncheckedCreateWithoutMatchInput,
  ChessPositionAnalysisUncheckedCreateInput,
  ChessTurnBlockCreateManyInput,
  ChessTurnRoundCreateManyInput,
  ChessTurnUncheckedCreateInput
} from "@slipstream/db/node/generated/models";
import type {
  ChessMatchSingleton,
  ChessPositionAnalysisSingleton,
  CTR,
  Rm
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import { PrismaConvoListService } from "@/prisma/convo-list.ts";
import type { PrismaFlexi } from "@/prisma/types.ts";

export type CreateChessPositionAnalysisParams = Rm<
  ChessPositionAnalysisUncheckedCreateInput,
  "id" | "createdAt" | "hintTurns"
>;

export type ChessMatchSeatParams = Rm<
  ChessMatchPlayerUncheckedCreateWithoutMatchInput,
  "id" | "color" | "createdAt" | "updatedAt" | "turns"
>;

export interface CreateChessMatchParams {
  matchId: string;
  userId: string;
  conversationId?: string | null;
  composition: $Enums.ChessMatchComposition;
  wordingVersion?: $Enums.ChessWordingVersion;
  startId: number;
  startFen: string;
  white: ChessMatchSeatParams;
  black: ChessMatchSeatParams;
}

export type ChessEngineConfigSettings = CTR<
  Rm<
    ChessEngineConfigUncheckedCreateInput,
    "id" | "createdAt" | "players" | "searches" | "analyses"
  >
>;

export type CreateChessTurnParams = Rm<
  ChessTurnUncheckedCreateInput,
  "id" | "createdAt" | "updatedAt" | "attempts"
>;

export interface ChessMatchFinish {
  status: Extract<$Enums.ChessMatchStatus, "FINISHED" | "STOPPED">;
  ending: $Enums.ChessEnding | null;
  winner: $Enums.ChessColor | null;
  pgn: string;
}

export interface SettleChessMoveParams {
  matchId: string;
  turnId: string;
  uci: string;
  san: string;
  fenAfter: string;
  ply: number;
  elapsedMs?: number | null;
  activeMs?: number | null;
  finish?: ChessMatchFinish;
}

export interface FinishChessMatchParams extends ChessMatchFinish {
  matchId: string;
  turnId?: string;
}

export type ChessTurnMoveFields = Rm<
  SettleChessMoveParams,
  "matchId" | "turnId" | "finish"
>;

export type ChessTurnRoundInput = Rm<
  ChessTurnRoundCreateManyInput,
  "id" | "attemptId" | "createdAt" | "updatedAt"
>;

export interface ChessTurnBlockInput extends Rm<
  ChessTurnBlockCreateManyInput,
  "id" | "attemptId" | "roundId" | "createdAt" | "updatedAt"
> {
  round: number;
}

export interface ChessTokenUsage {
  inputTokens?: number | null;
  outputTokens?: number | null;
  reasoningTokens?: number | null;
  cachedTokens?: number | null;
  totalTokens?: number | null;
}

export interface ChessSubmissionRecord {
  name: string;
  toolCallId?: string | null;
  caller?: $Enums.ChessToolCaller;
  callerToolCallId?: string | null;
  containerId?: string | null;
  input: string;
  output: string;
  status: Exclude<$Enums.ChessToolUseStatus, "IN_PROGRESS">;
  errorMessage?: string | null;
  move?: string | null;
  elapsedMs?: number | null;
}

export interface SettleChessTurnAttemptParams extends ChessTokenUsage {
  attemptId: string;
  turnId: string;
  matchId: string;
  outcome: $Enums.ChessAttemptOutcome;
  rejection?: $Enums.ChessRejection | null;
  reason?: string | null;
  submittedMove?: string | null;
  elapsedMs?: number | null;
  rounds: ChessTurnRoundInput[];
  blocks: ChessTurnBlockInput[];
  submissions: ChessSubmissionRecord[];
  move?: ChessTurnMoveFields;
  finish?: ChessMatchFinish;
}

export interface RecordChessToolParams {
  attemptId: string;
  turnId: string;
  type: $Enums.ChessToolType;
  name: string;
  toolCallId?: string | null;
  caller?: $Enums.ChessToolCaller;
  callerToolCallId?: string | null;
  containerId?: string | null;
  input: string;
  output: string;
  status: Exclude<$Enums.ChessToolUseStatus, "IN_PROGRESS">;
  errorCode?: string | null;
  errorMessage?: string | null;
  durationMs: number;
  elapsedMs?: number | null;
  move?: string | null;
  ply?: number | null;
  lineUci?: string | null;
  requestedDepth?: number | null;
  analysisId?: string | null;
  hint?: ChessTurnHintFields;
}

export interface ChessTurnHintFields {
  hintElapsedMs: number;
  hintUci: string | null;
  hintSan: string | null;
  hintDepth: number | null;
  hintAnalysisId: string;
}

export type ChessMatchContextUpsertRT = PrismaFlexi<
  "chessMatchContext",
  "upsert",
  { select: { id: true; matchCount: true } }
>;

export type CreateChessMatchRT = PrismaFlexi<
  "chessMatch",
  "create",
  { include: PrismaChessService["chessMatchInclude"] }
>;

export type FindChessMatchRT = PrismaFlexi<
  "chessMatch",
  "findUnique",
  { include: PrismaChessService["chessMatchInclude"] }
>;

export type StartChessMatchRT = PrismaFlexi<
  "chessMatch",
  "update",
  { include: PrismaChessService["chessMatchInclude"] }
>;

export type ChessTurnWithPlayerRT = PrismaFlexi<
  "chessTurn",
  "findUnique",
  { include: PrismaChessService["chessTurnInclude"] }
>;

export type ChessTurnAttemptRT = PrismaFlexi<"chessTurnAttempt", "create", {}>;

export type ChessTurnAttemptSettledRT = PrismaFlexi<
  "chessTurnAttempt",
  "update",
  {}
>;

export type ChessTurnRT = PrismaFlexi<"chessTurn", "create", {}>;

export type ChessMatchReviewRT = PrismaFlexi<
  "chessMatch",
  "findFirst",
  {
    include: {
      players: { include: { capabilities: true } };
      turns: { orderBy: { ordinal: "asc" } };
      analyses: {
        where: { purpose: "EVALUATION" };
        orderBy: [{ ply: "asc" }, { createdAt: "asc" }];
      };
    };
  }
>;

export type ChessEngineConfigIdRT = PrismaFlexi<
  "chessEngineConfig",
  "create",
  { select: { id: true } }
>;

export class PrismaChessService extends PrismaConvoListService {
  constructor(
    prisma: PrismaDbService,
    extractor: ExtractService,
    logger: LoggerService,
    videoGen: VideoGenValidation,
    isProd: boolean
  ) {
    super(prisma, extractor, logger, videoGen, isProd);
  }

  public get chessMatchInclude() {
    return { players: { include: { capabilities: true } } } as const;
  }

  public get chessTurnInclude() {
    return { player: { include: { capabilities: true } } } as const;
  }

  public async findChessMatch(matchId: string) {
    return (await this.prismaClient.chessMatch.findUnique({
      where: { id: matchId },
      include: this.chessMatchInclude
    })) satisfies FindChessMatchRT;
  }

  public async createChessMatch({
    matchId,
    userId,
    conversationId,
    composition,
    wordingVersion,
    startId,
    startFen,
    white,
    black
  }: CreateChessMatchParams) {
    return await this.prismaClient.$transaction(async pr => {
      const context = (await pr.chessMatchContext.upsert({
        where: { userId },
        create: { userId, matchCount: 1 },
        update: { matchCount: { increment: 1 } },
        select: { id: true, matchCount: true }
      })) satisfies ChessMatchContextUpsertRT;
      return (await pr.chessMatch.create({
        data: {
          id: matchId,
          userId,
          contextId: context.id,
          conversationId,
          ordinal: context.matchCount - 1,
          composition,
          wordingVersion,
          startId,
          startFen,
          currentFen: startFen,
          players: {
            create: [
              { ...white, color: "WHITE" },
              { ...black, color: "BLACK" }
            ]
          }
        },
        include: this.chessMatchInclude
      })) satisfies CreateChessMatchRT;
    });
  }

  public async startChessMatch(matchId: string) {
    return (await this.prismaClient.chessMatch.update({
      where: { id: matchId },
      data: { status: "IN_PROGRESS", startedAt: new Date(Date.now()) },
      include: this.chessMatchInclude
    })) satisfies StartChessMatchRT;
  }

  public async pauseChessMatch(
    matchId: string,
    pausedReason: $Enums.ChessPausedReason
  ) {
    return (await this.prismaClient.chessMatch.update({
      where: { id: matchId },
      data: { status: "PAUSED", pausedReason, pausedAt: new Date(Date.now()) },
      include: this.chessMatchInclude
    })) satisfies StartChessMatchRT;
  }

  public async findChessTurn(matchId: string, ordinal: number) {
    return (await this.prismaClient.chessTurn.findUnique({
      where: { matchId_ordinal: { matchId, ordinal } }
    })) satisfies ChessTurnRT | null;
  }

  public async createChessTurn(params: CreateChessTurnParams) {
    return (await this.prismaClient.chessTurn.create({
      data: params
    })) satisfies ChessTurnRT;
  }

  public async settleChessMove({
    matchId,
    turnId,
    uci,
    san,
    fenAfter,
    ply,
    elapsedMs,
    activeMs,
    finish
  }: SettleChessMoveParams) {
    return await this.prismaClient.$transaction(async pr => {
      const settledAt = new Date(Date.now());
      const turn = (await pr.chessTurn.update({
        where: { id: turnId },
        data: { uci, san, fenAfter, elapsedMs, activeMs, settledAt }
      })) satisfies ChessTurnRT;
      const match = (await pr.chessMatch.update({
        where: { id: matchId },
        data: {
          currentFen: fenAfter,
          ply,
          status: finish?.status,
          ending: finish?.ending,
          winner: finish?.winner,
          pgn: finish?.pgn,
          endedAt: typeof finish === "undefined" ? undefined : settledAt
        },
        include: this.chessMatchInclude
      })) satisfies StartChessMatchRT;
      return { turn, match } as const;
    });
  }

  public async finishChessMatch({
    matchId,
    turnId,
    status,
    ending,
    winner,
    pgn
  }: FinishChessMatchParams) {
    return await this.prismaClient.$transaction(async pr => {
      const endedAt = new Date(Date.now());
      if (typeof turnId !== "undefined") {
        await pr.chessTurn.update({
          where: { id: turnId },
          data: { settledAt: endedAt }
        });
      }
      return (await pr.chessMatch.update({
        where: { id: matchId },
        data: { status, ending, winner, pgn, endedAt },
        include: this.chessMatchInclude
      })) satisfies StartChessMatchRT;
    });
  }

  public async findChessMatchReview(matchId: string, userId: string) {
    const match = (await this.prismaClient.chessMatch.findFirst({
      where: { id: matchId, userId },
      include: {
        ...this.chessMatchInclude,
        turns: { orderBy: { ordinal: "asc" } },
        analyses: {
          where: { purpose: "EVALUATION" },
          orderBy: [{ ply: "asc" }, { createdAt: "asc" }]
        }
      }
    })) satisfies ChessMatchReviewRT;
    if (match === null) return null;
    const { analyses, players, ...rest } = match;
    return {
      ...rest,
      players: players.map(({ capabilities, ...player }) => ({
        ...player,
        capabilities: capabilities ?? undefined
      })),
      analyses: analyses.map(a => this.chessAnalysisBigIntToNum(a))
    } satisfies ChessMatchSingleton<true>;
  }

  private chessAnalysisBigIntToNum(
    row: ChessPositionAnalysisSingleton<true | false>
  ) {
    return {
      ...row,
      nodes: row.nodes === null ? null : Number(row.nodes)
    } satisfies ChessPositionAnalysisSingleton<true>;
  }

  public async findChessTurnWithPlayer(turnId: string) {
    return (await this.prismaClient.chessTurn.findUnique({
      where: { id: turnId },
      include: this.chessTurnInclude
    })) satisfies ChessTurnWithPlayerRT;
  }

  public async createChessTurnAttempt(turnId: string) {
    return await this.prismaClient.$transaction(async pr => {
      const attempt = await pr.chessTurnAttempt.count({ where: { turnId } });
      return (await pr.chessTurnAttempt.create({
        data: { turnId, attempt }
      })) satisfies ChessTurnAttemptRT;
    });
  }

  public async recordChessTool({
    attemptId,
    turnId,
    type,
    name,
    toolCallId,
    caller,
    callerToolCallId,
    containerId,
    input,
    output,
    status,
    errorCode,
    errorMessage,
    durationMs,
    elapsedMs,
    move,
    ply,
    lineUci,
    requestedDepth,
    analysisId,
    hint
  }: RecordChessToolParams) {
    return await this.prismaClient.$transaction(async pr => {
      const call = await pr.chessToolUse.create({
        data: {
          attemptId,
          side: "INPUT",
          toolCallId,
          name,
          caller,
          callerToolCallId,
          containerId,
          status,
          payload: input,
          errorCode,
          errorMessage,
          durationMs,
          tool: {
            create: {
              type,
              turnId,
              elapsedMs,
              move,
              ply,
              lineUci,
              requestedDepth,
              analysisId
            }
          }
        },
        include: { tool: true }
      });
      const result = await pr.chessToolUse.create({
        data: {
          attemptId,
          side: "OUTPUT",
          toolCallId,
          name,
          caller,
          callerToolCallId,
          containerId,
          status,
          payload: output,
          errorCode,
          errorMessage,
          durationMs
        }
      });
      const firstHint =
        typeof hint === "undefined"
          ? 0
          : (
              await pr.chessTurn.updateMany({
                where: { id: turnId, hintUsedAt: null },
                data: { hintUsedAt: new Date(Date.now()), ...hint }
              })
            ).count;
      return { call, result, firstHint: firstHint === 1 } as const;
    });
  }

  public async settleChessTurnAttempt({
    attemptId,
    turnId,
    matchId,
    outcome,
    rejection,
    reason,
    submittedMove,
    elapsedMs,
    inputTokens,
    outputTokens,
    reasoningTokens,
    cachedTokens,
    totalTokens,
    rounds,
    blocks,
    submissions,
    move,
    finish
  }: SettleChessTurnAttemptParams) {
    return await this.prismaClient.$transaction(async pr => {
      const settledAt = new Date(Date.now());
      const attempt = (await pr.chessTurnAttempt.update({
        where: { id: attemptId },
        data: {
          outcome,
          rejection,
          reason,
          submittedMove,
          elapsedMs,
          inputTokens,
          outputTokens,
          reasoningTokens,
          cachedTokens,
          totalTokens,
          settledAt
        }
      })) satisfies ChessTurnAttemptSettledRT;

      const savedRounds = await pr.chessTurnRound.createManyAndReturn({
        data: rounds.map(r => ({ ...r, attemptId })),
        select: { id: true, round: true }
      });
      const roundIds = new Map(savedRounds.map(r => [r.round, r.id]));
      const blockRows = Array.of<ChessTurnBlockCreateManyInput>();
      for (const { round, ...block } of blocks) {
        const roundId = roundIds.get(round);
        if (typeof roundId === "undefined")
          throw new Error(
            `[settleChessTurnAttempt]: block ${block.ordinal} names round ${round}, which attempt ${attemptId} has no row for`
          );
        blockRows.push({ ...block, attemptId, roundId });
      }
      const savedBlocks = await pr.chessTurnBlock.createManyAndReturn({
        data: blockRows,
        select: { id: true, type: true, callId: true }
      });

      for (const submission of submissions) {
        await pr.chessToolUse.create({
          data: {
            attemptId,
            side: "INPUT",
            toolCallId: submission.toolCallId,
            name: submission.name,
            caller: submission.caller,
            callerToolCallId: submission.callerToolCallId,
            containerId: submission.containerId,
            status: submission.status,
            payload: submission.input,
            errorMessage: submission.errorMessage,
            tool: {
              create: {
                type: "SUBMIT_ACTION",
                turnId,
                elapsedMs: submission.elapsedMs,
                move: submission.move
              }
            }
          }
        });
        await pr.chessToolUse.create({
          data: {
            attemptId,
            side: "OUTPUT",
            toolCallId: submission.toolCallId,
            name: submission.name,
            caller: submission.caller,
            callerToolCallId: submission.callerToolCallId,
            containerId: submission.containerId,
            status: submission.status,
            payload: submission.output,
            errorMessage: submission.errorMessage
          }
        });
      }

      // a tool use is written when its call happens, before its block exists
      for (const block of savedBlocks) {
        if (block.callId === null) continue;
        else if (block.type === "FUNCTION_CALLED")
          await pr.chessToolUse.updateMany({
            where: {
              attemptId,
              toolCallId: block.callId,
              side: "INPUT",
              turnBlockId: null
            },
            data: { turnBlockId: block.id }
          });
        else if (block.type === "FUNCTION_OUTPUT")
          await pr.chessToolUse.updateMany({
            where: {
              attemptId,
              toolCallId: block.callId,
              side: "OUTPUT",
              turnBlockId: null
            },
            data: { turnBlockId: block.id }
          });
      }

      const turn =
        typeof move === "undefined" && typeof finish === "undefined"
          ? undefined
          : ((await pr.chessTurn.update({
              where: { id: turnId },
              data: {
                uci: move?.uci,
                san: move?.san,
                fenAfter: move?.fenAfter,
                elapsedMs: move?.elapsedMs,
                activeMs: move?.activeMs,
                settledAt
              }
            })) satisfies ChessTurnRT);
      const match =
        typeof move === "undefined" && typeof finish === "undefined"
          ? undefined
          : ((await pr.chessMatch.update({
              where: { id: matchId },
              data: {
                currentFen: move?.fenAfter,
                ply: move?.ply,
                status: finish?.status,
                ending: finish?.ending,
                winner: finish?.winner,
                pgn: finish?.pgn,
                endedAt: typeof finish === "undefined" ? undefined : settledAt
              },
              include: this.chessMatchInclude
            })) satisfies StartChessMatchRT);

      return {
        attempt,
        turn,
        match,
        rounds: savedRounds.length,
        blocks: savedBlocks.length
      } as const;
    });
  }

  public async findOrCreateChessEngineConfig(
    settings: ChessEngineConfigSettings
  ) {
    const existing = await this.prismaClient.chessEngineConfig.findFirst({
      where: settings,
      orderBy: { createdAt: "asc" },
      select: { id: true }
    });
    if (existing !== null) return existing satisfies ChessEngineConfigIdRT;
    return (await this.prismaClient.chessEngineConfig.create({
      data: settings,
      select: { id: true }
    })) satisfies ChessEngineConfigIdRT;
  }

  public async findChessPositionAnalysis(
    matchId: string,
    ply: number,
    purpose: $Enums.ChessAnalysisPurpose,
    depth?: number
  ) {
    const row = (await this.prismaClient.chessPositionAnalysis.findFirst({
      where: { matchId, ply, purpose, depth },
      orderBy: { createdAt: "asc" }
    })) satisfies PrismaFlexi<"chessPositionAnalysis", "findFirst", {}>;
    if (row === null) return null;
    return this.chessAnalysisBigIntToNum(row);
  }

  public async createChessPositionAnalysis(
    params: CreateChessPositionAnalysisParams
  ) {
    return this.chessAnalysisBigIntToNum(
      await this.prismaClient.chessPositionAnalysis.create({ data: params })
    );
  }
}
