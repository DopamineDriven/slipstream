#!/usr/bin/env bash
set -euo pipefail

# Raw Gemini Interactions SSE probe. Run from the repository root.
# Requires: bash, curl, jq, python3 (standard library only).
#
# ./probe-omni-video.sh [model] [resolution] [aspect_ratio] [task]
# PROMPT="Doge surfing through a neon city" ./probe-omni-video.sh
# ./probe-omni-video.sh gemini-omni-1.1-flash 720p 9:16
# ANALYZE_ONLY=1 ./probe-omni-video.sh  # same arguments select the same dump
# SSE_RAW=/path/to/existing.sse ANALYZE_ONLY=1 ./probe-omni-video.sh
#
# OUT_DIR overrides the output directory; LONG overrides the long-string cutoff.
# TASK is omitted by default. This probe sends a text input; other task modes
# also need appropriate media inputs added to the request.
# Each inline video value is extracted separately, without assuming that
# multiple deltas are complete videos or that concatenating them is valid.

if [[ "${1:-}" == "--help" || "${1:-}" == "-h" ]]; then
    sed -n '4,18p' "$0"
    exit 0
fi
if (( $# > 4 )); then
    echo "Usage: $0 [model] [resolution] [aspect_ratio] [task]" >&2
    exit 2
fi

MODEL="${1:-gemini-omni-1.1-flash}"
RESOLUTION="${2:-1080p}"
ASPECT_RATIO="${3:-16:9}"
TASK="${4:-}"
ANALYZE_ONLY="${ANALYZE_ONLY:-0}"
OUT_DIR="${OUT_DIR:-src/test/google/interactions/omni/inspect}"
LONG="${LONG:-8192}"
PROMPT="${PROMPT:-Please extend this clip by showing doge transition from orator to champion of the common people, inciting civil unrest in antiquity rome while quoting Catullus poem 57 in the process.}"

case "$RESOLUTION" in
    360p|720p|1080p|4k) ;;
    *) echo "Invalid resolution: $RESOLUTION" >&2; exit 2 ;;
esac
case "$ASPECT_RATIO" in
    16:9|9:16) ;;
    *) echo "Invalid aspect ratio: $ASPECT_RATIO" >&2; exit 2 ;;
esac
case "$TASK" in
    ""|text_to_video|image_to_video|reference_to_video|edit|extend) ;;
    *) echo "Invalid task: $TASK" >&2; exit 2 ;;
esac
if [[ ! "$LONG" =~ ^[1-9][0-9]*$ ]]; then
    echo "LONG must be a positive integer" >&2
    exit 2
fi
command -v python3 >/dev/null || { echo "Missing dependency: python3" >&2; exit 1; }

# Include output settings so a 720p run does not overwrite the 1080p baseline.
SAFE_MODEL="${MODEL//[^a-zA-Z0-9._-]/_}"
STEM="${SAFE_MODEL}-${RESOLUTION}-${ASPECT_RATIO//:/x}"
[[ -z "$TASK" ]] || STEM="${STEM}-${TASK}"
SSE_RAW="${SSE_RAW:-$OUT_DIR/response-${STEM}-stream-sse.txt}"
HEADERS="$OUT_DIR/response-${STEM}-stream-headers.txt"
PAYLOAD_FILE="$OUT_DIR/request-${STEM}-stream.json"
mkdir -p "$OUT_DIR"
CURL_STATUS=0

if [[ "$ANALYZE_ONLY" != "1" ]]; then
    for cmd in curl jq; do
        command -v "$cmd" >/dev/null || { echo "Missing dependency: $cmd" >&2; exit 1; }
    done

    if [[ -z "${GOOGLE_API_KEY:-}" && -f .env ]]; then
        GOOGLE_API_KEY="$(python3 - <<'PY'
import re
import shlex
from pathlib import Path

for line in Path('.env').read_text(encoding='utf-8-sig').splitlines():
    match = re.match(r'^\s*(?:export\s+)?GOOGLE_API_KEY\s*=\s*(.*)$', line)
    if match:
        tokens = shlex.split(match[1], comments=True)
        if len(tokens) > 1:
            raise SystemExit('Invalid GOOGLE_API_KEY assignment in .env')
        print(tokens[0] if tokens else '')
        break
PY
        )"
    fi
    if [[ -z "${GOOGLE_API_KEY:-}" ]]; then
        echo "Error: GOOGLE_API_KEY is unset and was not found in .env" >&2
        exit 1
    fi

    jq -n \
        --arg model "$MODEL" \
        --arg prompt "$PROMPT" \
        --arg resolution "$RESOLUTION" \
        --arg aspect "$ASPECT_RATIO" \
        --arg task "$TASK" \
        '{
            model: $model,
            input: $prompt,
            store: true,
            stream: true,
            previous_interaction_id: "v1_ChdkS19WYXJYLU9KYmR5dE1QckpIaHlBTRIXVWRIZGF2VFZMWlRJLXNBUDU0eTN3QTg",
            response_format: [{
                type: "video",
                resolution: $resolution,
                aspect_ratio: $aspect
            }, { type: "text", mime_type: "text/plain" }],
            generation_config: {
              thinking_level: "high",
              max_output_tokens: 1040576,
              thinking_summaries: "auto"
            }
        } + (if $task == "" then {} else
            {generation_config: {video_config: {task: $task}}}
        end)' > "$PAYLOAD_FILE"

    printf 'model:   %s\npayload: %s\nSSE:     %s\nheaders: %s\n\nstarting stream...\n' \
        "$MODEL" "$PAYLOAD_FILE" "$SSE_RAW" "$HEADERS"

    # Clear stale dumps even if curl fails before receiving a response.
    mkdir -p "$(dirname "$SSE_RAW")"
    : > "$SSE_RAW"
    : > "$HEADERS"
    CURL_OUT="$(
        curl \
            --no-buffer \
            --silent \
            --show-error \
            --connect-timeout 30 \
            --dump-header "$HEADERS" \
            --request POST \
            'https://generativelanguage.googleapis.com/v1beta/interactions' \
            --header "x-goog-api-key: ${GOOGLE_API_KEY}" \
            --header 'Content-Type: application/json' \
            --header 'Accept: text/event-stream' \
            --data-binary "@$PAYLOAD_FILE" \
            --output "$SSE_RAW" \
            --write-out '%{http_code} %{time_starttransfer} %{time_total}'
    )" || CURL_STATUS=$?
    read -r HTTP_STATUS TTFB TOTAL <<< "$CURL_OUT" || true
    HTTP_STATUS="${HTTP_STATUS:-000}"
    printf '\nHTTP %s (first byte %ss, total %ss)\n' \
        "$HTTP_STATUS" "${TTFB:-?}" "${TOTAL:-?}"

    if (( CURL_STATUS != 0 )); then
        echo "curl exited $CURL_STATUS; preserving and inspecting any partial SSE." >&2
    fi
    if [[ "$HTTP_STATUS" != 2[0-9][0-9] ]]; then
        echo "Request failed; response body (first 8192 bytes):" >&2
        head -c 8192 "$SSE_RAW" >&2
        printf '\nRaw body: %s\nHeaders: %s\n' "$SSE_RAW" "$HEADERS" >&2
        if (( CURL_STATUS != 0 )); then
            exit "$CURL_STATUS"
        fi
        exit 1
    fi
fi

if [[ ! -s "$SSE_RAW" ]]; then
    echo "Error: no SSE dump at $SSE_RAW" >&2
    exit 1
fi

# Python handles SSE frames and multi-megabyte payloads directly from disk.
# No video base64 passes through shell variables, argv, or an environment var.
ANALYZE_STATUS=0
python3 - "$OUT_DIR" "$STEM" "$SSE_RAW" "$MODEL" "$RESOLUTION" "$ASPECT_RATIO" "$TASK" "$LONG" <<'PY' || ANALYZE_STATUS=$?
import base64
import binascii
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from contextlib import ExitStack
from pathlib import Path

out_dir, stem, raw_path, model, resolution, aspect, task, cutoff = sys.argv[1:]
out_dir, raw_path, cutoff = Path(out_dir), Path(raw_path), int(cutoff)
events_path = out_dir / f'events-{stem}.ndjson'
redacted_path = out_dir / f'events-{stem}-redacted.ndjson'
summary_path = out_dir / f'summary-{stem}.json'
scannable_path = out_dir / f'response-{stem}-stream-sse-scannable.txt'

# Replace only JSON string tokens, leaving framing, CRLF, whitespace and key
# order intact. Field-aware redaction also catches short signatures and data.
string_token = re.compile(rb'"[^"\\]*(?:\\.[^"\\]*)*"')
colon = re.compile(rb'\s*:\s*')
base64_token = re.compile(rb'[A-Za-z0-9+/=_-]+')

def scannable_bytes(raw):
    previous, previous_end = b'', 0

    def replace(match):
        nonlocal previous, previous_end
        token = match.group()
        # A key and value can be separated across SSE data: lines.
        gap = re.sub(rb'(?m)^data: ?', b'', raw[previous_end:match.start()])
        key = previous if colon.fullmatch(gap) else b''
        previous, previous_end = token, match.end()
        label = {b'"signature"': 'signature', b'"data"': 'base64'}.get(key)
        if label is None and len(token) - 2 >= cutoff:
            label = 'base64' if base64_token.fullmatch(token[1:-1]) else 'string'
        if label:
            length = len(json.loads(token))
            return json.dumps(f'<{label} {length} chars>').encode('ascii')
        return token

    return string_token.sub(replace, raw)

scannable_path.write_bytes(scannable_bytes(raw_path.read_bytes()))

def frames(source):
    name, data = '', []
    for line in source:
        line = line.rstrip('\n')  # universal newline mode already handled CRLF
        if not line:
            if data:
                yield name or 'message', '\n'.join(data)
            name, data = '', []
            continue
        field, _, value = line.partition(':')
        if value.startswith(' '):
            value = value[1:]
        if field == 'event':
            name = value
        elif field == 'data':
            data.append(value)
    if data:  # salvage a final frame without a terminating blank line
        yield name or 'message', '\n'.join(data)

def strings(value, path=()):
    if isinstance(value, dict):
        for key, child in value.items():
            yield from strings(child, path + (key,))
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from strings(child, path + (index,))
    elif isinstance(value, str):
        yield path, value

def redact(value, key=None):
    if isinstance(value, dict):
        return {k: redact(v, k) for k, v in value.items()}
    if isinstance(value, list):
        return [redact(v) for v in value]
    if isinstance(value, str) and (key in ('data', 'signature') or len(value) >= cutoff):
        label = {'data': 'base64', 'signature': 'signature'}.get(key, 'string')
        return f'<{label} {len(value)} chars>'
    return value

def videos(value, path=()):
    if isinstance(value, dict):
        mime = value.get('mime_type') or ''
        if value.get('type') == 'video' or mime.startswith('video/'):
            if isinstance(value.get('data'), str):
                yield path + ('data',), value['data'], mime
        for key, child in value.items():
            yield from videos(child, path + (key,))
    elif isinstance(value, list):
        for index, child in enumerate(value):
            yield from videos(child, path + (index,))

order, wire_order, delta_order, terminals, extracted, errors = [], [], [], [], [], []
first, payload_paths, long_paths = {}, defaultdict(set), defaultdict(set)
done_seen, completed_seen = False, False
terminal_status = None

print('\nJSON .event_type in arrival order (zero-based):')
with ExitStack() as stack:
    source = stack.enter_context(raw_path.open(encoding='utf-8-sig'))
    events_file = stack.enter_context(events_path.open('w', encoding='utf-8'))
    redacted_file = stack.enter_context(redacted_path.open('w', encoding='utf-8'))
    for frame_index, (wire_name, data) in enumerate(frames(source)):
        wire_order.append(wire_name)
        if data.strip() == '[DONE]':
            done_seen = True
            continue
        try:
            event = json.loads(data)
            if not isinstance(event, dict):
                raise ValueError('SSE JSON payload is not an object')
        except ValueError as error:
            errors.append(f'Frame {frame_index}: {error}')
            continue

        index = len(order)
        kind = event.get('event_type') or wire_name
        order.append(kind)
        clean = redact(event)
        events_file.write(json.dumps(event, separators=(',', ':')) + '\n')
        redacted_file.write(json.dumps(clean, separators=(',', ':')) + '\n')
        first.setdefault(kind, clean)
        delta = event.get('delta') or {}
        delta_type = delta.get('type')
        if delta_type:
            delta_order.append(delta_type)
        suffix = f'  step={event["index"]}' if 'index' in event else ''
        if delta_type:
            suffix += f'  delta={delta_type}'
        print(f'{index:4d}  {kind}{suffix}')

        for path, value in strings(event):
            dotted = '.'.join(map(str, path))
            if path[-1] in ('data', 'signature'):
                payload_paths[kind].add(dotted)
            if len(value) >= cutoff:
                long_paths[kind].add(dotted)

        for path, encoded, mime in videos(event):
            dotted = '.'.join(map(str, path))
            try:
                decoded = base64.b64decode(''.join(encoded.split()), validate=True)
            except (ValueError, binascii.Error) as error:
                errors.append(f'Event {index} .{dotted}: invalid video base64 ({error})')
                continue
            extension = {'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov'}.get(mime, 'bin')
            safe_path = re.sub(r'[^a-zA-Z0-9_-]', '_', dotted)
            file = out_dir / f'video-{stem}-{index:03d}-{safe_path}.{extension}'
            file.write_bytes(decoded)
            extracted.append({
                'eventIndex': index, 'eventType': kind, 'stepIndex': event.get('index'),
                'path': dotted, 'mimeType': mime, 'file': str(file),
                'base64Chars': len(encoded), 'bytes': len(decoded),
                'sha256': hashlib.sha256(decoded).hexdigest(),
            })

        interaction = event.get('interaction') or {}
        status = interaction.get('status') or event.get('status')
        if kind == 'interaction.completed':
            completed_seen, terminal_status = True, status
            terminals.append(clean)
        if kind == 'error' or kind in ('interaction.failed', 'interaction.cancelled', 'interaction.incomplete'):
            terminals.append(clean)
            errors.append(f'Event {index}: {kind}')
        if status in ('failed', 'cancelled', 'canceled', 'incomplete', 'requires_action'):
            errors.append(f'Event {index}: interaction status is {status}')

if not completed_seen:
    errors.append('No interaction.completed event; the stream may be truncated or failed.')
elif terminal_status != 'completed':
    errors.append(f'Final interaction status is {terminal_status!r}, expected completed.')

summary = {
    'model': model, 'resolution': resolution, 'aspectRatio': aspect, 'task': task or None,
    'rawSse': str(raw_path), 'rawBytes': raw_path.stat().st_size,
    'totalEvents': len(order), 'doneSeen': done_seen, 'completedSeen': completed_seen,
    'terminalStatus': terminal_status, 'order': order, 'counts': dict(Counter(order)),
    'wireOrder': wire_order, 'wireCounts': dict(Counter(wire_order)),
    'deltaOrder': delta_order, 'deltaCounts': dict(Counter(delta_order)),
    'payloadPaths': {k: sorted(v) for k, v in payload_paths.items()},
    'longStringPaths': {k: sorted(v) for k, v in long_paths.items()},
    'firstOfEachType': list(first.values()), 'terminalEvents': terminals,
    'videos': extracted, 'errors': errors,
}
summary_path.write_text(json.dumps(summary, indent=2) + '\n', encoding='utf-8')

print('\nSSE event: counts (including [DONE]):')
for name, count in Counter(wire_order).items():
    print(f'{count:4d}  {name}')
print('\nJSON .delta.type counts:')
for name, count in Counter(delta_order).items():
    print(f'{count:4d}  {name}')
print('\nPayload paths:')
print(json.dumps(summary['payloadPaths'], indent=2))
print('\nTerminal events, including usage (redacted):')
print(json.dumps(terminals, indent=2))
print(f'\nVideo payloads: {len(extracted)} (each saved separately)')
for video in extracted:
    print(f'  event {video["eventIndex"]}  .{video["path"]} -> {video["file"]}'
          f'  ({video["bytes"]} bytes, sha256 {video["sha256"][:12]})')
print(f'\nwrote scannable: {scannable_path}  <- read this one'
      f'\nwrote events:   {events_path}'
      f'\nwrote redacted: {redacted_path}'
      f'\nwrote summary:  {summary_path}'
      f'\nraw SSE bytes:  {summary["rawBytes"]}'
      f'\n[DONE] seen:    {done_seen}')
for error in errors:
    print(f'Error: {error}', file=sys.stderr)
sys.exit(1 if errors else 0)
PY

if (( CURL_STATUS != 0 )); then
    exit "$CURL_STATUS"
fi
exit "$ANALYZE_STATUS"
