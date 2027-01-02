import type { xAIResponses } from "@/xai/event-types.ts";
import type {
  GrokProviderChatRequestEntity,
  GrokReasoningModel
} from "@/xai/types.ts";
import type { $Enums } from "@slipstream/db/node/generated/client";
import type {
  CanonicalToolDefinition,
  GrokModelIdUnion,
  Include,
  LocalToolName,
  MessageSingleton,
  UTR,
  XOR
} from "@slipstream/types";

export interface GrokActiveMessageBlock {
  content: string;
  itemIds: string[];
  startedAt: number;
  // an open block is never a generation block: the wait before an output is
  // reasoning, so the output's block is pushed closed
  type: Exclude<
    $Enums.MessageBlockType,
    "IMAGE_GEN" | "VIDEO_GEN" | "AUDIO_GEN"
  >;
  inlineImageData?: BlockImgData;
}
export type BlockImgData = {
  width: number;
  height: number;
  cdnUrl: string;
  kind: $Enums.ImageGenOutputKind;
  seriesId: string;
  uploadDuration: number;
  seriesOrdinal: number;
  mime: string;
  ext: string;
  facilitatingModel: string;
  generatingModel: string;
  provider: $Enums.Provider;
  revisedPrompt?: string;
};
export interface GrokFinalizedMessageBlock {
  content: string;
  durationMs: number;
  itemIds: string[];
  ordinal: number;
  previewContent: string;
  type: $Enums.MessageBlockType;
  inlineImageData?: BlockImgData;
}

export type ResponsesRole = "user" | "assistant" | "developer" | "system";
/**
 * Supported by multi-agent only
 *
 * "low" | "medium" - recruits 4 agents
 * "high" | "xhigh" - recruits 16 agents
 *
 */

export type ReasoningEffort = "low" | "medium" | "high" | "xhigh";

export type ReasoningEffortGrok4_3 = "none" | ReasoningEffort;

/**
 * `from_date` and `to_date` *must* be in ISO8601 format, e.g., "YYYY-MM-DD" if included
 */
export type XSearchTool = {
  type: "x_search";
  filters?: XOR<
    {
      allowed_x_handles?: string[];
      enable_image_understanding?: boolean;
      enable_video_understanding?: boolean;
      from_date?: string;
      to_date?: string;
    },
    {
      excluded_x_handles?: string[];
      enable_image_understanding?: boolean;
      enable_video_understanding?: boolean;
      from_date?: string;
      to_date?: string;
    }
  >;
};

export type ImageGenerationAction = "auto" | "generate" | "edit";
/**
 * grok 4.6 and grok 4.7 only
 */
export type ImageGenerationTool = {
  type: "image_generation";
  action?: ImageGenerationAction;
};

export type SlatherUserStoreTool = {
  type: "function";
  name: "slather_user_store";
  description: string;
  parameters: {
    type: "object";
    properties: {
      query: {
        type: "string";
        description: string;
      };
      max_results: {
        type: "number";
        description: string;
      };
      filename: {
        type: "string";
        description: string;
      };
      search_terms: {
        type: "string";
        description: string;
      };
    };
    required: ["query"];
  };
  strict?: boolean | null;
};

export type ChessSubmitActionTool = {
  type: "function";
  name: "chess_submit_action";
  description: string;
  parameters: {
    type: "object";
    properties: {
      move: {
        type: "string";
        description: string;
      };
    };
    required: readonly ["move"];
    additionalProperties: false;
  };
  strict?: boolean | null;
};

export type ChessInspectPositionTool = {
  type: "function";
  name: "chess_inspect_position";
  description: string;
  parameters: {
    type: "object";
    properties: {
      ply: {
        type: "integer";
        minimum: 0;
        description: string;
      };
    };
    required: readonly ["ply"];
    additionalProperties: false;
  };
  strict?: boolean | null;
};

export type ChessRequestHintTool = {
  type: "function";
  name: "chess_request_hint";
  description: string;
  parameters: {
    type: "object";
    properties: {
      depth: {
        type: "integer";
        minimum: 1;
        maximum: 20;
        description: string;
      };
      ply: {
        type: "integer";
        minimum: 0;
        description: string;
      };
    };
    required: readonly [];
    additionalProperties: false;
  };
  strict?: boolean | null;
};

export type ChessCheckClockTool = {
  type: "function";
  name: "chess_check_clock";
  description: string;
  parameters: {
    type: "object";
    properties: Record<string, never>;
    required: readonly [];
    additionalProperties: false;
  };
  strict?: boolean | null;
};

export type MemoryFunctionTool = {
  type: "function";
  name:
    | "conversation_memory_search"
    | "conversation_memory_get_chunk"
    | "term_origin";
  description: string;
  parameters: {
    type: "object";
    properties: Record<
      string,
      {
        type: "string" | "number" | "boolean";
        description: string;
        enum?: readonly string[];
      }
    >;
    required?: readonly string[];
  };
  strict?: boolean | null;
};

export type SlatherUserStoreToolInput =
  | {
      query: string;
      max_results?: number;
      filename?: string;
      search_terms?: string;
    }
  | {
      queries: readonly [string, ...string[]];
      max_results?: number;
      filename?: string;
      search_terms?: string;
    };

export type WebSearchTool = {
  type: "web_search";
  filters?: XOR<
    { allowed_domains?: string[]; enable_image_understanding?: boolean },
    { excluded_domains?: string[]; enable_image_understanding?: boolean }
  >;
};

export type FileSearchTool = {
  type: "file_search";
  vector_store_ids: string[];
  max_num_results?: number;
};

export type RemoteMCPTool = {
  type: "mcp";
  /**
   * The URL of the MCP server to connect to. Only Streaming HTTP and SSE transports are supported.
   */
  server_url: string;
  /**
   * A label to identify the server (used for tool call prefixing)
   */
  server_label: string;
  /**
   * A description of what the server provides
   */
  server_description?: string;
  /**
   * List of specific tool names to allow ***empty allows all***
   */
  allowed_tools?: Exclude<ToolUnionGrok4_6_Grok4_7["type"], "mcp">[];
  /**
   * A token that will be set in the Authorization header on requests to the MCP server
   */
  authorization?: string;
  /**
   * Additional headers to include in requests. The xAI native SDK uses the parameter name extra_headers.
   */
  headers?: { [record: string]: string | number | boolean };
};

export type CodeInterpreterTool = { type: "code_interpreter" };

/**
 * Local read-only tool bridge (Sovereign CLI) — xAI's Responses dialect is
 * OpenAI-compatible JSON Schema, so the canonical inputSchema IS the wire
 * payload (near-identity, like the openai mapper; strict stays false to
 * allow the optional fields).
 */
export type LocalToolFunctionTool = {
  type: "function";
  name: LocalToolName;
  description: string;
  parameters: CanonicalToolDefinition["inputSchema"];
  strict?: boolean | null;
};

export type ConversationMemoryGetChunkTool = {
  type: "function";
  name: "conversation_memory_get_chunk";
  description: string;
  parameters: {
    type: "object";
    properties: {
      chunk_id: {
        type: "string";
        description: string;
      };
      conversation_id: {
        type: "string";
        description: string;
      };
      ordinal: {
        type: "number";
        description: string;
      };
      direction: {
        type: "string";
        enum: readonly ["previous", "next"];
        description: string;
      };
    };
    /** The parser accepts either chunk_id or conversation_id with ordinal. */
    required?:
  | readonly ["chunk_id"]
  | readonly ["conversation_id", "ordinal"];
  };
  strict?: boolean | null;
};
export type ConversationMemorySearchTool = {
  type: "function";
  name: "conversation_memory_search";
  description: string;
  parameters: {
    type: "object";
    properties: {
      query: {
        type: "string";
        description: string;
      };
      search_terms: {
        type: "string";
        description: string;
      };
      scope: {
        type: "string";
        enum: readonly ["current_conversation", "all_conversations"];
        description: string;
      };
      conversation_title: {
        type: "string";
        description: string;
      };
      max_results: {
        type: "number";
        description: string;
      };
      threshold: {
        type: "number";
        description: string;
      };
    };
    required: readonly ["query"];
  };
  strict?: boolean | null;
};
export type TermOriginTool = {
  type: "function";
  name: "term_origin";
  description: string;
  parameters: {
    type: "object";
    properties: {
      term: {
        type: "string";
        description: string;
      };
      case_sensitive: {
        type: "boolean";
        default: true;
        description: string;
      };
      whole_word: {
        type: "boolean";
        default: true;
        description: string;
      };
      max_results: {
        type: "integer";
        enum: readonly [1, 2, 3],
        default: 1,
        description: string;
      };
    };
    required: readonly ["term"];
  };
  strict?: boolean | null;
};
export type ToolUnion =
  | RemoteMCPTool
  | WebSearchTool
  | XSearchTool
  | FileSearchTool
  | CodeInterpreterTool
  | SlatherUserStoreTool
  | ImageGenerationTool
  | MemoryFunctionTool
  | LocalToolFunctionTool
  | ChessSubmitActionTool
  | ChessInspectPositionTool
  | ChessRequestHintTool
  | ChessCheckClockTool;

export type ToolUnionRecord = UTR<ToolUnion, "type">;

export type ToolUnionGrok4_6_Grok4_7 =
  | RemoteMCPTool
  | WebSearchTool
  | XSearchTool
  | FileSearchTool
  | CodeInterpreterTool
  | SlatherUserStoreTool
  | MemoryFunctionTool
  | LocalToolFunctionTool
  | ImageGenerationTool;

export type ToolUnionGrok4_6_Grok4_7Record = UTR<
  ToolUnionGrok4_6_Grok4_7,
  "type"
>;

/**
 * Controls which (if any) tool is called by the model
 *
 * `none` means the model will not call any tool and instead generates a message.
 *
 * `auto` means the model can pick between generating a message or calling one or more tools.
 *
 * `required` means the model must call one or more tools.
 *
 * Specifying a particular tool via `{"type": "function", "function": {"name": "my_function"}}` forces the model to call that tool.
 *
 * `none` is the default when no tools are present.
 *
 * `auto` is the default if tools are present.
 */
export type ToolChoiceUnion =
  | "none"
  | "auto"
  | "required"
  | { function: { name: string }; type: "function" };

export type ImageContentBlock = {
  type: "input_image";
  image_url: string;
  /**
   * defaults to auto
   */
  detail: "low" | "auto" | "high" | null;
};

export type TextContentBlock = {
  type: "input_text";
  text: string;
};
/**
 * only text-based files supported
 */
export type FileContentBlock = XOR<
  { type: "input_file"; file_id: string },
  { type: "input_file"; file_url: string }
>;

export type ContentBlockUnion =
  | ImageContentBlock
  | TextContentBlock
  | FileContentBlock
  | FunctionCallOutput
  | FunctionCallContext;

export type ContentBlockRecord = UTR<ContentBlockUnion, "type">;

export type InputReasoningProps<T extends GrokModelIdUnion = "grok-4.7"> =
  T extends Exclude<GrokModelIdUnion, GrokReasoningModel>
    ? undefined
    : {
        /**
         * grok-4.3 accepts `"none" | "low" | "medium" | "high" | "xhigh"`
         *
         * grok-4.20-multiagent, grok-4.5, grok-4.6, and grok-4.7: accept `"low" | "medium" | "high" | "xhigh"`
         */
        effort?: T extends "grok-4.3" ? ReasoningEffortGrok4_3 : ReasoningEffort;
      };

export type TextFormat = {
  format: { type: "text" | "json_object" | "json_schema" };
};

export type ResponsesContentInputSingleton = {
  role: ResponsesRole;
  content: string | ContentBlockUnion[];
};

export type ResponsesComprehensive =
  | ResponsesContentInputSingleton
  | FunctionCallContext
  | FunctionCallOutput<string>
  | xAIResponses.OutputItem.Done["item"];

export type ResponsesContentWorkup = {
  input: ResponsesComprehensive[];
  /**
   * defaults to false.
   */
  logprobs?: boolean | null;
  max_output_tokens?: null | number;
  model: GrokModelIdUnion;
  include: ["reasoning.encrypted_content", "code_interpreter_call.outputs"] | ["reasoning.encrypted_content"] | ["code_interpreter_call.outputs"] | null; // "reasoning.encrypted_content"
  /**
   * An alternate way to specify the system prompt. Note that this cannot be used alongside `previous_response_id`, where the system prompt of the previous message will be used.
   */
  instructions?: string | null;
  parallel_tool_calls?: boolean | null;
  previous_response_id?: string | null;
  reasoning?: InputReasoningProps<GrokReasoningModel>;
  /**
   * defaults to true
   **/
  store?: boolean | null;
  stream: boolean | null;
  text?: TextFormat;
  /**
   * min: 0, default: 1, max: 2
   */
  temperature?: number | null;
  tool_choice?: ToolChoiceUnion;
  tools?: ToolUnion[] | null;
  /**
   * An integer between 0 and 8 specifying the number of most likely tokens to return at each token position, each with an associated log probability. logprobs must be set to true if this parameter is used.
   */
  top_logprobs?: number | null;
  /**
   * default: 1; min(exclusive): 0; max: 1;
   */
  top_p?: number | null;
  /**
   * A unique identifier representing your end-user, which can help xAI to monitor and detect abuse.
   */
  user?: string | null;
};

export type ToolMap<V extends WebSearchTool | XSearchTool> = {
  type: V["type"];
} & V["filters"];

export type ToolRequestInput = (
  | ToolMap<XSearchTool | WebSearchTool>
  | CodeInterpreterTool
  | FileSearchTool
  | SlatherUserStoreTool
  | MemoryFunctionTool
)[];

export type LogProbsFields = {
  token: string;
  logprob: number;
  bytes: number[];
  top_logprobs: never[];
};

export interface Usage {
  input_tokens: number;
  input_tokens_details: {
    cached_tokens: number;
  };
  output_tokens: number;
  output_tokens_details: {
    reasoning_tokens: number;
  };
  total_tokens: number;
  num_sources_used: number;
  num_server_side_tools_used?: number;
  server_side_tool_usage_details?: {
    web_search_calls: number;
    x_search_calls: number;
    code_interpreter_calls: number;
    file_search_calls: number;
    mcp_calls: number;
    document_search_calls: number;
  };
}

export type CreateResponseStreamInputProps = {
  collectionId?: string;
  round_input?: ResponsesComprehensive[];
  localToolNames?: readonly LocalToolName[];
  tool_choice_input?: ToolChoiceUnion;
  logprobs?: boolean;
  imgDetail?: ImageContentBlock["detail"];
  enableFileSearch?: boolean;
  fileSearchMaxResults?: number;
  enableCodeInterpreter?: boolean;
  enableWebSearch?: boolean;
  enableXSearch?: boolean;
  web_enable_image_understanding?: boolean;
  x_enable_image_understanding?: boolean;
  x_enable_video_understanding?: boolean;
  parallel_tool_calls?: boolean | null;
  previous_response_id?: string | null;
  reasoning?: InputReasoningProps;
  /**
   * defaults to true
   **/
  store?: boolean | null;
  stream?: boolean | null;
  text?: TextFormat;

  /**
   * An integer between 0 and 8 specifying the number of most likely tokens to return at each token position, each with an associated log probability. logprobs must be set to true if this parameter is used.
   */
  top_logprobs?: number | null;
  /**
   * A unique identifier representing your end-user, which can help xAI to monitor and detect abuse.
   */
  user?: string | null;
};

export interface GrokChatReqSubset extends GrokProviderChatRequestEntity {}

export interface CreateResponseStreamProps extends GrokChatReqSubset {
  payload: CreateResponseStreamInputProps;
}

export type SSEEvent<TUnion extends { type: string }> = TUnion extends {
  type: infer K extends string;
}
  ? {
      event: K;
      data: Extract<TUnion, { type: K }>;
    }
  : never;

export type XAIResponsesSSEEvent<
  T extends "completed" | "failed" = "completed" | "failed"
>  = SSEEvent<XAIResponsesEvent<T>>;

export type xAIRecord =XAIResponsesRecord;

export type XAIResponsesEventType = keyof xAIRecord;

export type XAIResponsesEvent<
  T extends "completed" | "failed" = "completed" | "failed"
> =
  | xAIResponses.Created
  | xAIResponses.InProgress
  | xAIResponses.Completed
  | xAIResponses.OutputItem.Added
  | xAIResponses.OutputItem.Done<T>
  | xAIResponses.ContentPart.Added
  | xAIResponses.ContentPart.Done
  | xAIResponses.OutputText.Delta
  | xAIResponses.OutputText.Done
  | xAIResponses.OutputText.Annotation
  | xAIResponses.ReasoningSummaryPart.Added
  | xAIResponses.ReasoningSummaryPart.Done
  | xAIResponses.ReasoningSummaryText.Delta
  | xAIResponses.ReasoningSummaryText.Done
  | xAIResponses.CodeInterpreterCall.InProgress
  | xAIResponses.CodeInterpreterCallCode.Delta
  | xAIResponses.CodeInterpreterCallCode.Done
  | xAIResponses.CodeInterpreterCall.Interpreting
  | xAIResponses.CodeInterpreterCall.Completed
  | xAIResponses.WebSearchCall.InProgress
  | xAIResponses.WebSearchCall.Searching
  | xAIResponses.WebSearchCall.Completed
  | xAIResponses.MCP.Call.InProgress
  | xAIResponses.MCP.Arguments.Delta
  | xAIResponses.MCP.Arguments.Done
  | xAIResponses.MCP.Call.Completed
  | xAIResponses.ImageGenerationCall.InProgress
  | xAIResponses.ImageGenerationCall.Generating
  | xAIResponses.ImageGenerationCall.Completed
  | xAIResponses.FileSearchCall.InProgress
  | xAIResponses.FileSearchCall.Searching
  | xAIResponses.FileSearchCall.Completed
  | xAIResponses.FunctionCallArguments.Delta
  | xAIResponses.FunctionCallArguments.Done
  | xAIResponses.CustomToolCallInput.Delta
  | xAIResponses.CustomToolCallInput.Done;

export type XAIResponsesRecord<
  T extends "completed" | "failed" = "completed" | "failed"
> = UTR<XAIResponsesEvent<T>, "type">;

export type XAIResponsesEventTypes = XAIResponsesEvent["type"];

export type MapIT = { [P in keyof xAIRecord]: xAIRecord[P] };

export type CollapseAll<S extends string> = S extends `${infer A}_${infer B}`
  ? CollapseAll<`${A}${Capitalize<B>}`>
  : S extends `${infer A}.${infer B}`
    ? CollapseAll<`${Capitalize<A>}${Capitalize<B>}`>
    : S;

export type ToTypeNameObject<
  T extends XAIResponsesEventTypes = XAIResponsesEventTypes
> = Record<CollapseAll<T>, XAIResponsesEventMap<T>>;

export type XAIResponsesEventMap<
  T extends XAIResponsesEventTypes = XAIResponsesEventTypes
> = { [P in T]: MapIT[P] }[T];

export interface ResponsesToolsParams {
  collectionId?: string;
  enableFileSearch?: boolean;
  enableUserStoreSearch?: boolean;
  enableWebSearch?: boolean;
  enableXSearch?: boolean;
  enableCodeInterpreter?: boolean;
  fileSearchMaxResults?: number;
  web_enable_image_understanding?: boolean;
  x_enable_image_understanding?: boolean;
  x_enable_video_understanding?: boolean;
}

export interface HandleToolUsageParams extends ResponsesToolsParams {
  model: GrokModelIdUnion;
  /**
   * local read-only bridge tools (repo_search/read_file/list_directory) —
   * ride the same canUseFunctionTools gate as the memory tools
   */
  localToolNames?: readonly LocalToolName[];
}

export interface ReasoningEffortEntity {
  effort: ReasoningEffort;
}

export interface ResponsesApiInputWorkupParams {
  isNewChat: boolean;
  model: GrokModelIdUnion;
  userId: string;
  msgs: MessageSingleton<true>[];
  keyFingerprint: string;
  include?: readonly ["reasoning.encrypted_content", "code_interpreter_call.outputs"] | readonly ["code_interpreter_call.outputs"] | readonly ["reasoning.encrypted_content"];
  systemPrompt?: string;
  max_output_tokens?: number;
  tool_choice?: ToolChoiceUnion;
  detail?: ImageContentBlock["detail"];
  keyId?: string;
  apiKey?: string;
  managementKey?: string;
  collectionId?: string;
  enableFileSearch?: boolean;
  fileSearchMaxResults?: number;
  enableCodeInterpreter?: boolean;
  enableWebSearch?: boolean;
  enableXSearch?: boolean;
  enableUserStoreSearch?: boolean;
  web_enable_image_understanding?: boolean;
  x_enable_image_understanding?: boolean;
  x_enable_video_understanding?: boolean;
  parallel_tool_calls?: boolean;
  reasoning?: ReasoningEffortEntity;
  hasUserStoreDocs: boolean;
  localToolNames?: readonly LocalToolName[];
}

/**
 * ```json
 *{
      "type": "function_call",
      "id": "fc_84bca990-7b7d-97e5-8df1-f70bac2ca08c_0",
      "call_id": "0",
      "name": "slather_weather",
      "arguments": "{\"location\":\"Chicago, IL\"}"
 }
 * ```
 */
export type FunctionCallContext = {
  type: "function_call";
  /**
   * always prefixed with `fc_` (identifier)
   */
  id: string;
  call_id: string;
  name: "slather_user_store" | (string & {});
  /**
   * JSON stringified object ready for parsing (arguments input by the agent)
   */
  arguments: string;
};

/**
 * ```json
 * {
      "type": "function_call_output",
      "call_id": "0",
      "output": "{\"location\":\"Chicago, IL\",\"temperature_f\":37,\"condition\":\"Nippy'n'splendid with mostly sunny skies\",\"humidity\":\"78%\",\"wind\":\"12 mph NW — achieving misdirection when funneled between high rises just like Cook County politicans do at press conferences\",\"feels_like_f\":31}"
   }
 */

export type FunctionCallOutput<T = string | object> = {
  type: "function_call_output";
  call_id: string;
  /**
   * JSON stringified output ready for parsing (data returned by the agentic args submitted)
   */
  output: T;
};

/** the block of a chess turn that is open while a reply streams */
export interface GrokActiveChessBlock {
  content: string;
  startedAt: number;
  startedOn: Date;
  type: Include<$Enums.ChessBlockType, "TEXT" | "THINKING">;
}

/** a function call of the request in flight, with the place its block holds */
export interface GrokChessFunctionCall {
  call: FunctionCallContext;
  ordinal: number;
  startedOn: Date;
}

/** a program a seat is running in xAI's sandbox, until its item is done */
export interface GrokChessCodeRun {
  /** the source as it has streamed so far */
  code: string;
  ordinal: number;
  round: number;
  startedOn: Date;
  startedAt: number;
}
