import type {
  AnthropicChessCodeRun,
  AnthropicChessStreamBlock,
  AnthropicChessToolUse,
  MapContentBlock
} from "@/anthropic/types.ts";
import type {
  ChessRoundFailure,
  ChessSubmissionCall,
  ChessTurnParams
} from "@/chess-engine/types.ts";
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
import type { EventTypeMap } from "@slipstream/types";

/**
 * Chess for Anthropic models, beside chat and never inside it: one turn of one seat, from the request for it to
 * the frame that says what the match does next. It streams to the socket that asked, as the chat method does.
 */
export class AnthropicChessService extends AnthropicChatService {
  // turnId → the container the turn's code runs in: named by the first reply that used it, sent back on every
  // request after, dropped when the turn's conversation is over
  private readonly chessContainerRegistry = new Map<string, string>();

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
    timed,
    signal
  }: ChessTurnParams<"anthropic">) {
    const model = this.handleModelChess(m);
    const client = this.getClient(apiKey);

    // a seat has the board's tools and the provider's code execution: no web, none of the function tools that
    // read the owner's conversations and documents
    const tools = this.chessToolsAnthropic(hint, timed);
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
    // round → provider index → the block as it streams. Outside the try: a round cut short is salvaged from it
    const roundBlocks = new Map<number, Map<number, AnthropicChessStreamBlock>>();
    // server_tool_use id → a program waiting for its result. A paused turn's result comes in a later request
    const codeRuns = new Map<string, AnthropicChessCodeRun>();

    try {
      // `round` is the request's number within the turn, not within this run
      for (
        let round = roundOffset;
        round <= roundOffset + MAX_TOOL_ROUNDS;
        round++
      ) {
        currentRound = round;
        tRound = performance.now();
        const live = new Map<number, AnthropicChessStreamBlock>();
        roundBlocks.set(round, live);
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
            container: this.chessContainerRegistry.get(turnId),
            betas: this.handleBetaHeaders(model, false)
          },
          { signal, maxRetries: 2 }
        );

        // a tool call's arguments arrive as pieces of JSON text, by the provider's own index
        const inputJson = Array.of<string>();
        const toolCalls = Array.of<AnthropicChessToolUse>();
        // what goes back on the next request: every block of the reply, unchanged and in order
        const reply =
          Array.of<
            MapContentBlock<
              | "thinking"
              | "redacted_thinking"
              | "text"
              | "tool_use"
              | "server_tool_use"
              | "code_execution_tool_result"
              | "bash_code_execution_tool_result"
              | "text_editor_code_execution_tool_result"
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
            if (
              typeof chunk.message.container !== "undefined" &&
              chunk.message.container !== null
            )
              this.chessContainerRegistry.set(
                turnId,
                chunk.message.container.id
              );
            const used = chunk.message.usage;
            // input_tokens leaves out what was read from or written to the cache; the row holds all three
            roundCached = used.cache_read_input_tokens ?? 0;
            roundInput =
              used.input_tokens +
              roundCached +
              (used.cache_creation_input_tokens ?? 0);
          } else if (chunk.type === "content_block_start") {
            live.set(chunk.index, {
              block: chunk.content_block,
              startedAt: performance.now(),
              startedOn: new Date(Date.now()),
              closed: false
            });
            inputJson[chunk.index] = "";
          } else if (chunk.type === "content_block_delta") {
            const open = live.get(chunk.index);
            if (typeof open === "undefined") continue;
            const { block, startedAt: began } = open;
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
              (block.type === "tool_use" || block.type === "server_tool_use")
            ) {
              inputJson[chunk.index] =
                (inputJson[chunk.index] ?? "") + chunk.delta.partial_json;
            }
          } else if (chunk.type === "content_block_stop") {
            const open = live.get(chunk.index);
            if (typeof open === "undefined") continue;
            open.closed = true;
            const { block, startedAt: began, startedOn: beganOn } = open;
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
            } else if (block.type === "server_tool_use") {
              // a program the seat runs in the provider's container. Its result is a block of its own
              const written = inputJson[chunk.index] ?? "";
              const payload =
                written.length > 0
                  ? written
                  : JSON.stringify(block.input ?? {});
              if (written.length > 0) {
                try {
                  block.input = JSON.parse<Record<string, unknown>>(written);
                } catch {
                  block.input = {};
                }
              }
              reply.push(block);
              codeRuns.set(block.id, {
                call: block,
                payload,
                ordinal: nextOrdinal++,
                round,
                startedOn: beganOn,
                startedAt: began
              });
            } else if (
              block.type === "code_execution_tool_result" ||
              block.type === "bash_code_execution_tool_result" ||
              block.type === "text_editor_code_execution_tool_result"
            ) {
              reply.push(block);
              const run = codeRuns.get(block.tool_use_id);
              if (typeof run !== "undefined") {
                codeRuns.delete(block.tool_use_id);
                // a program the model ran: a use with no typed row
                toolUses.push({
                  round: run.round,
                  ordinal: run.ordinal,
                  startedAt: run.startedOn,
                  endedAt: new Date(Date.now()),
                  name: run.call.name,
                  toolCallId: run.call.id,
                  containerId: this.chessContainerRegistry.get(turnId),
                  input: run.payload,
                  output: JSON.stringify(block.content),
                  status: "error_code" in block.content ? "FAILED" : "COMPLETED",
                  errorCode:
                    "error_code" in block.content
                      ? block.content.error_code
                      : undefined,
                  durationMs: Math.max(0, performance.now() - run.startedAt)
                });
              }
            }
          } else if (chunk.type === "message_delta") {
            if (
              typeof chunk.delta.container !== "undefined" &&
              chunk.delta.container !== null
            )
              this.chessContainerRegistry.set(
                turnId,
                chunk.delta.container.id
              );
            if (chunk.delta.stop_reason !== null)
              stopReason = chunk.delta.stop_reason;
            roundOutput = chunk.usage.output_tokens;
          } else if (chunk.type === "message_stop") {
            roundCompleted = true;
          }
        }

        if (!roundCompleted) {
          // an aborted stream ends without throwing
          if (typeof failure === "undefined")
            failure = {
              ending: signal.aborted ? "CANCELLED" : "INTERRUPTED",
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
            toolCalls.length > 0 || stopReason === "pause_turn"
              ? "COMPLETED"
              : stopReason === "refusal"
                ? "REFUSED"
                : "NO_ACTION",
          errorMessage:
            toolCalls.length === 0 &&
            stopReason !== "end_turn" &&
            stopReason !== "pause_turn"
              ? `the reply ended with ${stopReason ?? "no stop reason"}`
              : undefined,
          elapsedMs: performance.now() - tRound,
          inputTokens: roundInput,
          outputTokens: roundOutput,
          cachedTokens: roundCached,
          totalTokens: roundInput + roundOutput
        });

        if (toolCalls.length === 0) {
          // the provider paused its own tool run: the reply goes back as it is and the run carries on
          if (stopReason === "pause_turn") {
            messages = [...messages, { role: "assistant", content: reply }];
            continue;
          }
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

    // a round cut short: its open reasoning and text, timed to the cut
    const cut = roundBlocks.get(currentRound);
    if (typeof cut !== "undefined")
      for (const open of cut.values()) {
        if (open.closed) continue;
        const durationMs = Math.max(0, performance.now() - open.startedAt);
        if (open.block.type === "thinking" && open.block.thinking.length > 0)
          blocks.push({
            round: currentRound,
            ordinal: nextOrdinal++,
            type: "THINKING",
            content: open.block.thinking,
            durationMs,
            startedAt: open.startedOn,
            endedAt: new Date(Date.now())
          });
        else if (
          open.block.type === "thinking" ||
          open.block.type === "redacted_thinking"
        )
          // thinking the provider kept to itself, cut before its payload came: only how long it ran
          blocks.push({
            round: currentRound,
            ordinal: nextOrdinal++,
            type: "ENCRYPTED_THINKING",
            content: "",
            durationMs,
            startedAt: open.startedOn,
            endedAt: new Date(Date.now())
          });
        else if (open.block.type === "text" && open.block.text.length > 0)
          blocks.push({
            round: currentRound,
            ordinal: nextOrdinal++,
            type: "TEXT",
            content: open.block.text,
            durationMs,
            startedAt: open.startedOn,
            endedAt: new Date(Date.now())
          });
      }

    // a program still running when the turn ended: kept as a failed use, with the code it was running
    for (const run of codeRuns.values())
      toolUses.push({
        round: run.round,
        ordinal: run.ordinal,
        startedAt: run.startedOn,
        endedAt: new Date(Date.now()),
        name: run.call.name,
        toolCallId: run.call.id,
        containerId: this.chessContainerRegistry.get(turnId),
        input: run.payload,
        output: "",
        status: "FAILED",
        errorCode: "NO_RESULT",
        errorMessage: "the turn ended before its result came",
        durationMs: Math.max(0, performance.now() - run.startedAt)
      });
    this.chessContainerRegistry.delete(turnId);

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
      ws.send(
        JSON.stringify({
          type: "chess_match_interrupted",
          matchId,
          turnId,
          status: "PAUSED",
          pausedReason: "ERROR",
          message: settled.message,
          pausedAt: settled.match.pausedAt?.getTime() ?? Date.now()
        } satisfies EventTypeMap["chess_match_interrupted"])
      );
    } else if (settled.next === "paused") {
      // USER_DRIVEN: socket open
      if (settled.match.pausedReason === "USER_DRIVEN") {
        const frame = JSON.stringify({
          type: "chess_match_paused",
          matchId,
          status: "PAUSED",
          pausedReason: "USER_DRIVEN",
          pausedAt: settled.match.pausedAt?.getTime() ?? Date.now()
        } satisfies EventTypeMap["chess_match_paused"]);
        ws.send(frame);
      }
    } else {
      // S→C: next turn ready
      const frame = JSON.stringify({
        type: "chess_turn_ready",
        matchId,
        color: settled.color,
        ply: settled.ply,
        clocks: settled.clocks
      } satisfies EventTypeMap["chess_turn_ready"]);
      ws.send(frame);
    }

    // S→C: the new position's evaluation, at depth 12 and again when its search ends
    if (typeof settled.evaluation !== "undefined") {
      const first = await settled.evaluation.first;
      if (first.ok) {
        const frame = JSON.stringify({
          type: "chess_evaluation",
          matchId,
          analysis: first.row
        } satisfies EventTypeMap["chess_evaluation"]);
        ws.send(frame);
      }
      const last = await settled.evaluation.last;
      // a search with one result gives the same one twice
      if (last.ok && last !== first) {
        const frame = JSON.stringify({
          type: "chess_evaluation",
          matchId,
          analysis: last.row
        } satisfies EventTypeMap["chess_evaluation"]);
        ws.send(frame);
      }
    }
  }
}
