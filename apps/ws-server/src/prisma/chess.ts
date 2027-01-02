import type { ChessSettledTurn } from "@/chess-engine/types.ts";
import type { ExtractService } from "@/extract/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { PrismaFlexi } from "@/prisma/types.ts";
import type { WebSocket } from "ws";
import { PrismaConvoListService } from "@/prisma/convo-list.ts";
import type { PrismaDbService } from "@slipstream/db/factory";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  ChessEngineConfigUncheckedCreateInput,
  ChessMatchPlayerUncheckedCreateWithoutMatchInput,
  ChessPositionAnalysisUncheckedCreateInput,
  ChessToolUncheckedCreateWithoutToolUseInput,
  ChessTurnBlockCreateManyInput,
  ChessTurnRoundCreateManyInput,
  ChessTurnUncheckedCreateInput
} from "@slipstream/db/node/generated/models";
import type {
  ChessMatchSingleton,
  ChessPositionAnalysisSingleton,
  ChessServerToClientMap,
  ChessServerToClientRecord,
  ChessToolUseSingleton,
  ChessTurnSingleton,
  CTR,
  Rm
} from "@slipstream/types";
import type { VideoGenValidation } from "@slipstream/video-gen";

export type CreateChessPositionAnalysisParams = Rm<
  ChessPositionAnalysisUncheckedCreateInput,
  "id" | "createdAt" | "hintTurns"
>;

/** what a search says of a position: every column of its row but where and why it was searched */
export type ChessPositionAnalysisFields = Rm<
  CreateChessPositionAnalysisParams,
  "matchId" | "engineConfigId" | "ply" | "fen" | "purpose"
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
  timeControl?: $Enums.ChessTimeControl;
  baseMs?: number | null;
  incrementMs?: number | null;
  allowCodeExecution: boolean;
  allowPTC: boolean;
  white: ChessMatchSeatParams;
  black: ChessMatchSeatParams;
}

export type ChessEngineConfigSettings = CTR<
  Rm<
    ChessEngineConfigUncheckedCreateInput,
    "id" | "createdAt" | "players" | "analyses"
  >
>;

export type CreateChessTurnParams = Rm<
  ChessTurnUncheckedCreateInput,
  "id" | "createdAt" | "updatedAt" | "blocks" | "rounds"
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
  "id" | "turnId" | "createdAt" | "updatedAt"
>;

export type ChessTurnBlockInput = Rm<
  ChessTurnBlockCreateManyInput,
  "id" | "turnId" | "createdAt" | "updatedAt"
>;

export interface ChessTokenUsage {
  inputTokens?: number | null;
  outputTokens?: number | null;
  reasoningTokens?: number | null;
  cachedTokens?: number | null;
  totalTokens?: number | null;
}

export type ChessToolDetail = Rm<
  ChessToolUncheckedCreateWithoutToolUseInput,
  "id" | "turnId" | "createdAt" | "updatedAt"
>;

/** one call and its result: a TOOL_USE block holding an INPUT row and an OUTPUT row */
export interface ChessToolUseRecord {
  ordinal: number;
  round?: number | null;
  startedAt?: Date | null;
  endedAt?: Date | null;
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
  durationMs?: number;
  /** set for one of chess's own tools; a provider's tool has no typed row */
  tool?: ChessToolDetail;
}

export interface SettleChessTurnProposalParams {
  turnId: string;
  matchId: string;
  rounds: ChessTurnRoundInput[];
  blocks: ChessTurnBlockInput[];
  toolUses: ChessToolUseRecord[];
  move?: ChessTurnMoveFields;
  finish?: ChessMatchFinish;
  /** timed match: the mover's clock once this try settled */
  clock?: ChessClockWrite;
}

export interface ChessClockWrite {
  playerId: string;
  clockMs: number;
}

export interface RecordChessToolParams extends ChessToolUseRecord {
  turnId: string;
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

export type ChessTurnRT = PrismaFlexi<"chessTurn", "create", {}>;

export type ChessMatchReviewRT = PrismaFlexi<
  "chessMatch",
  "findFirst",
  {
    include: {
      players: { include: { capabilities: true } };
      turns: {
        orderBy: { ordinal: "asc" };
        include: PrismaChessService["chessTurnRecordInclude"];
      };
      analyses: {
        where: { purpose: "EVALUATION" };
        orderBy: [{ ply: "asc" }, { createdAt: "asc" }];
      };
    };
  }
>;

export type ChessTurnRecordRT = PrismaFlexi<
  "chessTurn",
  "findUnique",
  { include: PrismaChessService["chessTurnRecordInclude"] }
>;

export type ChessToolBlockRT = PrismaFlexi<
  "chessTurnBlock",
  "create",
  { include: PrismaChessService["chessToolBlockInclude"] }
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

  public chessWsEvent<
    const V extends keyof ChessServerToClientRecord =
      keyof ChessServerToClientRecord
  >(type: V, ev: ChessServerToClientMap<V, true>, ws: WebSocket) {
    ws.send(JSON.stringify({ ...ev, type }));
  }

  /** S→C: a settled turn's frames, in order: stored tool blocks, the turn, what the match does next, the new position's evaluation */
  public async chessSettledWsEvents(
    settled: ChessSettledTurn,
    {
      matchId,
      turnId,
      ply,
      color
    }: {
      matchId: string;
      turnId: string;
      ply: number;
      color: $Enums.ChessColor;
    },
    ws: WebSocket
  ) {
    // what was stored at settle and not sent while the turn ran: the submitted action, a program, a call left unrun
    for (const block of settled.toolBlocks) {
      this.chessWsEvent(
        "chess_turn_chunk",
        {
          matchId,
          turnId,
          ply,
          color,
          block: {
            type: "TOOL_USE",
            content: "",
            ordinal: block.ordinal,
            round: block.round ?? undefined,
            durationMs: block.durationMs ?? 0,
            toolUses: this.chessToolUsesToSingleton(block.toolUses)
          }
        },
        ws
      );
    }
    if (settled.record !== null) {
      this.chessWsEvent(
        "chess_turn_response",
        { matchId, turn: settled.record, snapshot: settled.snapshot },
        ws
      );
    }

    if (settled.next === "finished") {
      if (settled.match.ending === null) return;
      this.chessWsEvent(
        "chess_match_finished",
        {
          matchId,
          status: "FINISHED",
          ending: settled.match.ending,
          winner: settled.match.winner,
          pgn: settled.match.pgn ?? "",
          endedAt: settled.match.endedAt?.getTime() ?? Date.now()
        },
        ws
      );
    } else if (settled.next === "canceled") {
      this.chessWsEvent(
        "chess_match_canceled",
        {
          matchId,
          status: "STOPPED",
          pgn: settled.match.pgn ?? "",
          endedAt: settled.match.endedAt?.getTime() ?? Date.now()
        },
        ws
      );
    } else if (settled.next === "interrupted") {
      this.chessWsEvent(
        "chess_match_interrupted",
        {
          matchId,
          turnId,
          status: "PAUSED",
          pausedReason: "ERROR",
          message: settled.message,
          pausedAt: settled.match.pausedAt?.getTime() ?? Date.now()
        },
        ws
      );
    } else if (settled.next === "paused") {
      // USER_DRIVEN: socket open
      if (settled.match.pausedReason === "USER_DRIVEN") {
        this.chessWsEvent(
          "chess_match_paused",
          {
            matchId,
            status: "PAUSED",
            pausedReason: "USER_DRIVEN",
            pausedAt: settled.match.pausedAt?.getTime() ?? Date.now()
          },
          ws
        );
      }
    } else {
      // S→C: next turn ready
      this.chessWsEvent(
        "chess_turn_ready",
        {
          matchId,
          color: settled.color,
          ply: settled.ply,
          clocks: settled.clocks
        },
        ws
      );
    }

    // S→C: the new position's evaluation, at depth 12 and again when its search ends
    if (typeof settled.evaluation !== "undefined") {
      const first = await settled.evaluation.first;
      if (first.ok) {
        this.chessWsEvent(
          "chess_evaluation",
          { matchId, analysis: first.row },
          ws
        );
      }
      const last = await settled.evaluation.last;
      // a search with one result gives the same one twice
      if (last.ok && last !== first) {
        this.chessWsEvent(
          "chess_evaluation",
          { matchId, analysis: last.row },
          ws
        );
      }
    }
  }

  public get chessMatchInclude() {
    return { players: { include: { capabilities: true } } } as const;
  }

  public get chessTurnInclude() {
    return { player: { include: { capabilities: true } } } as const;
  }

  public get chessToolBlockInclude() {
    return {
      toolUses: { orderBy: { ordinal: "asc" }, include: { tool: true } }
    } as const;
  }

  /** a turn with everything it holds: blocks in order, their tool rows, its requests */
  public get chessTurnRecordInclude() {
    return {
      blocks: {
        orderBy: { ordinal: "asc" },
        include: this.chessToolBlockInclude
      },
      rounds: { orderBy: { round: "asc" } }
    } as const;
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
    timeControl,
    baseMs,
    incrementMs,
    allowCodeExecution,
    allowPTC,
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
          timeControl,
          baseMs,
          incrementMs,
          allowCodeExecution,
          allowPTC,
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

  public async resumeChessMatch(matchId: string) {
    return (await this.prismaClient.chessMatch.update({
      where: { id: matchId },
      data: { status: "IN_PROGRESS", pausedReason: null, pausedAt: null },
      include: this.chessMatchInclude
    })) satisfies StartChessMatchRT;
  }

  /** the owner's most recent match that has not ended, if there is one */
  public async findUnfinishedChessMatchId(userId: string) {
    const match = await this.prismaClient.chessMatch.findFirst({
      where: {
        userId,
        deletedAt: null,
        status: { in: ["QUEUED", "IN_PROGRESS", "PAUSED"] }
      },
      orderBy: { createdAt: "desc" },
      select: { id: true }
    });
    return match?.id ?? null;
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
        turns: {
          orderBy: { ordinal: "asc" },
          include: this.chessTurnRecordInclude
        },
        analyses: {
          where: { purpose: "EVALUATION" },
          orderBy: [{ ply: "asc" }, { createdAt: "asc" }]
        }
      }
    })) satisfies ChessMatchReviewRT;
    if (match === null) return null;
    const { analyses, players, turns, ...rest } = match;
    return {
      ...rest,
      players: players.map(({ capabilities, ...player }) => ({
        ...player,
        capabilities: capabilities ?? undefined
      })),
      turns: turns.map(turn => this.chessTurnToSingleton(turn)),
      analyses: analyses.map(a => this.chessAnalysisBigIntToNum(a))
    } satisfies ChessMatchSingleton<true>;
  }

  public chessMatchToSingleton(match: CreateChessMatchRT) {
    const { players, ...rest } = match;
    return {
      ...rest,
      players: players.map(({ capabilities, ...player }) => ({
        ...player,
        capabilities: capabilities ?? undefined
      }))
    } satisfies ChessMatchSingleton<true>;
  }

  public chessToolUsesToSingleton(uses: ChessToolBlockRT["toolUses"]) {
    return uses.map(({ tool, ...use }) => ({
      ...use,
      tool: tool ?? undefined
    })) satisfies ChessToolUseSingleton<true>[];
  }

  private chessTurnToSingleton(turn: NonNullable<ChessTurnRecordRT>) {
    const { blocks, ...rest } = turn;
    return {
      ...rest,
      blocks: blocks.map(({ toolUses, ...block }) => ({
        ...block,
        toolUses: this.chessToolUsesToSingleton(toolUses)
      }))
    } satisfies ChessTurnSingleton<true>;
  }

  /** a turn as stored, for the frame that says it ended */
  public async findChessTurnRecord(turnId: string) {
    const turn = (await this.prismaClient.chessTurn.findUnique({
      where: { id: turnId },
      include: this.chessTurnRecordInclude
    })) satisfies ChessTurnRecordRT;
    if (turn === null) return null;
    return this.chessTurnToSingleton(turn);
  }

  private chessAnalysisBigIntToNum(
    row: ChessPositionAnalysisSingleton<true | false>
  ) {
    return {
      ...row,
      nodes: row.nodes === null ? null : Number(row.nodes),
      tbHits: row.tbHits === null ? null : Number(row.tbHits)
    } satisfies ChessPositionAnalysisSingleton<true>;
  }

  public async findChessTurnWithPlayer(turnId: string) {
    return (await this.prismaClient.chessTurn.findUnique({
      where: { id: turnId },
      include: this.chessTurnInclude
    })) satisfies ChessTurnWithPlayerRT;
  }

  /** where the next block and the next request of a turn are numbered from */
  public async findChessTurnOffsets(turnId: string) {
    const [blocks, rounds] = await Promise.all([
      this.prismaClient.chessTurnBlock.aggregate({
        where: { turnId },
        _max: { ordinal: true, round: true }
      }),
      this.prismaClient.chessTurnRound.aggregate({
        where: { turnId },
        _max: { round: true }
      })
    ]);
    return {
      blockOffset: (blocks._max.ordinal ?? -1) + 1,
      roundOffset:
        Math.max(blocks._max.round ?? -1, rounds._max.round ?? -1) + 1
    } as const;
  }

  public async recordChessTool({
    turnId,
    ordinal,
    round,
    startedAt,
    endedAt,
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
    tool,
    hint
  }: RecordChessToolParams) {
    return await this.prismaClient.$transaction(async pr => {
      const opened = startedAt ?? undefined;
      const closed = endedAt ?? new Date(Date.now());
      const block = (await pr.chessTurnBlock.create({
        data: {
          turnId,
          ordinal,
          round,
          type: "TOOL_USE",
          content: "",
          durationMs:
            typeof opened === "undefined"
              ? durationMs
              : Math.max(0, closed.getTime() - opened.getTime()),
          startedAt: opened,
          endedAt: closed,
          toolUses: {
            create: [
              {
                ordinal: 0,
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
                tool:
                  typeof tool === "undefined"
                    ? undefined
                    : { create: { ...tool, turnId } }
              },
              {
                ordinal: 1,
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
            ]
          }
        },
        include: this.chessToolBlockInclude
      })) satisfies ChessToolBlockRT;
      const firstHint =
        typeof hint === "undefined"
          ? 0
          : (
              await pr.chessTurn.updateMany({
                where: { id: turnId, hintUsedAt: null },
                data: { hintUsedAt: new Date(Date.now()), ...hint }
              })
            ).count;
      return {
        block,
        toolUses: this.chessToolUsesToSingleton(block.toolUses),
        firstHint: firstHint === 1
      } as const;
    });
  }

  public async settleChessTurnProposal({
    turnId,
    matchId,
    rounds,
    blocks,
    toolUses,
    move,
    finish,
    clock
  }: SettleChessTurnProposalParams) {
    return await this.prismaClient.$transaction(async pr => {
      const settledAt = new Date(Date.now());
      const savedRounds = await pr.chessTurnRound.createMany({
        data: rounds.map(r => ({ ...r, turnId }))
      });
      const savedBlocks = await pr.chessTurnBlock.createMany({
        data: blocks.map(b => ({ ...b, turnId }))
      });

      // a use always has a block, so the two are written together
      const toolBlocks = Array.of<ChessToolBlockRT>();
      for (const {
        ordinal,
        round,
        startedAt,
        endedAt,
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
        tool
      } of toolUses) {
        const opened = startedAt ?? undefined;
        const closed = endedAt ?? settledAt;
        const block = (await pr.chessTurnBlock.create({
          data: {
            turnId,
            ordinal,
            round,
            type: "TOOL_USE",
            content: "",
            durationMs:
              typeof opened === "undefined"
                ? durationMs
                : Math.max(0, closed.getTime() - opened.getTime()),
            startedAt: opened,
            endedAt: closed,
            toolUses: {
              create: [
                {
                  ordinal: 0,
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
                  tool:
                    typeof tool === "undefined"
                      ? undefined
                      : { create: { ...tool, turnId } }
                },
                {
                  ordinal: 1,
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
              ]
            }
          },
          include: this.chessToolBlockInclude
        })) satisfies ChessToolBlockRT;
        toolBlocks.push(block);
      }

      // written before the match is read back, so its players carry the clock
      if (typeof clock !== "undefined")
        await pr.chessMatchPlayer.update({
          where: { id: clock.playerId },
          data: { clockMs: clock.clockMs }
        });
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
                clockMs: clock?.clockMs,
                settledAt
              }
            })) satisfies ChessTurnRT);
      const match =
        typeof move === "undefined" && typeof finish === "undefined"
          ? typeof clock === "undefined"
            ? undefined
            : // a failed try on a clock: the match as it stands, with the clock just written
              ((await pr.chessMatch.findUniqueOrThrow({
                where: { id: matchId },
                include: this.chessMatchInclude
              })) satisfies StartChessMatchRT)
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
        turn,
        match,
        toolBlocks,
        rounds: savedRounds.count,
        blocks: savedBlocks.count + toolUses.length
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

  /** a row written when its search reached depth 12, written over when the search ends */
  public async updateChessPositionAnalysis(
    id: string,
    params: ChessPositionAnalysisFields
  ) {
    return this.chessAnalysisBigIntToNum(
      await this.prismaClient.chessPositionAnalysis.update({
        where: { id },
        data: params
      })
    );
  }
}
