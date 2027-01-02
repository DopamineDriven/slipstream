import type { OpenAI } from "openai";
import { ModelServiceWorkup } from "@/models/workup.ts";
import type { VideoGenValidation } from "@slipstream/video-gen";

export class ModelToolDefsService extends ModelServiceWorkup {
  constructor(videoGen: VideoGenValidation) {
    super(videoGen);
  }

  public findTermOrigin() {
    return {
      type: "function",
      function: {
        name: "term_origin",
        description:
          "Find where a term first appeared in the user's conversation history: who said it first (the user or which model), " +
          "when, and in which conversation. Literal and chronological, not semantic: it scans the visible text of every message " +
          "across all of the user's conversations (user and AI turns; reasoning is excluded) for the exact term and returns the " +
          "earliest matches first. Use it for provenance questions: who coined a name, when a phrase first came up, whether an " +
          "idea was the user's or a model's. For recall by topic or meaning, use conversation_memory_search instead. " +
          "Matching is whole-word by default, so 'omni' does not match 'omnipresent'; set whole_word to false to match inside " +
          "longer words. It is case-sensitive unless case_sensitive is false. Returns an array, earliest first, of " +
          "{ firstUsedAt, senderType, speaker, model, conversationId, messageOrdinal, messageId, messageBlockOrdinal, messageText }, where speaker " +
          "is the user's name or the model id and messageText is the full text of that message. conversationId + messageOrdinal " +
          "(0-based) locate the message in its conversation, and messageBlockOrdinal (0-based) is the block of that message " +
          "where the term first appears; expand its surroundings with conversation_memory_get_chunk. " +
          "An empty array means the term never appears " +
          "as written: try another spelling or casing, set case_sensitive to false, or set whole_word to false.",
        parameters: {
          type: "object",
          properties: {
            term: {
              type: "string",
              description:
                "The exact word or phrase to trace. Spelling must match, and casing too by default. Prefer the shortest distinctive form."
            },
            case_sensitive: {
              type: "boolean",
              description:
                "Match casing exactly (default true). Set false to ignore case."
            },
            whole_word: {
              type: "boolean",
              description:
                "Match the term as a whole word (default true). Set false to also match inside longer words, e.g. a stem like 'forag'."
            },
            max_results: {
              type: "number",
              description:
                "How many of the earliest matches to return (default 1). Ask for 2-3 when the first hit may be a different " +
                "sense of the term, or to see how the term spread."
            }
          },
          required: ["term"],
          additionalProperties: false
        }
      }
    } as const;
  }

  public findTermOriginOpenAI(withAllowedCallers = true) {
    const tool = {
      type: "function",
      strict: false,
      name: "term_origin",
      description:
        "Find where a term first appeared in the user's conversation history: who said it first (the user or which model), " +
        "when, and in which conversation. Literal and chronological, not semantic: it scans the visible text of every message " +
        "across all of the user's conversations (user and AI turns; reasoning is excluded) for the exact term and returns the " +
        "earliest matches first. Use it for provenance questions: who coined a name, when a phrase first came up, whether an " +
        "idea was the user's or a model's. For recall by topic or meaning, use conversation_memory_search instead. " +
        "Matching is whole-word by default, so 'omni' does not match 'omnipresent'; set whole_word to false to match inside " +
        "longer words. It is case-sensitive unless case_sensitive is false. Returns an array, earliest first, of " +
        "{ firstUsedAt, senderType, speaker, model, conversationId, messageOrdinal, messageId, messageBlockOrdinal, messageText }, where speaker " +
        "is the user's name or the model id and messageText is the full text of that message. conversationId + messageOrdinal " +
        "(0-based) locate the message in its conversation, and messageBlockOrdinal (0-based) is the block of that message " +
        "where the term first appears; expand its surroundings with conversation_memory_get_chunk. " +
        "An empty array means the term never appears " +
        "as written: try another spelling or casing, set case_sensitive to false, or set whole_word to false.",
      parameters: {
        type: "object",
        properties: {
          term: {
            type: "string",
            description:
              "The exact word or phrase to trace. Spelling must match, and casing too by default. Prefer the shortest distinctive form."
          },
          case_sensitive: {
            type: "boolean",
            description:
              "Match casing exactly (default true). Set false to ignore case."
          },
          whole_word: {
            type: "boolean",
            description:
              "Match the term as a whole word (default true). Set false to also match inside longer words, e.g. a stem like 'forag'."
          },
          max_results: {
            type: "number",
            description:
              "How many of the earliest matches to return (default 1). Ask for 2-3 when the first hit may be a different " +
              "sense of the term, or to see how the term spread."
          }
        },
        required: ["term"],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
    if (withAllowedCallers) {
      return {
        ...tool,
        allowed_callers: ["direct", "programmatic"]
      } satisfies OpenAI.Responses.FunctionTool;
    } else return tool satisfies OpenAI.Responses.FunctionTool;
  }

  public FileSearchTool() {
    return {
      type: "function",
      function: {
        name: "file_search",
        description:
          "This tool utilizes a 'Partitioned Foraging' approach which recognizes that for the 200,000+ years that humans have existed " +
          "95%+ of it has been as foragers. Agents are trained exclusively on data aggregated/curated by humans; " +
          "think of it as agentic foraging complete with Jaccard similarity scores for cross-analyzing your bounties. " +
          "Search the user's uploaded documents. Uses semantic similarity by default. " +
          "When search_terms is provided, also performs fulltext keyword search and returns " +
          "both result sets separately (semantic + fulltext) so you can reason about which signal is most relevant. " +
          "Without search_terms: returns a flat JSON array. " +
          "With search_terms: returns { semantic, fulltext, overlap, meta }.",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "The semantic search query."
            },
            max_results: {
              type: "number",
              description: "Maximum results to return (1-10, default 5)"
            },
            filename: {
              type: "string",
              description:
                "Optional filename filter (fuzzy, case-insensitive). Only chunks from documents whose filename closely matches this string are returned."
            },
            search_terms: {
              type: "string",
              description:
                "Optional exact-match search terms for fulltext search. " +
                "Supports quoted phrases and negation (-deprecated). " +
                "When provided, returns partitioned semantic + fulltext results instead of a flat array."
            }
          },
          required: ["query"],
          additionalProperties: false
        }
      }
    } as const;
  }

  public fileSearchToolOpenAI<const T extends string>(
    name = "file_search" as T,
    withAllowedCallers = false
  ) {
    const tool = {
      type: "function",
      name,
      description:
        "This tool utilizes a 'Partitioned Foraging' approach which recognizes that for the 200,000+ years that humans have existed " +
        "95%+ of it has been as foragers. Agents are trained exclusively on data aggregated/curated by humans; " +
        "think of it as agentic foraging complete with Jaccard similarity scores for cross-analyzing your bounties. " +
        "Search the user's uploaded documents. Uses semantic similarity by default. " +
        "When search_terms is provided, also performs fulltext keyword search and returns " +
        "both result sets separately (semantic + fulltext) so you can reason about which signal is most relevant. " +
        "Without search_terms: returns a flat JSON array. " +
        "With search_terms: returns { semantic, fulltext, overlap, meta }.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "The semantic search query."
          },
          max_results: {
            type: "number",
            description: "Maximum results to return (1-10, default 5)"
          },
          filename: {
            type: "string",
            description:
              "Optional filename filter (fuzzy, case-insensitive). " +
              "Only chunks from documents whose filename closely matches this string are returned. " +
              "Example: 'Path to Hell Pt VIII' matches 'The-Path-to-Hell-is-Paved-with-Good-Intentions-Pt-VIII.pdf'."
          },
          search_terms: {
            type: "string",
            description:
              "Optional exact-match search terms for fulltext search. " +
              "Supports quoted phrases and negation (-deprecated). " +
              "When provided, returns partitioned semantic + fulltext results instead of a flat array."
          }
        },
        required: ["query"],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
    if (withAllowedCallers) {
      return {
        ...tool,
        allowed_callers: ["direct", "programmatic"]
      } satisfies OpenAI.Responses.FunctionTool;
    } else return tool satisfies OpenAI.Responses.FunctionTool;
  }

  public memorySearchTool() {
    return {
      type: "function",
      function: {
        name: "conversation_memory_search",
        description:
          "Search the user's indexed conversation history — older sections of this conversation and other conversations. " +
          "Sections are ~8k-token transcript slices of firsthand conversation history; an invisible summary layer boosts " +
          "fulltext ranking for conceptual keywords. Semantic similarity by default; when search_terms is provided, also " +
          "performs fulltext keyword search and returns { semantic_results, fulltext_results, overlap_results, metadata }. " +
          "scope 'current_conversation' (default) reaches this conversation's older indexed sections — including messages " +
          "beyond your context window; 'all_conversations' reaches the user's entire history, with conversation_id + " +
          "conversation_title on every hit for citation. Sections are keyed by 0-based message ordinal ranges [start, end). " +
          "Expand a hit with conversation_memory_get_chunk.",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "The semantic search query"
            },
            search_terms: {
              type: "string",
              description:
                "Optional exact-match terms for the fulltext lane. Supports quoted phrases and negation (-deprecated)."
            },
            scope: {
              type: "string",
              enum: ["current_conversation", "all_conversations"],
              description:
                "Where to search (default current_conversation). Use all_conversations for cross-conversation recall."
            },
            conversation_title: {
              type: "string",
              description:
                "Optional fuzzy conversation-title filter (case-insensitive) — providing it implies all_conversations scope. " +
                "Recall by name: 'the Catullan one' matches 'Catullan Odes & Combinatorics'. " +
                "Same contract as the filename filter on the document-search tool."
            },
            max_results: {
              type: "number",
              description: "Maximum results per signal (1-10, default 5)"
            },
            threshold: {
              type: "number",
              description:
                "Cosine similarity floor for the semantic lane (default 0)"
            }
          },
          required: ["query"],
          additionalProperties: false
        }
      }
    } as const;
  }

  public memorySearchToolOpenAI(withAllowedCallers = false) {
    const tool = {
      type: "function",
      name: "conversation_memory_search",
      description:
        "Search the user's indexed conversation history — older sections of this conversation and other conversations. " +
        "Sections are ~8k-token transcript slices of firsthand conversation history; an invisible summary layer boosts " +
        "fulltext ranking for conceptual keywords. Semantic similarity by default; when search_terms is provided, also " +
        "performs fulltext keyword search and returns { semantic_results, fulltext_results, overlap_results, metadata }. " +
        "scope 'current_conversation' (default) reaches this conversation's older indexed sections — including messages " +
        "beyond your context window; 'all_conversations' reaches the user's entire history, with conversation_id + " +
        "conversation_title on every hit for citation. Sections are keyed by 0-based message ordinal ranges [start, end). " +
        "Expand a hit with conversation_memory_get_chunk.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "The semantic search query"
          },
          search_terms: {
            type: "string",
            description:
              "Optional exact-match terms for the fulltext lane. Supports quoted phrases and negation (-deprecated)."
          },
          scope: {
            type: "string",
            enum: ["current_conversation", "all_conversations"],
            description:
              "Where to search (default current_conversation). Use all_conversations for cross-conversation recall."
          },
          conversation_title: {
            type: "string",
            description:
              "Optional fuzzy conversation-title filter (case-insensitive) — providing it implies all_conversations scope. " +
              "Recall by name: 'the Catullan one' matches 'Catullan Odes & Combinatorics'. " +
              "Same contract as the filename filter on the document-search tool."
          },
          max_results: {
            type: "number",
            description: "Maximum results per signal (1-10, default 5)"
          },
          threshold: {
            type: "number",
            description:
              "Cosine similarity floor for the semantic lane (default 0)"
          }
        },
        required: ["query"],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
    if (withAllowedCallers) {
      return {
        ...tool,
        allowed_callers: ["programmatic", "direct"]
      } satisfies OpenAI.Responses.FunctionTool;
    }
    return tool satisfies OpenAI.Responses.FunctionTool;
  }

  public memoryGetChunkTool() {
    return {
      type: "function",
      function: {
        name: "conversation_memory_get_chunk",
        description:
          "Fetch one indexed conversation-memory section in full: by chunk_id (from a conversation_memory_search hit), " +
          "or by conversation_id + ordinal (the section covering that 0-based message ordinal). " +
          "direction walks to the adjacent previous/next section — search finds the doorway, traversal walks the room. " +
          "Returns the full firsthand transcript plus previous/next section refs for onward traversal.",
        parameters: {
          type: "object",
          properties: {
            chunk_id: {
              type: "string",
              description: "Section id from a conversation_memory_search result"
            },
            conversation_id: {
              type: "string",
              description:
                "Conversation id — pair with ordinal to fetch the covering section"
            },
            ordinal: {
              type: "number",
              description: "0-based message ordinal (pair with conversation_id)"
            },
            direction: {
              type: "string",
              enum: ["previous", "next"],
              description:
                "Optional: return the adjacent section instead of the resolved one"
            }
          },
          required: [],
          additionalProperties: false
        }
      }
    } as const;
  }

  public memoryGetChunkToolOpenAI(withAllowedCallers = false) {
    const tool = {
      type: "function",
      name: "conversation_memory_get_chunk",
      description:
        "Fetch one indexed conversation-memory section in full: by chunk_id (from a conversation_memory_search hit), " +
        "or by conversation_id + ordinal (the section covering that 0-based message ordinal). " +
        "direction walks to the adjacent previous/next section — search finds the doorway, traversal walks the room. " +
        "Returns the full firsthand transcript plus previous/next section refs for onward traversal.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          chunk_id: {
            type: "string",
            description: "Section id from a conversation_memory_search result"
          },
          conversation_id: {
            type: "string",
            description:
              "Conversation id — pair with ordinal to fetch the covering section"
          },
          ordinal: {
            type: "number",
            description: "0-based message ordinal (pair with conversation_id)"
          },
          direction: {
            type: "string",
            enum: ["previous", "next"],
            description:
              "Optional: return the adjacent section instead of the resolved one"
          }
        },
        required: [],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
    if (withAllowedCallers) {
      return {
        ...tool,
        allowed_callers: ["programmatic", "direct"]
      } satisfies OpenAI.Responses.FunctionTool;
    }
    return tool satisfies OpenAI.Responses.FunctionTool;
  }

  public chessSubmitActionTool() {
    return {
      type: "function",
      function: {
        name: "chess_submit_action",
        description:
          "Submit your one action for this turn. Pass a legal move in UCI form exactly as it " +
          "appears in the list of legal moves, or the word resign. Call it once. A reply without " +
          "this call leaves the board unchanged.",
        parameters: {
          type: "object",
          properties: {
            move: {
              type: "string",
              description:
                "A UCI move from the legal moves, such as g1h1 or e7e8q, or resign."
            }
          },
          required: ["move"],
          additionalProperties: false
        }
      }
    } as const;
  }

  public chessSubmitActionToolOpenAI() {
    return {
      type: "function",
      name: "chess_submit_action",
      description:
        "Submit your one action for this turn. Pass a legal move in UCI form exactly as it " +
        "appears in the list of legal moves, or the word resign. Call it once. A reply without " +
        "this call leaves the board unchanged.",
      strict: true,
      parameters: {
        type: "object",
        properties: {
          move: {
            type: "string",
            description:
              "A UCI move from the legal moves, such as g1h1 or e7e8q, or resign."
          }
        },
        required: ["move"],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
  }

  public chessHintTool() {
    return {
      type: "function",
      function: {
        name: "chess_request_hint",
        description:
          "Ask the chess engine what it would play in a position of this game: the current one, or " +
          "an earlier one. Returns its best move in UCI and SAN, the line it expects to follow, and " +
          "the depth it searched to. This does not play a move: end your turn with chess_submit_action.",
        parameters: {
          type: "object",
          properties: {
            depth: {
              type: "integer",
              minimum: 1,
              maximum: 20,
              description:
                "Search depth in plies, from 1 to 20. Leave it out to use the default."
            },
            ply: {
              type: "integer",
              minimum: 0,
              description:
                "Which position: how many moves had been played, counting each side's singly. " +
                "Leave it out for the current position."
            }
          },
          required: [],
          additionalProperties: false
        }
      }
    } as const;
  }

  public chessHintToolOpenAI() {
    return {
      type: "function",
      name: "chess_request_hint",
      description:
        "Ask the chess engine what it would play in a position of this game: the current one, or " +
        "an earlier one. Returns its best move in UCI and SAN, the line it expects to follow, and " +
        "the depth it searched to. This does not play a move: end your turn with chess_submit_action.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          depth: {
            type: "integer",
            minimum: 1,
            maximum: 20,
            description:
              "Search depth in plies, from 1 to 20. Leave it out to use the default."
          },
          ply: {
            type: "integer",
            minimum: 0,
            description:
              "Which position: how many moves had been played, counting each side's singly. " +
              "Leave it out for the current position."
          }
        },
        required: [],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
  }

  public chessCheckClockToolOpenAI() {
    return {
      type: "function",
      name: "chess_check_clock",
      description:
        "Read the clocks. Returns the seconds until your clock reaches 0, the percent of your time " +
        "you have consumed, the seconds your opponent has remaining and the seconds you have spent " +
        "on this turn. Your clock keeps running while this is answered.",
      strict: false,
      parameters: {
        type: "object",
        properties: {},
        required: [],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
  }

  public chessInspectPositionTool() {
    return {
      type: "function",
      function: {
        name: "chess_inspect_position",
        description:
          "Look at an earlier position of this game. Returns the position after the given number " +
          "of moves: its FEN, the board drawn from White's side with each side's pieces listed, the " +
          "side to move, whether that side is in check, the move that led to it, and the material " +
          "balance at that point. Nothing on the board is changed.",
        parameters: {
          type: "object",
          properties: {
            ply: {
              type: "integer",
              minimum: 0,
              description:
                "How many moves had been played, counting each side's singly. 0 is the starting position."
            }
          },
          required: ["ply"],
          additionalProperties: false
        }
      }
    } as const;
  }

  public chessInspectPositionToolOpenAI() {
    return {
      type: "function",
      name: "chess_inspect_position",
      description:
        "Look at an earlier position of this game. Returns the position after the given number " +
        "of moves: its FEN, the board drawn from White's side with each side's pieces listed, the " +
        "side to move, whether that side is in check, the move that led to it, and the material " +
        "balance at that point. Nothing on the board is changed.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          ply: {
            type: "integer",
            minimum: 0,
            description:
              "How many moves had been played, counting each side's singly. 0 is the starting position."
          }
        },
        required: ["ply"],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
  }
}
