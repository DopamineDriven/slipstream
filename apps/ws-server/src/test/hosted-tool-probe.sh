#!/usr/bin/env bash
# Shared by the hosted tool probes. Each caller sets OUT_DIR and PROMPT.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

# First listed option is the default. Reject typos before reading credentials.
probe_choice() {
  local requested="${1:-$2}" option
  shift
  for option in "$@"; do
    if [[ "$requested" == "$option" ]]; then
      printf '%s\n' "$option"
      return
    fi
  done
  printf 'Choose one of %s\n' "$*" >&2
  return 1
}

probe_body() {
  jq -cn --arg model "$MODEL" --arg prompt "$PROMPT" --arg effort "$EFFORT" "$@"
}

# Keep the API key out of curl's command line. Read only the requested value.
probe_header() {
  if [[ "${DRY_RUN:-0}" == 1 ]]; then return 0; fi
  node --input-type=module - "$@" <<'JS'
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const [prefix, ...names] = process.argv.slice(2);
const file = existsSync(".env") ? parseEnv(readFileSync(".env", "utf8")) : {};
const key = names.map(name => process.env[name] || file[name]).find(value => value);
if (!key || /[\r\n]/.test(key)) {
  process.stderr.write(`Missing or invalid ${names.join(" or ")}\n`);
  process.exit(1);
}
process.stdout.write(prefix + key);
JS
}

# Keep the SSE readable. Write inline files separately under the ignored __out__.
write_scannable() {
  node --input-type=module - "$1" 3<&0 <<'JS'
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
const capture = process.argv[2];
const stream = readFileSync(3, "utf8").replaceAll("\r\n", "\n");
function parseEvent(data) {
  try {
    return JSON.parse(data);
  } catch {
    // SyntaxError can include an excerpt with unredacted file data.
    process.stderr.write("Invalid JSON in provider response. No capture written.\n");
    process.exit(1);
  }
}
// A done item and its copy in response.completed often carry the same file.
// Keep separate runs, named files and previews distinct.
const saved = new Map();
let directory;
function saveFile(key, bytes, name) {
  const safe = basename(name.replaceAll("\\", "/")).replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^\.+/, "").slice(-150) || "output.bin";
  const identity = safe + ":" + createHash("sha256").update(bytes).digest("hex");
  let file = saved.get(identity);
  if (!file) {
    directory ??= mkdtempSync(capture.replace(/-scannable\.sse$/, "") + "-files-");
    file = String(saved.size + 1).padStart(3, "0") + "-" + safe;
    const path = join(directory, file);
    writeFileSync(path, bytes, { flag: "wx", mode: 0o600 });
    saved.set(identity, file);
    process.stdout.write(`wrote ${path} (${bytes.length} bytes)\n`);
  }
  return `<${key} ${bytes.length} bytes ${basename(directory)}/${file}>`;
}
function fileExtension(part, mime, encoded) {
  if (typeof part.output_format === "string") return part.output_format;
  if (typeof mime === "string") {
    const type = mime.split(";")[0];
    if (type === "text/plain") return "txt";
    if (type === "image/svg+xml") return "svg";
    if (type === "audio/mpeg") return "mp3";
    if (type.includes("/") && type !== "application/octet-stream") return type.split("/")[1];
  }
  if (encoded.startsWith("iVBOR")) return "png";
  if (encoded.startsWith("/9j/")) return "jpeg";
  if (encoded.startsWith("R0lGOD")) return "gif";
  if (encoded.startsWith("JVBER")) return "pdf";
  return "bin";
}
function saveBase64(key, value, part, label) {
  const uri = /^data:([^;,]+);base64,/.exec(value);
  const encoded = value.slice(uri?.[0].length ?? 0).replace(/\s/g, "");
  const bytes = Buffer.from(encoded, "base64");
  // Buffer.from tolerates malformed input, including previous redaction markers.
  const padded = encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=");
  if (!encoded || bytes.toString("base64") !== padded) {
    return `<${key} ${value.length} chars>`;
  }
  const ext = fileExtension(part, uri?.[1] ?? part.mime_type ?? part.media_type, encoded);
  const name = part.file_name ?? part.name;
  return saveFile(key, bytes, typeof name === "string" && name ? name : `${label}.${ext}`);
}
function redact(key, value) {
  // Grok serializes its whole result, including output_files[].data, inside logs.
  if (key === "logs" && typeof value === "string" && value.includes('"output_files"')) {
    let log;
    try {
      log = JSON.parse(value);
    } catch {
      return `<logs ${value.length} chars>`;
    }
    return JSON.stringify(log, redact);
  }
  if (key === "data" && Array.isArray(value)) {
    if (typeof this.file_name === "string" &&
        value.every(byte => Number.isInteger(byte) && byte >= 0 && byte <= 255)) {
      return saveFile(key, Buffer.from(value), this.file_name);
    }
    return `<data ${value.length} bytes>`;
  }
  if (typeof value !== "string") return value;
  if (key === "data" && ["document", "image", "audio", "video", "base64"].includes(this.type)) {
    return saveBase64(key, value, this, this.type);
  }
  if (key === "b64_json" || (key === "result" && this.type === "image_generation_call")) {
    return saveBase64(key, value, this, "image");
  }
  if (key === "partial_image_b64") {
    return saveBase64(key, value, this, `preview-${this.partial_image_index}`);
  }
  if (key === "url" && this.type === "image" && value.startsWith("data:image/")) {
    return saveBase64(key, value, this, "image");
  }
  if (/signature|encrypted|fingerprint|^obfuscation$|^file_data$/.test(key) ||
      (key === "data" && this.type !== "text") || value.startsWith("data:") ||
      (key === "content" && ["pdf", "image"].includes(this.file_type)) ||
      (value.length > 1024 && /^[A-Za-z0-9+/=_-]+$/.test(value))) {
    return `<${key} ${value.length} chars>`;
  }
  return value.replace(/https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\/[\w=-]+/g, "<redirect>");
}
const events = Array.of();
for (const event of stream.split(/\n\n+/)) {
  const lines = event.split("\n");
  const data = lines.filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
  if (!data || data === "[DONE]") continue;
  const name = lines.find(line => line.startsWith("event:"));
  const json = JSON.stringify(parseEvent(data), redact);
  events.push((name ? name + "\n" : "") + "data: " + json + "\n\n");
}
if (!events.length && stream.trimStart().startsWith("{")) {
  const {error} = parseEvent(stream);
  if (error) {
    const path = capture.replace(/-scannable\.sse$/, "-error.json");
    writeFileSync(path, JSON.stringify({error}, redact, 2) + "\n");
    process.stderr.write(`Provider rejected the request. See ${path}\n`);
    process.exit(1);
  }
}
if (!events.length) {
  process.stderr.write("No SSE events received\n");
  process.exit(1);
}
writeFileSync(capture, events.join(""));
JS
}

# run_probe PROVIDER ENDPOINT AUTH_HEADER BODY [extra curl arguments...]
run_probe() {
  local provider="$1" endpoint="$2" auth="$3" body="$4"
  shift 4
  if [[ "${DRY_RUN:-0}" == 1 ]]; then
    jq . <<<"$body"
    return
  fi
  local out="$OUT_DIR/$provider-$MODEL-$EFFORT-scannable.sse"
  mkdir -p "$OUT_DIR"
  curl -q -sS --fail-with-body --no-buffer --max-time 120 "$endpoint" \
    -H @- -H 'Content-Type: application/json' -H 'Accept: text/event-stream' \
    "$@" --data-binary "$body" -w '%{stderr}HTTP %{http_code}\n' <<<"$auth" |
    write_scannable "$out"
  echo "wrote $out"
}
