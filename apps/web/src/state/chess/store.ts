import type {
  ChessBoardSnapshot,
  ChessClocksSnapshot,
  ChessClocksState,
  ChessDraftSnapshot,
  ChessErrorSnapshot,
  ChessEvaluationsSnapshot,
  ChessMatchRow,
  ChessMatchSnapshot,
  ChessPauseState,
  ChessTurnsSnapshot
} from "@/state/chess/store-types";
import type {
  ChatEventListener,
  ChatWebSocketClient
} from "@/utils/chat-ws-client";
import type { ChatWsEvent, EventTypeMap } from "@slipstream/types";
import {
  EMPTY_EVALUATIONS,
  EMPTY_PAUSE,
  EMPTY_TURNS
} from "@/state/chess/store-types";

type Listener = () => void;
/** the client's listener surface, and `send` for the one frame the store answers with */
type WsListenerHost = Pick<
  ChatWebSocketClient,
  "addListener" | "removeListener" | "send"
>;

export class ChessStore {
  private matchSnapshot: ChessMatchSnapshot = undefined;
  private boardSnapshot: ChessBoardSnapshot = undefined;
  private turnsSnapshot: ChessTurnsSnapshot = EMPTY_TURNS;
  private draftSnapshot: ChessDraftSnapshot = undefined;
  private evaluationsSnapshot: ChessEvaluationsSnapshot = EMPTY_EVALUATIONS;
  private pauseSnapshot: ChessPauseState = EMPTY_PAUSE;
  private errorSnapshot: ChessErrorSnapshot = undefined;
  private clocksSnapshot: ChessClocksSnapshot = undefined;
  /** true once the server has said what is live, so "no match" can be told from "not asked yet" */
  private readySnapshot = false;

  private readonly matchListeners = new Set<Listener>();
  private readonly boardListeners = new Set<Listener>();
  private readonly turnsListeners = new Set<Listener>();
  private readonly draftListeners = new Set<Listener>();
  private readonly evaluationsListeners = new Set<Listener>();
  private readonly pauseListeners = new Set<Listener>();
  private readonly errorListeners = new Set<Listener>();
  private readonly clocksListeners = new Set<Listener>();
  private readonly readyListeners = new Set<Listener>();

  private boundClient: WsListenerHost | null = null;
  private boundListener: ChatEventListener | null = null;

  public readonly subscribeMatch = (listener: Listener) => {
    this.matchListeners.add(listener);
    return () => void this.matchListeners.delete(listener);
  };
  public readonly getMatchSnapshot = () => this.matchSnapshot;
  public readonly getMatchServerSnapshot = (): ChessMatchSnapshot => undefined;

  public readonly subscribeBoard = (listener: Listener) => {
    this.boardListeners.add(listener);
    return () => void this.boardListeners.delete(listener);
  };
  public readonly getBoardSnapshot = () => this.boardSnapshot;
  public readonly getBoardServerSnapshot = (): ChessBoardSnapshot => undefined;

  public readonly subscribeTurns = (listener: Listener) => {
    this.turnsListeners.add(listener);
    return () => void this.turnsListeners.delete(listener);
  };
  public readonly getTurnsSnapshot = () => this.turnsSnapshot;
  public readonly getTurnsServerSnapshot = (): ChessTurnsSnapshot =>
    EMPTY_TURNS;

  public readonly subscribeDraft = (listener: Listener) => {
    this.draftListeners.add(listener);
    return () => void this.draftListeners.delete(listener);
  };
  public readonly getDraftSnapshot = () => this.draftSnapshot;
  public readonly getDraftServerSnapshot = (): ChessDraftSnapshot => undefined;

  public readonly subscribeEvaluations = (listener: Listener) => {
    this.evaluationsListeners.add(listener);
    return () => void this.evaluationsListeners.delete(listener);
  };
  public readonly getEvaluationsSnapshot = () => this.evaluationsSnapshot;
  public readonly getEvaluationsServerSnapshot = (): ChessEvaluationsSnapshot =>
    EMPTY_EVALUATIONS;

  public readonly subscribePause = (listener: Listener) => {
    this.pauseListeners.add(listener);
    return () => void this.pauseListeners.delete(listener);
  };
  public readonly getPauseSnapshot = () => this.pauseSnapshot;
  public readonly getPauseServerSnapshot = (): ChessPauseState => EMPTY_PAUSE;

  public readonly subscribeError = (listener: Listener) => {
    this.errorListeners.add(listener);
    return () => void this.errorListeners.delete(listener);
  };
  public readonly getErrorSnapshot = () => this.errorSnapshot;
  public readonly getErrorServerSnapshot = (): ChessErrorSnapshot => undefined;

  public readonly subscribeClocks = (listener: Listener) => {
    this.clocksListeners.add(listener);
    return () => void this.clocksListeners.delete(listener);
  };
  public readonly getClocksSnapshot = () => this.clocksSnapshot;
  public readonly getClocksServerSnapshot = (): ChessClocksSnapshot =>
    undefined;

  public readonly subscribeReady = (listener: Listener) => {
    this.readyListeners.add(listener);
    return () => void this.readyListeners.delete(listener);
  };
  public readonly getReadySnapshot = () => this.readySnapshot;
  public readonly getReadyServerSnapshot = () => false;

  private notify(listeners: Set<Listener>) {
    for (const listener of listeners) listener();
  }

  public bindClient(client: WsListenerHost) {
    if (this.boundClient === client && this.boundListener !== null) {
      return () => this.unbindClient(client);
    }
    if (this.boundClient !== null && this.boundListener !== null) {
      this.boundClient.removeListener(this.boundListener);
    }
    const listener: ChatEventListener = evt => this.route(evt);
    client.addListener(listener);
    this.boundClient = client;
    this.boundListener = listener;
    return () => this.unbindClient(client);
  }

  public unbindClient(client: WsListenerHost) {
    if (this.boundClient !== client || this.boundListener === null) return;
    client.removeListener(this.boundListener);
    this.boundClient = null;
    this.boundListener = null;
  }

  private route(evt: ChatWsEvent) {
    switch (evt.type) {
      case "chess_match_started":
        this.applyStarted(evt);
        this.markReady();
        break;
      case "chess_match_rehydrated":
        this.applyRehydrated(evt);
        this.markReady();
        break;
      case "chess_turn_chunk":
        this.applyChunk(evt);
        break;
      case "chess_turn_response":
        this.applyTurnResponse(evt);
        break;
      case "chess_evaluation":
        this.applyEvaluation(evt);
        break;
      case "chess_turn_ready":
        this.applyTurnReady(evt);
        break;
      case "chess_match_pause_pending":
        this.applyPausePending(evt);
        break;
      case "chess_match_paused":
        this.applyPaused(evt);
        break;
      case "chess_match_interrupted":
        this.applyInterrupted(evt);
        break;
      case "chess_match_resumed":
        this.applyResumed(evt);
        break;
      case "chess_match_canceled":
        this.applyCanceled(evt);
        break;
      case "chess_match_finished":
        this.applyFinished(evt);
        break;
      case "chess_match_error":
        this.applyError(evt);
        break;
      default:
        break;
    }
  }

  private markReady() {
    if (this.readySnapshot) return;
    this.readySnapshot = true;
    this.notify(this.readyListeners);
  }

  /** both clocks as the match's rows hold them; undefined for an untimed match */
  private clocksOf(row: ChessMatchRow, claimedAt: number | undefined) {
    const white = row.players?.find(p => p.color === "WHITE")?.clockMs;
    const black = row.players?.find(p => p.color === "BLACK")?.clockMs;
    if (typeof white !== "number" || typeof black !== "number")
      return undefined;
    return { white, black, claimedAt } satisfies ChessClocksState;
  }

  /** a match began: every surface is replaced */
  public applyStarted(evt: EventTypeMap["chess_match_started"]) {
    const { turns, analyses, ...row } = evt.match;
    this.matchSnapshot = row;
    this.clocksSnapshot = this.clocksOf(row, undefined);
    this.notify(this.clocksListeners);
    this.boardSnapshot = evt.snapshot;
    this.turnsSnapshot = turns ?? EMPTY_TURNS;
    this.evaluationsSnapshot = analyses ?? EMPTY_EVALUATIONS;
    this.draftSnapshot = undefined;
    this.pauseSnapshot = EMPTY_PAUSE;
    this.errorSnapshot = undefined;
    this.notify(this.matchListeners);
    this.notify(this.boardListeners);
    this.notify(this.turnsListeners);
    this.notify(this.evaluationsListeners);
    this.notify(this.draftListeners);
    this.notify(this.pauseListeners);
    this.notify(this.errorListeners);
  }

  /** the match as stored, on page load, on reconnect, or pushed when a pause took effect unseen */
  public applyRehydrated(evt: EventTypeMap["chess_match_rehydrated"]) {
    if (typeof evt.data === "undefined") return;
    const { turns, analyses, ...row } = evt.data.match;
    this.matchSnapshot = row;
    this.clocksSnapshot = this.clocksOf(row, evt.data.turnClaimedAt);
    this.notify(this.clocksListeners);
    this.boardSnapshot = evt.data.snapshot;
    this.turnsSnapshot = turns ?? EMPTY_TURNS;
    this.evaluationsSnapshot = analyses ?? EMPTY_EVALUATIONS;
    // a turn in flight is not stored yet: what was seen of it stays, the rest heals at its response
    if (
      this.draftSnapshot?.turnId !==
      turns?.find(turn => turn.settledAt === null)?.id
    )
      this.draftSnapshot = undefined;
    this.pauseSnapshot =
      evt.data.pausePending === true
        ? { pending: true, message: undefined }
        : EMPTY_PAUSE;
    this.notify(this.matchListeners);
    this.notify(this.boardListeners);
    this.notify(this.turnsListeners);
    this.notify(this.evaluationsListeners);
    this.notify(this.draftListeners);
    this.notify(this.pauseListeners);
  }

  /** the only reducer that runs per delta, and the only one that touches the draft alone */
  public applyChunk(evt: EventTypeMap["chess_turn_chunk"]) {
    if (evt.matchId !== this.matchSnapshot?.id) return;
    const seen =
      this.draftSnapshot?.turnId === evt.turnId
        ? this.draftSnapshot.blocks
        : [];
    this.draftSnapshot = {
      turnId: evt.turnId,
      ply: evt.ply,
      color: evt.color,
      blocks: [
        ...seen.filter(block => block.ordinal !== evt.block.ordinal),
        evt.block
      ].sort((left, right) => left.ordinal - right.ordinal)
    };
    this.notify(this.draftListeners);
  }

  /** the turn as stored replaces what was drafted, and the board moves on */
  public applyTurnResponse(evt: EventTypeMap["chess_turn_response"]) {
    if (evt.matchId !== this.matchSnapshot?.id) return;
    this.turnsSnapshot = [
      ...this.turnsSnapshot.filter(turn => turn.id !== evt.turn.id),
      evt.turn
    ].sort((left, right) => left.ordinal - right.ordinal);
    this.boardSnapshot = evt.snapshot;
    this.notify(this.turnsListeners);
    this.notify(this.boardListeners);
    if (typeof this.draftSnapshot !== "undefined") {
      this.draftSnapshot = undefined;
      this.notify(this.draftListeners);
    }
    // the landed turn holds the mover's clock
    if (
      typeof this.clocksSnapshot !== "undefined" &&
      typeof evt.turn.clockMs === "number"
    ) {
      this.clocksSnapshot =
        evt.turn.color === "WHITE"
          ? {
              white: evt.turn.clockMs,
              black: this.clocksSnapshot.black,
              claimedAt: undefined
            }
          : {
              white: this.clocksSnapshot.white,
              black: evt.turn.clockMs,
              claimedAt: undefined
            };
      this.notify(this.clocksListeners);
    }
  }

  /** S→C turn ready, answered C→S from the store so a tab that is not rendering still asks. The server plays it once */
  public applyTurnReady(evt: EventTypeMap["chess_turn_ready"]) {
    if (evt.matchId !== this.matchSnapshot?.id) return;
    if (typeof evt.clocks !== "undefined") {
      this.clocksSnapshot = { ...evt.clocks, claimedAt: undefined };
      this.notify(this.clocksListeners);
    }
    if (this.boundClient === null) return;
    this.boundClient.send("chess_turn_request", {
      type: "chess_turn_request",
      matchId: evt.matchId,
      ply: evt.ply
    });
  }

  public applyEvaluation(evt: EventTypeMap["chess_evaluation"]) {
    if (evt.matchId !== this.matchSnapshot?.id) return;
    this.evaluationsSnapshot = [
      ...this.evaluationsSnapshot.filter(row => row.id !== evt.analysis.id),
      evt.analysis
    ].sort((left, right) => left.ply - right.ply);
    this.notify(this.evaluationsListeners);
  }

  public applyPausePending(evt: EventTypeMap["chess_match_pause_pending"]) {
    if (evt.matchId !== this.matchSnapshot?.id) return;
    this.pauseSnapshot = { pending: true, message: undefined };
    this.notify(this.pauseListeners);
  }

  public applyPaused(evt: EventTypeMap["chess_match_paused"]) {
    if (typeof this.matchSnapshot === "undefined") return;
    if (evt.matchId !== this.matchSnapshot.id) return;
    this.matchSnapshot = {
      ...this.matchSnapshot,
      status: evt.status,
      pausedReason: evt.pausedReason,
      pausedAt: new Date(evt.pausedAt)
    };
    this.pauseSnapshot = EMPTY_PAUSE;
    this.notify(this.matchListeners);
    this.notify(this.pauseListeners);
  }

  public applyInterrupted(evt: EventTypeMap["chess_match_interrupted"]) {
    if (typeof this.matchSnapshot === "undefined") return;
    if (evt.matchId !== this.matchSnapshot.id) return;
    this.matchSnapshot = {
      ...this.matchSnapshot,
      status: evt.status,
      pausedReason: evt.pausedReason,
      pausedAt: new Date(evt.pausedAt)
    };
    this.pauseSnapshot = { pending: false, message: evt.message };
    this.notify(this.matchListeners);
    this.notify(this.pauseListeners);
  }

  public applyResumed(evt: EventTypeMap["chess_match_resumed"]) {
    if (typeof this.matchSnapshot === "undefined") return;
    if (evt.matchId !== this.matchSnapshot.id) return;
    this.matchSnapshot = {
      ...this.matchSnapshot,
      status: evt.status,
      pausedReason: null,
      pausedAt: null
    };
    this.boardSnapshot = evt.snapshot;
    this.pauseSnapshot = EMPTY_PAUSE;
    this.notify(this.matchListeners);
    this.notify(this.boardListeners);
    this.notify(this.pauseListeners);
  }

  /** the owner stopped it: the row ends, and a turn in flight is dropped */
  public applyCanceled(evt: EventTypeMap["chess_match_canceled"]) {
    if (typeof this.matchSnapshot === "undefined") return;
    if (evt.matchId !== this.matchSnapshot.id) return;
    this.matchSnapshot = {
      ...this.matchSnapshot,
      status: evt.status,
      pgn: evt.pgn,
      endedAt: new Date(evt.endedAt)
    };
    this.pauseSnapshot = EMPTY_PAUSE;
    this.notify(this.matchListeners);
    this.notify(this.pauseListeners);
    if (typeof this.draftSnapshot !== "undefined") {
      this.draftSnapshot = undefined;
      this.notify(this.draftListeners);
    }
  }

  public applyFinished(evt: EventTypeMap["chess_match_finished"]) {
    if (typeof this.matchSnapshot === "undefined") return;
    if (evt.matchId !== this.matchSnapshot.id) return;
    this.matchSnapshot = {
      ...this.matchSnapshot,
      status: evt.status,
      ending: evt.ending,
      winner: evt.winner,
      pgn: evt.pgn,
      endedAt: new Date(evt.endedAt)
    };
    this.pauseSnapshot = EMPTY_PAUSE;
    this.notify(this.matchListeners);
    this.notify(this.pauseListeners);
    // lost on time: the loser's clock reads zero
    if (
      evt.ending === "TIMEOUT" &&
      evt.winner !== null &&
      typeof this.clocksSnapshot !== "undefined"
    ) {
      this.clocksSnapshot =
        evt.winner === "WHITE"
          ? {
              white: this.clocksSnapshot.white,
              black: 0,
              claimedAt: undefined
            }
          : {
              white: 0,
              black: this.clocksSnapshot.black,
              claimedAt: undefined
            };
      this.notify(this.clocksListeners);
    }
  }

  /** a refused command. Not filtered by match: a refused start names a match the store never held */
  public applyError(evt: EventTypeMap["chess_match_error"]) {
    this.errorSnapshot = evt.statusText;
    this.notify(this.errorListeners);
  }

  /** once shown, so the same refusal twice in a row is still two changes */
  public clearError() {
    if (typeof this.errorSnapshot === "undefined") return;
    this.errorSnapshot = undefined;
    this.notify(this.errorListeners);
  }

  /** the owner closed an ended match: every surface goes back to empty */
  public clear() {
    this.matchSnapshot = undefined;
    this.boardSnapshot = undefined;
    this.turnsSnapshot = EMPTY_TURNS;
    this.evaluationsSnapshot = EMPTY_EVALUATIONS;
    this.draftSnapshot = undefined;
    this.pauseSnapshot = EMPTY_PAUSE;
    this.errorSnapshot = undefined;
    this.clocksSnapshot = undefined;
    this.notify(this.matchListeners);
    this.notify(this.boardListeners);
    this.notify(this.turnsListeners);
    this.notify(this.evaluationsListeners);
    this.notify(this.draftListeners);
    this.notify(this.pauseListeners);
    this.notify(this.errorListeners);
    this.notify(this.clocksListeners);
  }
}

export const chessStore = new ChessStore();
