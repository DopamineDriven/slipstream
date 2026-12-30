import type { LoggerService } from "@/logger/index.ts";
import type {
  ChessEngineConfigSettings,
  ChessTokenUsage,
  ChessTurnBlockInput,
  ChessTurnRoundInput,
  ChessTurnWithPlayerRT,
  CreateChessMatchRT
} from "@/prisma/chess.ts";
import type { PrismaService } from "@/prisma/index.ts";
import { ChessDown } from "@d0paminedriven/chessdown-stocked";
import type {
  Engine,
  GameSnapshot,
  Status
} from "@d0paminedriven/chessdown-stocked";
import type { Logger as PinoLogger } from "pino";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type {
  ChessPositionAnalysisSingleton,
  ChessSeat,
  Include,
  Rm
} from "@slipstream/types";

export interface ChessSeatCapabilities {
  hint?: boolean;
  hintDepth?: number;
  hintMaxDepth?: number;
  exploreLine?: boolean;
}

export interface ChessToolCallParams {
  game: ChessDown;
  turnId: string;
  attemptId: string;
  name: string;
  payload: string;
  toolCallId?: string | null;
  caller?: $Enums.ChessToolCaller;
  callerToolCallId?: string | null;
  containerId?: string | null;
  elapsedMs?: number;
  signal?: AbortSignal;
}

export interface ChessSubmissionCall {
  payload: string;
  toolCallId?: string | null;
  caller?: $Enums.ChessToolCaller;
  callerToolCallId?: string | null;
  containerId?: string | null;
  elapsedMs?: number;
}

export interface ChessAttemptFailure {
  outcome: Include<
    $Enums.ChessAttemptOutcome,
    "REFUSED" | "INTERRUPTED" | "CANCELLED"
  >;
  reason?: string;
}

export interface SettleAttemptParams {
  game: ChessDown;
  match: CreateChessMatchRT;
  turnId: string;
  attemptId: string;
  submissions: ChessSubmissionCall[];
  failure?: ChessAttemptFailure;
  rounds: ChessTurnRoundInput[];
  blocks: ChessTurnBlockInput[];
  usage?: ChessTokenUsage;
  elapsedMs: number;
  turnElapsedMs?: number;
  turnActiveMs?: number;
  depth?: number;
  signal?: AbortSignal;
}

export interface StartModelMatchParams {
  matchId: string;
  userId: string;
  conversationId?: string | null;
  white: ChessSeat<Lowercase<$Enums.Provider>>;
  black: ChessSeat<Lowercase<$Enums.Provider>>;
  whiteCapabilities?: ChessSeatCapabilities;
  blackCapabilities?: ChessSeatCapabilities;
  wordingVersion?: $Enums.ChessWordingVersion;
  startId: number;
  depth?: number;
  signal?: AbortSignal;
}

export interface PlayMoveParams {
  game: ChessDown;
  match: CreateChessMatchRT;
  turnId: string;
  uci: string;
  elapsedMs?: number;
  activeMs?: number;
  depth?: number;
  signal?: AbortSignal;
}

export interface EndMatchParams {
  game: ChessDown;
  match: CreateChessMatchRT;
  turnId?: string;
}

export class ChessEngineService {
  private logger: PinoLogger;
  // evaluation depth -> the ChessEngineConfig id of the evaluator at that depth
  protected evaluatorConfigRegistry = new Map<number, string>();
  constructor(
    logger: LoggerService,
    protected prisma: PrismaService,
    protected redis: EnhancedRedisPubSub,
    private readonly engine: Engine
  ) {
    this.logger = logger
      .getPinoInstance()
      .child(
        { pid: process.pid, node_version: process.version },
        { msgPrefix: "[chess-engine] " }
      );
  }

  private get evaluatorSettings() {
    return {
      engine: "STOCKFISH",
      threads: 1,
      hashMb: 16,
      multiPv: 1,
      uciChess960: true,
      uciShowWdl: true,
      syzygyEnabled: false,
      skillLevel: null,
      uciElo: null,
      maxNodes: null,
      moveTimeMs: null
    } as const satisfies Rm<
      ChessEngineConfigSettings,
      "engineVersion" | "maxDepth"
    >;
  }

  public isValidStartId(n: number) {
    return Number.isInteger(n) && n >= 0 && n <= 959;
  }

  public resolveModelSeat(seat: ChessSeat<Lowercase<$Enums.Provider>>) {
    const { provider, model, effortOrReasoning } = seat;
    switch (provider) {
      case "alibaba": {
        if (!this.prisma.isQwenModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"alibaba"> } as const;
      }
      case "anthropic": {
        if (!this.prisma.isAnthropicModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"anthropic"> } as const;
      }
      case "cohere": {
        if (!this.prisma.isCohereModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"cohere"> } as const;
      }
      case "deepseek": {
        if (!this.prisma.isDeepSeekModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"deepseek"> } as const;
      }
      case "gemini": {
        if (!this.prisma.isGeminiModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        if (
          this.prisma.isGeminiImgModel(model) ||
          this.prisma.isGeminiVideoModel(model) ||
          this.prisma.isGeminiLyriaModel(model)
        )
          return { ok: false, reason: "generation_only", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"gemini"> } as const;
      }
      case "grok": {
        if (!this.prisma.isGrokModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        if (
          this.prisma.isGrokImgModel(model) ||
          this.prisma.isGrokVideoModel(model)
        )
          return { ok: false, reason: "generation_only", provider, model } as const;
        if (this.prisma.isGrokMultiAgentModel(model))
          return {
            ok: false,
            reason: "no_function_tools",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"grok"> } as const;
      }
      case "meta": {
        if (!this.prisma.isMetaModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        if (
          this.prisma.isMetaImgModel(model) ||
          this.prisma.filterForMetaVideoGenModel(model)
        )
          return { ok: false, reason: "generation_only", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"meta"> } as const;
      }
      case "minimax": {
        if (!this.prisma.isMinimaxModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"minimax"> } as const;
      }
      case "mistral": {
        if (!this.prisma.isMistralModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"mistral"> } as const;
      }
      case "moonshotai": {
        if (!this.prisma.isKimiModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"moonshotai"> } as const;
      }
      case "openai": {
        if (!this.prisma.isOpenAIModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        if (this.prisma.isOpenAIImgModel(model))
          return { ok: false, reason: "generation_only", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"openai"> } as const;
      }
      case "sakana": {
        if (!this.prisma.isSakanaModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"sakana"> } as const;
      }
      case "vercel": {
        if (!this.prisma.isV0Model(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"vercel"> } as const;
      }
      case "zai": {
        if (!this.prisma.isZaiModel(model))
          return { ok: false, reason: "wrong_provider", provider, model } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return { ok: true, seat: narrowed satisfies ChessSeat<"zai"> } as const;
      }
      default:
        return {
          ok: false,
          reason: "unknown_provider",
          provider: seat.provider,
          model
        } as const;
    }
  }

  public isValidDepth(s: number) {
    // prettier-ignore
    return s ===1 || s===2 || s===3 || s===4 || s===5 || s===6 || s===7 || s===8 || s===9 || s===10 || s===11 || s===12 || s===13 || s===14 || s===15 || s===16 || s===17 || s===18 || s===19 || s===20;
  }
  public isValidSkillLevel(s: number) {
    return this.isValidDepth(s) || s === 0;
  }
  public resolveDepth(n = 12) {
    if (this.isValidDepth(n)) return n;
    else if (!Number.isInteger(n)) {
      const r = Math.round(n);
      if (this.isValidDepth(r)) return r;
      else if (r > 20) return 20 as const;
      else if (r < 1) return 1 as const;
      else return 12 as const;
    } else if (n > 20) return 20 as const;
    else if (n < 1) return 1 as const;
    else return 12 as const;
  }

  public resolveElo(n?: number | null) {
    if (!n) return;
    const elo = Math.round(n);
    if (elo > 3190) return 3190;
    else if (elo >= 1320) return elo;
    else return 1320;
  }

  public resolveSkillLevel(n?: number | null) {
    if (typeof n === "undefined") return;
    else if (n === null) return;
    const rounded = Math.round(n);
    if (this.isValidSkillLevel(rounded)) return rounded;
    else if (rounded > 20) return 20;
    else if (rounded < 0) return 0;
    else return;
  }

  public async scorePosition(
    game: ChessDown,
    matchId: string,
    engineConfigId: string,
    ply?: number,
    depth?: number,
    elo?: number,
    skillLevel?: number,
    signal?: AbortSignal,
    purpose: $Enums.ChessAnalysisPurpose = "EVALUATION"
  ) {
    const snapshot = game.snapshot();
    const target = typeof ply === "undefined" ? snapshot.live.ply : ply;
    const stored = await this.prisma.findChessPositionAnalysis(
      matchId,
      target,
      purpose,
      purpose === "EVALUATION" ? undefined : this.resolveDepth(depth)
    );
    if (stored !== null) {
      if (target === snapshot.live.ply && snapshot.status.type !== "ongoing")
        return {
          ok: true,
          over: true,
          status: snapshot.status,
          row: stored
        } as const;
      else return { ok: true, over: false, row: stored } as const;
    }

    const answered = await this.engine.ask(
      game,
      {
        gameId: matchId,
        ply: target,
        limit: { depth: this.resolveDepth(depth) },
        options: {
          wdl: true,
          elo: this.resolveElo(elo),
          skillLevel: this.resolveSkillLevel(skillLevel)
        }
      },
      s => s,
      signal
    );

    if (typeof answered === "undefined")
      return { ok: false, reason: "no_position" } as const;
    else if (answered === null)
      return { ok: false, reason: "no_position" } as const;

    const { asked, answer } = answered;
    if (answer.type === "cancelled")
      return { ok: false, reason: "cancelled", asked } as const;
    else if (answer.type === "failed") {
      this.logger.warn(
        { matchId, ply: asked.ply, failure: answer.failure },
        answer.message
      );
      return {
        ok: false,
        reason: "failed",
        asked,
        failure: answer.failure,
        message: answer.message
      } as const;
    } else if (answer.type === "over") {
      const { status, evaluation } = answer;
      const odds =
        status.type === "draw"
          ? { white: 0, draw: 1000, black: 0 }
          : status.type === "checkmate"
            ? status.winner === "white"
              ? { white: 1000, draw: 0, black: 0 }
              : { white: 0, draw: 0, black: 1000 }
            : null;
      const row = await this.prisma.createChessPositionAnalysis({
        matchId,
        engineConfigId,
        ply: asked.ply,
        fen: asked.fen,
        purpose,
        scoreCp: evaluation.type === "centipawns" ? evaluation.value : null,
        scoreMate:
          evaluation.type === "mate"
            ? evaluation.winner === "white"
              ? evaluation.moves
              : -evaluation.moves
            : null,
        wdlWin: odds?.white ?? null,
        wdlDraw: odds?.draw ?? null,
        wdlLoss: odds?.black ?? null
      });
      return { ok: true, over: true, status, row } as const;
    }

    const a = answer.analysis;
    const row = await this.prisma.createChessPositionAnalysis({
      matchId,
      engineConfigId,
      ply: asked.ply,
      fen: asked.fen,
      purpose,
      depth: a.depth,
      selDepth: a.selectiveDepth,
      nodes: a.nodes == null ? null : BigInt(a.nodes),
      elapsedMs: a.elapsedMs,
      scoreCp: a.evaluation?.type === "centipawns" ? a.evaluation.value : null,
      scoreMate:
        a.evaluation?.type === "mate"
          ? a.evaluation.winner === "white"
            ? a.evaluation.moves
            : -a.evaluation.moves
          : null,
      wdlWin: a.odds?.white ?? null,
      wdlDraw: a.odds?.draw ?? null,
      wdlLoss: a.odds?.black ?? null,
      bestMoveUci: a.best?.uci ?? null,
      bestMoveSan: a.best?.san ?? null,
      principalVarUci: a.lineUci.length > 0 ? a.lineUci.join("::") : null,
      principalVarSan: a.line.length > 0 ? a.line.map(m => m.san).join("::") : null
    });
    return { ok: true, over: false, row } as const;
  }

  private async engineName() {
    try {
      const named = await this.engine.ready();
      return { ok: true, name: named.name ?? "unknown" } as const;
    } catch (err) {
      this.logger.warn({ err }, "the engine did not answer its greeting");
      return { ok: false } as const;
    }
  }

  public async ensureEvaluatorConfig(depth?: number) {
    const maxDepth = this.resolveDepth(depth);
    const cached = this.evaluatorConfigRegistry.get(maxDepth);
    if (typeof cached !== "undefined")
      return { ok: true, engineConfigId: cached } as const;

    const named = await this.engineName();
    if (!named.ok) return { ok: false, reason: "engine_gone" } as const;

    const { id } = await this.prisma.findOrCreateChessEngineConfig({
      ...this.evaluatorSettings,
      engineVersion: named.name,
      maxDepth
    });
    this.evaluatorConfigRegistry.set(maxDepth, id);
    return { ok: true, engineConfigId: id } as const;
  }

  public async startModelMatch({
    matchId,
    userId,
    conversationId,
    white,
    black,
    whiteCapabilities,
    blackCapabilities,
    wordingVersion,
    startId,
    depth,
    signal
  }: StartModelMatchParams) {
    if (!this.isValidStartId(startId))
      return { ok: false, reason: "invalid_start", startId } as const;

    const whiteSeat = this.resolveModelSeat(white);
    if (!whiteSeat.ok)
      return {
        ok: false,
        reason: "invalid_seat",
        color: "white",
        seatReason: whiteSeat.reason,
        provider: whiteSeat.provider,
        model: whiteSeat.model
      } as const;

    const blackSeat = this.resolveModelSeat(black);
    if (!blackSeat.ok)
      return {
        ok: false,
        reason: "invalid_seat",
        color: "black",
        seatReason: blackSeat.reason,
        provider: blackSeat.provider,
        model: blackSeat.model
      } as const;

    const existing = await this.prisma.findChessMatch(matchId);
    if (existing !== null) {
      if (existing.userId !== userId)
        return { ok: false, reason: "match_id_taken" } as const;
      else return { ok: true, created: false, match: existing } as const;
    }

    const game = ChessDown.start(startId);
    const snapshot = game.snapshot();
    const queued = await this.prisma.createChessMatch({
      matchId,
      userId,
      conversationId,
      composition: "MODEL_MODEL",
      wordingVersion,
      startId,
      startFen: snapshot.startFen,
      white: {
        type: "MODEL",
        provider: this.prisma.providerToPrismaFormat(whiteSeat.seat.provider),
        model: whiteSeat.seat.model,
        effort: whiteSeat.seat.effortOrReasoning,
        capabilities: { create: this.resolveCapabilities(whiteCapabilities) }
      },
      black: {
        type: "MODEL",
        provider: this.prisma.providerToPrismaFormat(blackSeat.seat.provider),
        model: blackSeat.seat.model,
        effort: blackSeat.seat.effortOrReasoning,
        capabilities: { create: this.resolveCapabilities(blackCapabilities) }
      }
    });

    const evaluator = await this.ensureEvaluatorConfig(depth);
    const evaluation = evaluator.ok
      ? await this.scorePosition(
          game,
          queued.id,
          evaluator.engineConfigId,
          0,
          depth,
          undefined,
          undefined,
          signal
        )
      : evaluator;

    const match = await this.prisma.startChessMatch(queued.id);
    return {
      ok: true,
      created: true,
      match,
      game,
      snapshot,
      white: whiteSeat.seat,
      black: blackSeat.seat,
      evaluation
    } as const;
  }

  public matchEnding(status: Status) {
    if (status.type === "ongoing") return;
    else if (status.type === "checkmate")
      return {
        ending: "CHECKMATE",
        winner: status.winner === "white" ? "WHITE" : "BLACK"
      } as const;
    else if (status.reason === "stalemate")
      return { ending: "STALEMATE", winner: null } as const;
    else if (status.reason === "insufficientMaterial")
      return { ending: "INSUFFICIENT_MATERIAL", winner: null } as const;
    else if (status.reason === "fivefoldRepetition")
      return { ending: "FIVEFOLD_REPETITION", winner: null } as const;
    else return { ending: "SEVENTY_FIVE_MOVES", winner: null } as const;
  }

  private pgnTags(match: CreateChessMatchRT) {
    const white = match.players.find(p => p.color === "WHITE");
    const black = match.players.find(p => p.color === "BLACK");
    return [
      { name: "White", value: white?.model ?? white?.type ?? "?" },
      { name: "Black", value: black?.model ?? black?.type ?? "?" },
      {
        name: "Date",
        value: (match.startedAt ?? match.createdAt)
          .toISOString()
          .slice(0, 10)
          .replaceAll("-", ".")
      }
    ];
  }

  public async beginTurn(game: ChessDown, match: CreateChessMatchRT) {
    const snapshot = game.snapshot();
    const color = snapshot.live.turn === "white" ? "WHITE" : "BLACK";
    const player = match.players.find(p => p.color === color);
    if (typeof player === "undefined")
      return { ok: false, reason: "no_player", color } as const;

    const open = await this.prisma.findChessTurn(match.id, snapshot.live.ply);
    if (open !== null)
      return { ok: true, created: false, turn: open, snapshot } as const;

    const turn = await this.prisma.createChessTurn({
      matchId: match.id,
      playerId: player.id,
      ordinal: snapshot.live.ply,
      ply: snapshot.live.ply,
      color,
      fenBefore: snapshot.live.fen
    });
    return { ok: true, created: true, turn, snapshot } as const;
  }

  public async playMove({
    game,
    match,
    turnId,
    uci,
    elapsedMs,
    activeMs,
    depth,
    signal
  }: PlayMoveParams) {
    const played = game.play(uci);
    if (played.type === "rejected")
      return { ok: false, reason: "rejected", rejection: played.reason } as const;

    const { snapshot } = played;
    const move = snapshot.live.lastMove;
    if (move === null) return { ok: false, reason: "no_move" } as const;

    const ending = this.matchEnding(snapshot.status);
    const settled = await this.prisma
      .settleChessMove({
        matchId: match.id,
        turnId,
        uci: move.uci,
        san: move.san,
        fenAfter: move.fen,
        ply: snapshot.live.ply,
        elapsedMs,
        activeMs,
        finish:
          typeof ending === "undefined"
            ? undefined
            : {
                status: "FINISHED",
                ending: ending.ending,
                winner: ending.winner,
                pgn: game.pgn(this.pgnTags(match))
              }
      })
      .catch((err: unknown) => {
        game.undo();
        throw err;
      });

    const evaluator = await this.ensureEvaluatorConfig(depth);
    const evaluation = evaluator.ok
      ? await this.scorePosition(
          game,
          match.id,
          evaluator.engineConfigId,
          snapshot.live.ply,
          depth,
          undefined,
          undefined,
          signal
        )
      : evaluator;

    return {
      ok: true,
      over: typeof ending !== "undefined",
      turn: settled.turn,
      match: settled.match,
      snapshot,
      evaluation
    } as const;
  }

  public async resign({ game, match, turnId }: EndMatchParams) {
    const winner = game.snapshot().live.turn === "white" ? "BLACK" : "WHITE";
    const finished = await this.prisma.finishChessMatch({
      matchId: match.id,
      turnId,
      status: "FINISHED",
      ending: "RESIGNATION",
      winner,
      pgn: game.pgn([
        ...this.pgnTags(match),
        { name: "Result", value: winner === "WHITE" ? "1-0" : "0-1" }
      ])
    });
    return { ok: true, winner, match: finished } as const;
  }

  public async stop({ game, match, turnId }: EndMatchParams) {
    const finished = await this.prisma.finishChessMatch({
      matchId: match.id,
      turnId,
      status: "STOPPED",
      ending: null,
      winner: null,
      pgn: game.pgn(this.pgnTags(match))
    });
    return { ok: true, match: finished } as const;
  }

  public rebuildGame(startId: number, moves: readonly string[]) {
    const game = ChessDown.start(startId);
    for (const uci of moves) {
      const played = game.play(uci);
      if (played.type === "rejected")
        return { ok: false, uci, rejection: played.reason } as const;
    }
    return { ok: true, game, snapshot: game.snapshot() } as const;
  }

  public async reviewMatch(matchId: string, userId: string) {
    const match = await this.prisma.findChessMatchReview(matchId, userId);
    if (match === null) return { ok: false, reason: "not_found" } as const;

    const moves = match.turns
      .map(t => t.uci)
      .filter((u): u is string => u !== null);
    const rebuilt = this.rebuildGame(match.startId, moves);
    if (!rebuilt.ok)
      return {
        ok: false,
        reason: "unplayable",
        uci: rebuilt.uci,
        rejection: rebuilt.rejection
      } as const;

    return {
      ok: true,
      match,
      game: rebuilt.game,
      snapshot: rebuilt.snapshot
    } as const;
  }

  private piecePoints(piece: string) {
    switch (piece) {
      case "p":
        return 1;
      case "n":
      case "b":
        return 3;
      case "r":
        return 5;
      case "q":
        return 9;
      default:
        return 0;
    }
  }

  public materialBalance(fen: string) {
    let balance = 0;
    for (const c of fen) {
      if (c === " ") break;
      const lower = c.toLowerCase();
      balance += this.piecePoints(lower) * (c === lower ? -1 : 1);
    }
    return balance;
  }

  public relativeAdvantage(
    fen: string,
    row?: ChessPositionAnalysisSingleton<true>
  ) {
    const balance = this.materialBalance(fen);
    const material =
      balance > 0
        ? `White +${balance}`
        : balance < 0
          ? `Black +${-balance}`
          : "material even";

    if (typeof row === "undefined")
      return { evaluated: false, balance, text: `${material}.` } as const;

    const { scoreCp, scoreMate, depth } = row;
    const advantage = scoreCp === null ? null : Math.round(scoreCp) / 100;
    const ahead =
      scoreMate !== null && scoreMate !== 0
        ? scoreMate > 0
          ? "white"
          : "black"
        : scoreMate === 0
          ? row.wdlWin === 1000
            ? "white"
            : row.wdlLoss === 1000
              ? "black"
              : "even"
          : advantage === null || advantage === 0
            ? "even"
            : advantage > 0
              ? "white"
              : "black";
    const score =
      scoreMate !== null && scoreMate !== 0
        ? `${scoreMate > 0 ? "White" : "Black"} mates in ${Math.abs(scoreMate)},`
        : scoreMate === 0
          ? "checkmate,"
          : `${advantage !== null && advantage > 0 ? "+" : ""}${(advantage ?? 0).toFixed(2)}`;
    const searched = depth === null ? "" : ` depth ${depth}`;
    const verdict =
      ahead === "white"
        ? "White is winning."
        : ahead === "black"
          ? "Black is winning."
          : "The position is even.";

    return {
      evaluated: true,
      scoreCp,
      advantage,
      scoreMate,
      depth,
      ahead,
      balance,
      text: `${score}${searched}, ${material}. ${verdict}`
    } as const;
  }

  public resolveCapabilities(capabilities?: ChessSeatCapabilities) {
    const hint = capabilities?.hint === true;
    const hintMaxDepth =
      typeof capabilities?.hintMaxDepth === "undefined"
        ? 20
        : this.resolveDepth(capabilities.hintMaxDepth);
    const hintDepth = Math.min(
      this.resolveDepth(capabilities?.hintDepth),
      hintMaxDepth
    );
    return {
      exploreLine: capabilities?.exploreLine === true,
      hint,
      hintDepth: hint ? hintDepth : null,
      hintMaxDepth: hint ? hintMaxDepth : null
    } as const;
  }

  private parseToolArgs(payload: string) {
    try {
      const parsed = JSON.parse<unknown>(payload);
      return typeof parsed === "object" && parsed !== null ? parsed : {};
    } catch {
      return {};
    }
  }

  private async refuseTool(
    call: ChessToolCallParams,
    type: $Enums.ChessToolType,
    message: string,
    elapsedMs: number,
    started: number,
    requestedDepth?: number,
    ply?: number
  ) {
    const output = JSON.stringify({ error: message });
    await this.prisma.recordChessTool({
      attemptId: call.attemptId,
      turnId: call.turnId,
      type,
      name: call.name,
      toolCallId: call.toolCallId,
      caller: call.caller,
      callerToolCallId: call.callerToolCallId,
      containerId: call.containerId,
      input: call.payload,
      output,
      status: "FAILED",
      errorMessage: message,
      durationMs: performance.now() - started,
      elapsedMs,
      requestedDepth,
      ply
    });
    return { ok: false, reason: "refused", type, message, output } as const;
  }

  private async runHint(
    call: ChessToolCallParams,
    turn: NonNullable<ChessTurnWithPlayerRT>,
    snapshot: GameSnapshot,
    args: object,
    elapsedMs: number,
    started: number
  ) {
    const requested =
      "depth" in args &&
      typeof args.depth === "number" &&
      !Number.isNaN(args.depth)
        ? this.resolveDepth(args.depth)
        : undefined;
    const capabilities = turn.player.capabilities;
    if (capabilities === null || !capabilities.hint)
      return await this.refuseTool(
        call,
        "HINT",
        "hints are not offered to this player",
        elapsedMs,
        started,
        requested
      );
    const asked =
      "ply" in args && typeof args.ply === "number" ? args.ply : undefined;
    if (
      typeof asked !== "undefined" &&
      (!Number.isInteger(asked) || asked < 0)
    )
      return await this.refuseTool(
        call,
        "HINT",
        "ply must be a whole number, 0 or more",
        elapsedMs,
        started,
        requested
      );
    const target = asked ?? turn.ply;
    if (call.game.inspect(target) === null)
      return await this.refuseTool(
        call,
        "HINT",
        `the game has no position after ${target} moves`,
        elapsedMs,
        started,
        requested,
        target
      );
    // a hint counts toward the turn only while that turn is still to be played
    const current =
      turn.settledAt === null &&
      target === turn.ply &&
      target === snapshot.live.ply;

    const served = this.resolveDepth(
      Math.min(
        requested ?? capabilities.hintDepth ?? 12,
        capabilities.hintMaxDepth ?? 20
      )
    );
    const evaluator = await this.ensureEvaluatorConfig();
    const evaluation = evaluator.ok
      ? await this.scorePosition(
          call.game,
          turn.matchId,
          evaluator.engineConfigId,
          target,
          undefined,
          undefined,
          undefined,
          call.signal
        )
      : evaluator;
    const cached = evaluation.ok && evaluation.row.depth === served;
    const config = cached ? evaluator : await this.ensureEvaluatorConfig(served);
    const shown =
      cached || !config.ok
        ? evaluation
        : await this.scorePosition(
            call.game,
            turn.matchId,
            config.engineConfigId,
            target,
            served,
            undefined,
            undefined,
            call.signal,
            "HINT"
          );
    if (!shown.ok)
      return await this.refuseTool(
        call,
        "HINT",
        "the engine has no analysis of this position",
        elapsedMs,
        started,
        requested,
        target
      );

    const { row } = shown;
    const output = JSON.stringify({
      ply: target,
      move: row.bestMoveUci,
      san: row.bestMoveSan,
      line:
        row.principalVarSan === null
          ? []
          : row.principalVarSan.split("::").slice(1),
      depth: row.depth
    });
    const recorded = await this.prisma.recordChessTool({
      attemptId: call.attemptId,
      turnId: call.turnId,
      type: "HINT",
      name: call.name,
      toolCallId: call.toolCallId,
      caller: call.caller,
      callerToolCallId: call.callerToolCallId,
      containerId: call.containerId,
      input: call.payload,
      output,
      status: "COMPLETED",
      durationMs: performance.now() - started,
      elapsedMs,
      ply: target,
      requestedDepth: requested,
      analysisId: row.id,
      hint: current
        ? {
            hintElapsedMs: elapsedMs,
            hintUci: row.bestMoveUci,
            hintSan: row.bestMoveSan,
            hintDepth: row.depth,
            hintAnalysisId: row.id
          }
        : undefined
    });
    return {
      ok: true,
      type: "HINT",
      current,
      first: recorded.firstHint,
      analysis: row,
      output
    } as const;
  }

  private async runInspect(
    call: ChessToolCallParams,
    turn: NonNullable<ChessTurnWithPlayerRT>,
    args: object,
    elapsedMs: number,
    started: number
  ) {
    const ply =
      "ply" in args &&
      typeof args.ply === "number" &&
      Number.isInteger(args.ply) &&
      args.ply >= 0
        ? args.ply
        : undefined;
    if (typeof ply === "undefined")
      return await this.refuseTool(
        call,
        "INSPECT_POSITION",
        "ply must be a whole number, 0 or more",
        elapsedMs,
        started
      );

    const view = call.game.inspect(ply);
    if (view === null)
      return await this.refuseTool(
        call,
        "INSPECT_POSITION",
        `the game has no position after ${ply} moves`,
        elapsedMs,
        started,
        undefined,
        ply
      );

    const stored = await this.prisma.findChessPositionAnalysis(
      turn.matchId,
      ply,
      "EVALUATION"
    );
    const output = JSON.stringify({
      ply: view.ply,
      fen: view.fen,
      turn: view.turn,
      check: view.check,
      last_move:
        view.lastMove === null
          ? null
          : { uci: view.lastMove.uci, san: view.lastMove.san },
      repetitions: view.repetitions,
      advantage: this.relativeAdvantage(view.fen, stored ?? undefined).text
    });
    await this.prisma.recordChessTool({
      attemptId: call.attemptId,
      turnId: call.turnId,
      type: "INSPECT_POSITION",
      name: call.name,
      toolCallId: call.toolCallId,
      caller: call.caller,
      callerToolCallId: call.callerToolCallId,
      containerId: call.containerId,
      input: call.payload,
      output,
      status: "COMPLETED",
      durationMs: performance.now() - started,
      elapsedMs,
      ply
    });
    return { ok: true, type: "INSPECT_POSITION", output } as const;
  }

  public async runTool(call: ChessToolCallParams) {
    const started = performance.now();
    const turn = await this.prisma.findChessTurnWithPlayer(call.turnId);
    if (turn === null) return { ok: false, reason: "no_turn" } as const;

    const args = this.parseToolArgs(call.payload);
    const elapsedMs =
      call.elapsedMs ?? Math.max(0, Date.now() - turn.startedAt.getTime());
    switch (call.name) {
      case "chess_request_hint":
        return await this.runHint(
          call,
          turn,
          call.game.snapshot(),
          args,
          elapsedMs,
          started
        );
      case "chess_inspect_position":
        return await this.runInspect(call, turn, args, elapsedMs, started);
      default:
        return { ok: false, reason: "unknown_tool", name: call.name } as const;
    }
  }

  private submittedMove(payload: string) {
    const args = this.parseToolArgs(payload);
    return "move" in args && typeof args.move === "string"
      ? args.move.trim()
      : undefined;
  }

  public async settleAttempt({
    game,
    match,
    turnId,
    attemptId,
    submissions,
    failure,
    rounds,
    blocks,
    usage,
    elapsedMs,
    turnElapsedMs,
    turnActiveMs,
    depth,
    signal
  }: SettleAttemptParams) {
    const moves = submissions.map(s => this.submittedMove(s.payload));
    const only =
      typeof failure === "undefined" && submissions.length === 1
        ? moves[0]
        : undefined;
    const resigning = only?.toLowerCase() === "resign";
    const resigner = game.snapshot().live.turn;
    // exactly one submission reaches the board
    const played =
      typeof only === "undefined" || resigning ? undefined : game.play(only);
    const snapshot =
      played?.type === "played" ? played.snapshot : game.snapshot();
    const move = played?.type === "played" ? snapshot.live.lastMove : null;

    const outcome =
      typeof failure !== "undefined"
        ? failure.outcome
        : submissions.length === 0
          ? "NO_ACTION"
          : submissions.length > 1
            ? "MULTIPLE_ACTIONS"
            : resigning
              ? "RESIGN"
              : move !== null
                ? "MOVE"
                : "REJECTED";
    const rejection =
      outcome !== "REJECTED"
        ? undefined
        : played?.type !== "rejected" || played.reason === "malformed"
          ? "MALFORMED"
          : played.reason === "illegal"
            ? "ILLEGAL"
            : "GAME_OVER";
    const reason =
      outcome === "NO_ACTION"
        ? "No chess_submit_action call was made."
        : outcome === "MULTIPLE_ACTIONS"
          ? `chess_submit_action was called ${submissions.length} times. Call it once.`
          : outcome !== "REJECTED"
            ? failure?.reason
            : typeof only === "undefined"
              ? "The chess_submit_action call had no move."
              : rejection === "ILLEGAL"
                ? `${only} is not a legal move in this position.`
                : rejection === "GAME_OVER"
                  ? "The game is already over."
                  : `${only} is not written as a UCI move.`;

    const ending = move === null ? undefined : this.matchEnding(snapshot.status);
    const winner = resigner === "white" ? "BLACK" : "WHITE";
    const finish = resigning
      ? ({
          status: "FINISHED",
          ending: "RESIGNATION",
          winner,
          pgn: game.pgn([
            ...this.pgnTags(match),
            { name: "Result", value: winner === "WHITE" ? "1-0" : "0-1" }
          ])
        } as const)
      : typeof ending === "undefined"
        ? undefined
        : ({
            status: "FINISHED",
            ending: ending.ending,
            winner: ending.winner,
            pgn: game.pgn(this.pgnTags(match))
          } as const);
    const accepted = outcome === "MOVE" || outcome === "RESIGN";
    const result = JSON.stringify({
      outcome,
      san: move?.san,
      rejection,
      reason
    });

    const settled = await this.prisma
      .settleChessTurnAttempt({
        attemptId,
        turnId,
        matchId: match.id,
        outcome,
        rejection,
        reason,
        submittedMove: only,
        elapsedMs,
        inputTokens: usage?.inputTokens,
        outputTokens: usage?.outputTokens,
        reasoningTokens: usage?.reasoningTokens,
        cachedTokens: usage?.cachedTokens,
        totalTokens: usage?.totalTokens,
        rounds,
        blocks,
        submissions: submissions.map((s, i) => ({
          name: "chess_submit_action",
          toolCallId: s.toolCallId,
          caller: s.caller,
          callerToolCallId: s.callerToolCallId,
          containerId: s.containerId,
          input: s.payload,
          output: result,
          status: accepted ? "COMPLETED" : "FAILED",
          errorMessage: accepted ? undefined : reason,
          move: moves[i],
          elapsedMs: s.elapsedMs
        })),
        move:
          move === null
            ? undefined
            : {
                uci: move.uci,
                san: move.san,
                fenAfter: move.fen,
                ply: snapshot.live.ply,
                elapsedMs: turnElapsedMs,
                activeMs: turnActiveMs
              },
        finish
      })
      .catch((err: unknown) => {
        if (move !== null) game.undo();
        throw err;
      });

    const evaluator =
      move === null ? undefined : await this.ensureEvaluatorConfig(depth);
    const evaluation =
      typeof evaluator === "undefined"
        ? undefined
        : evaluator.ok
          ? await this.scorePosition(
              game,
              match.id,
              evaluator.engineConfigId,
              snapshot.live.ply,
              depth,
              undefined,
              undefined,
              signal
            )
          : evaluator;

    return {
      ok: true,
      outcome,
      rejection,
      reason,
      over: typeof finish !== "undefined",
      attempt: settled.attempt,
      turn: settled.turn,
      match: settled.match ?? match,
      snapshot,
      evaluation
    } as const;
  }

  public turnContext(snapshot: GameSnapshot, advantage: string) {
    return {
      color: snapshot.live.turn,
      advantage,
      startId: snapshot.startId,
      startFen: snapshot.startFen,
      currentFen: snapshot.live.fen,
      history: snapshot.moves.map(m => ({ uci: m.uci, san: m.san })),
      legalMoves: snapshot.live.legalMoves.map(m => ({
        uci: m.uci,
        san: m.san
      })),
      repetitions: snapshot.live.repetitions
    } as const;
  }

  public systemText(color: GameSnapshot["live"]["turn"]) {
    const side = color === "white" ? "White" : "Black";
    return (
      `You are playing a game of Chess960 (Fischer random chess) as ${side}. ` +
      "On each turn you are given the position and choose one move.\n\n" +
      "End your turn by calling chess_submit_action exactly once, with a move in UCI form taken " +
      "from the list of legal moves, or with the word resign to resign the game. A reply without " +
      "that call leaves the board unchanged. A castle is written as the king's square followed by " +
      "its rook's square.\n\n" +
      "You may reason and use your other tools for as long as you like before you submit."
    );
  }

  public turnText(
    context: ReturnType<ChessEngineService["turnContext"]>,
    retryReason?: string
  ) {
    const side = context.color === "white" ? "White" : "Black";
    const played =
      context.history.length === 0
        ? "none"
        : context.history.map(m => m.san).join(" ");
    const playedUci =
      context.history.length === 0
        ? "none"
        : context.history.map(m => m.uci).join(" ");
    const start =
      context.startId === null
        ? context.startFen
        : `#${context.startId} ${context.startFen}`;
    const lines = [
      `You are ${side}. It is your move.`,
      `Evaluation: ${context.advantage}`,
      `Start position: ${start}`,
      `Current position (FEN): ${context.currentFen}`,
      `Moves so far (SAN): ${played}`,
      `Moves so far (UCI): ${playedUci}`,
      `Times this position has occurred: ${context.repetitions}`,
      `Legal moves, as UCI (SAN): ${context.legalMoves.map(m => `${m.uci} (${m.san})`).join(", ")}`
    ];
    if (typeof retryReason !== "undefined")
      lines.push(`Your previous attempt was not accepted: ${retryReason}`);
    return lines.join("\n");
  }
}
