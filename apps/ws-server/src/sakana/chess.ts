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
import type {
  SakanaActiveChessBlock,
  SakanaChessFunctionCall
} from "@/sakana/types.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { OpenAI } from "openai";
import { SakanaChatService } from "@/sakana/chat.ts";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type { S3Storage } from "@slipstream/storage-s3";

/**
 * Chess for Sakana models, beside chat and never inside it: one turn of one seat, from the request for it to
 * the frame that says what the match does next. It streams to the socket that asked, as the chat method does.
 */
export class SakanaChessService extends SakanaChatService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    userStoreVector: UserStoreVectorService,
    s3: S3Storage,
    memoryService: ConversationMemoryVectorService,
    redis: EnhancedRedisPubSub,
    apiKey: string,
    localToolBroker: LocalToolBroker
  ) {
    super(
      logger,
      prisma,
      userStoreVector,
      s3,
      memoryService,
      redis,
      apiKey,
      localToolBroker
    );
  }

  /** a seat's model: one of Sakana's, nothing else */
  protected handleModelChess(m: string | undefined) {
    if (typeof m !== "undefined" && this.prisma.filterForSakana(m)) return m;
    return "fugu" as const;
  }

  /** a seat's tools: the board's functions and nothing else. No web search, none of the function tools that read the owner's conversations and documents */
  protected chessToolsSakana(hint: boolean, timed: boolean) {
    const arr = Array.of<OpenAI.Responses.Tool>();
    // chess_submit_action. Not strict: no tool the chat lane sends is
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
    return arr;
  }

  protected async handleSakanaChessTurn({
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
  }: ChessTurnParams<"sakana">) {
    const model = this.handleModelChess(m);
    const client = this.getClient(apiKey);
    const tools = this.chessToolsSakana(hint, timed);

    const submissions = Array.of<ChessSubmissionCall>();
    const rounds = Array.of<ChessTurnRoundInput>();
    const blocks = Array.of<ChessTurnBlockInput>();
    // uses that are not chess tools: a call left unrun
    const toolUses = Array.of<ChessToolUseRecord>();
    // the place the next block takes among the turn's blocks
    let nextOrdinal = blockOffset;
    let activeBlock: SakanaActiveChessBlock | undefined = undefined;
    // reasoning items whose text was surfaced
    const surfaced = new Set<string>();
    let failure: ChessRoundFailure | undefined = undefined;
    let refusal = "";
    let currentRound = roundOffset;
    let tRound = 0;
    // a reasoning item arrives whole, when the reasoning is over: its clock runs from here. Set at each
    // request, moved on by every finished item
    let anchor = performance.now();
    let anchoredOn = new Date(Date.now());
    // a request went out. Some models then send nothing, not even headers, until the whole reply is ready
    let inFlight = false;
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
        anchor = performance.now();
        anchoredOn = new Date(Date.now());
        // a turn cut between requests sends nothing
        inFlight = !signal.aborted;
        const stream = await client.responses.create(
          {
            stream: true,
            input: roundInput,
            instructions: system,
            store: false,
            model,
            // no max_output_tokens: reasoning and visible output share one cap
            // the seat's level as sent; none = the model's own default
            reasoning: this.prisma.filterForSakanaEffort(effortOrReasoning)
              ? { effort: effortOrReasoning }
              : undefined,
            parallel_tool_calls: true,
            tools
          },
          { signal, maxRetries: 2 }
        );

        const functionCalls = Array.of<SakanaChessFunctionCall>();
        let roundCompleted = false;

        for await (const s of stream) {
          if (s.type === "response.output_item.added") {
            // any new item ends the block that is open; reasoning opens one, and so does a tool call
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
                    startedAt: anchor,
                    startedOn: anchoredOn,
                    type: "THINKING"
                  }
                : s.item.type === "function_call"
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
                startedAt: anchor,
                startedOn: anchoredOn,
                type: "THINKING"
              };
            }
            activeBlock.content += s.delta;
            surfaced.add(s.item_id);

            this.prisma.chessWsEvent(
              "chess_turn_chunk",
              {
                matchId,
                turnId,
                ply,
                color,
                block: {
                  type: activeBlock.type,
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

            this.prisma.chessWsEvent(
              "chess_turn_chunk",
              {
                matchId,
                turnId,
                ply,
                color,
                block: {
                  type: activeBlock.type,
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
          } else if (s.type === "response.refusal.delta") {
            refusal += s.delta;
          } else if (s.type === "response.output_item.done") {
            if (s.item.type === "reasoning") {
              if (surfaced.has(s.item.id)) {
                // its text was sent as it came: the block closes with the item
                if (
                  activeBlock?.type === "THINKING" &&
                  activeBlock.content.length > 0
                ) {
                  blocks.push({
                    round,
                    ordinal: nextOrdinal++,
                    type: "THINKING",
                    content: activeBlock.content,
                    durationMs: Math.max(
                      0,
                      performance.now() - activeBlock.startedAt
                    ),
                    startedAt: activeBlock.startedOn,
                    endedAt: new Date(Date.now())
                  });
                  activeBlock = undefined;
                }
              } else {
                // reasoning the provider kept to itself: how long it ran since the anchor, and its payload
                // when one came. `done` fires once per item, so this is pushed here and nowhere else
                const durationMs = Math.max(0, performance.now() - anchor);
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: "ENCRYPTED_THINKING",
                  content: s.item.encrypted_content ?? "",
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
                activeBlock = undefined;
              }
            } else if (s.item.type === "function_call") {
              // the call keeps the place it was made in. Its block and rows are written when it is run, or
              // when the turn settles for a submission
              functionCalls.push({
                call: s.item,
                ordinal: nextOrdinal++,
                startedOn:
                  activeBlock?.type === "TOOL_USE"
                    ? activeBlock.startedOn
                    : new Date(Date.now())
              });
              activeBlock = undefined;
            }
            // a finished item: the model was not reasoning until at least here
            anchor = performance.now();
            anchoredOn = new Date(Date.now());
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
            // a call the stream did not close as an item of its own still counts, in the reply's own order
            for (const item of s.response.output) {
              if (
                item.type === "function_call" &&
                !functionCalls.some(f => f.call.call_id === item.call_id)
              )
                functionCalls.push({
                  call: item,
                  ordinal: nextOrdinal++,
                  startedOn: new Date(Date.now())
                });
            }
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
              reasoningTokens: used?.output_tokens_details?.reasoning_tokens,
              cachedTokens: used?.input_tokens_details?.cached_tokens,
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
        // store:false: the calls go back with their results, as the chat lane sends them
        const calls = Array.of<OpenAI.Responses.ResponseInputItem>();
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
        "Sakana chess turn did not finish"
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
    } else if (
      signal.aborted &&
      inFlight &&
      (typeof activeBlock === "undefined" || activeBlock.type === "THINKING")
    ) {
      // cut while the model was silent: its reasoning had not arrived, so only how long it had run is kept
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

    // S→C: the settled turn's frames
    await this.prisma.chessSettledWsEvents(
      settled,
      { matchId, turnId, ply, color },
      ws
    );
  }
}
