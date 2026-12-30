import type {
  ChessAttemptFailure,
  ChessSubmissionCall
} from "@/chess-engine/index.ts";
import type {
  ChessTurnParams,
  ChessTurnProposal
} from "@/chess-engine/types.ts";
import type { LocalToolBroker } from "@/local-tools/local-tool-broker.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ConversationMemoryVectorService } from "@/memory/vector-store.ts";
import type {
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
import type { Include, UTR } from "@slipstream/types";

interface OpenAIActiveChessBlock {
  content: string;
  startedAt: number;
  startedOn: Date;
  type: Include<$Enums.MessageBlockType, "TEXT" | "THINKING">;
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

  protected async handleOpenaiChessTurn({
    chess,
    game,
    userId,
    turnId,
    attemptId,
    model,
    effortOrReasoning,
    apiKey,
    system,
    turnText,
    hint,
    signal
  }: ChessTurnParams<"openai">) {
    const client = this.getClient(apiKey);
    // a seat keeps the provider's tools for computing. Searching or fetching
    // the web is off at the board, and so are the function tools that read the
    // owner's conversations and documents
    const tools = [
      ...this.handleTooling(model, false).filter(
        t => t.type !== "function" && t.type !== "web_search"
      ),
      this.prisma.chessSubmitActionToolOpenAI(),
      this.prisma.chessInspectPositionToolOpenAI(),
      ...(hint ? [this.prisma.chessHintToolOpenAI()] : [])
    ] satisfies OpenAI.Responses.Tool[];
    const effort =
      typeof effortOrReasoning === "undefined" || effortOrReasoning === "max"
        ? "xhigh"
        : effortOrReasoning;

    const submissions = Array.of<ChessSubmissionCall>();
    const rounds = Array.of<ChessTurnRoundInput>();
    const blocks = Array.of<ChessTurnBlockInput>();
    let activeBlock: OpenAIActiveChessBlock | undefined = undefined;
    // reasoning items whose summary was surfaced as text
    const surfaced = new Set<string>();
    let failure: ChessAttemptFailure | undefined = undefined;
    let refusal = "";
    let containerId: string | undefined = undefined;
    let inputTokens = 0,
      outputTokens = 0,
      reasoningTokens = 0,
      cachedTokens = 0,
      totalTokens = 0;
    let currentRound = 0;
    let tRound = 0;
    // backstop only, as in the chat lane
    const MAX_TOOL_ROUNDS = 10_000_000;
    let roundInput = Array.of<OpenAI.Responses.ResponseInputItem>({
      role: "user",
      content: turnText
    });
    const tInitial = performance.now();

    try {
      for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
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
            reasoning: this.openaiReasoning(model, effort, "auto", false),
            parallel_tool_calls: true,
            tools
          },
          { signal, maxRetries: 2 }
        );

        const functionCalls =
          Array.of<OpenAI.Responses.ResponseFunctionToolCall>();
        let roundOutput = Array.of<OpenAI.Responses.ResponseInputItem>();
        let roundCompleted = false;

        for await (const s of stream) {
          if (s.type==="response.created") {

          }
          if (s.type==="response.custom_tool_call_input.delta") {

          }
          if (s.type==="response.output_item.added") {
            if (s.item.type==="custom_tool_call") {

            }
          }
          if (s.type === "response.output_item.added") {
            // any new item ends the block that is open; reasoning opens one
            if (activeBlock && activeBlock.content.length > 0) {
              blocks.push({
                round,
                ordinal: blocks.length,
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
                : undefined;
          } else if (
            s.type === "response.reasoning_text.delta" ||
            s.type === "response.reasoning_summary_text.delta"
          ) {
            if (activeBlock?.type !== "THINKING") {
              if (activeBlock && activeBlock.content.length > 0) {
                blocks.push({
                  round,
                  ordinal: blocks.length,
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
          } else if (s.type === "response.output_text.delta") {
            if (activeBlock?.type !== "TEXT") {
              if (activeBlock && activeBlock.content.length > 0) {
                blocks.push({
                  round,
                  ordinal: blocks.length,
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
                ordinal: blocks.length,
                type: "ENCRYPTED_THINKING",
                content: s.item.encrypted_content,
                durationMs: activeBlock
                  ? Math.max(0, performance.now() - activeBlock.startedAt)
                  : 0,
                startedAt: activeBlock?.startedOn,
                endedAt: new Date(Date.now())
              });
              activeBlock = undefined;
            }
          } else if (
            s.type === "response.output_item.done" &&
            s.item.type === "function_call"
          ) {
            blocks.push({
              round,
              ordinal: blocks.length,
              type: "FUNCTION_CALLED",
              content: JSON.stringify({ content: s.item.arguments }),
              name: s.item.name,
              callId: s.item.call_id
            });
          } else if (s.type === "response.completed") {
            if (activeBlock && activeBlock.content.length > 0) {
              blocks.push({
                round,
                ordinal: blocks.length,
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
            for (const output of s.response.output) {
              if (output.type === "function_call") {
                functionCalls.push(output);
              } else if (output.type === "code_interpreter_call") {
                containerId = output.container_id;
              }
            }
            const used = s.response.usage;
            inputTokens += used?.input_tokens ?? 0;
            outputTokens += used?.output_tokens ?? 0;
            reasoningTokens +=
              used?.output_tokens_details.reasoning_tokens ?? 0;
            cachedTokens += used?.input_tokens_details.cached_tokens ?? 0;
            totalTokens += used?.total_tokens ?? 0;
            rounds.push({
              round,
              requestId: s.response.id,
              containerId,
              record: JSON.stringify(s.response.output),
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
              outcome: "INTERRUPTED",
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
              outcome: "INTERRUPTED",
              reason: "the response stream ended without completing"
            };
          break;
        }
        if (functionCalls.length === 0) break;

        // a submitted action ends the turn; calls made beside it are not run
        for (const call of functionCalls) {
          if (call.name === "chess_submit_action")
            submissions.push({
              toolCallId: call.call_id,
              payload: call.arguments
            });
        }
        if (submissions.length > 0) break;

        const toolOutputs =
          Array.of<OpenAI.Responses.ResponseInputItem.FunctionCallOutput>();
        for (const call of functionCalls) {
          const ran = await chess.runTool({
            game,
            turnId,
            attemptId,
            name: call.name,
            payload: call.arguments,
            toolCallId: call.call_id,
            containerId,
            signal
          });
          const output =
            "output" in ran
              ? ran.output
              : JSON.stringify({ error: `${call.name}: ${ran.reason}` });
          toolOutputs.push({
            type: "function_call_output",
            call_id: call.call_id,
            caller: call.caller,
            output
          } satisfies OpenAI.Responses.ResponseInputItem.FunctionCallOutput);
          blocks.push({
            round,
            ordinal: blocks.length,
            type: "FUNCTION_OUTPUT",
            content: JSON.stringify({ content: output }),
            name: call.name,
            callId: call.call_id
          });
        }
        roundInput = [...roundInput, ...roundOutput, ...toolOutputs];
      }
    } catch (error) {
      failure = {
        outcome: signal.aborted ? "CANCELLED" : "INTERRUPTED",
        reason: this.prisma.safeErrMsg(error)
      };
      this.logger.warn(
        { turnId, attemptId, round: currentRound, err: failure.reason },
        "OpenAI chess turn did not finish"
      );
    }

    // a round that never completed still holds the blocks that named it
    if (activeBlock && activeBlock.content.length > 0) {
      blocks.push({
        round: currentRound,
        ordinal: blocks.length,
        type: activeBlock.type,
        content: activeBlock.content,
        durationMs: Math.max(0, performance.now() - activeBlock.startedAt),
        startedAt: activeBlock.startedOn,
        endedAt: new Date(Date.now())
      });
    }
    if (rounds.length <= currentRound)
      rounds.push({
        round: currentRound,
        elapsedMs: performance.now() - tRound
      });
    if (
      typeof failure === "undefined" &&
      submissions.length === 0 &&
      refusal.length > 0
    )
      failure = { outcome: "REFUSED", reason: refusal };

    return {
      submissions,
      failure,
      rounds,
      blocks,
      usage: {
        inputTokens,
        outputTokens,
        reasoningTokens,
        cachedTokens,
        totalTokens
      },
      elapsedMs: performance.now() - tInitial,
      containerId
    } satisfies ChessTurnProposal;
  }
}
