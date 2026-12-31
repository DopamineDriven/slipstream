import type {
  ChessLiveMatch,
  ChessLiveTurn,
  ChessToolCallParams,
  EndMatchParams,
  PlayMoveParams,
  SettleTurnParams,
  StartModelMatchParams
} from "@/chess-engine/types.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { CreateChessMatchRT } from "@/prisma/chess.ts";
import type { PrismaService } from "@/prisma/index.ts";
import { ChessDown } from "@d0paminedriven/chessdown-stocked";
import type { Engine } from "@d0paminedriven/chessdown-stocked";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import { ChessEngineWorkupService } from "./workup.ts";

export class ChessEngineService extends ChessEngineWorkupService {
  constructor(
    logger: LoggerService,
     prisma: PrismaService,
      redis: EnhancedRedisPubSub,
      engine: Engine
  ) {
    super(logger,prisma, redis, engine)

  }

  public async startModelMatch({
    matchId,
    userId,
    conversationId,
    white,
    black,
    whiteCapabilities,
    blackCapabilities,
    wordingVersion = this.currentWording,
    startId,
    timeControl = "UNLIMITED",
    depth = this.evaluationDepth
  }: StartModelMatchParams) {
    if (!this.isValidStartId(startId))
      return { ok: false, reason: "invalid_start", startId } as const;
    if (!this.isValidDepth(depth))
      return { ok: false, reason: "invalid_depth", depth } as const;
    if (!this.isTimeControl(timeControl))
      return {
        ok: false,
        reason: "invalid_time_control",
        timeControl
      } as const;
    if (!this.hasLane(white.provider))
      return {
        ok: false,
        reason: "no_lane",
        provider: white.provider
      } as const;
    if (!this.hasLane(black.provider))
      return {
        ok: false,
        reason: "no_lane",
        provider: black.provider
      } as const;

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
    const control = this.timeControls[timeControl];
    const baseMs = control === null ? null : control.baseMs;
    const queued = await this.prisma.createChessMatch({
      matchId,
      userId,
      conversationId,
      composition: "MODEL_MODEL",
      wordingVersion,
      startId,
      startFen: snapshot.startFen,
      timeControl,
      baseMs,
      incrementMs: control === null ? null : control.incrementMs,
      white: {
        type: "MODEL",
        provider: this.prisma.providerToPrismaFormat(whiteSeat.seat.provider),
        model: whiteSeat.seat.model,
        effort: whiteSeat.seat.effortOrReasoning,
        clockMs: baseMs,
        capabilities: { create: this.resolveCapabilities(whiteCapabilities) }
      },
      black: {
        type: "MODEL",
        provider: this.prisma.providerToPrismaFormat(blackSeat.seat.provider),
        model: blackSeat.seat.model,
        effort: blackSeat.seat.effortOrReasoning,
        clockMs: baseMs,
        capabilities: { create: this.resolveCapabilities(blackCapabilities) }
      }
    });

    const match = await this.prisma.startChessMatch(queued.id);
    this.matchRegistry.set(match.id, {
      userId,
      game,
      match,
      evaluationDepth: depth,
      failures: 0
    });
    // the first position is searched alongside the first turn
    const evaluation = this.beginEvaluation(game, match.id, 0, depth);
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
      return {
        ok: false,
        reason: "rejected",
        rejection: played.reason
      } as const;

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

  /**
   * the live board of a match its owner asks about: from the registry, or after a restart rebuilt once from the
   * stored moves. A match that has ended is not held
   */
  public async liveMatch(matchId: string, userId: string) {
    const held = this.matchRegistry.get(matchId);
    if (typeof held !== "undefined") {
      if (held.userId !== userId)
        return { ok: false, reason: "not_owner" } as const;
      return { ok: true, live: held } as const;
    }

    const found = await this.reviewMatch(matchId, userId);
    if (!found.ok) return { ok: false, reason: found.reason } as const;
    const match = await this.prisma.findChessMatch(matchId);
    if (match === null) return { ok: false, reason: "not_found" } as const;
    if (match.status === "FINISHED" || match.status === "STOPPED")
      return { ok: false, reason: "already_ended" } as const;

    // another request may have rebuilt it while this one waited on the rows
    const raced = this.matchRegistry.get(matchId);
    if (typeof raced !== "undefined") return { ok: true, live: raced } as const;
    // after a restart: the depth the match was started at is the depth its first position was searched to
    const first = found.match.analyses?.find(a => a.ply === 0);
    const live: ChessLiveMatch = {
      userId,
      game: found.game,
      match,
      evaluationDepth: this.resolveDepth(
        first?.depth ?? this.evaluationDepth
      ),
      failures: 0
    };
    this.matchRegistry.set(matchId, live);
    return { ok: true, live } as const;
  }

  /**
   * C→S asks for the turn at `ply`. Claimed under its key before any await, so of two tabs one plays it. Returns
   * a provider chess method's params, less the socket, the model and this service, which the resolver adds
   */
  public async prepareTurn(matchId: string, ply: number, userId: string) {
    const found = await this.liveMatch(matchId, userId);
    if (!found.ok) return found;
    const { live } = found;
    if (live.match.status !== "IN_PROGRESS")
      return { ok: false, reason: "not_playing" } as const;
    const snapshot = live.game.snapshot();
    // a request for a position the board has left
    if (snapshot.live.ply !== ply || snapshot.status.type !== "ongoing")
      return { ok: false, reason: "stale" } as const;

    const key = this.turnKey(userId, matchId, ply);
    if (this.turnRegistry.has(key))
      return { ok: false, reason: "turn_running" } as const;
    const moverColor = snapshot.live.turn === "white" ? "WHITE" : "BLACK";
    const mover = live.match.players.find(p => p.color === moverColor);
    const clockMs =
      typeof mover === "undefined" || mover.clockMs === null
        ? undefined
        : mover.clockMs;
    const running: ChessLiveTurn = {
      controller: new AbortController(),
      startedAt: performance.now(),
      claimedAt: Date.now(),
      pausing: false,
      stopping: false,
      clockMs,
      // whole ms only: AbortSignal.timeout throws on a fraction
      deadline:
        typeof clockMs === "undefined"
          ? undefined
          : AbortSignal.timeout(Math.ceil(clockMs))
    };
    this.turnRegistry.set(key, running);

    const begun = await this.beginTurn(live.game, live.match);
    if (!begun.ok) {
      this.turnRegistry.delete(key);
      return { ok: false, reason: "no_player", color: begun.color } as const;
    }
    const { turn } = begun;
    const player = live.match.players.find(p => p.id === turn.playerId);
    const lane =
      typeof player === "undefined"
        ? undefined
        : this.seatLane(player.provider, player.model);
    if (typeof player === "undefined" || typeof lane === "undefined") {
      this.turnRegistry.delete(key);
      return { ok: false, reason: "no_lane", turnId: turn.id } as const;
    }

    const { apiKey } = await this.prisma.handleApiKeyLookup(
      lane.provider,
      userId
    );
    if (apiKey === null) {
      this.turnRegistry.delete(key);
      return {
        ok: false,
        reason: "no_key",
        provider: lane.provider,
        turnId: turn.id
      } as const;
    }

    // a retry stays inside the same turn, numbered on from what it holds
    const { blockOffset, roundOffset } = await this.prisma.findChessTurnOffsets(
      turn.id
    );
    // timed: how long this seat's own last move took, two plies back
    const lastOwn =
      typeof clockMs === "undefined" || ply < 2
        ? null
        : await this.prisma.findChessTurn(matchId, ply - 2);

    return {
      ok: true,
      lane,
      params: {
        game: live.game,
        userId,
        matchId,
        turnId: turn.id,
        ply: turn.ply,
        color: turn.color,
        blockOffset,
        roundOffset,
        effortOrReasoning:
          player.effort === "high" ||
          player.effort === "xhigh" ||
          player.effort === "max"
            ? player.effort
            : undefined,
        apiKey,
        system: this.systemText(
          snapshot.live.turn,
          typeof clockMs !== "undefined"
        ),
        turnText: this.turnText(
          this.turnContext(
            snapshot,
            this.turnClock(
              live.match,
              moverColor,
              Math.floor(ply / 2),
              lastOwn?.activeMs ?? undefined
            )
          ),
          live.retryReason
        ),
        hint: player.capabilities?.hint === true,
        timed: typeof clockMs !== "undefined",
        // a stop or the clock running out: either ends the provider's call
        signal:
          typeof running.deadline === "undefined"
            ? running.controller.signal
            : AbortSignal.any([running.controller.signal, running.deadline])
      }
    } as const;
  }

  /** gives a claimed turn back unsettled: it threw before it could settle itself */
  public releaseTurn(userId: string, matchId: string, ply: number) {
    this.turnRegistry.delete(this.turnKey(userId, matchId, ply));
  }

  /** pauses a match that cannot go on; the caller sends the S→C frame */
  public async interruptMatch(matchId: string) {
    const paused = await this.prisma.pauseChessMatch(matchId, "ERROR");
    const live = this.matchRegistry.get(matchId);
    if (typeof live !== "undefined") live.match = paused;
    return paused;
  }

  /**
   * the owner's pause. A turn in flight is not interrupted: the pause is marked on it and takes effect when it
   * settles. With none in flight the match pauses now
   */
  public async pauseMatch(matchId: string, userId: string) {
    const found = await this.liveMatch(matchId, userId);
    if (!found.ok) return found;
    const { live } = found;
    if (live.match.status !== "IN_PROGRESS")
      return { ok: false, reason: "not_running" } as const;

    const running = this.turnRegistry.get(
      this.turnKey(userId, matchId, live.game.snapshot().live.ply)
    );
    if (typeof running !== "undefined") {
      running.pausing = true;
      return { ok: true, pending: true } as const;
    }
    live.match = await this.prisma.pauseChessMatch(matchId, "USER_DRIVEN");
    return { ok: true, pending: false, match: live.match } as const;
  }

  /**
   * a paused match plays on. A pause that has not taken effect yet is simply withdrawn, and the turn in flight
   * carries on as if it had never been asked for
   */
  public async resumeMatch(matchId: string, userId: string) {
    const found = await this.liveMatch(matchId, userId);
    if (!found.ok) return found;
    const { live } = found;
    const snapshot = live.game.snapshot();

    const running = this.turnRegistry.get(
      this.turnKey(userId, matchId, snapshot.live.ply)
    );
    if (typeof running !== "undefined") {
      if (!running.pausing)
        return { ok: false, reason: "already_running" } as const;
      running.pausing = false;
      return { ok: true, withdrawn: true, snapshot } as const;
    }
    if (live.match.status !== "PAUSED")
      return { ok: false, reason: "not_paused" } as const;

    live.match = await this.prisma.resumeChessMatch(matchId);
    // a match the server paused after two failed tries starts its count again
    live.failures = 0;
    return {
      ok: true,
      withdrawn: false,
      snapshot,
      clocks: this.matchClocks(live.match)
    } as const;
  }

  /**
   * stops a match for good. A turn in flight is aborted and says the match has stopped when it settles; with none
   * in flight the match stops where it stands
   */
  public async cancelMatch(matchId: string, userId: string) {
    const found = await this.liveMatch(matchId, userId);
    if (!found.ok) return found;
    const { live } = found;
    const { ply } = live.game.snapshot().live;

    const running = this.turnRegistry.get(this.turnKey(userId, matchId, ply));
    if (typeof running !== "undefined") {
      running.stopping = true;
      running.controller.abort();
      return { ok: true, running: true } as const;
    }

    const open = await this.prisma.findChessTurn(matchId, ply);
    const stopped = await this.stop({
      game: live.game,
      match: live.match,
      turnId: open?.id
    });
    this.matchRegistry.delete(matchId);
    return { ok: true, running: false, match: stopped.match } as const;
  }

  /**
   * the match as stored, with the board it stands on. With no id, the owner's most recent match that has not
   * ended. Nothing is changed by asking
   */
  public async rehydrate(userId: string, matchId?: string) {
    const id =
      matchId ?? (await this.prisma.findUnfinishedChessMatchId(userId));
    if (id === null) return { hasRecent: false } as const;
    const found = await this.reviewMatch(id, userId);
    if (!found.ok) return { hasRecent: false } as const;

    const running = this.turnRegistry.get(
      this.turnKey(userId, id, found.snapshot.live.ply)
    );
    return {
      hasRecent: true,
      data: {
        match: found.match,
        snapshot: found.snapshot,
        // rehydrate between Pause and the pause taking effect
        pausePending: running?.pausing === true,
        turnClaimedAt: running?.claimedAt
      },
      // playing, with no turn in flight: the match is waiting to be asked for its next turn
      waiting:
        found.match.status === "IN_PROGRESS" &&
        found.snapshot.status.type === "ongoing" &&
        typeof running === "undefined"
    } as const;
  }

  public async runTool(call: ChessToolCallParams) {
    const started = performance.now();
    const turn = await this.prisma.findChessTurnWithPlayer(call.turnId);
    // every result carries `output`, the text handed back to the model
    if (turn === null)
      return {
        ok: false,
        reason: "no_turn",
        output: JSON.stringify({ error: `${call.name}: no_turn` })
      } as const;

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
      case "chess_check_clock":
        return await this.runClock(call, turn, elapsedMs, started);
      default: {
        // not one of chess's tools: kept as a use with no typed row
        const message = `${call.name}: unknown_tool`;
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
          errorCode: "UNKNOWN_TOOL",
          errorMessage: message,
          durationMs: performance.now() - started
        });
        return {
          ok: false,
          reason: "unknown_tool",
          name: call.name,
          output,
          toolUses: recorded.toolUses
        } as const;
      }
    }
  }

  /**
   * the end of a turn, called by the provider's chess method. Plays the one submitted move, writes the turn's rows
   * and decides what comes next; the provider's method sends the S→C frames
   */
  public async settleTurn({
    userId,
    matchId,
    turnId,
    ply,
    ownerPresent,
    submissions,
    failure: proposed,
    rounds,
    blocks,
    toolUses,
    depth
  }: SettleTurnParams) {
    const key = this.turnKey(userId, matchId, ply);
    const live = this.matchRegistry.get(matchId);
    const running = this.turnRegistry.get(key);
    if (typeof live === "undefined" || typeof running === "undefined")
      return { ok: false, reason: "not_running" } as const;
    const { game, match } = live;
    const turnElapsedMs = performance.now() - running.startedAt;
    const turnActiveMs = turnElapsedMs;
    // the flag falls on the server's own measure of the turn; the deadline only ends the provider's call
    const timedOut =
      !running.stopping &&
      typeof running.clockMs !== "undefined" &&
      (running.deadline?.aborted === true || turnElapsedMs >= running.clockMs);
    // a stop takes away the right to commit: what arrived late is not played. So does a fallen flag
    const failure = running.stopping
      ? ({ ending: "CANCELLED", reason: "the match was stopped" } as const)
      : timedOut
        ? ({ ending: "TIMED_OUT", reason: "the clock ran out" } as const)
        : proposed;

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

    const { outcome, reason, rejection, ending, winner } =
      this.settleOutcomeRejectionReasonEndingWinner(
        submissions,
        resigning,
        failure,
        move,
        played,
        only,
        snapshot,
        resigner
      );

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
      : outcome === "TIMED_OUT"
        ? ({
            status: "FINISHED",
            ending: "TIMEOUT",
            winner,
            pgn: game.pgn([
              ...this.pgnTags(match),
              { name: "Result", value: winner === "WHITE" ? "1-0" : "0-1" },
              { name: "Termination", value: "time forfeit" }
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
    // the mover's clock after this try: a move, a failed try and a flag all spend it
    const mover = match.players.find(
      p => p.color === (resigner === "white" ? "WHITE" : "BLACK")
    );
    const clock =
      typeof running.clockMs === "undefined" || typeof mover === "undefined"
        ? undefined
        : {
            playerId: mover.id,
            clockMs: timedOut
              ? 0
              : Math.max(0, running.clockMs - turnElapsedMs) +
                (move === null ? 0 : (match.incrementMs ?? 0))
          };
    const accepted = outcome === "MOVE" || outcome === "RESIGN";
    const result = JSON.stringify({
      outcome,
      san: move?.san,
      rejection,
      reason
    });

    // what the board refused is kept on the submit call's own rows
    const errorCode =
      outcome === "REJECTED"
        ? rejection
        : outcome === "MULTIPLE_ACTIONS" || outcome === "TIMED_OUT"
          ? outcome
          : undefined;
    const settled = await this.prisma
      .settleChessTurnProposal({
        turnId,
        matchId: match.id,
        // the request the flag cut was ended by the server: its row says why
        rounds: timedOut
          ? rounds.map(r =>
              r.ending === "CANCELLED"
                ? { ...r, ending: "TIMED_OUT" as const }
                : r
            )
          : rounds,
        blocks,
        toolUses: [
          ...submissions.map((s, i) => ({
            ordinal: s.ordinal,
            round: s.round,
            startedAt: s.startedAt,
            name: "chess_submit_action",
            toolCallId: s.toolCallId,
            caller: s.caller,
            callerToolCallId: s.callerToolCallId,
            containerId: s.containerId,
            input: s.payload,
            output: result,
            status: accepted ? ("COMPLETED" as const) : ("FAILED" as const),
            errorCode,
            errorMessage: accepted ? undefined : reason,
            tool: {
              type: "SUBMIT_ACTION" as const,
              elapsedMs: s.elapsedMs,
              move: moves[i]
            }
          })),
          ...toolUses
        ],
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
        finish,
        clock
      })
      .catch((err: unknown) => {
        if (move !== null) game.undo();
        throw err;
      });

    // the new position is searched alongside whatever comes next: the caller awaits its two results
    const evaluation =
      move === null
        ? undefined
        : this.beginEvaluation(
            game,
            match.id,
            snapshot.live.ply,
            depth ?? live.evaluationDepth
          );

    live.match = settled.match ?? match;
    // S→C turn record: only for a turn that changed the board
    const record = accepted
      ? await this.prisma.findChessTurnRecord(turnId)
      : null;
    // claim released before any S→C frame
    this.turnRegistry.delete(key);
    const settledTurn = {
      ok: true,
      outcome,
      toolBlocks: settled.toolBlocks,
      record,
      snapshot,
      evaluation
    } as const;

    if (typeof finish !== "undefined") {
      this.matchRegistry.delete(matchId);
      return { ...settledTurn, next: "finished", match: live.match } as const;
    }
    // stopped while the turn ran, or while it was being settled
    if (outcome === "CANCELLED" || running.stopping) {
      const stopped = await this.stop({ game, match: live.match, turnId });
      this.matchRegistry.delete(matchId);
      return {
        ...settledTurn,
        next: "canceled",
        match: stopped.match
      } as const;
    }

    if (outcome === "MOVE") {
      live.failures = 0;
      live.retryReason = undefined;
    } else {
      // no action, several actions or a move the board refused: the seat is told why on its next try
      live.failures += 1;
      live.retryReason = reason;
    }
    // a provider that refused or broke off, or a second failed try at one position: the match cannot go on by itself
    if (
      outcome === "REFUSED" ||
      outcome === "INTERRUPTED" ||
      live.failures >= 2
    ) {
      live.match = await this.prisma.pauseChessMatch(matchId, "ERROR");
      return {
        ...settledTurn,
        next: "interrupted",
        message: reason ?? outcome,
        match: live.match
      } as const;
    }

    // the owner's pause, asked for while the turn ran; or the owner has gone, which is a pause too
    const pausedReason = running.pausing
      ? "USER_DRIVEN"
      : ownerPresent
        ? undefined
        : "SESSION_ENDED";
    if (typeof pausedReason !== "undefined") {
      live.match = await this.prisma.pauseChessMatch(matchId, pausedReason);
      return { ...settledTurn, next: "paused", match: live.match } as const;
    }
    // paused by its owner between this turn being claimed and its settling
    if (live.match.status === "PAUSED")
      return { ...settledTurn, next: "paused", match: live.match } as const;

    return {
      ...settledTurn,
      next: "turn_ready",
      color: snapshot.live.turn === "white" ? "WHITE" : "BLACK",
      ply: snapshot.live.ply,
      clocks: this.matchClocks(live.match)
    } as const;
  }
}
