import type {
  ChessClockedMatch,
  ChessErrorCode,
  ChessEvaluationStep,
  ChessLiveMatch,
  ChessLiveTurn,
  ChessRoundFailure,
  ChessSeatCapabilities,
  ChessSubmissionCall,
  ChessToolCallParams,
  ChessTurnClock,
  OutcomeUnion,
  TurnContextRT
} from "@/chess-engine/types.ts";
import type { LoggerService } from "@/logger/index.ts";
import type {
  ChessEngineConfigSettings,
  ChessPositionAnalysisFields,
  ChessTurnWithPlayerRT,
  CreateChessMatchRT
} from "@/prisma/chess.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type {
  Analysis,
  Castling,
  Color,
  Described,
  Engine,
  Evaluation,
  GameSnapshot,
  Play,
  Role,
  Status
} from "@d0paminedriven/chessdown-stocked";
import type { Logger as PinoLogger } from "pino";
import { ChessDown } from "@d0paminedriven/chessdown-stocked";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type {
  ChessPositionAnalysisSingleton,
  ChessSeat,
  Rm
} from "@slipstream/types";

export class ChessEngineWorkupService {
  protected logger: PinoLogger;
  // evaluation depth -> the ChessEngineConfig id of the evaluator at that depth
  protected evaluatorConfigRegistry = new Map<number, string>();
  // matchId -> the live board of a match
  protected matchRegistry = new Map<string, ChessLiveMatch>();
  // `${userId}~${matchId}~${ply}` -> the turn in flight at that position
  protected turnRegistry = new Map<string, ChessLiveTurn>();
  // `${matchId}~${ply}` -> the search of that position while it runs
  protected evaluationRegistry = new Map<
    string,
    Promise<ChessEvaluationStep>
  >();
  constructor(
    logger: LoggerService,
    protected prisma: PrismaService,
    protected redis: EnhancedRedisPubSub,
    protected readonly engine: Engine
  ) {
    this.logger = logger
      .getPinoInstance()
      .child(
        { pid: process.pid, node_version: process.version },
        { msgPrefix: "[chess-engine] " }
      );
  }

  protected get evaluatorSettings() {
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

  /** how deep every position of a match is searched for its evaluation. A hint is searched to its own depth */
  protected get evaluationDepth() {
    return 20 as const;
  }

  /** the wording new matches are played under. Bump with the system text, the turn text or a tool description */
  protected get currentWording() {
    return "v1_4" as const satisfies $Enums.ChessWordingVersion;
  }

  /** each control's figures; UNLIMITED has none */
  protected get timeControls() {
    return {
      BULLET_1_0: { baseMs: 60_000, incrementMs: 0 },
      BLITZ_3_0: { baseMs: 180_000, incrementMs: 0 },
      BLITZ_5_0: { baseMs: 300_000, incrementMs: 0 },
      RAPID_10_0: { baseMs: 600_000, incrementMs: 0 },
      UNLIMITED: null
    } as const satisfies Record<
      $Enums.ChessTimeControl,
      { baseMs: number; incrementMs: number } | null
    >;
  }

  public isTimeControl(s: string) {
    return (
      s === "BULLET_1_0" ||
      s === "BLITZ_3_0" ||
      s === "BLITZ_5_0" ||
      s === "RAPID_10_0" ||
      s === "UNLIMITED"
    );
  }

  /** the providers a seat can sit on today: the ones with a chess method */
  public hasLane(provider: string) {
    return (
      provider === "openai" ||
      provider === "anthropic" ||
      provider === "gemini" ||
      provider === "sakana" ||
      provider === "grok"
    );
  }

  /** the provider a seated player's turn goes to, with the model narrowed to that provider's */
  public seatLane(provider: $Enums.Provider | null, model: string | null) {
    if (model === null) return undefined;
    if (
      provider === "OPENAI" &&
      this.prisma.isOpenAIModel(model) &&
      !this.prisma.isOpenAIImgModel(model)
    )
      return { provider: "openai", model } as const;
    if (provider === "ANTHROPIC" && this.prisma.isAnthropicModel(model))
      return { provider: "anthropic", model } as const;
    // gen 3 and gen 4 chat models only
    if (
      provider === "GEMINI" &&
      (this.prisma.filterForGeminiGen4Models(model) ||
        this.prisma.filterForGeminiGen3Models(model))
    )
      return { provider: "gemini", model } as const;
    if (provider === "SAKANA" && this.prisma.isSakanaModel(model))
      return { provider: "sakana", model } as const;
    // chat models only: not image, video, multi-agent or build
    if (
      provider === "GROK" &&
      this.prisma.isGrokModel(model) &&
      !this.prisma.isGrokImgModel(model) &&
      !this.prisma.isGrokVideoModel(model) &&
      !this.prisma.isGrokMultiAgentModel(model) &&
      !this.prisma.isGrokBuild(model)
    )
      return { provider: "grok", model } as const;
    return undefined;
  }

  /** both ids are 24 characters of [a-z0-9], so the key is fixed in layout: user, match, ply */
  public turnKey(userId: string, matchId: string, ply: number) {
    return `${userId}~${matchId}~${ply}` as const;
  }

  public isValidStartId(n: number) {
    return Number.isInteger(n) && n >= 0 && n <= 959;
  }

  public resolveModelSeat(seat: ChessSeat<Lowercase<$Enums.Provider>>) {
    const { provider, model, effortOrReasoning } = seat;
    switch (provider) {
      case "alibaba": {
        if (!this.prisma.isQwenModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"alibaba">
        } as const;
      }
      case "anthropic": {
        if (!this.prisma.isAnthropicModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"anthropic">
        } as const;
      }
      case "cohere": {
        if (!this.prisma.isCohereModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"cohere">
        } as const;
      }
      case "deepseek": {
        if (!this.prisma.isDeepSeekModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"deepseek">
        } as const;
      }
      case "gemini": {
        if (!this.prisma.isGeminiModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        if (
          this.prisma.isGeminiImgModel(model) ||
          this.prisma.isGeminiVideoModel(model) ||
          this.prisma.isGeminiLyriaModel(model)
        )
          return {
            ok: false,
            reason: "generation_only",
            provider,
            model
          } as const;
        // the board seats gen 3 and gen 4 chat models: not deep research, not gen 2.5
        if (
          !this.prisma.filterForGeminiGen4Models(model) &&
          !this.prisma.filterForGeminiGen3Models(model)
        )
          return {
            ok: false,
            reason: "not_supported",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"gemini">
        } as const;
      }
      case "grok": {
        if (!this.prisma.isGrokModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        if (
          this.prisma.isGrokImgModel(model) ||
          this.prisma.isGrokVideoModel(model)
        )
          return {
            ok: false,
            reason: "generation_only",
            provider,
            model
          } as const;
        if (this.prisma.isGrokMultiAgentModel(model))
          return {
            ok: false,
            reason: "no_function_tools",
            provider,
            model
          } as const;
        if (this.prisma.isGrokBuild(model))
          return {
            ok: false,
            reason: "not_supported",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"grok">
        } as const;
      }
      case "meta": {
        if (!this.prisma.isMetaModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        if (
          this.prisma.isMetaImgModel(model) ||
          this.prisma.filterForMetaVideoGenModel(model)
        )
          return {
            ok: false,
            reason: "generation_only",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"meta">
        } as const;
      }
      case "minimax": {
        if (!this.prisma.isMinimaxModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"minimax">
        } as const;
      }
      case "mistral": {
        if (!this.prisma.isMistralModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"mistral">
        } as const;
      }
      case "moonshotai": {
        if (!this.prisma.isKimiModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"moonshotai">
        } as const;
      }
      case "openai": {
        if (!this.prisma.isOpenAIModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        if (this.prisma.isOpenAIImgModel(model))
          return {
            ok: false,
            reason: "generation_only",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"openai">
        } as const;
      }
      case "sakana": {
        if (!this.prisma.isSakanaModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"sakana">
        } as const;
      }
      case "vercel": {
        if (!this.prisma.isV0Model(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
        const narrowed = { provider, model, effortOrReasoning };
        return {
          ok: true,
          seat: narrowed satisfies ChessSeat<"vercel">
        } as const;
      }
      case "zai": {
        if (!this.prisma.isZaiModel(model))
          return {
            ok: false,
            reason: "wrong_provider",
            provider,
            model
          } as const;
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
        limit: { depth: this.resolveDepth(depth ?? this.evaluationDepth) },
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
      nodesPerSec: a.nodesPerSecond,
      hashFull: a.hashFull,
      tbHits: a.tablebaseHits === null ? null : BigInt(a.tablebaseHits),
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
      principalVarSan:
        a.line.length > 0 ? a.line.map(m => m.san).join("::") : null
    });
    return { ok: true, over: false, row } as const;
  }

  protected async engineName() {
    try {
      const named = await this.engine.ready();
      return { ok: true, name: named.name ?? "unknown" } as const;
    } catch (err) {
      this.logger.warn({ err }, "the engine did not answer its greeting");
      return { ok: false } as const;
    }
  }

  public async ensureEvaluatorConfig(depth?: number) {
    const maxDepth = this.resolveDepth(depth ?? this.evaluationDepth);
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

  protected pgnTags(match: CreateChessMatchRT) {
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
      },
      {
        // PGN: seconds+increment, "-" for none
        name: "TimeControl",
        value:
          match.baseMs === null
            ? "-"
            : `${match.baseMs / 1000}+${(match.incrementMs ?? 0) / 1000}`
      }
    ];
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

  /** a refused C→S command, as the S→C error status */
  public chessRefusal(
    reason:
      | "already_ended"
      | "already_running"
      | "not_found"
      | "not_owner"
      | "not_paused"
      | "not_running"
      | "unplayable"
  ) {
    switch (reason) {
      case "already_ended":
        return { status: 409, statusText: "this match has ended" } as const;
      case "already_running":
        return {
          status: 409,
          statusText: "this match is in progress"
        } as const;
      case "not_found":
        return { status: 404, statusText: "no such match" } as const;
      case "not_owner":
        return {
          status: 403,
          statusText: "this match belongs to someone else"
        } as const;
      case "not_paused":
        return { status: 409, statusText: "this match is not paused" } as const;
      case "not_running":
        return {
          status: 409,
          statusText: "this match is not playing"
        } as const;
      default:
        return {
          status: 500,
          statusText: "the stored moves of this match could not be replayed"
        } as const;
    }
  }

  protected piecePoints(piece: string) {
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

  protected parseToolArgs(payload: string) {
    try {
      const parsed = JSON.parse<unknown>(payload);
      return typeof parsed === "object" && parsed !== null ? parsed : {};
    } catch {
      return {};
    }
  }

  protected async refuseTool(
    call: ChessToolCallParams,
    type: $Enums.ChessToolType,
    message: string,
    elapsedMs: number,
    started: number,
    requestedDepth?: number,
    ply?: number
  ) {
    const output = JSON.stringify({ error: message });
    const recorded = await this.prisma.recordChessTool({
      turnId: call.turnId,
      ordinal: call.ordinal,
      round: call.round,
      startedAt: call.startedAt,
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
      tool: { type, elapsedMs, requestedDepth, ply }
    });
    return {
      ok: false,
      reason: "refused",
      type,
      message,
      output,
      toolUses: recorded.toolUses
    } as const;
  }

  protected async runHint(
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
    if (typeof asked !== "undefined" && (!Number.isInteger(asked) || asked < 0))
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
    // the position may still be under its own search: its row is waited for, not searched a second time
    await this.evaluationRegistry.get(`${turn.matchId}~${target}`);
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
    const config = cached
      ? evaluator
      : await this.ensureEvaluatorConfig(served);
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
      depth: row.depth,
      clock: this.clockReading(turn)?.report
    });
    const recorded = await this.prisma.recordChessTool({
      turnId: call.turnId,
      ordinal: call.ordinal,
      round: call.round,
      startedAt: call.startedAt,
      name: call.name,
      toolCallId: call.toolCallId,
      caller: call.caller,
      callerToolCallId: call.callerToolCallId,
      containerId: call.containerId,
      input: call.payload,
      output,
      status: "COMPLETED",
      durationMs: performance.now() - started,
      tool: {
        type: "HINT",
        elapsedMs,
        ply: target,
        requestedDepth: requested,
        analysisId: row.id
      },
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
      output,
      toolUses: recorded.toolUses
    } as const;
  }

  protected async runInspect(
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

    const output = JSON.stringify({
      ply: view.ply,
      fen: view.fen,
      // the same lines a turn's text carries: the grid, then each side's pieces
      board: this.boardLines(view.fen),
      turn: view.turn,
      check: view.check,
      last_move:
        view.lastMove === null
          ? null
          : { uci: view.lastMove.uci, san: view.lastMove.san },
      repetitions: view.repetitions,
      material: this.materialText(this.materialBalance(view.fen)),
      clock: this.clockReading(turn)?.report
    });
    const recorded = await this.prisma.recordChessTool({
      turnId: call.turnId,
      ordinal: call.ordinal,
      round: call.round,
      startedAt: call.startedAt,
      name: call.name,
      toolCallId: call.toolCallId,
      caller: call.caller,
      callerToolCallId: call.callerToolCallId,
      containerId: call.containerId,
      input: call.payload,
      output,
      status: "COMPLETED",
      durationMs: performance.now() - started,
      tool: { type: "INSPECT_POSITION", elapsedMs, ply }
    });
    return {
      ok: true,
      type: "INSPECT_POSITION",
      output,
      toolUses: recorded.toolUses
    } as const;
  }

  /** a turn in flight on a clock, read now. Undefined: untimed, or no turn in flight */
  protected clockReading(turn: NonNullable<ChessTurnWithPlayerRT>) {
    const live = this.matchRegistry.get(turn.matchId);
    if (typeof live === "undefined") return undefined;
    const running = this.turnRegistry.get(
      this.turnKey(live.userId, turn.matchId, turn.ply)
    );
    if (
      typeof running === "undefined" ||
      typeof running.clockMs === "undefined"
    )
      return undefined;
    const turnMs = performance.now() - running.startedAt;
    const clockMs = Math.max(0, running.clockMs - turnMs);
    const opponent = live.match.players.find(p => p.color !== turn.color);
    const opponentMs = opponent?.clockMs ?? null;
    const { baseMs } = live.match;
    return {
      clockMs,
      // what a tool result says of the clock: the turn text's figures as they stand now
      report: {
        seconds_until_zero: this.clockSeconds(clockMs),
        consumed_percent:
          baseMs === null
            ? null
            : Math.round(((baseMs - clockMs) / baseMs) * 100),
        opponent_seconds_remaining:
          opponentMs === null ? null : this.clockSeconds(opponentMs),
        seconds_spent_this_turn: this.clockSeconds(turnMs)
      }
    } as const;
  }

  protected async runClock(
    call: ChessToolCallParams,
    turn: NonNullable<ChessTurnWithPlayerRT>,
    elapsedMs: number,
    started: number
  ) {
    const reading = this.clockReading(turn);
    if (typeof reading === "undefined")
      return await this.refuseTool(
        call,
        "CLOCK",
        "this match is not played on a clock",
        elapsedMs,
        started
      );

    const output = JSON.stringify(reading.report);
    const recorded = await this.prisma.recordChessTool({
      turnId: call.turnId,
      ordinal: call.ordinal,
      round: call.round,
      startedAt: call.startedAt,
      name: call.name,
      toolCallId: call.toolCallId,
      caller: call.caller,
      callerToolCallId: call.callerToolCallId,
      containerId: call.containerId,
      input: call.payload,
      output,
      status: "COMPLETED",
      durationMs: performance.now() - started,
      tool: { type: "CLOCK", elapsedMs, clockMs: reading.clockMs }
    });
    return {
      ok: true,
      type: "CLOCK",
      output,
      toolUses: recorded.toolUses
    } as const;
  }

  protected submittedMove(payload: string) {
    const args = this.parseToolArgs(payload);
    return "move" in args && typeof args.move === "string"
      ? args.move.trim()
      : undefined;
  }

  public settleOutcomeRejectionReasonEndingWinner(
    submissions: ChessSubmissionCall[],
    resigning: boolean,
    failure: ChessRoundFailure | undefined,
    move: Described | null,
    played: Play | undefined,
    only: string | undefined,
    snapshot: GameSnapshot,
    resigner: Lowercase<$Enums.ChessColor>
  ) {
    /** outcome */
    let outcome: OutcomeUnion;
    if (typeof failure !== "undefined") {
      outcome = failure.ending;
    } else if (submissions.length === 0) {
      outcome = "NO_ACTION";
    } else if (submissions.length > 1) {
      outcome = "MULTIPLE_ACTIONS";
    } else if (resigning) {
      outcome = "RESIGN";
    } else if (move !== null) {
      outcome = "MOVE";
    } else {
      outcome = "REJECTED";
    }
    /** rejection */
    let rejection: "GAME_OVER" | "ILLEGAL" | "MALFORMED" | undefined;
    if (outcome !== "REJECTED") {
      rejection = undefined;
    } else if (played?.type !== "rejected" || played.reason === "malformed") {
      rejection = "MALFORMED";
    } else if (played.reason === "illegal") {
      rejection = "ILLEGAL";
    } else {
      rejection = "GAME_OVER";
    }
    /** reason */
    let reason: string | undefined;
    if (outcome === "NO_ACTION") {
      reason = "chess_submit_action call not made";
    } else if (outcome === "MULTIPLE_ACTIONS") {
      reason = `chess_submit_action called ${submissions.length} times. Call once.`;
    } else if (outcome !== "REJECTED") {
      reason = failure?.reason;
    } else if (typeof only === "undefined") {
      reason = "chess_submit_action call had no move.";
    } else if (rejection === "ILLEGAL") {
      reason = `${only} DISALLOWED. Illegal in this position.`;
    } else if (rejection === "GAME_OVER") {
      reason = "Game already over.";
    } else {
      reason = `${only} not formatted as UCI move.`;
    }

    /** ending */
    const ending =
      move === null ? undefined : this.matchEnding(snapshot.status);

    /** winner */
    const winner = resigner === "white" ? "BLACK" : "WHITE";

    /** error code */
    let errorCode: ChessErrorCode;

    if (outcome === "REJECTED") {
      errorCode = rejection;
    } else if (outcome === "MULTIPLE_ACTIONS" || outcome === "TIMED_OUT") {
      errorCode = outcome;
    } else {
      errorCode = undefined;
    }
    /** accepted */
    const accepted = outcome === "MOVE" || outcome === "RESIGN";

    return {
      outcome,
      rejection,
      reason,
      ending,
      winner,
      errorCode,
      accepted
    } as const;
  }

  /** both clocks as the match's rows hold them; undefined for an untimed match */
  public matchClocks(match: ChessClockedMatch) {
    const white = match.players.find(p => p.color === "WHITE")?.clockMs;
    const black = match.players.find(p => p.color === "BLACK")?.clockMs;
    if (typeof white !== "number" || typeof black !== "number")
      return undefined;
    return { white, black } as const;
  }

  /** the clocks as the mover is told them; undefined for an untimed match */
  public turnClock(
    match: CreateChessMatchRT,
    mover: $Enums.ChessColor,
    movesMade: number,
    lastMoveMs?: number
  ) {
    const clocks = this.matchClocks(match);
    if (typeof clocks === "undefined" || match.baseMs === null)
      return undefined;
    return {
      baseMs: match.baseMs,
      incrementMs: match.incrementMs ?? 0,
      ownMs: mover === "WHITE" ? clocks.white : clocks.black,
      opponentMs: mover === "WHITE" ? clocks.black : clocks.white,
      movesMade,
      lastMoveMs
    } as const satisfies ChessTurnClock;
  }

  /** the time lines of a timed turn: what is left, what is spent, and what that pace buys */
  protected clockLines(clock: ChessTurnClock) {
    const { baseMs, incrementMs, ownMs, opponentMs, movesMade, lastMoveMs } =
      clock;
    const consumed = Math.round(((baseMs - ownMs) / baseMs) * 100);
    const lines = [
      `Time control: ${this.clockSeconds(baseMs)} seconds per side, ${incrementMs > 0 ? `plus ${this.clockSeconds(incrementMs)} per move` : "no time added per move"}. A player whose clock reaches zero loses on time.`,
      `Only ${this.clockSeconds(ownMs)} seconds until 0. You have consumed ${consumed}% of your allocated seconds.`,
      `Your opponent still has ${this.clockSeconds(opponentMs)} seconds remaining.`
    ];
    // the seat's own pace, from its average so far and its last move: the moves each still buys
    const spentMs = baseMs + incrementMs * movesMade - ownMs;
    if (movesMade > 0 && spentMs > 0) {
      const averageMs = spentMs / movesMade;
      const lastMs =
        typeof lastMoveMs === "undefined" || lastMoveMs <= 0
          ? averageMs
          : lastMoveMs;
      const fewest = Math.floor(ownMs / Math.max(averageMs, lastMs));
      const most = Math.floor(ownMs / Math.min(averageMs, lastMs));
      const reach =
        most === 0
          ? "on this move"
          : fewest === most
            ? `in ${most} more move${most === 1 ? "" : "s"}`
            : `in ${fewest} to ${most} more moves`;
      lines.push(
        `You have averaged ${this.clockSeconds(averageMs)} seconds a move over ${movesMade} move${movesMade === 1 ? "" : "s"}, and your last took ${this.clockSeconds(lastMs)}. At that pace your clock reaches 0 ${reach}.`
      );
    }
    // a game usually runs 30 to 50 moves a side
    const fewestLeft = Math.max(5, 30 - movesMade);
    const mostLeft = Math.max(10, 50 - movesMade);
    lines.push(
      `A game usually runs 30 to 50 moves a side. With ${movesMade} made, expect ${fewestLeft} to ${mostLeft} more: ${this.clockSeconds(ownMs / mostLeft)} to ${this.clockSeconds(ownMs / fewestLeft)} seconds a move.`,
      "Time is your scarcest resource. Manage it closely: your clock is running now and stops only when your move is accepted."
    );
    return lines;
  }

  /** 154340 → 154.3: the unit the clock tool answers in */
  public clockSeconds(ms: number) {
    return Math.round(Math.max(0, ms) / 100) / 10;
  }

  /** one wing's castling as a seat is told it */
  protected castlingText(name: "O-O" | "O-O-O", wing: Castling) {
    if (wing.type === "lost") return `${name} lost`;
    if (wing.type === "ready") return `${name} available now as ${wing.uci}`;
    const blocked =
      wing.blocked.length === 0
        ? Array.of<string>()
        : [`blocked on ${wing.blocked.join(", ")}`];
    const unsafe =
      wing.unsafe.length === 0
        ? Array.of<string>()
        : [`attacked on ${wing.unsafe.join(", ")}`];
    return `${name} (${wing.uci}) held, not possible now: ${[...blocked, ...unsafe].join("; ")}`;
  }

  /** a search line as the columns of its row */
  protected analysisFields(a: Analysis) {
    return {
      depth: a.depth,
      selDepth: a.selectiveDepth,
      nodes: a.nodes === null ? null : BigInt(a.nodes),
      nodesPerSec: a.nodesPerSecond,
      hashFull: a.hashFull,
      tbHits: a.tablebaseHits === null ? null : BigInt(a.tablebaseHits),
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
      // a search still running names no move to play: the first move of its line stands in
      bestMoveUci: a.best?.uci ?? a.lineUci[0] ?? null,
      bestMoveSan: a.best?.san ?? a.line[0]?.san ?? null,
      principalVarUci: a.lineUci.length > 0 ? a.lineUci.join("::") : null,
      principalVarSan:
        a.line.length > 0 ? a.line.map(m => m.san).join("::") : null
    } satisfies ChessPositionAnalysisFields;
  }

  /** a position where the game is over, as the columns of its row */
  protected overFields(status: Status, evaluation: Evaluation) {
    const odds =
      status.type === "draw"
        ? { white: 0, draw: 1000, black: 0 }
        : status.type === "checkmate"
          ? status.winner === "white"
            ? { white: 1000, draw: 0, black: 0 }
            : { white: 0, draw: 0, black: 1000 }
          : null;
    return {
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
    } satisfies ChessPositionAnalysisFields;
  }

  /**
   * one search of a position, written twice: its row is made when the search reaches depth 12 and written over when
   * the search ends. A search asked for no deeper than 12, or one that ends sooner, writes it once. Never rejects
   */
  protected async searchInSteps(
    game: ChessDown,
    matchId: string,
    ply: number,
    depth: number,
    first: PromiseWithResolvers<ChessEvaluationStep>
  ) {
    let step: ChessEvaluationStep;
    try {
      const stored = await this.prisma.findChessPositionAnalysis(
        matchId,
        ply,
        "EVALUATION"
      );
      const evaluator =
        stored === null ? await this.ensureEvaluatorConfig(depth) : undefined;
      if (stored !== null) step = { ok: true, row: stored };
      else if (typeof evaluator === "undefined" || !evaluator.ok)
        step = { ok: false, reason: "engine_gone" };
      else {
        const { engineConfigId } = evaluator;
        // the row as first written, once the search has got to depth 12
        const written =
          Array.of<Promise<ChessPositionAnalysisSingleton<true>>>();
        const answered = await this.engine.ask(
          game,
          {
            gameId: matchId,
            ply,
            limit: { depth: this.resolveDepth(depth) },
            options: { wdl: true }
          },
          progress => {
            if (
              written.length > 0 ||
              depth <= 12 ||
              progress.rank !== 1 ||
              progress.analysis.depth !== 12 ||
              progress.analysis.bound !== "exact"
            )
              return;
            const row = this.prisma.createChessPositionAnalysis({
              matchId,
              engineConfigId,
              ply: progress.asked.ply,
              fen: progress.asked.fen,
              purpose: "EVALUATION",
              ...this.analysisFields(progress.analysis)
            });
            written.push(row);
            void row.then(
              early => first.resolve({ ok: true, row: early }),
              () => undefined
            );
          }
        );
        const early = written.at(0);
        if (typeof answered === "undefined" || answered === null)
          step = { ok: false, reason: "no_position" };
        else if (answered.answer.type === "cancelled")
          step = { ok: false, reason: "cancelled" };
        else if (answered.answer.type === "failed") {
          this.logger.warn(
            { matchId, ply, failure: answered.answer.failure },
            answered.answer.message
          );
          step = { ok: false, reason: "failed" };
        } else {
          const fields =
            answered.answer.type === "over"
              ? this.overFields(
                  answered.answer.status,
                  answered.answer.evaluation
                )
              : this.analysisFields(answered.answer.analysis);
          step = {
            ok: true,
            row:
              typeof early === "undefined"
                ? await this.prisma.createChessPositionAnalysis({
                    matchId,
                    engineConfigId,
                    ply: answered.asked.ply,
                    fen: answered.asked.fen,
                    purpose: "EVALUATION",
                    ...fields
                  })
                : await this.prisma.updateChessPositionAnalysis(
                    (await early).id,
                    fields
                  )
          };
        }
      }
    } catch (err) {
      this.logger.warn({ matchId, ply, err }, "a position was not evaluated");
      step = { ok: false, reason: "failed" };
    }
    // a search with one result gives it to both
    first.resolve(step);
    this.evaluationRegistry.delete(`${matchId}~${ply}`);
    return step;
  }

  /**
   * starts the search of a position and hands back its two results: `first` when its row is written at depth 12,
   * `last` when the search has ended. The caller goes on and awaits them when it is ready to say them
   */
  public beginEvaluation(
    game: ChessDown,
    matchId: string,
    ply: number,
    depth: number
  ) {
    const first = Promise.withResolvers<ChessEvaluationStep>();
    const last = this.searchInSteps(game, matchId, ply, depth, first);
    this.evaluationRegistry.set(`${matchId}~${ply}`, last);
    return { first: first.promise, last } as const;
  }

  /** White +11, Black +3, even */
  public materialText(balance: number) {
    return balance > 0
      ? `White +${balance}`
      : balance < 0
        ? `Black +${-balance}`
        : "even";
  }

  /** one of the 960 starting positions is standard chess's own: a match from it is not told otherwise */
  public isStandardStart(startFen: string) {
    return startFen.startsWith("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR ");
  }

  /**
   * the position as a seat reads it: the board from White's side, the same for both seats, then each side's
   * pieces by square. What is on the board and nothing that follows from it
   */
  public boardLines(fen: string) {
    const files = "abcdefgh";
    // rank 8 first, as the FEN lists them
    const rows = Array.of<string[]>();
    for (const rank of (fen.split(" ")[0] ?? "").split("/")) {
      const row = Array.of<string>();
      for (const c of rank) {
        const empty = Number(c);
        if (Number.isInteger(empty)) {
          for (let i = 0; i < empty; i++) row.push(".");
        } else row.push(c);
      }
      rows.push(row);
    }

    const lines = Array.of<string>(
      "The board, White at the bottom. Uppercase is White, lowercase is Black, a dot is an empty square:",
      "    a b c d e f g h"
    );
    for (const [i, row] of rows.entries())
      lines.push(` ${8 - i}  ${row.join(" ")}  ${8 - i}`);
    lines.push("    a b c d e f g h");

    for (const side of ["White", "Black"] as const) {
      // king, queens, rooks, bishops, knights; each kind from the a-file across, rank 1 upward
      const pieces = Array.of<string>();
      for (const letter of ["K", "Q", "R", "B", "N"] as const) {
        const onBoard = side === "White" ? letter : letter.toLowerCase();
        for (let file = 0; file < 8; file++) {
          for (let row = 7; row >= 0; row--) {
            if (rows[row]?.[file] === onBoard)
              pieces.push(`${letter}${files.charAt(file)}${8 - row}`);
          }
        }
      }
      const pawns = Array.of<string>();
      const pawn = side === "White" ? "P" : "p";
      for (let file = 0; file < 8; file++) {
        for (let row = 7; row >= 0; row--) {
          if (rows[row]?.[file] === pawn)
            pawns.push(`${files.charAt(file)}${8 - row}`);
        }
      }
      if (pawns.length > 0) pieces.push(`pawns ${pawns.join(" ")}`);
      lines.push(`${side}'s pieces: ${pieces.join(", ")}`);
    }
    return lines;
  }

  /** Q, N, P: what a side has taken, as a scoresheet writes its pieces */
  protected capturedText(roles: readonly Role[]) {
    if (roles.length === 0) return "nothing";
    return roles
      .map(role =>
        role === "pawn"
          ? "P"
          : role === "knight"
            ? "N"
            : role === "bishop"
              ? "B"
              : role === "rook"
                ? "R"
                : role === "queen"
                  ? "Q"
                  : "K"
      )
      .join(", ");
  }

  public turnContext(snapshot: GameSnapshot, clock?: ChessTurnClock) {
    // White moves first, so the moves at even places are White's
    const capturedByWhite = Array.of<Role>();
    const capturedByBlack = Array.of<Role>();
    for (const [i, m] of snapshot.moves.entries()) {
      if (m.captured === null) continue;
      if (i % 2 === 0) capturedByWhite.push(m.captured);
      else capturedByBlack.push(m.captured);
    }
    return {
      color: snapshot.live.turn,
      material: this.materialBalance(snapshot.live.fen),
      captured: { white: capturedByWhite, black: capturedByBlack },
      clock,
      lastMove:
        snapshot.live.lastMove === null
          ? null
          : {
              uci: snapshot.live.lastMove.uci,
              san: snapshot.live.lastMove.san
            },
      castling: snapshot.live.castling,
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

  public systemText(
    color: Color,
    timed: boolean,
    startFen: string,
    hint: boolean,
    allowCodeExecution: boolean
  ) {
    const side = color === "white" ? "White" : "Black";
    const paragraphs = Array.of<string>();
    paragraphs.push(
      `You are playing a game of Chess960 (Fischer random chess) as ${side}. ` +
        "On each turn you are given the position and choose one move."
    );
    if (!this.isStandardStart(startFen)) {
      paragraphs.push(
        "This is Chess960, not standard chess. The pieces on the back rank start on different " +
          "squares, so standard chess openings and the positions you know from them do not apply " +
          "here. Do not reason from standard opening theory. Read the board you are given on each " +
          "turn."
      );
    }
    paragraphs.push(
      "End your turn by calling chess_submit_action exactly once, with a move in UCI form taken " +
        "from the list of legal moves, or with the word resign to resign the game. A reply without " +
        "that call leaves the board unchanged. A castle is written as the king's square followed by " +
        "its rook's square."
    );
    // what the seat has at the board, said plainly. When to use one is the seat's call
    const tools = Array.of<string>("The board's tools:");
    tools.push(
      "- chess_submit_action: ends your turn with a move, or resigns the game."
    );
    tools.push(
      "- chess_inspect_position: shows an earlier position of this game."
    );
    if (hint) {
      tools.push(
        "- chess_request_hint: asks the chess engine what it would play."
      );
    }
    if (timed) {
      tools.push("- chess_check_clock: reads both clocks.");
    }
    if (!allowCodeExecution) {
      tools.push(
        "This match does not allow code execution: you have no sandbox to run programs in."
      );
    }
    paragraphs.push(tools.join("\n"));
    if (timed) {
      paragraphs.push(
        "This game is played on a clock. Tick tock: your timer is running from the moment it is your " +
          "move until your move is accepted. Every second you spend thinking or calling tools comes off " +
          "your time, and a player whose clock reaches zero loses. Time is the scarcest resource you " +
          "have in this game: manage it closely on every move. chess_check_clock reads the clocks at " +
          "any point in your turn."
      );
    }
    return paragraphs.join("\n\n");
  }

  public turnText(context: TurnContextRT, retryReason?: string) {
    const side = context.color === "white" ? "White" : "Black";
    const other = context.color === "white" ? "Black" : "White";
    const own = context.castling[context.color];
    const theirs =
      context.castling[context.color === "white" ? "black" : "white"];
    // the scoresheet as the UI draws it: one row a move, each side's move as SAN
    const rows = Array.of<string>();
    for (let i = 0; i < context.history.length; i += 2)
      rows.push(
        `| ${i / 2 + 1} | ${context.history[i]?.san ?? ""} | ${context.history[i + 1]?.san ?? ""} |`
      );
    const scoresheet =
      rows.length === 0
        ? ["Moves so far: none"]
        : ["Moves so far:", "| # | White | Black |", "| - | - | - |", ...rows];
    const playedUci =
      context.history.length === 0
        ? "none"
        : context.history.map(m => m.uci).join(" ");
    const clock =
      typeof context.clock === "undefined"
        ? Array.of<string>()
        : this.clockLines(context.clock);
    // said again on every turn: seats reason from standard openings otherwise
    const variant = Array.of<string>();
    if (!this.isStandardStart(context.startFen))
      variant.push(
        "This is Chess960, not standard chess: standard openings do not apply here."
      );
    const lines = [
      `You are ${side}. Your opponent is ${other}. It is your move.`,
      ...variant,
      context.lastMove === null
        ? "No move has been played yet."
        : `Your opponent's last move: ${context.lastMove.san} (${context.lastMove.uci})`,
      ...clock,
      `Captured by White: ${this.capturedText(context.captured.white)}. Captured by Black: ${this.capturedText(context.captured.black)}.`,
      `Material: ${this.materialText(context.material)}.`,
      `Start position (FEN): ${context.startFen}`,
      `Current position (FEN): ${context.currentFen}`,
      ...this.boardLines(context.currentFen),
      ...scoresheet,
      `Moves so far (UCI): ${playedUci}`,
      `Times this position has occurred: ${context.repetitions}`,
      `Your castling: ${this.castlingText("O-O", own.king)}. ${this.castlingText("O-O-O", own.queen)}.`,
      `Your opponent's castling: ${this.castlingText("O-O", theirs.king)}. ${this.castlingText("O-O-O", theirs.queen)}.`,
      `Legal moves, as UCI (SAN): ${context.legalMoves.map(m => `${m.uci} (${m.san})`).join(", ")}`
    ];
    if (typeof retryReason !== "undefined")
      lines.push(`Your previous attempt was not accepted: ${retryReason}`);
    // timed: the last line the seat reads
    if (typeof context.clock !== "undefined") lines.push("Tick tock.");
    return lines.join("\n");
  }
}
