import type {
  ChessRoundFailure,
  ChessSubmissionCall,
  ChessTurnParams
} from "@/chess-engine/types.ts";
import type {
  GeminiChessCodeRun,
  GeminiChessFunctionCall,
  GeminiChessStreamStep,
  InteractionStepMap
} from "@/gemini/types.ts";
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
import type { Interactions } from "@google/genai";
import { GeminiInteractionsSseService } from "@/gemini/interactions-sse.ts";
import type { EnhancedRedisPubSub } from "@slipstream/redis-service";
import type { S3Storage } from "@slipstream/storage-s3";

/**
 * Chess for Gemini models, beside chat and never inside it: one turn of one seat, from the request for it to
 * the frame that says what the match does next. It streams to the socket that asked, as the chat method does.
 */
export class GeminiChessService extends GeminiInteractionsSseService {
  constructor(
    logger: LoggerService,
    prisma: PrismaService,
    store: UserStoreVectorService,
    redis: EnhancedRedisPubSub,
    s3: S3Storage,
    memoryStore: ConversationMemoryVectorService,
    apiKey: string,
    localToolBroker: LocalToolBroker
  ) {
    super(
      logger,
      prisma,
      store,
      redis,
      s3,
      memoryStore,
      apiKey,
      localToolBroker
    );
  }

  protected async handleGeminiChessTurn({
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
    allowCodeExecution,
    signal
  }: ChessTurnParams<"gemini">) {
    const model = this.handleModelChess(m);
    const gemini = this.getClient(apiKey);

    // a seat has the board's tools and, when the match allows it, the provider's code execution: no web, none of
    // the function tools that read the owner's conversations and documents
    const tools = this.chessToolsGemini(hint, timed, allowCodeExecution);

    const submissions = Array.of<ChessSubmissionCall>();
    const rounds = Array.of<ChessTurnRoundInput>();
    const blocks = Array.of<ChessTurnBlockInput>();
    // uses that are not chess tools: a program the model ran, a call left unrun
    const toolUses = Array.of<ChessToolUseRecord>();
    // the place the next block takes among the turn's blocks
    let nextOrdinal = blockOffset;
    let failure: ChessRoundFailure | undefined = undefined;
    let currentRound = roundOffset;
    let tRound = 0;
    // backstop only, as in the chat lane
    const MAX_TOOL_ROUNDS = 10_000_000;
    // store:false: nothing is kept by the provider, so every request carries the whole turn so far
    let input = Array.of<Interactions.Step>({
      type: "user_input",
      content: [{ type: "text", text: turnText }]
    });
    // round → place in the reply → the step as it streams. Outside the try: a round cut short is salvaged from it
    const roundSteps = new Map<number, Map<number, GeminiChessStreamStep>>();
    // code_execution_call id → a program waiting for its result
    const codeRuns = new Map<string, GeminiChessCodeRun>();

    try {
      // `round` is the request's number within the turn, not within this run
      for (
        let round = roundOffset;
        round <= roundOffset + MAX_TOOL_ROUNDS;
        round++
      ) {
        currentRound = round;
        tRound = performance.now();
        const live = new Map<number, GeminiChessStreamStep>();
        roundSteps.set(round, live);
        const stream = await gemini.interactions.create(
          {
            model,
            input,
            store: false,
            stream: true,
            system_instruction: system,
            tools,
            response_format: [{ type: "text", mime_type: "text/plain" }],
            generation_config: {
              tool_choice: "auto",
              thinking_summaries: "auto",
              // the seat's level as sent
              thinking_level: effortOrReasoning
            }
          } satisfies Interactions.CreateModelInteractionParamsStreaming,
          { signal }
        );

        const functionCalls = Array.of<GeminiChessFunctionCall>();
        let requestId: string | undefined = undefined;
        let status: string | undefined = undefined;
        let roundInput = 0,
          roundCached = 0,
          roundOutput = 0,
          roundThought = 0,
          roundTotal = 0;
        let roundCompleted = false;
        // a long reply comes as several requests on one stream, each numbering its steps from 0
        let hop = 0;
        let hopOffset = 0;

        for await (const event of stream) {
          if (event.event_type === "interaction.created") {
            // store:false names no interaction
            if (
              typeof event.interaction.id === "string" &&
              event.interaction.id.length > 0
            )
              requestId = event.interaction.id;
            if (hop > 0) {
              hopOffset = live.size;
              this.logger.warn(
                { turnId, round, hop },
                "Gemini chess reply continued in another request"
              );
            }
            hop += 1;
          } else if (event.event_type === "step.start") {
            live.set(hopOffset + event.index, {
              step: event.step,
              text: "",
              argumentsText: "",
              startedAt: performance.now(),
              startedOn: new Date(Date.now()),
              closed: false
            });
          } else if (event.event_type === "step.delta") {
            const open = live.get(hopOffset + event.index);
            if (typeof open === "undefined") continue;
            const { step, startedAt: began } = open;
            const delta = event.delta;
            if (
              step.type === "thought" &&
              (delta.type === "thought_summary" || delta.type === "text")
            ) {
              // a summary comes as text; any other kind of piece has nothing to show at the board
              const piece =
                delta.type === "text"
                  ? delta.text
                  : delta.content?.type === "text"
                    ? delta.content.text
                    : "";
              if (piece.length === 0) continue;
              open.text += piece;
              // the step goes back on the next request holding what it was given
              step.summary = [{ type: "text", text: open.text }];

              this.prisma.chessWsEvent(
                "chess_turn_chunk",
                {
                  matchId,
                  turnId,
                  ply,
                  color,
                  block: {
                    type: "THINKING",
                    content: open.text,
                    ordinal: nextOrdinal,
                    round,
                    durationMs: Math.max(0, performance.now() - began)
                  }
                },
                ws
              );
            } else if (
              step.type === "thought" &&
              delta.type === "thought_signature"
            ) {
              if (typeof delta.signature !== "undefined")
                step.signature = delta.signature;
            } else if (step.type === "model_output" && delta.type === "text") {
              open.text += delta.text;
              step.content = [{ type: "text", text: open.text }];

              this.prisma.chessWsEvent(
                "chess_turn_chunk",
                {
                  matchId,
                  turnId,
                  ply,
                  color,
                  block: {
                    type: "TEXT",
                    content: open.text,
                    ordinal: nextOrdinal,
                    round,
                    durationMs: Math.max(0, performance.now() - began)
                  }
                },
                ws
              );
            } else if (
              step.type === "function_call" &&
              delta.type === "arguments_delta"
            ) {
              open.argumentsText += delta.arguments ?? "";
            } else if (
              step.type === "code_execution_call" &&
              delta.type === "code_execution_call"
            ) {
              // the program arrives whole
              step.arguments = delta.arguments;
              if (typeof delta.signature !== "undefined")
                step.signature = delta.signature;
            } else if (
              step.type === "code_execution_result" &&
              delta.type === "code_execution_result"
            ) {
              step.result =
                (typeof step.result === "string" ? step.result : "") +
                delta.result;
              if (typeof delta.is_error !== "undefined")
                step.is_error = delta.is_error;
              if (typeof delta.signature !== "undefined")
                step.signature = delta.signature;
            }
          } else if (event.event_type === "step.stop") {
            const open = live.get(hopOffset + event.index);
            if (typeof open === "undefined") continue;
            open.closed = true;
            const { step, startedAt: began, startedOn: beganOn } = open;
            const durationMs = Math.max(0, performance.now() - began);

            if (step.type === "thought") {
              if (open.text.length > 0) {
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: "THINKING",
                  content: open.text,
                  durationMs,
                  startedAt: beganOn,
                  endedAt: new Date(Date.now())
                });
              } else if (
                typeof step.signature !== "undefined" &&
                step.signature.length > 0
              ) {
                // thinking the provider kept to itself: only its signature came. The block holds that payload and
                // how long it ran; the payload is opaque and stays on the server
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: "ENCRYPTED_THINKING",
                  content: step.signature,
                  durationMs,
                  startedAt: beganOn,
                  endedAt: new Date(Date.now())
                });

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
              }
            } else if (step.type === "model_output") {
              if (open.text.length > 0) {
                blocks.push({
                  round,
                  ordinal: nextOrdinal++,
                  type: "TEXT",
                  content: open.text,
                  durationMs,
                  startedAt: beganOn,
                  endedAt: new Date(Date.now())
                });
              }
            } else if (step.type === "function_call") {
              // the call keeps the place it was made in. Its block and rows are written when it is run, or when
              // the turn settles for a submission
              const payload =
                open.argumentsText.length > 0
                  ? open.argumentsText
                  : JSON.stringify(step.arguments);
              try {
                step.arguments = JSON.parse<Record<string, unknown>>(payload);
              } catch {
                // arguments cut short or not JSON: the board refuses them as written, and the step goes back
                // with empty arguments so the request that follows is still one the provider takes
                step.arguments = {};
              }
              functionCalls.push({
                call: step,
                payload,
                ordinal: nextOrdinal++,
                startedOn: beganOn
              });
            } else if (step.type === "code_execution_call") {
              // a program the seat runs in the provider's sandbox. Its result is a step of its own
              codeRuns.set(step.id, {
                call: step,
                ordinal: nextOrdinal++,
                round,
                startedOn: beganOn,
                startedAt: began
              });
            } else if (step.type === "code_execution_result") {
              const run = codeRuns.get(step.call_id);
              if (typeof run !== "undefined") {
                codeRuns.delete(step.call_id);
                // a program the model ran: a use with no typed row
                toolUses.push({
                  round: run.round,
                  ordinal: run.ordinal,
                  startedAt: run.startedOn,
                  endedAt: new Date(Date.now()),
                  name: "code_execution",
                  toolCallId: run.call.id,
                  input: JSON.stringify(run.call.arguments),
                  output:
                    typeof step.result === "string"
                      ? step.result
                      : JSON.stringify(step.result),
                  status: step.is_error === true ? "FAILED" : "COMPLETED",
                  durationMs: Math.max(0, performance.now() - run.startedAt)
                });
              }
            }
          } else if (event.event_type === "interaction.completed") {
            status = event.interaction.status;
            // a continued reply bills each of its requests: the row holds their sum
            const used = event.interaction.usage;
            roundInput += used?.total_input_tokens ?? 0;
            roundCached += used?.total_cached_tokens ?? 0;
            roundOutput += used?.total_output_tokens ?? 0;
            roundThought += used?.total_thought_tokens ?? 0;
            roundTotal += used?.total_tokens ?? 0;
            // requires_continuation: the SDK carries on in another request, on this stream
            if (status !== "requires_continuation") roundCompleted = true;
          } else if (event.event_type === "error") {
            throw new Error(
              event.error?.message ?? "the interaction stream reported an error"
            );
          }
        }

        if (!roundCompleted) {
          // an aborted stream throws; one that only stops is handled here
          if (typeof failure === "undefined")
            failure = {
              ending: signal.aborted ? "CANCELLED" : "INTERRUPTED",
              reason: "the interaction stream ended without completing"
            };
          break;
        }

        // requires_action: the reply ends on a function call. completed: it ends on its own
        const ended = status === "completed" || status === "requires_action";
        rounds.push({
          round,
          requestId,
          // a request that called nothing left the board as it was
          ending: functionCalls.length > 0 ? "COMPLETED" : "NO_ACTION",
          errorMessage:
            functionCalls.length === 0 && !ended
              ? `the interaction ended ${status ?? "with no status"}`
              : undefined,
          elapsedMs: performance.now() - tRound,
          inputTokens: roundInput,
          // total_output_tokens leaves the thinking out; the row's output holds both, as the other lanes' do
          outputTokens: roundOutput + roundThought,
          reasoningTokens: roundThought,
          cachedTokens: roundCached,
          totalTokens: roundTotal
        });

        if (functionCalls.length === 0) {
          // a reply cut off by the output ceiling, or one the provider gave up on, is not a choice to do nothing
          if (status === "incomplete")
            failure = {
              ending: "INTERRUPTED",
              reason: "the reply reached the model's output ceiling"
            };
          else if (!ended)
            failure = {
              ending: "INTERRUPTED",
              reason: `the interaction ended ${status ?? "with no status"}`
            };
          break;
        }

        // a submitted action ends the turn; calls made beside it are not run
        for (const {
          call,
          payload,
          ordinal,
          startedOn: calledOn
        } of functionCalls) {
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
          } of functionCalls) {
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

        const results = Array.of<InteractionStepMap["function_result"]>();
        for (const {
          call,
          payload,
          ordinal,
          startedOn: calledOn
        } of functionCalls) {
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
          results.push({
            type: "function_result",
            call_id: call.id,
            name: call.name,
            result: ran.output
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
                durationMs: Math.max(0, Date.now() - calledOn.getTime()),
                toolUses: ran.toolUses
              }
            },
            ws
          );
        }

        // what goes back on the next request: every step of the reply, as it came and in order, then the results.
        // A thought or an output that carried nothing is not a step the provider takes back
        const reply = Array.of<Interactions.Step>();
        for (const { step } of live.values()) {
          if (
            step.type === "thought" &&
            typeof step.signature === "undefined" &&
            typeof step.summary === "undefined"
          )
            continue;
          if (step.type === "model_output" && typeof step.content === "undefined")
            continue;
          reply.push(step);
        }
        input = [...input, ...reply, ...results];
      }
    } catch (error) {
      failure = {
        ending: signal.aborted ? "CANCELLED" : "INTERRUPTED",
        reason: this.prisma.safeErrMsg(error)
      };
      this.logger.warn(
        { turnId, round: currentRound, err: failure.reason },
        "Gemini chess turn did not finish"
      );
    }

    // a round cut short: its open reasoning and text, timed to the cut
    const cut = roundSteps.get(currentRound);
    if (typeof cut !== "undefined")
      for (const open of cut.values()) {
        if (open.closed) continue;
        const durationMs = Math.max(0, performance.now() - open.startedAt);
        if (open.step.type === "thought" && open.text.length > 0)
          blocks.push({
            round: currentRound,
            ordinal: nextOrdinal++,
            type: "THINKING",
            content: open.text,
            durationMs,
            startedAt: open.startedOn,
            endedAt: new Date(Date.now())
          });
        else if (open.step.type === "thought")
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
        else if (open.step.type === "model_output" && open.text.length > 0)
          blocks.push({
            round: currentRound,
            ordinal: nextOrdinal++,
            type: "TEXT",
            content: open.text,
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
        name: "code_execution",
        toolCallId: run.call.id,
        input: JSON.stringify(run.call.arguments),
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
