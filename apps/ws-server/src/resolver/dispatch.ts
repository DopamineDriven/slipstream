import type { ChessEngineService } from "@/chess-engine/index.ts";
import type { ImageCompatService } from "@/image/index.ts";
import type { LoggerService } from "@/logger/index.ts";
import type { ProviderService } from "@/providers/index.ts";
import type { UserStoreVectorService } from "@/store/vector-store.ts";
import type { STTService } from "@/stt/index.ts";
import type { TTSService } from "@/tts/index.ts";
import type { BufferLike, UserData } from "@/types/index.ts";
import type { WSServer } from "@/ws-server/index.ts";
import type { WebSocket } from "ws";
import { ResolverConnectionService } from "@/resolver/connection.ts";
import type { S3Storage } from "@slipstream/storage-s3";
import type {
  AnyEvent,
  AnyEventTypeUnion,
  EventTypeMap
} from "@slipstream/types";

export class ResolverDispatchService extends ResolverConnectionService {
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
    chessEngine: ChessEngineService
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
      sttService,
      chessEngine
    );
  }
  /** Dispatches incoming events to handlers */
  public async handleRawMessage(
    ws: WebSocket,
    userId: string,
    raw: BufferLike,
    userData?: UserData
  ) {
    const event = this.parseEvent(raw);
    if (!event) {
      ws.send(JSON.stringify({ error: "Invalid message" }));
      return;
    }
    try {
      await this.routeEvent(event, ws, userId, userData);
    } catch (err) {
      // a throw from ANY handler must never kill the process (P2025 via a
      // malformed conversationId has done so twice — chat persist, hydration)
      console.error(
        `handler error for ${event.type}:`,
        this.wsServer.prisma.safeErrMsg(err)
      );
    }
  }

  private async routeEvent(
    event: NonNullable<ReturnType<typeof this.parseEvent>>,
    ws: WebSocket,
    userId: string,
    userData?: UserData
  ) {
    switch (event.type) {
      case "ai_chat_request":
        await this.handleAIChat(event, ws, userId, userData);
        break;
      case "asset_attached":
        await this.handleAssetAttached(event, ws, userId, userData);
        break;
      case "asset_paste":
        await this.handleAssetPaste(event, ws, userId, userData);
        break;
      case "asset_removed_in_flight":
        await this.handleAssetRemovedInFlight(event, ws, userId, userData);
        break;
      case "asset_removed_post_completion":
        await this.handleAssetRemovedPostCompletion(
          event,
          ws,
          userId,
          userData
        );
        break;
      case "asset_upload_complete":
        await this.handleAssetUploadComplete(event, ws, userId, userData);
        break;
      case "asset_upload_progress":
        await this.handleAssetProgress(event, ws, userId, userData);
        break;
      case "chess_match_cancel":
        await this.chessMatchCancel(event, ws, userId, userData);
        break;
      case "chess_match_pause":
        await this.chessMatchPause(event, ws, userId, userData);
        break;
      case "chess_match_rehydrate":
        await this.chessMatchRehydrate(event, ws, userId, userData);
        break;
      case "chess_match_resume":
        await this.chessMatchResume(event, ws, userId, userData);
        break;
      case "chess_match_start":
        await this.chessMatchStart(event, ws, userId, userData);
        break;
      case "chess_turn_request":
        await this.chessTurnRequest(event, ws, userId, userData);
        break;
      case "cli_config_hydrate":
        await this.cliConfigHydrate(event, ws, userId, userData);
        break;
      case "cli_config_update":
        await this.cliConfigUpdate(event, ws, userId, userData);
        break;
      case "cli_recent_convos":
        await this.cliRecentConvos(event, ws, userId, userData);
        break;
      case "conversation_list":
        await this.conversationList(event, ws, userId, userData);
        break;
      case "hydrate_attachment_by_id":
        await this.hydrateAttachmentById(event, ws, userId, userData);
        break;
      case "hydrate_attachments":
        await this.hydrateAttachments(event, ws, userId, userData);
        break;
      case "hydrate_attachments_by_conversation_id":
        await this.hydrateAttachmentByConversationId(
          event,
          ws,
          userId,
          userData
        );
        break;
      case "hydrate_conversation":
        await this.hydrateConversationAck(event, ws, userId, userData);
        break;
      case "local_tool_result":
        await this.localToolResult(event, ws, userId, userData);
        break;
      case "ping":
        await this.handlePing(event, ws, userId);
        break;
      case "provider_context_ping":
        await this.handleProviderContextPing(event, ws, userId, userData);
        break;
      case "provider_context_update":
        await this.handleProviderContextUpdate(event, ws, userId, userData);
        break;
      case "stt_user_binary_frame":
        await this.sttUserBinaryFrame(event, ws, userId, userData);
        break;
      case "stt_user_cancel":
        await this.sttUserCancel(event, ws, userId, userData);
        break;
      case "stt_user_connect":
        await this.sttUserConnect(event, ws, userId, userData);
        break;
      case "stt_user_finish":
        await this.sttUserFinish(event, ws, userId, userData);
        break;
      case "stt_user_present":
        await this.sttUserPresent(event, ws, userId, userData);
        break;
      case "stt_user_recover":
        await this.sttUserRecover(event, ws, userId, userData);
        break;
      case "stt_user_rehydrate":
        await this.sttUserRehydrate(event, ws, userId, userData);
        break;
      case "stt_user_restore":
        await this.sttUserRestore(event, ws, userId, userData);
        break;
      case "typing":
        await this.handleTyping(event, ws, userId);
        break;
      case "user_tts_request":
        await this.handleUserTTSRequest(event, ws, userId, userData);
        break;
      default:
        await this.wsServer.redis.publish(
          this.wsServer.channel,
          JSON.stringify({ event: "never", userId, timestamp: Date.now() })
        );
    }
  }

  protected EVENT_TYPES = [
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
  ] as const satisfies readonly AnyEventTypeUnion[];

  /** Parses a raw WebSocket message into an event */
  protected parseEvent(raw: BufferLike): AnyEvent | null {
    let msg: unknown;
    try {
      let str: string;

      if (typeof raw === "string") {
        str = raw;
      } else if (Array.isArray(raw)) {
        str = Buffer.concat(raw).toString();
      } else if (Buffer.isBuffer(raw)) {
        str = raw.toString();
      } else if (raw instanceof ArrayBuffer) {
        str = Buffer.from(raw).toString();
      } else if (raw instanceof DataView) {
        str = Buffer.from(
          raw.buffer,
          raw.byteOffset,
          raw.byteLength
        ).toString();
      } else if (ArrayBuffer.isView(raw)) {
        str = Buffer.from(
          raw.buffer,
          raw.byteOffset,
          raw.byteLength
        ).toString();
      } else if (raw instanceof Blob) {
        console.error("Blob parsing not supported in sync context");
        return null;
      } else if (typeof raw === "number") {
        str = raw.toString();
      } else if (raw && typeof raw === "object") {
        // Handle objects with valueOf() or Symbol.toPrimitive
        if ("valueOf" in raw) {
          const value = raw.valueOf();
          if (typeof value === "string") {
            str = value;
          } else if (value instanceof ArrayBuffer) {
            str = Buffer.from(value).toString();
          } else if (value instanceof Uint8Array) {
            str = Buffer.from(value).toString();
          } else if (Array.isArray(value)) {
            str = Buffer.from(value as number[]).toString();
          } else {
            return null;
          }
        } else if (Symbol.toPrimitive in raw) {
          str = (raw as { [Symbol.toPrimitive](hint: string): string })[
            Symbol.toPrimitive
          ]("string");
        } else {
          return null;
        }
      } else {
        return null;
      }
      msg = JSON.parse(str);
      if (
        typeof msg !== "object" ||
        msg === null ||
        !("type" in msg) ||
        typeof (msg as { type?: unknown }).type !== "string" ||
        !this.EVENT_TYPES.includes(
          (msg as { type: string }).type as AnyEventTypeUnion
        )
      ) {
        return null;
      }
      return msg as AnyEvent;
    } catch {
      if (typeof msg === "object" && msg && "type" in msg) {
        console.error("Invalid message received", msg.type ?? "no type");
      }
      return null;
    }
  }
  protected async handlePing(
    event: EventTypeMap["ping"],
    ws: WebSocket,
    userId: string
  ): Promise<void> {
    console.log(event.type);
    ws.send(JSON.stringify({ type: "pong", userId }));
  }
  protected async handleTyping(
    event: EventTypeMap["typing"],
    _ws: WebSocket,
    userId: string
  ): Promise<void> {
    this.wsServer.broadcast("typing", { ...event, userId });
  }

  public registerAll() {
    this.wsServer.on("ai_chat_request", this.handleAIChat.bind(this));
    this.wsServer.on("asset_attached", this.handleAssetAttached.bind(this));
    this.wsServer.on("asset_paste", this.handleAssetPaste.bind(this));
    this.wsServer.on(
      "asset_removed_in_flight",
      this.handleAssetRemovedInFlight.bind(this)
    );
    this.wsServer.on(
      "asset_removed_post_completion",
      this.handleAssetRemovedPostCompletion.bind(this)
    );
    this.wsServer.on(
      "asset_upload_complete",
      this.handleAssetUploadComplete.bind(this)
    );
    this.wsServer.on(
      "asset_upload_progress",
      this.handleAssetProgress.bind(this)
    );
    this.wsServer.on("chess_match_cancel", this.chessMatchCancel.bind(this));
    this.wsServer.on("chess_match_pause", this.chessMatchPause.bind(this));
    this.wsServer.on(
      "chess_match_rehydrate",
      this.chessMatchRehydrate.bind(this)
    );
    this.wsServer.on("chess_match_resume", this.chessMatchResume.bind(this));
    this.wsServer.on("chess_match_start", this.chessMatchStart.bind(this));
    this.wsServer.on("chess_turn_request", this.chessTurnRequest.bind(this));
    this.wsServer.on("cli_config_hydrate", this.cliConfigHydrate.bind(this));
    this.wsServer.on("cli_config_update", this.cliConfigUpdate.bind(this));
    this.wsServer.on("cli_recent_convos", this.cliRecentConvos.bind(this));
    this.wsServer.on("conversation_list", this.conversationList.bind(this));
    this.wsServer.on(
      "hydrate_attachments_by_conversation_id",
      this.hydrateAttachmentByConversationId.bind(this)
    );
    this.wsServer.on(
      "hydrate_attachment_by_id",
      this.hydrateAttachmentById.bind(this)
    );
    this.wsServer.on("hydrate_attachments", this.hydrateAttachments.bind(this));
    this.wsServer.on(
      "hydrate_conversation",
      this.hydrateConversationAck.bind(this)
    );
    this.wsServer.on("local_tool_result", this.localToolResult.bind(this));
    this.wsServer.on("ping", this.handlePing.bind(this));
    this.wsServer.on(
      "provider_context_ping",
      this.handleProviderContextPing.bind(this)
    );
    this.wsServer.on(
      "provider_context_update",
      this.handleProviderContextUpdate.bind(this)
    );
    this.wsServer.on(
      "stt_user_binary_frame",
      this.sttUserBinaryFrame.bind(this)
    );
    this.wsServer.on("stt_user_cancel", this.sttUserCancel.bind(this));
    this.wsServer.on("stt_user_connect", this.sttUserConnect.bind(this));
    this.wsServer.on("stt_user_finish", this.sttUserFinish.bind(this));
    this.wsServer.on("stt_user_present", this.sttUserPresent.bind(this));
    this.wsServer.on("stt_user_recover", this.sttUserRecover.bind(this));
    this.wsServer.on("stt_user_rehydrate", this.sttUserRehydrate.bind(this));
    this.wsServer.on("stt_user_restore", this.sttUserRestore.bind(this));

    this.wsServer.on("typing", this.handleTyping.bind(this));
    this.wsServer.on("user_tts_request", this.handleUserTTSRequest.bind(this));
  }
}
