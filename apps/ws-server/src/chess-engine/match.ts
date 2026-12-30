import type {
  ChessEngineService,
  StartModelMatchParams
} from "@/chess-engine/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { OpenAIService } from "@/openai/index.ts";
import type { CreateChessMatchRT } from "@/prisma/chess.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { ChessDown } from "@d0paminedriven/chessdown-stocked";
import type { Logger as PinoLogger } from "pino";

export interface ChessMatchRecord {
  matchId: string;
  userId: string;
  game: ChessDown;
  match: CreateChessMatchRT;
  controller: AbortController;
  stopping: boolean;
}

export interface RunMatchParams extends StartModelMatchParams {
  /** stop the match after this many accepted moves, counting each side's singly */
  maxPlies?: number;
}

export class ChessMatchService {
  private logger: PinoLogger;
  // matchId -> the game being played right now
  protected matchRegistry = new Map<string, ChessMatchRecord>();

  constructor(
    logger: LoggerService,
    protected prisma: PrismaService,
    protected chess: ChessEngineService,
    protected openai: OpenAIService
  ) {
    this.logger = logger
      .getPinoInstance()
      .child(
        { pid: process.pid, node_version: process.version },
        { msgPrefix: "[chess-match] " }
      );
  }

  /** the providers a seat can sit on today: the ones that have a chess lane */
  public hasLane(provider: string) {
    return provider === "openai";
  }

  /**
   * asks a running match to stop: the request in flight is aborted and the
   * attempt it belonged to settles as cancelled, whatever it had submitted
   */
  public stopMatch(matchId: string, userId: string) {
    const record = this.matchRegistry.get(matchId);
    if (typeof record === "undefined")
      return { ok: false, reason: "not_running" } as const;
    if (record.userId !== userId)
      return { ok: false, reason: "not_owner" } as const;
    record.stopping = true;
    record.controller.abort();
    return { ok: true } as const;
  }

  public async runMatch({ maxPlies, ...start }: RunMatchParams) {
    if (!this.hasLane(start.white.provider))
      return {
        ok: false,
        reason: "no_lane",
        provider: start.white.provider
      } as const;
    if (!this.hasLane(start.black.provider))
      return {
        ok: false,
        reason: "no_lane",
        provider: start.black.provider
      } as const;

    const started = await this.chess.startModelMatch(start);
    if (!started.ok) return started;
    if (!started.created)
      return { ok: false, reason: "match_exists", match: started.match } as const;

    const { game } = started;
    const record: ChessMatchRecord = {
      matchId: start.matchId,
      userId: start.userId,
      game,
      match: started.match,
      controller: new AbortController(),
      stopping: false
    };
    this.matchRegistry.set(record.matchId, record);
    this.logger.info(
      {
        matchId: record.matchId,
        startId: start.startId,
        white: start.white.model,
        black: start.black.model,
        maxPlies
      },
      "match running"
    );

    let plies = 0;
    // attempts that failed at the position now on the board
    let failures = 0;
    let retryReason: string | undefined = undefined;
    let tTurn = performance.now();

    try {
      for (;;) {
        const snapshot = game.snapshot();
        if (snapshot.status.type !== "ongoing")
          return {
            ok: true,
            result: "finished",
            plies,
            match: record.match
          } as const;

        if (record.stopping || (typeof maxPlies !== "undefined" && plies >= maxPlies)) {
          const stopped = await this.chess.stop({ game, match: record.match });
          return {
            ok: true,
            result: "stopped",
            reason: record.stopping ? "stop_requested" : "move_limit",
            plies,
            match: stopped.match
          } as const;
        }

        const begun = await this.chess.beginTurn(game, record.match);
        if (!begun.ok) {
          const paused = await this.prisma.pauseChessMatch(record.matchId, "ERROR");
          return {
            ok: true,
            result: "paused",
            reason: `no player sits ${begun.color}`,
            plies,
            match: paused
          } as const;
        }
        const { turn } = begun;
        const player = record.match.players.find(p => p.id === turn.playerId);
        if (
          typeof player === "undefined" ||
          player.provider !== "OPENAI" ||
          player.model === null ||
          !this.prisma.isOpenAIModel(player.model) ||
          this.prisma.isOpenAIImgModel(player.model)
        ) {
          const paused = await this.prisma.pauseChessMatch(record.matchId, "ERROR");
          return {
            ok: true,
            result: "paused",
            reason: "the seat to move has no lane",
            plies,
            match: paused
          } as const;
        }

        const { apiKey } = await this.prisma.handleApiKeyLookup(
          "openai",
          record.userId
        );
        if (apiKey === null) {
          const paused = await this.prisma.pauseChessMatch(record.matchId, "ERROR");
          return {
            ok: true,
            result: "paused",
            reason: "the owner has no key for openai",
            plies,
            match: paused
          } as const;
        }

        const stored = await this.prisma.findChessPositionAnalysis(
          record.matchId,
          snapshot.live.ply,
          "EVALUATION"
        );
        const advantage = this.chess.relativeAdvantage(
          snapshot.live.fen,
          stored ?? undefined
        ).text;
        const attempt = await this.prisma.createChessTurnAttempt(turn.id);
        const proposal = await this.openai.routeOpenAIChess({
          chess: this.chess,
          game,
          userId: record.userId,
          turnId: turn.id,
          attemptId: attempt.id,
          model: player.model,
          effortOrReasoning:
            player.effort === "high" ||
            player.effort === "xhigh" ||
            player.effort === "max"
              ? player.effort
              : undefined,
          apiKey,
          system: this.chess.systemText(snapshot.live.turn),
          turnText: this.chess.turnText(
            this.chess.turnContext(snapshot, advantage),
            retryReason
          ),
          hint: player.capabilities?.hint === true,
          signal: record.controller.signal
        });

        // a stop takes away the right to commit: what arrived late is not played
        const settled = await this.chess.settleAttempt({
          game,
          match: record.match,
          turnId: turn.id,
          attemptId: attempt.id,
          submissions: proposal.submissions,
          failure: record.stopping
            ? { outcome: "CANCELLED", reason: "the match was stopped" }
            : proposal.failure,
          rounds: proposal.rounds,
          blocks: proposal.blocks,
          usage: proposal.usage,
          elapsedMs: proposal.elapsedMs,
          turnElapsedMs: performance.now() - tTurn,
          turnActiveMs: performance.now() - tTurn
        });
        record.match = settled.match;

        if (settled.outcome === "MOVE") {
          plies += 1;
          failures = 0;
          retryReason = undefined;
          tTurn = performance.now();
        } else if (settled.outcome === "RESIGN") {
          return {
            ok: true,
            result: "finished",
            plies,
            match: record.match
          } as const;
        } else if (settled.outcome === "CANCELLED") {
          const stopped = await this.chess.stop({
            game,
            match: record.match,
            turnId: turn.id
          });
          return {
            ok: true,
            result: "stopped",
            reason: "stop_requested",
            plies,
            match: stopped.match
          } as const;
        } else if (
          settled.outcome === "REFUSED" ||
          settled.outcome === "INTERRUPTED"
        ) {
          const paused = await this.prisma.pauseChessMatch(record.matchId, "ERROR");
          return {
            ok: true,
            result: "paused",
            reason: settled.reason ?? settled.outcome,
            plies,
            match: paused
          } as const;
        } else {
          // no action, several actions or a move the board refused: one more
          // try at the same position, told why; a second failure pauses
          failures += 1;
          if (failures >= 2) {
            const paused = await this.prisma.pauseChessMatch(record.matchId, "ERROR");
            return {
              ok: true,
              result: "paused",
              reason: settled.reason ?? settled.outcome,
              plies,
              match: paused
            } as const;
          }
          retryReason = settled.reason;
        }
      }
    } finally {
      this.matchRegistry.delete(record.matchId);
    }
  }
}
