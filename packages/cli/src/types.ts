import type {
  AllModelsUnion,
  AttachmentSingleton,
  ChatChunkAndResMsgBlock,
  ConversationListEntry,
  Provider,
  UTR
} from "@slipstream/types";

export interface CliModelEntry {
  alias: string;
  model: AllModelsUnion;
  provider: Provider;
}

/**
 * The curated roster (single-operator scope, plan §0.1) — not the 100+
 * registry. Fable-first.
 */
export const CLI_MODELS = [
  { alias: "fable", model: "claude-fable-5-2", provider: "anthropic" },
  { alias: "fugu", model: "fugu", provider: "sakana" },
  { alias: "cyber", model: "fugu-cyber", provider: "sakana" },
  { alias: "opus", model: "claude-opus-4-6", provider: "anthropic" },
  { alias: "opus-5", model: "claude-opus-5", provider: "anthropic" },
  { alias: "opus-5.5", model: "claude-opus-5-5", provider: "anthropic" },
  { alias: "kimi", model: "kimi-k3.1-pro", provider: "moonshotai" },
  { alias: "glm", model: "glm-5.4", provider: "zai" },
  { alias: "mistral", model: "mistral-medium-3.5", provider: "mistral" },
  { alias: "qwen", model: "qwen3.8-max", provider: "alibaba" },
  { alias: "deepseek", model: "deepseek-v4-pro-0813", provider: "deepseek" },
  { alias: "gpt", model: "gpt-6.3-astra", provider: "openai" },
  { alias: "solpremo", model: "gpt-5.6-sol", provider: "openai" },
  { alias: "minimax", model: "minimax-m4", provider: "minimax" },
  { alias: "grok", model: "grok-4.20-0309-reasoning", provider: "grok" },
  { alias: "gemini", model: "gemini-3.1-pro-preview", provider: "gemini" },
  { alias: "cohere", model: "command-a-plus-05-2026", provider: "cohere" },
  { alias: "meta", model: "muse-wonder-1.0", provider: "meta" }
] as const satisfies readonly CliModelEntry[];

export type CliRosterEntry = (typeof CLI_MODELS)[number];

export type CliRosterRecord = UTR<CliRosterEntry, "alias">;

/**
 * the active session's (provider, model) pair — registry-shaped, not
 * roster-shaped: the picker can select ANY registry model, aliases are
 * merely a fast lane that produces one of these
 */
export interface CliActiveModel {
  provider: Provider;
  model: AllModelsUnion;
  /** roster alias when the pair came from one — banner sugar only */
  alias?: string;
}

export interface ChatSessionState {
  conversationId: string;
  title: string | null;
  entry: CliActiveModel;
  systemPrompt: string | undefined;
  showThinking: boolean;
}

export interface ServerlessClientContext {
  hostname: string;
  locale: string;
  viewport: string;
  browserName: string;
  browserVersion: string;
  ios: string;
  latlng: string;
  via: "cli" | "web" | (string & {});
  tz: string;
  ua: string;
  ip: string;
  country: string;
  city: string;
  isMac: string;
  region: string;
  postalCode: string;
}

/** CLI-authored identity fields — never taken from the server payload */
export interface CliIdentity {
  ua: string;
  browserName: string;
  browserVersion: string;
  viewport: string;
}

/**
 * The exact twelve keys the ws-server's parsedCookies() allowlist accepts —
 * anything else in the header is dropped server-side, so anything else in
 * the payload (hostname, ios, isMac) never serializes.
 */
export const COOKIE_KEYS = [
  "city",
  "locale",
  "ua",
  "ip",
  "via",
  "country",
  "latlng",
  "tz",
  "region",
  "postalCode",
  "browserName",
  "browserVersion",
  "viewport"
] as const;

export type CookieKey =
  | "browserName"
  | "browserVersion"
  | "city"
  | "country"
  | "ip"
  | "latlng"
  | "locale"
  | "via"
  | "postalCode"
  | "region"
  | "tz"
  | "ua"
  | "viewport";

/**
 * Block-authoritative rendering helpers (shared by the live stream and the
 * resume/expand paths). MessageBlock is the newer, ordinal-keyed contract —
 * the flat `content` column is legacy fallback. `type` is the switch between
 * reasoning, the model's actual answer, and an image it drew.
 */

/** the wire block-type enum, sourced through the types package (no db dep) */
export type BlockType = ChatChunkAndResMsgBlock["type"];

/** the attachment fields a link needs, structural so tests stay small */
export interface MediaBearingAttachment {
  assetType: AttachmentSingleton<true>["assetType"];
  attBlocks?: {
    kind: string;
    cdnUrl: string;
    filename: string | null;
  }[];
  imageGenOutput?: { kind: string } | null;
}

/** structural minimum both MessageSingleton and the hydrated-tail shape satisfy */
export interface BlockBearingMessage {
  content: string;
  messageBlocks?: {
    type: BlockType | null;
    content: string | null;
    ordinal: number | null;
    /** IMAGE_GEN only — the finished image */
    cdnUrl?: string | null;
    width?: number | null;
    height?: number | null;
  }[];
  attachments?: MediaBearingAttachment[];
}

/** one file a message carries — a terminal shows it as a labelled link */
export interface MessageMedia {
  assetType: AttachmentSingleton<true>["assetType"];
  url: string;
  /** "1672×941" for an image block, the filename for an attachment */
  detail?: string;
}
export interface RenderableBlock {
  type: BlockType;
  content: string;
}

export interface HydratedTailMessage extends BlockBearingMessage {
  ordinal: number;
  senderType: string;
  provider: string;
  model: string | null;
  content: string;
}

/** structural mirror of hydrate_conversation_ack's pages for this module's needs */
export interface HydratedTailPage {
  convo: {
    title: string | null;
    messages: HydratedTailMessage[];
  };
}

export interface FormatHydratedTailOptions {
  /** newest N messages render in full — the resume window */
  tailCount: number;
  /**
   * per-message display cap in characters — an operational safeguard against
   * pathological single messages (an accidental 100 KB paste), NOT a summary
   * mechanism. Generous by design: ordinary long answers render whole. A
   * capped message carries explicit truncation metadata so the renderer can
   * print a marker and the exact /expand recovery command; /expand and the
   * local message index remain lossless.
   */
  perMessageCharCap: number;
}

export interface FormattedTailMessage {
  ordinal: number;
  senderType: string;
  provider: string;
  model: string | null;
  /** full body, or the capped prefix when truncated — whitespace preserved exactly */
  body: string;
  truncated: boolean;
  /** original character count — surfaced in the truncation marker */
  totalChars: number;
  /** generated and uploaded files, linked below the body */
  media: MessageMedia[];
}

export interface FormattedHydratedTail {
  title: string | null;
  messages: FormattedTailMessage[];
  /** every hydrated message, not just the rendered window */
  totalHydrated: number;
  shownFromOrdinal: number | null;
  shownToOrdinal: number | null;
}

export interface PickerRow {
  entry: ConversationListEntry;
  selected: boolean;
}

export interface PickerView {
  matches: ConversationListEntry[];
  rows: PickerRow[];
  /** clamped into the match list; null when there are no matches */
  selectedIndex: number | null;
}

export interface PickerIo {
  stdin: NodeJS.ReadStream;
  stdout: NodeJS.WriteStream;
}

/**
 * Model picker (config-planning §5) — the two-stage provider → model
 * selector. Provider selection is never terminal; the write happens only
 * when a model is chosen, always as the pair.
 */
export interface ModelPickerProviderRow {
  provider: Provider;
  modelCount: number;
  /** holds the roaming default (✔ marker) */
  isDefault: boolean;
  /** holds the active session model */
  isSession: boolean;
}

export interface ModelPickerModelRow {
  provider: Provider;
  modelId: AllModelsUnion;
  /** registry display name (modelIdToDisplayName) — the row's label */
  displayName: string;
  isDefault: boolean;
  isSession: boolean;
}

/** how the picker resolved — Enter persists, `s` is session-only */
export type ModelPickerOutcome =
  | { kind: "default"; provider: Provider; modelId: AllModelsUnion }
  | { kind: "session"; provider: Provider; modelId: AllModelsUnion }
  | { kind: "cancel" };

/**
 * Output ceilings for the local read-only tool executors — every
 * dimension bounded, constructor-injectable so tests can shrink them.
 */
export interface WorkspaceReadToolCaps {
  maxFileBytes: number;
  maxReadLines: number;
  maxToolOutputBytes: number;
  maxDirectoryEntries: number;
}
