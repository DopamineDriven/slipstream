import type { WithImplicitCoercion } from "buffer";
// the workspace ws client, not the undici global — the WHATWG constructor
// spec-forbids the Cookie header the handshake needs (phase 2B)
import { WebSocket } from "ws";
import type {
  AnyEventTypeUnion,
  ChatWsEvent,
  ChatWsEventTypeUnion,
  EventTypeMap
} from "@slipstream/types";

export type RawData = WithImplicitCoercion<string | ArrayLike<number>>;

export type MessageHandler<T extends keyof EventTypeMap> = (
  event: EventTypeMap[T],
  ws: WebSocket
) => Promise<void> | void;

export type HandlerMap = {
  [K in keyof EventTypeMap]?: MessageHandler<K>;
};

export type ChatEventListener = (event: ChatWsEvent) => void;

/** CLI addition: ported-client console narration is opt-in (repl /debug) */
export const wsDebug = { enabled: false };
const dlog = (...args: Parameters<typeof console.log>) => {
  if (wsDebug.enabled) console.log(...args);
};

// Type-safe event handler registry with built-in dispatch
class EventHandlerRegistry {
  private handlers: HandlerMap = {};
  private activeHandlers = new Set<keyof HandlerMap>();

  // Event types for validation
  private readonly EVENT_TYPES = [
    "ai_chat_chunk",
    "ai_chat_error",
    "ai_chat_inline_data",
    "ai_chat_request",
    "ai_chat_response",
    "asset_attached",
    "asset_compat_error",
    "asset_compat_ready",
    "asset_paste",
    "asset_ready",
    "asset_removed_in_flight",
    "asset_removed_in_flight_ack",
    "asset_removed_post_completion",
    "asset_removed_post_completion_ack",
    "asset_upload_complete",
    "asset_upload_complete_error",
    "asset_upload_instructions",
    "asset_upload_instructions_error",
    "asset_upload_prepare",
    "asset_upload_progress",
    "chess_evaluation",
    "chess_match_cancel",
    "chess_match_canceled",
    "chess_match_error",
    "chess_match_finished",
    "chess_match_interrupted",
    "chess_match_pause",
    "chess_match_paused",
    "chess_match_pause_pending",
    "chess_match_rehydrate",
    "chess_match_rehydrated",
    "chess_match_resume",
    "chess_match_resumed",
    "chess_match_start",
    "chess_match_started",
    "chess_turn_chunk",
    "chess_turn_ready",
    "chess_turn_request",
    "chess_turn_response",
    "cli_config_hydrate",
    "cli_config_hydrate_ack",
    "cli_config_update",
    "cli_config_update_ack",
    "cli_recent_convos",
    "cli_recent_convos_ack",
    "connection_established",
    "conversation_list",
    "conversation_list_ack",
    "hydrate_attachment_by_id",
    "hydrate_attachment_by_id_ack",
    "hydrate_attachments",
    "hydrate_attachments_ack",
    "hydrate_attachments_by_conversation_id",
    "hydrate_attachments_by_conversation_id_ack",
    "hydrate_conversation",
    "hydrate_conversation_ack",
    "image_gen_error",
    "image_gen_progress",
    "image_gen_request",
    "image_gen_response",
    "local_tool_request",
    "local_tool_result",
    "ping",
    "provider_context_ping",
    "provider_context_pong",
    "provider_context_update",
    "provider_context_update_ack",
    "stt_user_binary_frame",
    "stt_user_cancel",
    "stt_user_canceled",
    "stt_user_connect",
    "stt_user_connected",
    "stt_user_error",
    "stt_user_finish",
    "stt_user_finished",
    "stt_user_interrupted",
    "stt_user_present",
    "stt_user_recover",
    "stt_user_recovered",
    "stt_user_rehydrate",
    "stt_user_rehydrated",
    "stt_user_restore",
    "stt_user_restored",
    "stt_user_timeout",
    "typing",
    "user_tts_chunk",
    "user_tts_error",
    "user_tts_request",
    "user_tts_response",
    "user_tts_response_preexisting"
  ] as const satisfies AnyEventTypeUnion[];

  public register<const K extends keyof HandlerMap>(
    event: K,
    handler: HandlerMap[K]
  ) {
    if (this.activeHandlers.has(event)) {
      console.warn(`Handler for ${event} already registered, replacing...`);
    }
    this.handlers[event] = handler;
    this.activeHandlers.add(event);
  }

  public unregister<const K extends keyof HandlerMap>(event: K) {
    delete this.handlers[event];
    this.activeHandlers.delete(event);
  }

  // Parse and validate incoming messages
  public parseEvent(raw: RawData): ChatWsEvent | null {
    try {
      let msg: unknown;

      // Handle both string and buffer data
      if (typeof raw === "string") {
        msg = JSON.parse(raw);
      } else if (Array.isArray(raw)) {
        msg = JSON.parse(Buffer.concat(raw).toString());
      } else {
        msg = JSON.parse(Buffer.from(raw).toString());
      }

      // Validate message structure
      if (
        typeof msg !== "object" ||
        msg === null ||
        !("type" in msg) ||
        typeof (msg as { type?: unknown }).type !== "string" ||
        !this.EVENT_TYPES.includes(
          (msg as { type: string }).type as ChatWsEventTypeUnion
        )
      ) {
        console.warn("Invalid message structure received", msg);
        return null;
      }

      return msg as ChatWsEvent;
    } catch (error) {
      console.error("Failed to parse WebSocket message:", error);
      return null;
    }
  }

  // Type-safe dispatch with built-in event handling
  public dispatch(event: ChatWsEvent, socket: WebSocket): boolean {
    // Handle built-in events first
    switch (event.type) {
      case "ping":
        // Auto-respond to ping
        socket.send(JSON.stringify(event));
        console.debug("Responded to ping");
        break;

      case "typing":
        console.debug("Typing event:", event);
        break;

      default:
        // Log other events at debug level
        dlog(`Received ${event.type} event`);
    }

    // Then dispatch to registered handlers
    type EventType = ChatWsEvent["type"];

    const dispatcher: Record<EventType, () => void> = {
      ai_chat_chunk: () => {
        const handler = this.handlers.ai_chat_chunk;
        if (handler && event.type === "ai_chat_chunk") {
          handler(event, socket);
        }
      },
      ai_chat_error: () => {
        const handler = this.handlers.ai_chat_error;
        if (handler && event.type === "ai_chat_error") {
          handler(event, socket);
        }
      },
      ai_chat_inline_data: () => {
        const handler = this.handlers.ai_chat_inline_data;
        if (handler && event.type === "ai_chat_inline_data") {
          handler(event, socket);
        }
      },
      ai_chat_request: () => {
        const handler = this.handlers.ai_chat_request;
        if (handler && event.type === "ai_chat_request") {
          handler(event, socket);
        }
      },
      ai_chat_response: () => {
        const handler = this.handlers.ai_chat_response;
        if (handler && event.type === "ai_chat_response") {
          handler(event, socket);
        }
      },
      asset_attached: () => {
        const handler = this.handlers.asset_attached;
        if (handler && event.type === "asset_attached") {
          handler(event, socket);
        }
      },
      asset_compat_error: () => {
        const handler = this.handlers.asset_compat_error;
        if (handler && event.type === "asset_compat_error") {
          handler(event, socket);
        }
      },
      asset_compat_ready: () => {
        const handler = this.handlers.asset_compat_ready;
        if (handler && event.type === "asset_compat_ready") {
          handler(event, socket);
        }
      },
      asset_removed_in_flight: () => {
        const handler = this.handlers.asset_removed_in_flight;
        if (handler && event.type === "asset_removed_in_flight") {
          handler(event, socket);
        }
      },
      asset_removed_in_flight_ack: () => {
        const handler = this.handlers.asset_removed_in_flight_ack;
        if (handler && event.type === "asset_removed_in_flight_ack") {
          handler(event, socket);
        }
      },
      asset_removed_post_completion: () => {
        const handler = this.handlers.asset_removed_post_completion;
        if (handler && event.type === "asset_removed_post_completion") {
          handler(event, socket);
        }
      },
      asset_paste: () => {
        const handler = this.handlers.asset_paste;
        if (handler && event.type === "asset_paste") {
          handler(event, socket);
        }
      },
      asset_ready: () => {
        const handler = this.handlers.asset_ready;
        if (handler && event.type === "asset_ready") {
          handler(event, socket);
        }
      },
      asset_removed_post_completion_ack: () => {
        const handler = this.handlers.asset_removed_post_completion_ack;
        if (handler && event.type === "asset_removed_post_completion_ack") {
          handler(event, socket);
        }
      },
      asset_upload_instructions_error: () => {
        const handler = this.handlers.asset_upload_instructions_error;
        if (handler && event.type === "asset_upload_instructions_error") {
          handler(event, socket);
        }
      },
      asset_upload_complete: () => {
        const handler = this.handlers.asset_upload_complete;
        if (handler && event.type === "asset_upload_complete") {
          handler(event, socket);
        }
      },
      asset_upload_complete_error: () => {
        const handler = this.handlers.asset_upload_complete_error;
        if (handler && event.type === "asset_upload_complete_error") {
          handler(event, socket);
        }
      },
      asset_upload_instructions: () => {
        const handler = this.handlers.asset_upload_instructions;
        if (handler && event.type === "asset_upload_instructions") {
          handler(event, socket);
        }
      },
      asset_upload_prepare: () => {
        const handler = this.handlers.asset_upload_prepare;
        if (handler && event.type === "asset_upload_prepare") {
          handler(event, socket);
        }
      },
      asset_upload_progress: () => {
        const handler = this.handlers.asset_upload_progress;
        if (handler && event.type === "asset_upload_progress") {
          handler(event, socket);
        }
      },
      cli_config_hydrate: () => {
        const handler = this.handlers.cli_config_hydrate;
        if (handler && event.type === "cli_config_hydrate") {
          handler(event, socket);
        }
      },
      cli_config_hydrate_ack: () => {
        const handler = this.handlers.cli_config_hydrate_ack;
        if (handler && event.type === "cli_config_hydrate_ack") {
          handler(event, socket);
        }
      },
      cli_config_update: () => {
        const handler = this.handlers.cli_config_update;
        if (handler && event.type === "cli_config_update") {
          handler(event, socket);
        }
      },
      cli_config_update_ack: () => {
        const handler = this.handlers.cli_config_update_ack;
        if (handler && event.type === "cli_config_update_ack") {
          handler(event, socket);
        }
      },
      cli_recent_convos: () => {
        const handler = this.handlers.cli_recent_convos;
        if (handler && event.type === "cli_recent_convos") {
          handler(event, socket);
        }
      },
      cli_recent_convos_ack: () => {
        const handler = this.handlers.cli_recent_convos_ack;
        if (handler && event.type === "cli_recent_convos_ack") {
          handler(event, socket);
        }
      },
      chess_evaluation: () => {
        const handler = this.handlers.chess_evaluation;
        if (handler && event.type === "chess_evaluation") {
          handler(event, socket);
        }
      },

      chess_match_cancel: () => {
        const handler = this.handlers.chess_match_cancel;
        if (handler && event.type === "chess_match_cancel") {
          handler(event, socket);
        }
      },
      chess_match_canceled: () => {
        const handler = this.handlers.chess_match_canceled;
        if (handler && event.type === "chess_match_canceled") {
          handler(event, socket);
        }
      },
      chess_match_error: () => {
        const handler = this.handlers.chess_match_error;
        if (handler && event.type === "chess_match_error") {
          handler(event, socket);
        }
      },
      chess_match_finished: () => {
        const handler = this.handlers.chess_match_finished;
        if (handler && event.type === "chess_match_finished") {
          handler(event, socket);
        }
      },
      chess_match_interrupted: () => {
        const handler = this.handlers.chess_match_interrupted;
        if (handler && event.type === "chess_match_interrupted") {
          handler(event, socket);
        }
      },
      chess_match_pause: () => {
        const handler = this.handlers.chess_match_pause;
        if (handler && event.type === "chess_match_pause") {
          handler(event, socket);
        }
      },
      chess_match_paused: () => {
        const handler = this.handlers.chess_match_paused;
        if (handler && event.type === "chess_match_paused") {
          handler(event, socket);
        }
      },
      chess_match_pause_pending: () => {
        const handler = this.handlers.chess_match_pause_pending;
        if (handler && event.type === "chess_match_pause_pending") {
          handler(event, socket);
        }
      },
      chess_match_rehydrate: () => {
        const handler = this.handlers.chess_match_rehydrate;
        if (handler && event.type === "chess_match_rehydrate") {
          handler(event, socket);
        }
      },
      chess_match_rehydrated: () => {
        const handler = this.handlers.chess_match_rehydrated;
        if (handler && event.type === "chess_match_rehydrated") {
          handler(event, socket);
        }
      },
      chess_match_resume: () => {
        const handler = this.handlers.chess_match_resume;
        if (handler && event.type === "chess_match_resume") {
          handler(event, socket);
        }
      },
      chess_match_resumed: () => {
        const handler = this.handlers.chess_match_resumed;
        if (handler && event.type === "chess_match_resumed") {
          handler(event, socket);
        }
      },
      chess_match_start: () => {
        const handler = this.handlers.chess_match_start;
        if (handler && event.type === "chess_match_start") {
          handler(event, socket);
        }
      },
      chess_match_started: () => {
        const handler = this.handlers.chess_match_started;
        if (handler && event.type === "chess_match_started") {
          handler(event, socket);
        }
      },
      chess_turn_chunk: () => {
        const handler = this.handlers.chess_turn_chunk;
        if (handler && event.type === "chess_turn_chunk") {
          handler(event, socket);
        }
      },
      chess_turn_ready: () => {
        const handler = this.handlers.chess_turn_ready;
        if (handler && event.type === "chess_turn_ready") {
          handler(event, socket);
        }
      },
      chess_turn_request: () => {
        const handler = this.handlers.chess_turn_request;
        if (handler && event.type === "chess_turn_request") {
          handler(event, socket);
        }
      },
      chess_turn_response: () => {
        const handler = this.handlers.chess_turn_response;
        if (handler && event.type === "chess_turn_response") {
          handler(event, socket);
        }
      },
      connection_established: () => {
        const handler = this.handlers.connection_established;
        if (handler && event.type === "connection_established") {
          handler(event, socket);
        }
      },
      conversation_list: () => {
        const handler = this.handlers.conversation_list;
        if (handler && event.type === "conversation_list") {
          handler(event, socket);
        }
      },
      conversation_list_ack: () => {
        const handler = this.handlers.conversation_list_ack;
        if (handler && event.type === "conversation_list_ack") {
          handler(event, socket);
        }
      },
      hydrate_attachment_by_id: () => {
        const handler = this.handlers["hydrate_attachment_by_id"];
        if (handler && event.type === "hydrate_attachment_by_id") {
          handler(event, socket);
        }
      },
      hydrate_attachment_by_id_ack: () => {
        const handler = this.handlers["hydrate_attachment_by_id_ack"];
        if (handler && event.type === "hydrate_attachment_by_id_ack") {
          handler(event, socket);
        }
      },
      hydrate_attachments: () => {
        const handler = this.handlers["hydrate_attachments"];
        if (handler && event.type === "hydrate_attachments") {
          handler(event, socket);
        }
      },
      hydrate_attachments_ack: () => {
        const handler = this.handlers["hydrate_attachments_ack"];
        if (handler && event.type === "hydrate_attachments_ack") {
          handler(event, socket);
        }
      },
      hydrate_attachments_by_conversation_id: () => {
        const handler = this.handlers["hydrate_attachments_by_conversation_id"];
        if (
          handler &&
          event.type === "hydrate_attachments_by_conversation_id"
        ) {
          handler(event, socket);
        }
      },
      hydrate_attachments_by_conversation_id_ack: () => {
        const handler =
          this.handlers["hydrate_attachments_by_conversation_id_ack"];
        if (
          handler &&
          event.type === "hydrate_attachments_by_conversation_id_ack"
        ) {
          handler(event, socket);
        }
      },
      hydrate_conversation: () => {
        const handler = this.handlers["hydrate_conversation"];
        if (handler && event.type === "hydrate_conversation") {
          handler(event, socket);
        }
      },
      hydrate_conversation_ack: () => {
        const handler = this.handlers["hydrate_conversation_ack"];
        if (handler && event.type === "hydrate_conversation_ack") {
          handler(event, socket);
        }
      },
      image_gen_progress: () => {
        const handler = this.handlers.image_gen_progress;
        if (handler && event.type === "image_gen_progress") {
          handler(event, socket);
        }
      },
      image_gen_request: () => {
        const handler = this.handlers.image_gen_request;
        if (handler && event.type === "image_gen_request") {
          handler(event, socket);
        }
      },
      image_gen_response: () => {
        const handler = this.handlers.image_gen_response;
        if (handler && event.type === "image_gen_response") {
          handler(event, socket);
        }
      },
      image_gen_error: () => {
        const handler = this.handlers.image_gen_error;
        if (handler && event.type === "image_gen_error") {
          handler(event, socket);
        }
      },
      local_tool_request: () => {
        const handler = this.handlers.local_tool_request;
        if (handler && event.type === "local_tool_request") {
          handler(event, socket);
        }
      },
      local_tool_result: () => {
        const handler = this.handlers.local_tool_result;
        if (handler && event.type === "local_tool_result") {
          handler(event, socket);
        }
      },
      ping: () => {
        const handler = this.handlers.ping;
        if (handler && event.type === "ping") {
          handler(event, socket);
        }
      },
      provider_context_ping: () => {
        const handler = this.handlers.provider_context_ping;
        if (handler && event.type === "provider_context_ping") {
          handler(event, socket);
        }
      },
      provider_context_pong: () => {
        const handler = this.handlers.provider_context_pong;
        if (handler && event.type === "provider_context_pong") {
          handler(event, socket);
        }
      },
      provider_context_update: () => {
        const handler = this.handlers.provider_context_update;
        if (handler && event.type === "provider_context_update") {
          handler(event, socket);
        }
      },
      provider_context_update_ack: () => {
        const handler = this.handlers.provider_context_update_ack;
        if (handler && event.type === "provider_context_update_ack") {
          handler(event, socket);
        }
      },
      stt_user_binary_frame: () => {
        const handler = this.handlers.stt_user_binary_frame;
        if (handler && event.type === "stt_user_binary_frame") {
          handler(event, socket);
        }
      },
      stt_user_cancel: () => {
        const handler = this.handlers.stt_user_cancel;
        if (handler && event.type === "stt_user_cancel") {
          handler(event, socket);
        }
      },
      stt_user_canceled: () => {
        const handler = this.handlers.stt_user_canceled;
        if (handler && event.type === "stt_user_canceled") {
          handler(event, socket);
        }
      },
      stt_user_connect: () => {
        const handler = this.handlers.stt_user_connect;
        if (handler && event.type === "stt_user_connect") {
          handler(event, socket);
        }
      },
      stt_user_connected: () => {
        const handler = this.handlers.stt_user_connected;
        if (handler && event.type === "stt_user_connected") {
          handler(event, socket);
        }
      },
      stt_user_error: () => {
        const handler = this.handlers.stt_user_error;
        if (handler && event.type === "stt_user_error") {
          handler(event, socket);
        }
      },
      stt_user_finish: () => {
        const handler = this.handlers.stt_user_finish;
        if (handler && event.type === "stt_user_finish") {
          handler(event, socket);
        }
      },
      stt_user_finished: () => {
        const handler = this.handlers.stt_user_finished;
        if (handler && event.type === "stt_user_finished") {
          handler(event, socket);
        }
      },
      stt_user_interrupted: () => {
        const handler = this.handlers.stt_user_interrupted;
        if (handler && event.type === "stt_user_interrupted") {
          handler(event, socket);
        }
      },
      stt_user_present: () => {
        const handler = this.handlers.stt_user_present;
        if (handler && event.type === "stt_user_present") {
          handler(event, socket);
        }
      },
      stt_user_recover: () => {
        const handler = this.handlers.stt_user_recover;
        if (handler && event.type === "stt_user_recover") {
          handler(event, socket);
        }
      },
      stt_user_recovered: () => {
        const handler = this.handlers.stt_user_recovered;
        if (handler && event.type === "stt_user_recovered") {
          handler(event, socket);
        }
      },
      stt_user_rehydrate: () => {
        const handler = this.handlers.stt_user_rehydrate;
        if (handler && event.type === "stt_user_rehydrate") {
          handler(event, socket);
        }
      },
      stt_user_rehydrated: () => {
        const handler = this.handlers.stt_user_rehydrated;
        if (handler && event.type === "stt_user_rehydrated") {
          handler(event, socket);
        }
      },
      stt_user_restore: () => {
        const handler = this.handlers.stt_user_restore;
        if (handler && event.type === "stt_user_restore") {
          handler(event, socket);
        }
      },
      stt_user_restored: () => {
        const handler = this.handlers.stt_user_restored;
        if (handler && event.type === "stt_user_restored") {
          handler(event, socket);
        }
      },
      stt_user_timeout: () => {
        const handler = this.handlers.stt_user_timeout;
        if (handler && event.type === "stt_user_timeout") {
          handler(event, socket);
        }
      },
      typing: () => {
        const handler = this.handlers.typing;
        if (handler && event.type === "typing") {
          handler(event, socket);
        }
      },
      user_tts_chunk: () => {
        const handler = this.handlers.user_tts_chunk;
        if (handler && event.type === "user_tts_chunk") {
          handler(event, socket);
        }
      },
      user_tts_error: () => {
        const handler = this.handlers.user_tts_error;
        if (handler && event.type === "user_tts_error") {
          handler(event, socket);
        }
      },
      user_tts_request: () => {
        const handler = this.handlers.user_tts_request;
        if (handler && event.type === "user_tts_request") {
          handler(event, socket);
        }
      },
      user_tts_response: () => {
        const handler = this.handlers.user_tts_response;
        if (handler && event.type === "user_tts_response") {
          handler(event, socket);
        }
      },
      user_tts_response_preexisting: () => {
        const handler = this.handlers.user_tts_response_preexisting;
        if (handler && event.type === "user_tts_response_preexisting") {
          handler(event, socket);
        }
      }
    };

    const dispatchFn = dispatcher[event.type];
    if (dispatchFn) {
      dispatchFn();
      return true;
    }

    console.warn(`No handler registered for event type: ${event.type}`);
    return false;
  }

  public clear() {
    for (const key of this.activeHandlers) {
      delete this.handlers[key];
    }
    this.activeHandlers.clear();
  }

  public get rawHandlers() {
    return this.handlers;
  }
}

export class ChatWebSocketClient {
  private socket: WebSocket | null = null;
  private reconnectAttempts = 0;
  private readonly maxReconnectAttempts = 5;
  private reconnectTimeout: NodeJS.Timeout | null = null;
  private messageQueue = Array.of<string>();
  private listeners = new Set<ChatEventListener>();
  private _isConnected = false;
  private registry = new EventHandlerRegistry();

  /** CLI addition — invoked on every socket close (before reconnect scheduling) */
  public onDisconnect?: (code: number) => void;

  constructor(
    private readonly url: string,
    /** serialized handshake Cookie header — reconnects reuse it (phase 2B) */
    private readonly cookieHeader?: string
  ) {}

  // Expose handlers for backward compatibility
  public get handlers() {
    return this.registry.rawHandlers;
  }

  public connect() {
    if (this.socket && this.socket?.readyState === WebSocket.OPEN) return;

    this.socket = new WebSocket(
      this.url,
      this.cookieHeader ? { headers: { cookie: this.cookieHeader } } : {}
    );

    this.socket.onopen = () => {
      this._isConnected = true;
      this.reconnectAttempts = 0;
      dlog("WebSocket connected");

      while (
        this.messageQueue.length > 0 &&
        this.socket?.readyState === WebSocket.OPEN
      ) {
        const msg = this.messageQueue.shift();
        if (msg) this.socket.send(msg);
      }
    };

    this.socket.onmessage = event => {
      if (!this.socket) return;

      // ws delivers string for text frames; coerce the binary shapes so
      // parseEvent always receives a string
      const raw =
        typeof event.data === "string"
          ? event.data
          : Array.isArray(event.data)
            ? Buffer.concat(event.data).toString("utf-8")
            : Buffer.isBuffer(event.data)
              ? event.data.toString("utf-8")
              : Buffer.from(event.data).toString("utf-8");

      // Parse and validate the event
      const data = this.registry.parseEvent(raw);
      if (!data) return;

      // Notify all listeners first
      this.listeners.forEach(listener => {
        try {
          listener(data);
        } catch (error) {
          console.error("Error in event listener:", error);
        }
      });

      // Dispatch to type-safe registry (includes built-in handling)
      this.registry.dispatch(data, this.socket);
    };

    this.socket.onerror = error => {
      console.error("WebSocket error:", error);
      this._isConnected = false;
    };

    this.socket.onclose = event => {
      this._isConnected = false;
      this.socket = null;
      // CLI addition: let the REPL settle an in-flight turn on socket death
      this.onDisconnect?.(event.code);

      dlog(`WebSocket closed: code=${event.code}, reason=${event.reason}`);

      if (this.reconnectAttempts < this.maxReconnectAttempts) {
        this.reconnectAttempts += 1;
        const delay = 1000 * Math.pow(2, this.reconnectAttempts);
        dlog(
          `Reconnecting in ${delay}ms... (attempt ${this.reconnectAttempts})`
        );
        this.reconnectTimeout = setTimeout(() => this.connect(), delay);
      } else {
        console.error("Max reconnect attempts reached");
      }
    };
  }

  public off<const K extends keyof HandlerMap>(event: K) {
    this.registry.unregister(event);
  }

  public send<const T extends keyof EventTypeMap>(
    event: T,
    data: EventTypeMap[T]
  ) {
    const payload = { ...data, type: event } satisfies EventTypeMap[T] & {
      type: T;
    };
    const msg = JSON.stringify(payload);

    // Intentionally suppress verbose ai_chat_request payload logs in production

    if (this.socket && this.socket?.readyState === WebSocket.OPEN) {
      dlog(`[WebSocketClient] Message sent immediately via WebSocket`);
      this.socket.send(msg);
    } else {
      dlog(`[WebSocketClient] Message queued (socket not ready)`);
      this.messageQueue.push(msg);
      if (!this.socket) {
        dlog("Socket not connected, initiating connection...");
        this.connect();
      }
    }
  }

  /**
   * Volatile send — returns false instead of queueing when the socket is
   * not OPEN. For replies bound to a pending server-side promise on THIS
   * socket (local_tool_result): if disconnected, the server broker
   * synthesizes the error, and replaying a queued stale reply after
   * reconnect would be actively wrong.
   */
  public sendVolatile<const T extends keyof EventTypeMap>(
    event: T,
    data: EventTypeMap[T]
  ) {
    if (this.socket?.readyState !== WebSocket.OPEN) {
      dlog(`[WebSocketClient] Volatile ${event} dropped (socket not OPEN)`);
      return false;
    }
    this.socket.send(JSON.stringify({ ...data, type: event }));
    return true;
  }

  public addListener(listener: ChatEventListener) {
    this.listeners.add(listener);
  }

  public removeListener(listener: ChatEventListener) {
    this.listeners.delete(listener);
  }

  public close() {
    if (this.reconnectTimeout) {
      clearTimeout(this.reconnectTimeout);
      this.reconnectTimeout = null;
    }

    if (this.socket) {
      this.socket.close();
      this.socket = null;
      this._isConnected = false;
    }

    // Clear all handlers and listeners
    this.registry.clear();
    this.listeners.clear();
    this.messageQueue = [];

    dlog("WebSocket client closed");
  }

  public on<const K extends keyof HandlerMap>(
    event: K,
    handler: HandlerMap[typeof event]
  ) {
    this.registry.register(event, handler);
  }

  public get isConnected() {
    return this._isConnected;
  }

  // Utility method for error formatting (moved from resolver)
  public static formatError(err: unknown): string {
    if (err instanceof Error) {
      return err.message;
    } else if (typeof err === "object" && err != null) {
      return JSON.stringify(err, Object.getOwnPropertyNames(err), 2);
    } else if (typeof err === "string") {
      return err;
    } else if (typeof err === "number") {
      return err.toPrecision(5);
    } else if (typeof err === "boolean") {
      return `${err}`;
    } else {
      return String(err);
    }
  }
}
