import type { ChessEngineService } from "@/chess-engine/index.ts";
import type { ImageCompatService } from "@/image/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ProviderService } from "@/providers/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { STTService } from "@/stt/index.ts";
import type { TTSService } from "@/tts/index.ts";
import type { UserData } from "@/types/index.ts";
import type { WSServer } from "@/ws-server/index.ts";
import type { WebSocket } from "ws";
import { ResolverCliRecentConvos } from "@/resolver/cli-recent-convos.ts";
import type { S3Storage } from "@slipstream/storage-s3";
import type { EventTypeMap } from "@slipstream/types";

export class ResolverChessService extends ResolverCliRecentConvos {
  constructor(
    wsServer: WSServer,
    providers: ProviderService,
    s3Service: S3Storage,
    region: string,
    imgCompatService: ImageCompatService,
    userVectorStore: UserStoreVectorService,
    xaiManagementApikey: string,
    logger: LoggerService,
    ttsService: TTSService,
    sttService: STTService,
    protected chessEngine: ChessEngineService
  ) {
    super(
      wsServer,
      providers,
      s3Service,
      region,
      imgCompatService,
      userVectorStore,
      xaiManagementApikey,
      logger,
      ttsService,
      sttService
    );
  }

  protected async chessMatchStart(
    event: EventTypeMap["chess_match_start"],
    ws: WebSocket,
    userId: string,
    _userData?: UserData
  ) {
    try {
      const started = await this.chessEngine.startModelMatch({
        matchId: event.matchId,
        userId,
        conversationId: event.conversationId,
        white: event.white,
        black: event.black,
        whiteCapabilities: event.white.capabilities,
        blackCapabilities: event.black.capabilities,
        startId: event.startId,
        timeControl: event.timeControl,
        depth: event.evaluationDepth,
        allowCodeExecution: event.allowCodeExecution,
        allowPTC: event.allowPTC
      });

      if (!started.ok) {
        const statusText =
          started.reason === "invalid_seat"
            ? `${started.model} cannot sit as ${started.color}: ${started.seatReason}`
            : started.reason === "invalid_start"
              ? `${started.startId} is not one of the 960 starting positions`
              : started.reason === "no_lane"
                ? `${started.provider} models cannot sit at the board yet`
                : started.reason === "invalid_time_control"
                  ? `${started.timeControl} is not a time control`
                  : started.reason === "invalid_depth"
                    ? `${started.depth} is not an engine depth from 1 to 20`
                    : "a match with this id already exists";
        ws.send(
          JSON.stringify({
            type: "chess_match_error",
            matchId: event.matchId,
            status: started.reason === "match_id_taken" ? 409 : 400,
            statusText
          } satisfies EventTypeMap["chess_match_error"])
        );
        return;
      }
      if (!started.created) {
        ws.send(
          JSON.stringify({
            type: "chess_match_error",
            matchId: event.matchId,
            status: 409,
            statusText: "a match with this id already exists"
          } satisfies EventTypeMap["chess_match_error"])
        );
        return;
      }

      ws.send(
        JSON.stringify({
          type: "chess_match_started",
          matchId: event.matchId,
          match: this.wsServer.prisma.chessMatchToSingleton(started.match),
          snapshot: started.snapshot
        } satisfies EventTypeMap["chess_match_started"])
      );
      // S→C: first turn ready
      ws.send(
        JSON.stringify({
          type: "chess_turn_ready",
          matchId: event.matchId,
          color: started.snapshot.live.turn === "white" ? "WHITE" : "BLACK",
          ply: started.snapshot.live.ply,
          clocks: this.chessEngine.matchClocks(started.match)
        } satisfies EventTypeMap["chess_turn_ready"])
      );
      // S→C: the first position's evaluation, at depth 12 and again when its search ends
      const first = await started.evaluation.first;
      if (first.ok) {
        ws.send(
          JSON.stringify({
            type: "chess_evaluation",
            matchId: event.matchId,
            analysis: first.row
          } satisfies EventTypeMap["chess_evaluation"])
        );
      }
      const last = await started.evaluation.last;
      // a search with one result gives the same one twice
      if (last.ok && last !== first) {
        ws.send(
          JSON.stringify({
            type: "chess_evaluation",
            matchId: event.matchId,
            analysis: last.row
          } satisfies EventTypeMap["chess_evaluation"])
        );
      }
    } catch (err) {
      ws.send(
        JSON.stringify({
          type: "chess_match_error",
          matchId: event.matchId,
          status: 500,
          statusText: this.wsServer.prisma.safeErrMsg(err)
        } satisfies EventTypeMap["chess_match_error"])
      );
    }
  }

  /** C→S: one turn. The provider's chess method runs it and sends every S→C frame; returns nothing */
  protected async chessTurnRequest(
    event: EventTypeMap["chess_turn_request"],
    ws: WebSocket,
    userId: string,
    _userData?: UserData
  ) {
    try {
      const turn = await this.chessEngine.prepareTurn(
        event.matchId,
        event.ply,
        userId
      );

      if (!turn.ok) {
        switch (turn.reason) {
          // another tab asked first, the board has moved on, or the match is not playing: nothing to say
          case "turn_running":
          case "stale":
          case "not_playing":
          case "already_ended":
            return;
          // the match cannot take this turn as it is seated: it is paused, and its owner is told why
          case "no_player":
          case "no_lane":
          case "no_key": {
            const message =
              turn.reason === "no_player"
                ? `no player sits ${turn.color}`
                : turn.reason === "no_lane"
                  ? "the seat to move has no lane"
                  : `the owner has no key for ${turn.provider}`;
            const paused = await this.chessEngine.interruptMatch(event.matchId);
            ws.send(
              JSON.stringify({
                type: "chess_match_interrupted",
                matchId: event.matchId,
                turnId: turn.reason === "no_player" ? undefined : turn.turnId,
                status: "PAUSED",
                pausedReason: "ERROR",
                message,
                pausedAt: paused.pausedAt?.getTime() ?? Date.now()
              } satisfies EventTypeMap["chess_match_interrupted"])
            );
            return;
          }
          default: {
            const { status, statusText } = this.chessEngine.chessRefusal(
              turn.reason
            );
            ws.send(
              JSON.stringify({
                type: "chess_match_error",
                matchId: event.matchId,
                status,
                statusText
              } satisfies EventTypeMap["chess_match_error"])
            );
            return;
          }
        }
      }

      switch (turn.lane.provider) {
        case "anthropic": {
          const svc = this.providers.getRequiredInstance("anthropic");
          await svc.routeAnthropic("CHESS", {
            ...turn.params,
            chess: this.chessEngine,
            ws,
            model: turn.lane.model
          });
          break;
        }
        case "gemini": {
          const svc = this.providers.getRequiredInstance("gemini");
          await svc.routeGemini("CHESS", {
            ...turn.params,
            chess: this.chessEngine,
            ws,
            model: turn.lane.model
          });
          break;
        }
        case "grok": {
          const svc = this.providers.getRequiredInstance("grok");
          await svc.routeXai("CHESS", {
            ...turn.params,
            chess: this.chessEngine,
            ws,
            model: turn.lane.model
          });
          break;
        }
        case "sakana": {
          const svc = this.providers.getRequiredInstance("sakana");
          await svc.routeSakana("CHESS", {
            ...turn.params,
            chess: this.chessEngine,
            ws,
            model: turn.lane.model
          });
          break;
        }
        case "openai":
        default: {
          const svc = this.providers.getRequiredInstance("openai");
          await svc.routeOpenAIChess({
            ...turn.params,
            chess: this.chessEngine,
            ws,
            model: turn.lane.model
          });
          break;
        }
      }
    } catch (err) {
      // thrown outside a provider's own handling: the turn is given back and the match is left paused, to be resumed
      this.chessEngine.releaseTurn(userId, event.matchId, event.ply);
      const message = this.wsServer.prisma.safeErrMsg(err);
      const paused = await this.chessEngine.interruptMatch(event.matchId);
      ws.send(
        JSON.stringify({
          type: "chess_match_interrupted",
          matchId: event.matchId,
          status: "PAUSED",
          pausedReason: "ERROR",
          message,
          pausedAt: paused.pausedAt?.getTime() ?? Date.now()
        } satisfies EventTypeMap["chess_match_interrupted"])
      );
    }
  }

  protected async chessMatchPause(
    event: EventTypeMap["chess_match_pause"],
    ws: WebSocket,
    userId: string,
    _userData?: UserData
  ) {
    try {
      const paused = await this.chessEngine.pauseMatch(event.matchId, userId);
      if (!paused.ok) {
        const { status, statusText } = this.chessEngine.chessRefusal(
          paused.reason
        );
        ws.send(
          JSON.stringify({
            type: "chess_match_error",
            matchId: event.matchId,
            status,
            statusText
          } satisfies EventTypeMap["chess_match_error"])
        );
        return;
      }
      if (paused.pending) {
        // a turn is in flight: it finishes and is saved, and says the match has paused when it settles
        ws.send(
          JSON.stringify({
            type: "chess_match_pause_pending",
            matchId: event.matchId,
            status: "IN_PROGRESS"
          } satisfies EventTypeMap["chess_match_pause_pending"])
        );
        return;
      }
      ws.send(
        JSON.stringify({
          type: "chess_match_paused",
          matchId: event.matchId,
          status: "PAUSED",
          pausedReason: "USER_DRIVEN",
          pausedAt: paused.match.pausedAt?.getTime() ?? Date.now()
        } satisfies EventTypeMap["chess_match_paused"])
      );
    } catch (err) {
      ws.send(
        JSON.stringify({
          type: "chess_match_error",
          matchId: event.matchId,
          status: 500,
          statusText: this.wsServer.prisma.safeErrMsg(err)
        } satisfies EventTypeMap["chess_match_error"])
      );
    }
  }

  protected async chessMatchResume(
    event: EventTypeMap["chess_match_resume"],
    ws: WebSocket,
    userId: string,
    _userData?: UserData
  ) {
    try {
      const resumed = await this.chessEngine.resumeMatch(event.matchId, userId);
      if (!resumed.ok) {
        const { status, statusText } = this.chessEngine.chessRefusal(
          resumed.reason
        );
        ws.send(
          JSON.stringify({
            type: "chess_match_error",
            matchId: event.matchId,
            status,
            statusText
          } satisfies EventTypeMap["chess_match_error"])
        );
        return;
      }
      ws.send(
        JSON.stringify({
          type: "chess_match_resumed",
          matchId: event.matchId,
          status: "IN_PROGRESS",
          snapshot: resumed.snapshot
        } satisfies EventTypeMap["chess_match_resumed"])
      );
      // a pause that was only withdrawn left its turn running: there is nothing to ask for yet
      if (resumed.withdrawn) return;
      ws.send(
        JSON.stringify({
          type: "chess_turn_ready",
          matchId: event.matchId,
          color: resumed.snapshot.live.turn === "white" ? "WHITE" : "BLACK",
          ply: resumed.snapshot.live.ply,
          clocks: resumed.clocks
        } satisfies EventTypeMap["chess_turn_ready"])
      );
    } catch (err) {
      ws.send(
        JSON.stringify({
          type: "chess_match_error",
          matchId: event.matchId,
          status: 500,
          statusText: this.wsServer.prisma.safeErrMsg(err)
        } satisfies EventTypeMap["chess_match_error"])
      );
    }
  }

  protected async chessMatchCancel(
    event: EventTypeMap["chess_match_cancel"],
    ws: WebSocket,
    userId: string,
    _userData?: UserData
  ) {
    try {
      const canceled = await this.chessEngine.cancelMatch(event.matchId, userId);
      if (!canceled.ok) {
        const { status, statusText } = this.chessEngine.chessRefusal(
          canceled.reason
        );
        ws.send(
          JSON.stringify({
            type: "chess_match_error",
            matchId: event.matchId,
            status,
            statusText
          } satisfies EventTypeMap["chess_match_error"])
        );
        return;
      }
      // a turn in flight was aborted: it says the match has stopped when it settles
      if (canceled.running) return;
      ws.send(
        JSON.stringify({
          type: "chess_match_canceled",
          matchId: event.matchId,
          status: "STOPPED",
          pgn: canceled.match.pgn ?? "",
          endedAt: canceled.match.endedAt?.getTime() ?? Date.now()
        } satisfies EventTypeMap["chess_match_canceled"])
      );
    } catch (err) {
      ws.send(
        JSON.stringify({
          type: "chess_match_error",
          matchId: event.matchId,
          status: 500,
          statusText: this.wsServer.prisma.safeErrMsg(err)
        } satisfies EventTypeMap["chess_match_error"])
      );
    }
  }

  protected async chessMatchRehydrate(
    event: EventTypeMap["chess_match_rehydrate"],
    ws: WebSocket,
    userId: string,
    _userData?: UserData
  ) {
    try {
      const state = await this.chessEngine.rehydrate(userId, event.matchId);
      if (!state.hasRecent) {
        ws.send(
          JSON.stringify({
            type: "chess_match_rehydrated",
            hasRecent: false
          } satisfies EventTypeMap["chess_match_rehydrated"])
        );
        return;
      }
      ws.send(
        JSON.stringify({
          type: "chess_match_rehydrated",
          hasRecent: true,
          data: state.data
        } satisfies EventTypeMap["chess_match_rehydrated"])
      );
      // S→C: turn ready, only when playing with no turn in flight
      if (!state.waiting) return;
      ws.send(
        JSON.stringify({
          type: "chess_turn_ready",
          matchId: state.data.match.id,
          color: state.data.snapshot.live.turn === "white" ? "WHITE" : "BLACK",
          ply: state.data.snapshot.live.ply,
          clocks: this.chessEngine.matchClocks(state.data.match)
        } satisfies EventTypeMap["chess_turn_ready"])
      );
    } catch (err) {
      ws.send(
        JSON.stringify({
          type: "chess_match_error",
          matchId: event.matchId ?? "",
          status: 500,
          statusText: this.wsServer.prisma.safeErrMsg(err)
        } satisfies EventTypeMap["chess_match_error"])
      );
    }
  }
}
