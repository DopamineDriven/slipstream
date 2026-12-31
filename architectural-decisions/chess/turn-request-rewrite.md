# Chess: the turn-request rewrite (proposal)

**2026-12-30 · claude-fable-5-2 · Applied the same day, at Andrew's word ("okay read it all over, can you please make those updates?"). The tree is now the source of truth; the listings below are the proposal as he read it.**

Where the applied code differs from the listings:

- **The engine's types live in `chess-engine/types.ts`.** Andrew moved them there after reading
  this (`ChessLiveMatch`, `ChessLiveTurn`, `SettleTurnParams` and the older ones), so
  `chess-engine/index.ts` imports its types and declares none.
- **The resolver adds `chess: this.chessEngine` to the turn's params.** `prepareTurn` returning
  `chess: this` did not survive declaration output, which the overlay check had switched off.
- **The OpenAI chess method was converted the same way,** `chess-engine/match.ts` is deleted,
  `exe()` constructs `AnthropicService` again and passes the engine service to the resolver, and
  the page's chess store answers `chess_turn_ready` with `chess_turn_request`.

Checked after applying: both `ws-server` and `apps/web` typecheck with no errors and lint clean.
Three scripted tests pass with no provider call and no database: the engine service on a real
board with a stubbed database (38 checks: claim, stale and duplicate asks, retry, interrupt, pause
pending and immediate, resume, the owner leaving, a restart, stop, checkmate, a missing key), the
Anthropic method (38 checks) and the OpenAI method (8 checks) on scripted streams. No real match
has been played on the new shape.

Written at Andrew's request: "I would like to see a complete rewrite proposal please, for the
chess-engine service and the anthropic chess.ts file. I'd like to ensure we start off with agreed
upon patterns and conventions ... the entirety of the code in uninterrupted markdown blocks for
each file". Each file below is complete, in one block.

It builds on what he had already set up that day: `chess_turn_ready` and `chess_turn_request` in
the contract, `AnthropicChatService` in `anthropic/chat.ts`, `AnthropicChessService` on top of it,
`AnthropicService.routeAnthropic("CHESS" | "CHAT", ...)`, and the `chessTurnRequest` stub in the
resolver.

How it was checked: the four files were typechecked as an overlay on the real server (path
mapping in a throwaway config, nothing in the tree touched). They report no errors. The only
errors the overlay raised that come from this change are the two expected ones in
`openai/responses-chess.ts`, the old lane this replaces. Nothing here has been run.

## The flow

```
chess_match_start     -> resolver.chessMatchStart     -> engine.startModelMatch
                         ws: chess_match_started, chess_evaluation, chess_turn_ready

chess_turn_request    -> resolver.chessTurnRequest    -> engine.prepareTurn (claims userId~matchId~ply)
                         switch (provider) -> svc.routeAnthropic("CHESS", props)
                           provider: stream, ws chunks inline, engine.runTool
                           provider: engine.settleTurn (the move is checked, every row written)
                           provider: ws: chess_turn_response, chess_evaluation, then one of
                                     chess_turn_ready | chess_match_finished | chess_match_paused
                                     | chess_match_interrupted | chess_match_canceled

chess_match_pause     -> resolver.chessMatchPause     -> engine.pauseMatch
                         a turn in flight: ws: chess_match_pause_pending    none: ws: chess_match_paused
chess_match_resume    -> resolver.chessMatchResume    -> engine.resumeMatch
                         ws: chess_match_resumed, then chess_turn_ready unless a pause was only withdrawn
chess_match_cancel    -> resolver.chessMatchCancel    -> engine.cancelMatch
                         a turn in flight: it is aborted and says so    none: ws: chess_match_canceled
chess_match_rehydrate -> resolver.chessMatchRehydrate -> engine.rehydrate
                         ws: chess_match_rehydrated, then chess_turn_ready if the match is waiting
```

There is no loop, no background runner and no set of the owner's sockets. `chess-engine/match.ts`
is deleted.

## Conventions this proposes, to agree or change

1. **The socket that asked is the socket that is told.** Every frame of a turn goes to the `ws`
   that sent `chess_turn_request`, as a chat reply goes to the socket that sent the request.
2. **Frames are inline.** Each is a `const frame = JSON.stringify({...} satisfies
   EventTypeMap["..."])` followed by `ws.send(frame)`, at the point in the flow where it happens.
   No send helpers, in the resolver or in a provider.
3. **Routing is in the resolver.** One handler per event; `chessTurnRequest` has the provider
   `switch` and uses `this.providers.getRequiredInstance(...)`.
4. **A provider's chess method does the whole turn and returns nothing.** It streams, runs the
   board's tools, calls the shared `settleTurn`, and sends the outcome.
5. **The engine service never sends.** Its methods return `{ ok: true, ... } | { ok: false,
   reason }` and the caller decides what to say.
6. **Two registries, each with one key.** `matchRegistry` (match id to the live board) and
   `turnRegistry` (`userId~matchId~ply` to the turn in flight). Claiming the turn is a `has` then a
   `set` with nothing awaited between them.
7. **Provider types through `UTR` maps,** never a builder type of our own.
8. **`chess` and `game` travel in the turn's params.** The alternative is injecting the engine
   service into every provider's constructor, which touches each chat class. This is the one
   convention here I am least sure of.

## What changes in behaviour

- **A second tab sees nothing live.** It gets the match when it loads or reconnects. A Pause or
  Stop pressed in a tab that is not the one asking for turns gets its immediate reply there; the
  frame that says the turn settled goes to the tab that asked for the turn.
- **Leaving is still a pause, recorded when the turn in flight settles** and finds its socket
  closed. A match left between two turns stays `IN_PROGRESS` and the next page to load is sent
  `chess_turn_ready`.
- **A refused move** is retried by sending `chess_turn_ready` for the same ply. Two failed tries at
  one position still interrupt the match, as today.
- **`runMatch` is gone,** so a script can no longer await a whole match; it would send requests as
  a page does.
- **Nothing reads a turn key back,** so there is no parser for it. The fixed layout makes one
  trivial to add.

## Not shown here, and what each needs

| File | Change |
| --- | --- |
| `chess-engine/match.ts` | Deleted |
| `openai/responses-chess.ts` | The same three changes as the Anthropic file |
| `src/index.ts` | Construct `AnthropicService` again (the line that constructs `AnthropicChessService` no longer typechecks against your new chain: `src/index.ts:444`); drop `ChessMatchService`; pass the engine service to the resolver |
| `resolver/connection.ts`, `dispatch.ts`, `index.ts` | The eleventh constructor parameter's type |
| `apps/web` `ChessProvider` | Answer `chess_turn_ready` with `chess_turn_request`; drop the frames it no longer gets as a second tab |

## `apps/ws-server/src/chess-engine/types.ts`

What a provider's chess method is handed. `sockets` became `ws`; `ChessTurnProposal` is gone because nothing is returned.

```ts
import type { ChessEngineService } from "@/chess-engine/index.ts";
import type { ChessDown } from "@d0paminedriven/chessdown-stocked";
import type { WebSocket } from "ws";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type { ChessEffortOrReasoning, ModelMap } from "@slipstream/types";

/** what a provider's chess method is handed for one turn: the chess counterpart of a chat request's props */
export interface ChessTurnParams<P extends Lowercase<$Enums.Provider>> {
  chess: ChessEngineService;
  game: ChessDown;
  /** the socket that asked for the turn; every frame of the turn goes to it */
  ws: WebSocket;
  userId: string;
  matchId: string;
  turnId: string;
  ply: number;
  color: $Enums.ChessColor;
  /** where this run numbers its blocks from: the turn may already hold some */
  blockOffset: number;
  /** where this run numbers its requests from */
  roundOffset: number;
  model: ModelMap[P];
  effortOrReasoning: ChessEffortOrReasoning | undefined;
  apiKey: string;
  system: string;
  turnText: string;
  hint: boolean;
  signal: AbortSignal;
}
```

## `apps/ws-server/src/resolver/chess.ts`

The six handlers. `chessTurnRequest` holds the provider `switch`. Every frame is built and sent inline; there is no error helper and no socket set. The constructor's last parameter is the engine service, where it was the match service.

```ts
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
        startId: event.startId
      });

      if (!started.ok) {
        const statusText =
          started.reason === "invalid_seat"
            ? `${started.model} cannot sit as ${started.color}: ${started.seatReason}`
            : started.reason === "invalid_start"
              ? `${started.startId} is not one of the 960 starting positions`
              : started.reason === "no_lane"
                ? `${started.provider} models cannot sit at the board yet`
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
      if (started.evaluation.ok) {
        ws.send(
          JSON.stringify({
            type: "chess_evaluation",
            matchId: event.matchId,
            analysis: started.evaluation.row
          } satisfies EventTypeMap["chess_evaluation"])
        );
      }
      // the board is set: the page asks for the first turn
      ws.send(
        JSON.stringify({
          type: "chess_turn_ready",
          matchId: event.matchId,
          color: started.snapshot.live.turn === "white" ? "WHITE" : "BLACK",
          ply: started.snapshot.live.ply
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

  /**
   * one turn of a match, asked for by the page that is showing it. The provider's chess method does the whole
   * turn and says what comes next; nothing comes back from it
   */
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
          ply: resumed.snapshot.live.ply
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
      // a match that is playing with no turn in flight was left between turns: this page can ask for the next
      if (!state.waiting) return;
      ws.send(
        JSON.stringify({
          type: "chess_turn_ready",
          matchId: state.data.match.id,
          color: state.data.snapshot.live.turn === "white" ? "WHITE" : "BLACK",
          ply: state.data.snapshot.live.ply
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
```

## `apps/ws-server/src/anthropic/chess.ts`

Your current file (constructor, tool list, effort overloads, `handleModelChess`, `routeAnthropicChess` all as you have them) with three changes: frames go to `ws`, the token totals that were only ever returned are dropped, and the method ends by settling the turn and saying what comes next.

```ts
import type { MapContentBlock } from "@/anthropic/types.ts";
import type {
  ChessRoundFailure,
  ChessSubmissionCall
} from "@/chess-engine/index.ts";
import type { ChessTurnParams } from "@/chess-engine/types.ts";
import type { LocalToolBroker } from "@/local-tools/local-tool-broker.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type {
  ChessToolUseRecord,
  ChessTurnBlockInput,
  ChessTurnRoundInput
} from "@/prisma/chess.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { ToolCatalogService } from "@/tool-catalog/index.ts";
import type { Anthropic } from "@anthropic-ai/sdk";
import { AnthropicChatService } from "@/anthropic/chat.ts";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type {
  AnthropicModelIdUnion,
  ChessEffortOrReasoning,
  EventTypeMap,
  UTR
} from "@slipstream/types";

export type AnthropicResContentBlockObj = UTR<
  Anthropic.Beta.BetaContentBlock,
  "type"
>;

export type MapResContentBlock<
  T extends keyof AnthropicResContentBlockObj =
    keyof AnthropicResContentBlockObj
> = {
  [P in T]: AnthropicResContentBlockObj[P];
}[T];

/** a tool call of the request in flight, with the place its block holds */
interface AnthropicChessToolUse {
  call: MapResContentBlock<"tool_use">;
  /** the arguments as the model wrote them; the block holds them parsed */
  payload: string;
  ordinal: number;
  startedOn: Date;
}

/**
 * Chess for Anthropic models, beside chat and never inside it: one turn of one seat, from the request for it to
 * the frame that says what the match does next. It streams to the socket that asked, as the chat method does.
 */
export class AnthropicChessService extends AnthropicChatService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    userStoreVector: UserStoreVectorService,
    memoryService: ConversationMemoryVectorService,
    toolCatalog: ToolCatalogService,
    redis: EnhancedRedisPubSub,
    localToolBroker: LocalToolBroker,
    apiKey: string
  ) {
    super(
      logger,
      prisma,
      userStoreVector,
      memoryService,
      toolCatalog,
      redis,
      localToolBroker,
      apiKey
    );
  }
  /** the board's tools, in the wording every lane shares, as Anthropic takes them */
  protected chessToolsAnthropic(hint: boolean) {
    const submit = this.prisma.chessSubmitActionToolOpenAI();
    const inspect = this.prisma.chessInspectPositionToolOpenAI();
    const request = this.prisma.chessHintToolOpenAI();
    const arr = Array.of<Anthropic.Beta.BetaTool>();
    // chess_submit_action

    arr.push({
      name: submit.name,
      description: submit.description,
      input_schema: {
        type: "object",
        properties: submit.parameters.properties,
        required: [...submit.parameters.required],
        additionalProperties: false
      }
    });
    // chess_inspect_position
    arr.push({
      name: inspect.name,
      description: inspect.description,
      input_schema: {
        type: "object",
        properties: inspect.parameters.properties,
        required: [...inspect.parameters.required],
        additionalProperties: false
      }
    });
    if (hint) {
      // chess_request_hint
      arr.push({
        name: request.name,
        description: request.description,
        input_schema: {
          type: "object" as const,
          properties: request.parameters.properties,
          additionalProperties: false
        }
      });
    }
    return arr satisfies Anthropic.Beta.BetaTool[];
  }

  /** the seat's effort. A level the model lacks goes up to the next it has, never down */
  protected chessEffortAnthropic(
    model: "claude-haiku-4-5-20251001",
    effortOrReasoning: ChessEffortOrReasoning | undefined
  ): undefined;
  protected chessEffortAnthropic(
    model: Exclude<AnthropicModelIdUnion, "claude-haiku-4-5-20251001">,
    effortOrReasoning: ChessEffortOrReasoning | undefined
  ): {
    readonly effort: ChessEffortOrReasoning;
  };
  protected chessEffortAnthropic(
    model: AnthropicModelIdUnion,
    effortOrReasoning: ChessEffortOrReasoning | undefined
  ) {
    const asked = effortOrReasoning ?? "max";
    // haiku 4.5 doesn't support effort (only remaining model to not support it)
    if (model === "claude-haiku-4-5-20251001") return;

    // low | medium | high
    else if (model === "claude-opus-4-5-20251101") {
      return { effort: "high" } as const;
    }
    // low | medium | high | max
    else if (model === "claude-opus-4-6" || model === "claude-sonnet-4-6") {
      return { effort: asked === "xhigh" ? "max" : asked } as const;
    }
    return { effort: asked } as const;
  }

  public async routeAnthropicChess({
    model,
    ...rest
  }: ChessTurnParams<"anthropic">) {
    return this.handleAnthropicChessTurn({ model, ...rest });
  }
  protected handleModelChess(m: string | undefined) {
    if (!m || !this.prisma.filterForAnthropic(m))
      return "claude-opus-4-6" as const;
    else if (m === "claude-haiku-4-5-20251001")
      return "claude-haiku-5-5" as const;
    else return m;
  }
  protected async handleAnthropicChessTurn({
    chess,
    game,
    userId,
    matchId,
    turnId,
    ply,
    color,
    ws,
    blockOffset,
    roundOffset,
    model: m,
    effortOrReasoning,
    apiKey,
    system,
    turnText,
    hint,
    signal
  }: ChessTurnParams<"anthropic">) {
    const model = this.handleModelChess(m);
    const client = this.getClient(apiKey);

    // a seat has the board's tools and nothing else: no web, no code, none of the function tools that read the
    // owner's conversations and documents
    const tools = this.chessToolsAnthropic(hint);
    const { max_tokens, thinking } = this.handleMaxTokensAndThinking(model);

    const submissions = Array.of<ChessSubmissionCall>();
    const rounds = Array.of<ChessTurnRoundInput>();
    const blocks = Array.of<ChessTurnBlockInput>();
    // uses that are not chess tools: a call left unrun
    const toolUses = Array.of<ChessToolUseRecord>();
    // the place the next block takes among the turn's blocks
    let nextOrdinal = blockOffset;
    let failure: ChessRoundFailure | undefined = undefined;
    let refused = false;
    let currentRound = roundOffset;
    let tRound = 0;
    // backstop only, as in the chat lane
    const MAX_TOOL_ROUNDS = 10_000_000;
    let messages = Array.of<Anthropic.Beta.BetaMessageParam>({
      role: "user",
      content: turnText
    });

    try {
      // `round` is the request's number within the turn, not within this run
      for (
        let round = roundOffset;
        round <= roundOffset + MAX_TOOL_ROUNDS;
        round++
      ) {
        currentRound = round;
        tRound = performance.now();
        const stream = await client.beta.messages.create(
          {
            stream: true,
            model,
            max_tokens,
            thinking,
            system: [{ type: "text", text: system }],
            messages,
            tools,
            tool_choice: { type: "auto" },
            output_config: this.chessEffortAnthropic(model, effortOrReasoning),
            metadata: { user_id: userId },
            service_tier: "auto",
            betas: this.handleBetaHeaders(model, false)
          },
          { signal, maxRetries: 2 }
        );

        // the reply in flight, by the provider's own index: its blocks as it sends them, filled by their deltas
        const content = Array.of<Anthropic.Beta.BetaContentBlock>();
        const startedAt = Array.of<number>();
        const startedOn = Array.of<Date>();
        // a tool call's arguments arrive as pieces of JSON text
        const inputJson = Array.of<string>();
        const toolCalls = Array.of<AnthropicChessToolUse>();
        // what goes back on the next request: every block of the reply, unchanged and in order
        const reply =
          Array.of<
            MapContentBlock<
              "thinking" | "redacted_thinking" | "text" | "tool_use"
            >
          >();
        let requestId: string | undefined = undefined;
        let stopReason: Anthropic.Beta.BetaStopReason | null = null;
        let roundInput = 0,
          roundCached = 0,
          roundOutput = 0;
        let roundCompleted = false;

        for await (const chunk of stream) {
          if (chunk.type === "message_start") {
            requestId = chunk.message.id;
            const used = chunk.message.usage;
            // input_tokens leaves out what was read from or written to the cache; the row holds all three
            roundCached = used.cache_read_input_tokens ?? 0;
            roundInput =
              used.input_tokens +
              roundCached +
              (used.cache_creation_input_tokens ?? 0);
          } else if (chunk.type === "content_block_start") {
            content[chunk.index] = chunk.content_block;
            startedAt[chunk.index] = performance.now();
            startedOn[chunk.index] = new Date(Date.now());
            inputJson[chunk.index] = "";
          } else if (chunk.type === "content_block_delta") {
            const block = content[chunk.index];
            const began = startedAt[chunk.index];
            if (typeof block === "undefined" || typeof began === "undefined")
              continue;
            if (
              chunk.delta.type === "thinking_delta" &&
              block.type === "thinking"
            ) {
              block.thinking += chunk.delta.thinking;
              const frame = JSON.stringify({
                type: "chess_turn_chunk",
                matchId,
                turnId,
                ply,
                color,
                block: {
                  type: "THINKING",
                  content: block.thinking,
                  ordinal: nextOrdinal,
                  round,
                  durationMs: Math.max(0, performance.now() - began)
                }
              } satisfies EventTypeMap["chess_turn_chunk"]);
              ws.send(frame);
            } else if (
              chunk.delta.type === "signature_delta" &&
              block.type === "thinking"
            ) {
              block.signature += chunk.delta.signature;
            } else if (
              chunk.delta.type === "text_delta" &&
              block.type === "text"
            ) {
              block.text += chunk.delta.text;
              const frame = JSON.stringify({
                type: "chess_turn_chunk",
                matchId,
                turnId,
                ply,
                color,
                block: {
                  type: "TEXT",
                  content: block.text,
                  ordinal: nextOrdinal,
                  round,
                  durationMs: Math.max(0, performance.now() - began)
                }
              } satisfies EventTypeMap["chess_turn_chunk"]);
              ws.send(frame);
            } else if (
              chunk.delta.type === "input_json_delta" &&
              block.type === "tool_use"
            ) {
              inputJson[chunk.index] =
                (inputJson[chunk.index] ?? "") + chunk.delta.partial_json;
            }
          } else if (chunk.type === "content_block_stop") {
            const block = content[chunk.index];
            const began = startedAt[chunk.index];
            const beganOn = startedOn[chunk.index];
            if (
              typeof block === "undefined" ||
              typeof began === "undefined" ||
              typeof beganOn === "undefined"
            )
              continue;
            const durationMs = Math.max(0, performance.now() - began);

            if (block.type === "thinking") {
              reply.push(block);
              if (block.thinking.length > 0) {
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: "THINKING",
                  content: block.thinking,
                  durationMs,
                  startedAt: beganOn,
                  endedAt: new Date(Date.now())
                });
              } else if (block.signature.length > 0) {
                // thinking the provider kept to itself: only its signature came. The block holds that payload and
                // how long it ran; the payload is opaque and stays on the server
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: "ENCRYPTED_THINKING",
                  content: block.signature,
                  durationMs,
                  startedAt: beganOn,
                  endedAt: new Date(Date.now())
                });
                const frame = JSON.stringify({
                  type: "chess_turn_chunk",
                  matchId,
                  turnId,
                  ply,
                  color,
                  block: {
                    type: "ENCRYPTED_THINKING",
                    content: "",
                    ordinal: nextOrdinal - 1,
                    round,
                    durationMs
                  }
                } satisfies EventTypeMap["chess_turn_chunk"]);
                ws.send(frame);
              }
            } else if (block.type === "redacted_thinking") {
              reply.push(block);
              blocks.push({
                round,
                ordinal: nextOrdinal++,
                type: "ENCRYPTED_THINKING",
                content: block.data,
                durationMs,
                startedAt: beganOn,
                endedAt: new Date(Date.now())
              });
              const frame = JSON.stringify({
                type: "chess_turn_chunk",
                matchId,
                turnId,
                ply,
                color,
                block: {
                  type: "ENCRYPTED_THINKING",
                  content: "",
                  ordinal: nextOrdinal - 1,
                  round,
                  durationMs
                }
              } satisfies EventTypeMap["chess_turn_chunk"]);
              ws.send(frame);
            } else if (block.type === "text") {
              // an empty text block is not one the provider takes back
              if (block.text.length > 0) {
                reply.push({ type: "text", text: block.text });
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: "TEXT",
                  content: block.text,
                  durationMs,
                  startedAt: beganOn,
                  endedAt: new Date(Date.now())
                });
              }
            } else if (block.type === "tool_use") {
              // the call keeps the place it was made in. Its block and rows are written when it is run, or when
              // the turn settles for a submission
              const written = inputJson[chunk.index] ?? "";
              const payload = written.length > 0 ? written : "{}";
              try {
                block.input = JSON.parse<Record<string, unknown>>(payload);
              } catch {
                // arguments cut short or not JSON: the board refuses them as written, and the reply goes back
                // with an empty input so the request that follows is still one the provider takes
                block.input = {};
              }
              reply.push(block);
              toolCalls.push({
                call: block,
                payload,
                ordinal: nextOrdinal++,
                startedOn: beganOn
              });
            }
          } else if (chunk.type === "message_delta") {
            if (chunk.delta.stop_reason !== null)
              stopReason = chunk.delta.stop_reason;
            roundOutput = chunk.usage.output_tokens;
          } else if (chunk.type === "message_stop") {
            roundCompleted = true;
          }
        }

        if (!roundCompleted) {
          if (typeof failure === "undefined")
            failure = {
              ending: "INTERRUPTED",
              reason: "the message stream ended without completing"
            };
          break;
        }

        if (stopReason === "refusal") refused = true;
        rounds.push({
          round,
          requestId,
          // a request that called nothing left the board as it was
          ending:
            toolCalls.length > 0
              ? "COMPLETED"
              : stopReason === "refusal"
                ? "REFUSED"
                : "NO_ACTION",
          errorMessage:
            toolCalls.length === 0 && stopReason !== "end_turn"
              ? `the reply ended with ${stopReason ?? "no stop reason"}`
              : undefined,
          elapsedMs: performance.now() - tRound,
          inputTokens: roundInput,
          outputTokens: roundOutput,
          cachedTokens: roundCached,
          totalTokens: roundInput + roundOutput
        });

        if (toolCalls.length === 0) {
          // a reply cut off by the token ceiling is not a choice to do nothing
          if (stopReason === "max_tokens")
            failure = {
              ending: "INTERRUPTED",
              reason: "the reply reached the model's output ceiling"
            };
          break;
        }

        // a submitted action ends the turn; calls made beside it are not run
        for (const {
          call,
          payload,
          ordinal,
          startedOn: calledOn
        } of toolCalls) {
          if (call.name === "chess_submit_action")
            submissions.push({
              toolCallId: call.id,
              payload,
              ordinal,
              round,
              startedAt: calledOn
            });
        }
        if (submissions.length > 0) {
          // what was called beside the action stays on record, unrun
          for (const {
            call,
            payload,
            ordinal,
            startedOn: calledOn
          } of toolCalls) {
            if (call.name !== "chess_submit_action")
              toolUses.push({
                round,
                ordinal,
                startedAt: calledOn,
                name: call.name,
                toolCallId: call.id,
                input: payload,
                output: "",
                status: "FAILED",
                errorCode: "NOT_RUN",
                errorMessage:
                  "not run: an action was submitted in the same reply"
              });
          }
          break;
        }

        const toolResults = Array.of<MapContentBlock<"tool_result">>();
        for (const {
          call,
          payload,
          ordinal,
          startedOn: calledOn
        } of toolCalls) {
          const ran = await chess.runTool({
            game,
            turnId,
            ordinal,
            round,
            startedAt: calledOn,
            name: call.name,
            payload,
            toolCallId: call.id,
            signal
          });
          toolResults.push({
            type: "tool_result",
            tool_use_id: call.id,
            content: ran.output
          });
          const frame = JSON.stringify({
            type: "chess_turn_chunk",
            matchId,
            turnId,
            ply,
            color,
            block: {
              type: "TOOL_USE",
              content: "",
              ordinal,
              round,
              durationMs: Math.max(0, Date.now() - calledOn.getTime()),
              toolUses: ran.toolUses
            }
          } satisfies EventTypeMap["chess_turn_chunk"]);
          ws.send(frame);
        }
        messages = [
          ...messages,
          { role: "assistant", content: reply },
          { role: "user", content: toolResults }
        ];
      }
    } catch (error) {
      failure = {
        ending: signal.aborted ? "CANCELLED" : "INTERRUPTED",
        reason: this.prisma.safeErrMsg(error)
      };
      this.logger.warn(
        { turnId, round: currentRound, err: failure.reason },
        "Anthropic chess turn did not finish"
      );
    }

    // the request that never completed still gets its row, saying how it ended
    if (rounds.length <= currentRound - roundOffset)
      rounds.push({
        round: currentRound,
        ending: failure?.ending ?? "INTERRUPTED",
        errorMessage: failure?.reason,
        elapsedMs: performance.now() - tRound
      });
    if (typeof failure === "undefined" && submissions.length === 0 && refused)
      failure = { ending: "REFUSED", reason: "the model declined the request" };

    const settled = await chess.settleTurn({
      userId,
      matchId,
      turnId,
      ply,
      ownerPresent: ws.readyState === ws.OPEN,
      submissions,
      failure,
      rounds,
      blocks,
      toolUses
    });
    if (!settled.ok) return;

    // what was stored at settle and not sent while the turn ran: the submitted action, a call left unrun
    for (const block of settled.toolBlocks) {
      const frame = JSON.stringify({
        type: "chess_turn_chunk",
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
          toolUses: this.prisma.chessToolUsesToSingleton(block.toolUses)
        }
      } satisfies EventTypeMap["chess_turn_chunk"]);
      ws.send(frame);
    }
    if (settled.record !== null) {
      const frame = JSON.stringify({
        type: "chess_turn_response",
        matchId,
        turn: settled.record,
        snapshot: settled.snapshot
      } satisfies EventTypeMap["chess_turn_response"]);
      ws.send(frame);
    }
    if (typeof settled.evaluation !== "undefined" && settled.evaluation.ok) {
      const frame = JSON.stringify({
        type: "chess_evaluation",
        matchId,
        analysis: settled.evaluation.row
      } satisfies EventTypeMap["chess_evaluation"]);
      ws.send(frame);
    }

    if (settled.next === "finished") {
      if (settled.match.ending === null) return;
      const frame = JSON.stringify({
        type: "chess_match_finished",
        matchId,
        status: "FINISHED",
        ending: settled.match.ending,
        winner: settled.match.winner,
        pgn: settled.match.pgn ?? "",
        endedAt: settled.match.endedAt?.getTime() ?? Date.now()
      } satisfies EventTypeMap["chess_match_finished"]);
      ws.send(frame);
    } else if (settled.next === "canceled") {
      const frame = JSON.stringify({
        type: "chess_match_canceled",
        matchId,
        status: "STOPPED",
        pgn: settled.match.pgn ?? "",
        endedAt: settled.match.endedAt?.getTime() ?? Date.now()
      } satisfies EventTypeMap["chess_match_canceled"]);
      ws.send(frame);
    } else if (settled.next === "interrupted") {
      const frame = JSON.stringify({
        type: "chess_match_interrupted",
        matchId,
        turnId,
        status: "PAUSED",
        pausedReason: "ERROR",
        message: settled.message,
        pausedAt: settled.match.pausedAt?.getTime() ?? Date.now()
      } satisfies EventTypeMap["chess_match_interrupted"]);
      ws.send(frame);
    } else if (settled.next === "paused") {
      // a pause because the owner left has nobody to be said to
      if (settled.match.pausedReason !== "USER_DRIVEN") return;
      const frame = JSON.stringify({
        type: "chess_match_paused",
        matchId,
        status: "PAUSED",
        pausedReason: "USER_DRIVEN",
        pausedAt: settled.match.pausedAt?.getTime() ?? Date.now()
      } satisfies EventTypeMap["chess_match_paused"]);
      ws.send(frame);
    } else {
      // the board is ready for its next turn: the page asks for it
      const frame = JSON.stringify({
        type: "chess_turn_ready",
        matchId,
        color: settled.color,
        ply: settled.ply
      } satisfies EventTypeMap["chess_turn_ready"]);
      ws.send(frame);
    }
  }
}
```

## `apps/ws-server/src/chess-engine/index.ts`

The whole engine service. Unchanged from today: seat checks, the evaluator, `beginTurn`, `playMove`, `resign`, `stop`, `rebuildGame`, `reviewMatch`, the advantage text, the tools, the prompts. New: the two registries, `hasLane`, `seatLane`, `turnKey`, `liveMatch`, `prepareTurn`, `releaseTurn`, `interruptMatch`, `pauseMatch`, `resumeMatch`, `cancelMatch`, `rehydrate`, `chessRefusal`. Changed: `startModelMatch` checks the lanes and registers the board; `settleProposal` became `settleTurn`, with the bookkeeping the loop used to do.

```ts
import type { LoggerService } from "@/logger/index.ts";
import type {
  ChessEngineConfigSettings,
  ChessToolUseRecord,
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
  /** the place of the call's TOOL_USE block among the turn's blocks */
  ordinal: number;
  round?: number | null;
  startedAt?: Date;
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
  /** the place of the call's TOOL_USE block among the turn's blocks */
  ordinal: number;
  round?: number | null;
  startedAt?: Date;
  toolCallId?: string | null;
  caller?: $Enums.ChessToolCaller;
  callerToolCallId?: string | null;
  containerId?: string | null;
  elapsedMs?: number;
}

/** a provider request that did not end normally */
export interface ChessRoundFailure {
  ending: Include<
    $Enums.ChessRoundEnding,
    "REFUSED" | "INTERRUPTED" | "CANCELLED"
  >;
  reason?: string;
}

/** a match whose board the server holds, from its start until it ends */
export interface ChessLiveMatch {
  userId: string;
  game: ChessDown;
  match: CreateChessMatchRT;
  /** tries that failed at the position now on the board */
  failures: number;
  /** why the last one failed; the seat is told on its next try */
  retryReason?: string;
}

/** a turn in flight */
export interface ChessLiveTurn {
  controller: AbortController;
  startedAt: number;
  /** a pause asked for while the turn ran; it takes effect when the turn settles */
  pausing: boolean;
  /** a stop asked for while the turn ran; nothing the turn submits is played */
  stopping: boolean;
}

export interface SettleTurnParams {
  userId: string;
  matchId: string;
  turnId: string;
  ply: number;
  /** false once the socket that asked for the turn has closed: the match pauses where it stands */
  ownerPresent: boolean;
  submissions: ChessSubmissionCall[];
  failure?: ChessRoundFailure;
  rounds: ChessTurnRoundInput[];
  blocks: ChessTurnBlockInput[];
  /** uses the provider's method recorded that are not chess tools, such as a program it ran */
  toolUses: ChessToolUseRecord[];
  depth?: number;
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
  // matchId -> the live board of a match
  protected matchRegistry = new Map<string, ChessLiveMatch>();
  // `${userId}~${matchId}~${ply}` -> the turn in flight at that position
  protected turnRegistry = new Map<string, ChessLiveTurn>();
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

  /** the providers a seat can sit on today: the ones with a chess method */
  public hasLane(provider: string) {
    return provider === "openai" || provider === "anthropic";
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
    if (!this.hasLane(white.provider))
      return { ok: false, reason: "no_lane", provider: white.provider } as const;
    if (!this.hasLane(black.provider))
      return { ok: false, reason: "no_lane", provider: black.provider } as const;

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
    this.matchRegistry.set(match.id, { userId, game, match, failures: 0 });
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
    const live: ChessLiveMatch = { userId, game: found.game, match, failures: 0 };
    this.matchRegistry.set(matchId, live);
    return { ok: true, live } as const;
  }

  /**
   * a page asks for the turn at `ply`. The turn is claimed under its key before anything is awaited for it, so of
   * two tabs that ask, one plays it. What comes back is everything a provider's chess method is handed, less the
   * socket and the model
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
    const running: ChessLiveTurn = {
      controller: new AbortController(),
      startedAt: performance.now(),
      pausing: false,
      stopping: false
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

    const stored = await this.prisma.findChessPositionAnalysis(
      matchId,
      ply,
      "EVALUATION"
    );
    const advantage = this.relativeAdvantage(
      snapshot.live.fen,
      stored ?? undefined
    ).text;
    // a retry stays inside the same turn, numbered on from what it holds
    const { blockOffset, roundOffset } = await this.prisma.findChessTurnOffsets(
      turn.id
    );

    return {
      ok: true,
      lane,
      params: {
        chess: this,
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
        system: this.systemText(snapshot.live.turn),
        turnText: this.turnText(
          this.turnContext(snapshot, advantage),
          live.retryReason
        ),
        hint: player.capabilities?.hint === true,
        signal: running.controller.signal
      }
    } as const;
  }

  /** gives a claimed turn back unsettled: it threw before it could settle itself */
  public releaseTurn(userId: string, matchId: string, ply: number) {
    this.turnRegistry.delete(this.turnKey(userId, matchId, ply));
  }

  /** the server pauses a match that cannot go on; whoever called says why to the page */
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
    return { ok: true, withdrawn: false, snapshot } as const;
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
        // a page that loads between Pause and the pause taking effect
        pausePending: running?.pausing === true
      },
      // playing, with no turn in flight: the match is waiting to be asked for its next turn
      waiting:
        found.match.status === "IN_PROGRESS" &&
        found.snapshot.status.type === "ongoing" &&
        typeof running === "undefined"
    } as const;
  }

  /** a command the server will not carry out, as the status the page is told */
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
        return { status: 409, statusText: "this match is in progress" } as const;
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
        return { status: 409, statusText: "this match is not playing" } as const;
      default:
        return {
          status: 500,
          statusText: "the stored moves of this match could not be replayed"
        } as const;
    }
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

  private submittedMove(payload: string) {
    const args = this.parseToolArgs(payload);
    return "move" in args && typeof args.move === "string"
      ? args.move.trim()
      : undefined;
  }

  /**
   * the end of a turn, called by the provider's chess method once its conversation is over. The one submitted move
   * is put to the board, every row of the turn is written, and what the match does next is decided here: the
   * provider's method then says it to the page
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
    // a stop takes away the right to commit: what arrived late is not played
    const failure = running.stopping
      ? ({ ending: "CANCELLED", reason: "the match was stopped" } as const)
      : proposed;
    const turnElapsedMs = performance.now() - running.startedAt;
    const turnActiveMs = turnElapsedMs;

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
        ? failure.ending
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

    // what the board refused is kept on the submit call's own rows
    const errorCode =
      outcome === "REJECTED"
        ? rejection
        : outcome === "MULTIPLE_ACTIONS"
          ? outcome
          : undefined;
    const settled = await this.prisma
      .settleChessTurnProposal({
        turnId,
        matchId: match.id,
        rounds,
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
              depth
            )
          : evaluator;

    live.match = settled.match ?? match;
    // the turn as the page is sent it: only a turn that changed the board is sent
    const record = accepted
      ? await this.prisma.findChessTurnRecord(turnId)
      : null;
    // the turn is over whatever came of it: its claim is given up before anything is said to the page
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
      return { ...settledTurn, next: "canceled", match: stopped.match } as const;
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
      ply: snapshot.live.ply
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
```

