import type { LocalToolBroker } from "@/local-tools/local-tool-broker.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type { PrismaService } from "@/prisma/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type {
  ChessRoundFailure,
  ChessSubmissionCall,
  ChessTurnParams
} from "@/chess-engine/types.ts";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type { S3Storage } from "@slipstream/storage-s3";
import type {
  ChessToolUseRecord,
  ChessTurnBlockInput,
  ChessTurnRoundInput
} from "@/prisma/chess.ts";
import type {
  FunctionCallContext,
  FunctionCallOutput,
  GrokActiveChessBlock,
  GrokChessCodeRun,
  GrokChessFunctionCall,
  ResponsesComprehensive,
  ResponsesContentWorkup,
  ToolUnion
} from "@/xai/responses-types.ts";
import { ResponsesStreamParser } from "@/xai/response-sse.ts";
import { GrokResponsesApiLinearService } from "./responses-api-linear.ts";

export class GrokResponsesChessService extends GrokResponsesApiLinearService {
  constructor(
    redis: EnhancedRedisPubSub,
    s3: S3Storage,
    logger: LoggerService,
    prisma: PrismaService,
    userStore: UserStoreVectorService,
    memoryService: ConversationMemoryVectorService,
    apiKey: string,
    managementKey: string,
    localToolBroker: LocalToolBroker
  ) {
    super(
      redis,
      s3,
      logger,
      prisma,
      userStore,
      memoryService,
      apiKey,
      managementKey,
      localToolBroker
    );
  }
protected handleModelChess(m: string | undefined){
  if (!m) return "grok-4.7";
  else if (!this.prisma.isGrokModel(m)) return "grok-4.7";
    else if (this.prisma.isGrokImgModel(m)) return;
  else if (this.prisma.isGrokVideoModel(m)) return;
  else if (this.prisma.isGrokMultiAgentModel(m)) return;
  else if (this.prisma.isGrokBuild(m)) return;
  else {
    return m;
  }
}

  /** a seat's tools: the board's functions and, when the match allows it, xAI's code interpreter. No search, nothing that reads the owner's conversations and documents */
  protected chessToolsGrok(
    hint: boolean,
    timed: boolean,
    allowCodeExecution: boolean
  ) {
    const arr = Array.of<ToolUnion>();
    // chess_submit_action. Not strict: no function tool the chat lane sends is
    arr.push({ ...this.prisma.chessSubmitActionToolOpenAI(), strict: false });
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
    if (allowCodeExecution) {
      // code_interpreter: the provider's sandbox
      arr.push({ type: "code_interpreter" });
    }
    return arr;
  }

  protected async handleGrokChessTurn({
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
    signal
  }: ChessTurnParams<"grok">) {
    const tools = this.chessToolsGrok(hint, timed, allowCodeExecution);

    const submissions = Array.of<ChessSubmissionCall>();
    const rounds = Array.of<ChessTurnRoundInput>();
    const blocks = Array.of<ChessTurnBlockInput>();
    // uses that are not chess tools: a program the model ran, a call left unrun
    const toolUses = Array.of<ChessToolUseRecord>();
    // ci_ item id → a program that is running. Outside the try: one cut short is kept with the code it had
    const codeRuns = new Map<string, GrokChessCodeRun>();
    // the place the next block takes among the turn's blocks
    let nextOrdinal = blockOffset;
    let activeBlock: GrokActiveChessBlock | undefined = undefined;
    // reasoning items whose summary was surfaced as text
    const surfaced = new Set<string>();
    let failure: ChessRoundFailure | undefined = undefined;
    let currentRound = roundOffset;
    let tRound = 0;
    // reasoning with no summary has no events of its own until it is over: its clock runs from here. Set at
    // each request, moved on by every finished item and summary part
    let anchor = performance.now();
    let anchoredOn = new Date(Date.now());
    // a request went out
    let inFlight = false;
    // backstop only, as in the chat lane
    const MAX_TOOL_ROUNDS = 10_000_000;
    let roundInput = Array.of<ResponsesComprehensive>({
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
        anchor = performance.now();
        anchoredOn = new Date(Date.now());
        // a turn cut between requests sends nothing
        inFlight = !signal.aborted;
        const response = await fetch(this.baseUrl, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            model,
            input: roundInput,
            store: false,
            stream: true,
            instructions: system,
            // no max_output_tokens: reasoning and visible output share one cap
            // the seat's level as sent; none = the model's own default
            reasoning: this.prisma.filterForGrokEffort(effortOrReasoning)
              ? { effort: effortOrReasoning }
              : undefined,
            user: userId,
            logprobs: false,
            tools,
            // always on: it shapes the whole stream, summaries included
            include: ["reasoning.encrypted_content", "code_interpreter_call.outputs"],
            tool_choice: "auto",
            parallel_tool_calls: true
          } satisfies ResponsesContentWorkup),
          signal
        });
        if (!response.ok) {
          throw new Error(
            `xAI Responses API error (${response.status}, ${response.statusText}): ${await response.text()}`
          );
        }
        const parser = ResponsesStreamParser.createXAIResponsesParser(response);

        // item id → the call as its arguments arrive
        const pending = new Map<
          string,
          { call: FunctionCallContext; startedOn: Date }
        >();
        const functionCalls = Array.of<GrokChessFunctionCall>();
        let requestId: string | undefined = undefined;
        let roundCompleted = false;

        for await (const chunk of parser) {
          if (chunk.event === "response.created") {
            requestId = chunk.data.response.id;
          } else if (chunk.event === "response.output_item.added") {
            if (chunk.data.item.type !== "reasoning") {
              // any item that is not reasoning ends the block that is open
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
            }
            if (chunk.data.item.type === "code_interpreter_call") {
              // a program keeps the place it was started in
              codeRuns.set(chunk.data.item.id, {
                code: chunk.data.item.code,
                ordinal: nextOrdinal++,
                round,
                startedOn: new Date(Date.now()),
                startedAt: performance.now()
              });
            } else if (chunk.data.item.type === "function_call") {
              pending.set(chunk.data.item.id, {
                call: {
                  type: "function_call",
                  id: chunk.data.item.id,
                  call_id: chunk.data.item.call_id,
                  name: chunk.data.item.name,
                  arguments: chunk.data.item.arguments
                },
                startedOn: new Date(Date.now())
              });
            }
          } else if (chunk.event === "response.function_call_arguments.delta") {
            const open = pending.get(chunk.data.item_id);
            if (typeof open !== "undefined")
              open.call.arguments += chunk.data.delta;
          } else if (chunk.event === "response.function_call_arguments.done") {
            const open = pending.get(chunk.data.item_id);
            if (typeof open !== "undefined")
              open.call.arguments = chunk.data.arguments;
          } else if (
            chunk.event === "response.code_interpreter_call_code.delta"
          ) {
            const run = codeRuns.get(chunk.data.item_id);
            if (typeof run !== "undefined") run.code += chunk.data.delta;
          } else if (
            chunk.event === "response.code_interpreter_call_code.done"
          ) {
            const run = codeRuns.get(chunk.data.item_id);
            if (typeof run !== "undefined") run.code = chunk.data.code;
          } else if (chunk.event === "response.reasoning_summary_part.added") {
            // a summary part is a THINKING block of its own: its clock runs from here to part.done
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
          } else if (chunk.event === "response.reasoning_summary_text.delta") {
            if (activeBlock?.type !== "THINKING") {
              // a delta with no part.added before it: the same as part.added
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
            activeBlock.content += chunk.data.delta;
            surfaced.add(chunk.data.item_id);

            this.prisma.chessWsEvent(
              "chess_turn_chunk",
              {
                matchId,
                turnId,
                ply,
                color,
                block: {
                  type: "THINKING",
                  content: activeBlock.content,
                  ordinal: nextOrdinal,
                  round,
                  durationMs: Math.max(
                    0,
                    performance.now() - activeBlock.startedAt
                  )
                }
              },
              ws
            );
          } else if (chunk.event === "response.reasoning_summary_part.done") {
            // the THINKING block for this part closes here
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
            anchor = performance.now();
            anchoredOn = new Date(Date.now());
          } else if (chunk.event === "response.output_text.delta") {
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
            activeBlock.content += chunk.data.delta;

            this.prisma.chessWsEvent(
              "chess_turn_chunk",
              {
                matchId,
                turnId,
                ply,
                color,
                block: {
                  type: "TEXT",
                  content: activeBlock.content,
                  ordinal: nextOrdinal,
                  round,
                  durationMs: Math.max(
                    0,
                    performance.now() - activeBlock.startedAt
                  )
                }
              },
              ws
            );
          } else if (chunk.event === "response.output_item.done") {
            if (
              chunk.data.item.type === "reasoning" &&
              chunk.data.item.encrypted_content.length > 0 &&
              !surfaced.has(chunk.data.item.id)
            ) {
              // reasoning the provider kept to itself (a tco_ item, or an rs_ with no summary): the block
              // holds its payload and how long it ran since the anchor. `done` fires once per item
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
              const durationMs = Math.max(0, performance.now() - anchor);
              blocks.push({
                round,
                ordinal: nextOrdinal++,
                type: "ENCRYPTED_THINKING",
                content: chunk.data.item.encrypted_content,
                durationMs,
                startedAt: anchoredOn,
                endedAt: new Date(Date.now())
              });

              // the payload is opaque and stays on the server
              this.prisma.chessWsEvent(
                "chess_turn_chunk",
                {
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
                },
                ws
              );
            } else if (chunk.data.item.type === "code_interpreter_call") {
              const run = codeRuns.get(chunk.data.item.id);
              if (typeof run !== "undefined") {
                codeRuns.delete(chunk.data.item.id);
                // a program the model ran: a use with no typed row
                toolUses.push({
                  round: run.round,
                  ordinal: run.ordinal,
                  startedAt: run.startedOn,
                  endedAt: new Date(Date.now()),
                  name: "code_interpreter",
                  toolCallId: chunk.data.item.id,
                  input: chunk.data.item.code,
                  output: JSON.stringify(chunk.data.item.outputs),
                  status:
                    chunk.data.item.status === "completed"
                      ? "COMPLETED"
                      : "FAILED",
                  errorCode:
                    chunk.data.item.status === "completed"
                      ? undefined
                      : chunk.data.item.status,
                  durationMs: Math.max(0, performance.now() - run.startedAt)
                });
              }
            } else if (chunk.data.item.type === "function_call") {
              // the call keeps the place it was made in. Its block and rows are written when it is run, or
              // when the turn settles for a submission
              const id = chunk.data.item.id;
              const open = pending.get(id);
              if (!functionCalls.some(f => f.call.id === id))
                functionCalls.push({
                  call: {
                    type: "function_call",
                    id,
                    call_id: chunk.data.item.call_id,
                    name: chunk.data.item.name,
                    arguments:
                      typeof open !== "undefined" &&
                      open.call.arguments.length > 0
                        ? open.call.arguments
                        : chunk.data.item.arguments
                  },
                  ordinal: nextOrdinal++,
                  startedOn: open?.startedOn ?? new Date(Date.now())
                });
              pending.delete(id);
            }
            // a finished item: the model was not reasoning until at least here
            anchor = performance.now();
            anchoredOn = new Date(Date.now());
          } else if (
            chunk.event === "response.completed" &&
            chunk.data.response.status === "completed"
          ) {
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
            const used = chunk.data.response.usage;
            rounds.push({
              round,
              requestId: requestId ?? chunk.data.response.id,
              // a request that called nothing left the board as it was
              ending: functionCalls.length > 0 ? "COMPLETED" : "NO_ACTION",
              elapsedMs: performance.now() - tRound,
              inputTokens: used?.input_tokens,
              outputTokens: used?.output_tokens,
              reasoningTokens: used?.output_tokens_details.reasoning_tokens,
              cachedTokens: used?.input_tokens_details.cached_tokens,
              totalTokens: used?.total_tokens
            });
            roundCompleted = true;
          }
        }

        if (!roundCompleted) {
          if (typeof failure === "undefined")
            failure = {
              ending: signal.aborted ? "CANCELLED" : "INTERRUPTED",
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
                errorMessage:
                  "not run: an action was submitted in the same reply"
              });
          }
          break;
        }

        const toolOutputs = Array.of<FunctionCallOutput<string>>();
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
            signal
          });
          toolOutputs.push({
            type: "function_call_output",
            call_id: call.call_id,
            output: ran.output
          });

          this.prisma.chessWsEvent(
            "chess_turn_chunk",
            {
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
            },
            ws
          );
        }
        // the calls go back with their results and nothing else: a reasoning item sent back breaks the API
        const calls = Array.of<ResponsesComprehensive>();
        for (const { call } of functionCalls) calls.push(call);
        roundInput = [...roundInput, ...calls, ...toolOutputs];
      }
    } catch (error) {
      failure = {
        ending: signal.aborted ? "CANCELLED" : "INTERRUPTED",
        reason: this.prisma.safeErrMsg(error)
      };
      this.logger.warn(
        { turnId, round: currentRound, err: failure.reason },
        "Grok chess turn did not finish"
      );
    }

    // a round that never completed still holds the block that was open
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
    } else if (signal.aborted && inFlight && codeRuns.size === 0) {
      // cut while nothing with text was open and no program was running: only how long the model had been
      // silent is kept
      blocks.push({
        round: currentRound,
        ordinal: nextOrdinal++,
        type: "ENCRYPTED_THINKING",
        content: "",
        durationMs: Math.max(0, performance.now() - anchor),
        startedAt: anchoredOn,
        endedAt: new Date(Date.now())
      });
    }
    // a program still running when the turn ended: kept as a failed use, with the code it had
    for (const [id, run] of codeRuns)
      toolUses.push({
        round: run.round,
        ordinal: run.ordinal,
        startedAt: run.startedOn,
        endedAt: new Date(Date.now()),
        name: "code_interpreter",
        toolCallId: id,
        input: run.code,
        output: "",
        status: "FAILED",
        errorCode: "NO_RESULT",
        errorMessage: "the turn ended before its result came",
        durationMs: Math.max(0, performance.now() - run.startedAt)
      });
    // the request that never completed still gets its row, saying how it ended
    if (rounds.length <= currentRound - roundOffset)
      rounds.push({
        round: currentRound,
        ending: failure?.ending ?? "INTERRUPTED",
        errorMessage: failure?.reason,
        elapsedMs: performance.now() - tRound
      });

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

    // S→C: the settled turn's frames
    await this.prisma.chessSettledWsEvents(
      settled,
      { matchId, turnId, ply, color },
      ws
    );
  }
}
