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
import type { OpenAI } from "openai";
import { OpenAIResponsesChatService } from "@/openai/responses-chat.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type { S3Storage } from "@slipstream/storage-s3";
import type { EventTypeMap, Include, UTR } from "@slipstream/types";

interface OpenAIActiveChessBlock {
  content: string;
  startedAt: number;
  startedOn: Date;
  type: Include<$Enums.ChessBlockType, "TEXT" | "THINKING" | "TOOL_USE">;
}

export type OutputItemsObj = UTR<
  OpenAI.Responses.ResponseOutputItem,
  "type"
>;

export type OutputItemMap<T extends keyof OutputItemsObj = keyof OutputItemsObj>= {
  [P in T]: OutputItemsObj[P]
}[T];

export type StreamEventsObj = UTR<
  OpenAI.Responses.ResponseStreamEvent,
  "type"
>;


export type StreamEventsmMap<T extends keyof StreamEventsObj = keyof StreamEventsObj>= {
  [P in T]: StreamEventsObj[P]
}[T];

/** a function call of the request in flight, with the place its block holds */
interface OpenAIChessFunctionCall {
  call: OutputItemMap<"function_call">;
  ordinal: number;
  startedOn: Date;
}

export class OpenAIResponsesChessService extends OpenAIResponsesChatService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    userStoreVector: UserStoreVectorService,
    s3: S3Storage,
    redis: EnhancedRedisPubSub,
    apiKey: string,
    memoryService: ConversationMemoryVectorService,
    localToolBroker: LocalToolBroker
  ) {
    super(
      logger,
      prisma,
      userStoreVector,
      s3,
      redis,
      apiKey,
      memoryService,
      localToolBroker
    );
  }

  /** a seat's tools: the board's functions and, when the match allows them, the provider's code interpreter and programmatic tool calling. No web search, none of the function tools that read the owner's conversations and documents */
  protected chessToolsOpenAI(
    model: string,
    hint: boolean,
    timed: boolean,
    allowCodeExecution: boolean,
    allowPTC: boolean
  ) {
    const arr = Array.of<OpenAI.Responses.Tool>();
    // chess_submit_action
    arr.push(this.prisma.chessSubmitActionToolOpenAI());
    // chess_inspect_position
    arr.push(this.prisma.chessInspectPositionToolOpenAI());
    if (hint) {
      // chess_request_hint
      arr.push(this.prisma.chessHintToolOpenAI());
    }
    if (timed) {
      // chess_check_clock
      arr.push(this.prisma.chessCheckClockToolOpenAI());
    }
    // gpt-5.5 and below get neither tool, as in the chat lane
    if (allowCodeExecution && !this.lacksProgrammaticToolCalling(model)) {
      if (allowPTC) {
        // code_interpreter, which a program may call too
        arr.push({
          type: "code_interpreter",
          container: { type: "auto" },
          allowed_callers: ["direct", "programmatic"]
        });
        // programmatic_tool_calling
        arr.push({ type: "programmatic_tool_calling" });
      } else {
        // code_interpreter
        arr.push({ type: "code_interpreter", container: { type: "auto" } });
      }
    }
    return arr;
  }

  protected async handleOpenaiChessTurn({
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
    model,
    effortOrReasoning,
    apiKey,
    system,
    turnText,
    hint,
    timed,
    allowCodeExecution,
    allowPTC,
    signal
  }: ChessTurnParams<"openai">) {
    const client = this.getClient(apiKey);
    const tools = this.chessToolsOpenAI(
      model,
      hint,
      timed,
      allowCodeExecution,
      allowPTC
    );
    const submissions = Array.of<ChessSubmissionCall>();
    const rounds = Array.of<ChessTurnRoundInput>();
    const blocks = Array.of<ChessTurnBlockInput>();
    // uses that are not chess tools: a program the model ran, a call left unrun
    const toolUses = Array.of<ChessToolUseRecord>();
    // the place the next block takes among the turn's blocks
    let nextOrdinal = blockOffset;
    let activeBlock: OpenAIActiveChessBlock | undefined = undefined;
    // reasoning items whose summary was surfaced as text
    const surfaced = new Set<string>();
    let failure: ChessRoundFailure | undefined = undefined;
    let refusal = "";
    let containerId: string | undefined = undefined;
    let currentRound = roundOffset;
    let tRound = 0;
    // backstop only, as in the chat lane
    const MAX_TOOL_ROUNDS = 10_000_000;
    let roundInput = Array.of<OpenAI.Responses.ResponseInputItem>({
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
        const stream = await client.responses.create(
          {
            stream: true,
            input: roundInput,
            instructions: system,
            store: false,
            model,
            include: [
              "reasoning.encrypted_content",
              "code_interpreter_call.outputs"
            ],
            safety_identifier: userId,
            // the seat's level as sent; none = the model's own default
            reasoning: !this.prisma.isOpenAIReasoningModel(model)
              ? undefined
              : this.prisma.filterForOpenAIEffort(effortOrReasoning)
                ? { effort: effortOrReasoning, summary: "auto" }
                : { summary: "auto" },
            parallel_tool_calls: true,
            tools
          },
          { signal, maxRetries: 2 }
        );

        const functionCalls = Array.of<OpenAIChessFunctionCall>();
        let roundOutput = Array.of<OpenAI.Responses.ResponseInputItem>();
        let roundCompleted = false;

        for await (const s of stream) {
          if (s.type === "response.output_item.added") {
            // any new item ends the block that is open; reasoning opens one,
            // and so does a tool call
            if (activeBlock && activeBlock.content.length > 0) {
              blocks.push({
                round,
                ordinal: nextOrdinal++,
                type: activeBlock.type,
                content: activeBlock.content,
                durationMs: Math.max(
                  0,
                  performance.now() - activeBlock.startedAt
                ),
                startedAt: activeBlock.startedOn,
                endedAt: new Date(Date.now())
              });
            }
            activeBlock =
              s.item.type === "reasoning"
                ? {
                    content: "",
                    startedAt: performance.now(),
                    startedOn: new Date(Date.now()),
                    type: "THINKING"
                  }
                : s.item.type === "function_call" ||
                    s.item.type === "code_interpreter_call"
                  ? {
                      content: "",
                      startedAt: performance.now(),
                      startedOn: new Date(Date.now()),
                      type: "TOOL_USE"
                    }
                  : undefined;
          } else if (
            s.type === "response.reasoning_text.delta" ||
            s.type === "response.reasoning_summary_text.delta"
          ) {
            if (activeBlock?.type !== "THINKING") {
              if (activeBlock && activeBlock.content.length > 0) {
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: activeBlock.type,
                  content: activeBlock.content,
                  durationMs: Math.max(
                    0,
                    performance.now() - activeBlock.startedAt
                  ),
                  startedAt: activeBlock.startedOn,
                  endedAt: new Date(Date.now())
                });
              }
              activeBlock = {
                content: "",
                startedAt: performance.now(),
                startedOn: new Date(Date.now()),
                type: "THINKING"
              };
            }
            activeBlock.content += s.delta;
            surfaced.add(s.item_id);
            const frame = JSON.stringify({
              type: "chess_turn_chunk",
              matchId,
              turnId,
              ply,
              color,
              block: {
                type: activeBlock.type,
                content: activeBlock.content,
                ordinal: nextOrdinal,
                round,
                durationMs: Math.max(0, performance.now() - activeBlock.startedAt)
              }
            } satisfies EventTypeMap["chess_turn_chunk"]);
            ws.send(frame);
          } else if (s.type === "response.output_text.delta") {
            if (activeBlock?.type !== "TEXT") {
              if (activeBlock && activeBlock.content.length > 0) {
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: activeBlock.type,
                  content: activeBlock.content,
                  durationMs: Math.max(
                    0,
                    performance.now() - activeBlock.startedAt
                  ),
                  startedAt: activeBlock.startedOn,
                  endedAt: new Date(Date.now())
                });
              }
              activeBlock = {
                content: "",
                startedAt: performance.now(),
                startedOn: new Date(Date.now()),
                type: "TEXT"
              };
            }
            activeBlock.content += s.delta;
            const frame = JSON.stringify({
              type: "chess_turn_chunk",
              matchId,
              turnId,
              ply,
              color,
              block: {
                type: activeBlock.type,
                content: activeBlock.content,
                ordinal: nextOrdinal,
                round,
                durationMs: Math.max(0, performance.now() - activeBlock.startedAt)
              }
            } satisfies EventTypeMap["chess_turn_chunk"]);
            ws.send(frame);
          } else if (s.type === "response.refusal.delta") {
            refusal += s.delta;
          } else if (
            s.type === "response.output_item.done" &&
            s.item.type === "reasoning"
          ) {
            // reasoning the provider kept to itself: nothing was surfaced, so
            // the block holds the provider's own payload and how long it ran.
            // `done` fires once per item, so this is pushed here and nowhere else
            if (
              !surfaced.has(s.item.id) &&
              typeof s.item.encrypted_content === "string" &&
              s.item.encrypted_content.length > 0
            ) {
              blocks.push({
                round,
                ordinal: nextOrdinal++,
                type: "ENCRYPTED_THINKING",
                content: s.item.encrypted_content,
                durationMs: activeBlock
                  ? Math.max(0, performance.now() - activeBlock.startedAt)
                  : 0,
                startedAt: activeBlock?.startedOn,
                endedAt: new Date(Date.now())
              });
              // the payload is opaque and stays on the server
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
                  durationMs: activeBlock
                    ? Math.max(0, performance.now() - activeBlock.startedAt)
                    : 0
                }
              } satisfies EventTypeMap["chess_turn_chunk"]);
              ws.send(frame);
              activeBlock = undefined;
            }
          } else if (
            s.type === "response.output_item.done" &&
            s.item.type === "function_call"
          ) {
            // the call keeps the place it was made in. Its block and rows are
            // written when it is run, or when the turn settles for a submission
            functionCalls.push({
              call: s.item,
              ordinal: nextOrdinal++,
              startedOn:
                activeBlock?.type === "TOOL_USE"
                  ? activeBlock.startedOn
                  : new Date(Date.now())
            });
            activeBlock = undefined;
          } else if (
            s.type === "response.output_item.done" &&
            s.item.type === "code_interpreter_call"
          ) {
            // a program the model ran: a use with no typed row
            toolUses.push({
              round,
              ordinal: nextOrdinal++,
              startedAt:
                activeBlock?.type === "TOOL_USE"
                  ? activeBlock.startedOn
                  : undefined,
              endedAt: new Date(Date.now()),
              name: "code_interpreter",
              toolCallId: s.item.id,
              containerId: s.item.container_id,
              input: s.item.code ?? "",
              output: JSON.stringify(s.item.outputs ?? []),
              status: s.item.status === "completed" ? "COMPLETED" : "FAILED",
              errorCode:
                s.item.status === "completed" ? undefined : s.item.status,
              durationMs:
                activeBlock?.type === "TOOL_USE"
                  ? Math.max(0, performance.now() - activeBlock.startedAt)
                  : undefined
            });
            containerId = s.item.container_id;
            activeBlock = undefined;
          } else if (s.type === "response.completed") {
            if (activeBlock && activeBlock.content.length > 0) {
              blocks.push({
                round,
                ordinal: nextOrdinal++,
                type: activeBlock.type,
                content: activeBlock.content,
                durationMs: Math.max(
                  0,
                  performance.now() - activeBlock.startedAt
                ),
                startedAt: activeBlock.startedOn,
                endedAt: new Date(Date.now())
              });
            }
            activeBlock = undefined;
            roundOutput = this.replayableOutput(s.response.output);
            const used = s.response.usage;
            rounds.push({
              round,
              requestId: s.response.id,
              // a request that called nothing left the board as it was
              ending:
                functionCalls.length > 0
                  ? "COMPLETED"
                  : refusal.length > 0
                    ? "REFUSED"
                    : "NO_ACTION",
              errorMessage:
                functionCalls.length === 0 && refusal.length > 0
                  ? refusal
                  : undefined,
              elapsedMs: performance.now() - tRound,
              inputTokens: used?.input_tokens,
              outputTokens: used?.output_tokens,
              reasoningTokens: used?.output_tokens_details.reasoning_tokens,
              cachedTokens: used?.input_tokens_details.cached_tokens,
              totalTokens: used?.total_tokens
            });
            roundCompleted = true;
          } else if (
            s.type === "response.failed" ||
            s.type === "response.incomplete"
          ) {
            failure = {
              ending: "INTERRUPTED",
              reason:
                s.response.error?.message ??
                s.response.incomplete_details?.reason ??
                s.type
            };
          }
        }

        if (!roundCompleted) {
          if (typeof failure === "undefined")
            failure = {
              ending: "INTERRUPTED",
              reason: "the response stream ended without completing"
            };
          break;
        }
        if (functionCalls.length === 0) break;

        // a submitted action ends the turn; calls made beside it are not run
        for (const { call, ordinal, startedOn } of functionCalls) {
          if (call.name === "chess_submit_action")
            submissions.push({
              toolCallId: call.call_id,
              payload: call.arguments,
              ordinal,
              round,
              startedAt: startedOn
            });
        }
        if (submissions.length > 0) {
          // what was called beside the action stays on record, unrun
          for (const { call, ordinal, startedOn } of functionCalls) {
            if (call.name !== "chess_submit_action")
              toolUses.push({
                round,
                ordinal,
                startedAt: startedOn,
                name: call.name,
                toolCallId: call.call_id,
                input: call.arguments,
                output: "",
                status: "FAILED",
                errorCode: "NOT_RUN",
                errorMessage: "not run: an action was submitted in the same reply"
              });
          }
          break;
        }

        const toolOutputs =
          Array.of<OpenAI.Responses.ResponseInputItem.FunctionCallOutput>();
        for (const { call, ordinal, startedOn } of functionCalls) {
          const ran = await chess.runTool({
            game,
            turnId,
            ordinal,
            round,
            startedAt: startedOn,
            name: call.name,
            payload: call.arguments,
            toolCallId: call.call_id,
            containerId,
            signal
          });
          toolOutputs.push({
            type: "function_call_output",
            call_id: call.call_id,
            caller: call.caller,
            output: ran.output
          } satisfies OpenAI.Responses.ResponseInputItem.FunctionCallOutput);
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
              durationMs: Math.max(0, Date.now() - startedOn.getTime()),
              toolUses: ran.toolUses
            }
          } satisfies EventTypeMap["chess_turn_chunk"]);
          ws.send(frame);
        }
        roundInput = [...roundInput, ...roundOutput, ...toolOutputs];
      }
    } catch (error) {
      failure = {
        ending: signal.aborted ? "CANCELLED" : "INTERRUPTED",
        reason: this.prisma.safeErrMsg(error)
      };
      this.logger.warn(
        { turnId, round: currentRound, err: failure.reason },
        "OpenAI chess turn did not finish"
      );
    }

    // a round that never completed still holds the blocks that named it
    if (activeBlock && activeBlock.content.length > 0) {
      blocks.push({
        round: currentRound,
        ordinal: nextOrdinal++,
        type: activeBlock.type,
        content: activeBlock.content,
        durationMs: Math.max(0, performance.now() - activeBlock.startedAt),
        startedAt: activeBlock.startedOn,
        endedAt: new Date(Date.now())
      });
    } else if (
      activeBlock?.type === "THINKING" &&
      typeof failure !== "undefined"
    ) {
      // private reasoning cut before its payload came: only how long it ran
      blocks.push({
        round: currentRound,
        ordinal: nextOrdinal++,
        type: "ENCRYPTED_THINKING",
        content: "",
        durationMs: Math.max(0, performance.now() - activeBlock.startedAt),
        startedAt: activeBlock.startedOn,
        endedAt: new Date(Date.now())
      });
    }
    // the request that never completed still gets its row, saying how it ended
    if (rounds.length <= currentRound - roundOffset)
      rounds.push({
        round: currentRound,
        ending: failure?.ending ?? "INTERRUPTED",
        errorMessage: failure?.reason,
        elapsedMs: performance.now() - tRound
      });
    if (
      typeof failure === "undefined" &&
      submissions.length === 0 &&
      refusal.length > 0
    )
      failure = { ending: "REFUSED", reason: refusal };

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
