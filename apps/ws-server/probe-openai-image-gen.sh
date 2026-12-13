#!/usr/bin/env bash
set -euo pipefail

# raw SSE dump of an image job on OpenAI's Responses endpoint: a facilitating
# model with image_generation as its only tool. curl, not the OpenAI SDK: the
# SDK normalises the stream, and the point here is what api.openai.com
# actually emits — the event names, when each one lands, which field carries
# the base64, and whether partial_images is honoured or dropped.
#
#   ./probe-openai-image-gen.sh [model] [image_model] [partial_images] [size] [quality] [complexity|none]
#   PROMPT="a red fox in snow" ./probe-openai-image-gen.sh gpt-6.2-sol gpt-image-2.6-sunburst 3
#   ./probe-openai-image-gen.sh gpt-6.2-sol gpt-image-2 3 1536x2304 high none   # gpt-image-2: no xhigh, no complexity
#   ANALYZE_ONLY=1 ./probe-openai-image-gen.sh   # re-summarise the last dump, no request

MODEL="${1:-gpt-6.2-sol}"
IMAGE_MODEL="${2:-gpt-image-2.6-sunburst}"
PARTIALS="${3:-3}"
SIZE="${4:-1536x2304}"
QUALITY="${5:-xhigh}"
# "none" leaves the field out of the tool entirely
COMPLEXITY="${6:-high}"

if [[ -z "${PROMPT:-}" ]]; then
    read -r -d '' PROMPT <<'PROMPT_EOF' || true
Psychedelic, gonzo-journalism–inspired scene of an ancient Roman common gathering plaza with a grand, ornate marble fountain at the center. Water arcs explode into neon, iridescent colors that trail into swirling vapor. Classical columns, arches, and statues around the square warp and ripple like a heat mirage; togas flutter with exaggerated, surreal motion. The sky is a kaleidoscope—acid orange, electric magenta, toxic green—melting sun, starburst halos, and drifting ink clouds. Dynamic ink-splatter textures, wild calligraphic strokes, and watercolor bleeds create a chaotic, fever-dream energy reminiscent of Fear and Loathing without direct references. Fisheye lens distortion and Dutch angle, high contrast, gritty film grain. Include a Shiba Inu (Doge) near the fountain’s edge wearing oversized aviator sunglasses, grinning—fur catching rainbow highlights—clearly visible but not the main focus. A chalice of wine is placed near the Doge's front paws. No text or logos, ultra-detailed, vibrant, 4k.
PROMPT_EOF
fi

OUT_DIR="src/test/openai/__out__"

# both models are in the stem so one pairing never overwrites another
STEM="${MODEL}-${IMAGE_MODEL}"

SSE_RAW="$OUT_DIR/response-${STEM}-stream-sse.txt"
HEADERS="$OUT_DIR/response-${STEM}-stream-headers.txt"
PAYLOAD_FILE="$OUT_DIR/request-${STEM}-stream.json"
CURL_STATUS="$OUT_DIR/response-${STEM}-stream-curl.txt"
# one row per event: index, seconds when its event: line landed, seconds when
# its data was fully received, event name
TIMELINE="$OUT_DIR/timeline-${STEM}.tsv"
EVENTS="$OUT_DIR/events-${STEM}.ndjson"
REDACTED="$OUT_DIR/events-${STEM}-redacted.ndjson"
SUMMARY="$OUT_DIR/summary-${STEM}.json"
# the one file to read: the stream exactly as it came off the wire, with only
# the base64 payloads swapped for a length marker
SCANNABLE="$OUT_DIR/response-${STEM}-stream-sse-scannable.txt"

# a string this long is a payload, not prose — reasoning summaries run to ~1 KB
LONG=8192

mkdir -p "$OUT_DIR"

sha12() {
    if command -v sha256sum > /dev/null 2>&1; then
        sha256sum "$1" | cut -c1-12
    else
        shasum -a 256 "$1" | cut -c1-12
    fi
}

if [[ -z "${ANALYZE_ONLY:-}" ]]; then
    # only the one key is read from .env; nothing else in it reaches the
    # environment of curl, jq or perl
    if [[ -z "${OPENAI_API_KEY:-}" && -f .env ]]; then
        OPENAI_API_KEY="$(
            grep -E '^OPENAI_API_KEY=' .env \
                | tail -n 1 \
                | cut -d= -f2- \
                | sed -e 's/^["'\'']//' -e 's/["'\'']$//' \
                || true
        )"
    fi
    if [[ -z "${OPENAI_API_KEY:-}" ]]; then
        echo "Error: OPENAI_API_KEY unset and not found in .env"
        exit 1
    fi

    jq -n \
        --arg model "$MODEL" \
        --arg prompt "$PROMPT" \
        --arg imageModel "$IMAGE_MODEL" \
        --arg size "$SIZE" \
        --arg quality "$QUALITY" \
        --arg complexity "$COMPLEXITY" \
        --argjson partials "$PARTIALS" \
        '{
            model: $model,
            input: [
                {
                    role: "user",
                    content: [ { type: "input_text", text: $prompt } ]
                }
            ],
            tools: [
                ( {
                      type: "image_generation",
                      background: "auto",
                      model: $imageModel,
                      moderation: "low",
                      partial_images: $partials,
                      quality: $quality,
                      size: $size
                  }
                  + (if $complexity == "none" then {} else { complexity: $complexity } end) )
            ],
            stream: true
        }' > "$PAYLOAD_FILE"

    echo "model:       $MODEL"
    echo "image model: $IMAGE_MODEL"
    echo "payload:     $PAYLOAD_FILE"
    echo "SSE:         $SSE_RAW"
    echo "headers:     $HEADERS"
    echo
    echo "starting stream (seconds are when each event was fully received; deltas are not printed)..."
    echo

    # the key goes in through a header file descriptor, not argv. tee keeps
    # the wire bytes; perl only stamps arrival times, it changes nothing
    set +e
    curl \
        --no-buffer \
        --silent \
        --show-error \
        --dump-header "$HEADERS" \
        --request POST \
        'https://api.openai.com/v1/responses' \
        --header @<(printf 'Authorization: Bearer %s\n' "$OPENAI_API_KEY") \
        --header 'Content-Type: application/json' \
        --header 'Accept: text/event-stream' \
        --data-binary @"$PAYLOAD_FILE" \
        --write-out '%{stderr}%{http_code} %{time_starttransfer} %{time_total}\n' \
        2> "$CURL_STATUS" \
        | tee "$SSE_RAW" \
        | TIMELINE="$TIMELINE" perl -MTime::HiRes=time -ne '
            BEGIN {
                $| = 1;
                $start = time;
                $n = 0;
                open($fh, ">", $ENV{TIMELINE}) or die "timeline: $!";
            }
            s/\r$//;
            if (/^event:\s*(\S+)/) {
                $ev = $1;
                $began = time - $start;
            } elsif (/^\s*$/ && defined $ev) {
                $got = time - $start;
                printf {$fh} "%d\t%.2f\t%.2f\t%s\n", $n, $began, $got, $ev;
                printf "  %7.2fs  %s\n", $got, $ev unless $ev =~ /\.delta$/;
                $n++;
                undef $ev;
            }
          '
    set -e

    read -r HTTP_STATUS TTFB TOTAL <<< "$(tail -n 1 "$CURL_STATUS")"

    if ! [[ "${HTTP_STATUS:-}" =~ ^[0-9]{3}$ ]]; then
        echo
        echo "curl did not complete:"
        cat "$CURL_STATUS"
        exit 1
    fi

    echo
    echo "HTTP $HTTP_STATUS  (first byte ${TTFB}s, total ${TOTAL}s)"
    echo "wrote raw SSE: $SSE_RAW"
    echo "wrote headers: $HEADERS"

    if [[ "$HTTP_STATUS" -lt 200 || "$HTTP_STATUS" -ge 300 ]]; then
        echo
        echo "image request failed:"
        jq . "$SSE_RAW" 2> /dev/null || cat "$SSE_RAW"
        exit 1
    fi
fi

if [[ ! -s "$SSE_RAW" ]]; then
    echo "Error: no SSE dump at $SSE_RAW"
    exit 1
fi

# a text substitution, not a jq re-parse: framing, key order, whitespace and
# every short value stay byte-for-byte. Only a quoted base64 run of $LONG+
# characters is replaced, so ids and tokens survive intact
tr -d '\r' < "$SSE_RAW" \
    | LONG="$LONG" perl -pe '
        s{"([A-Za-z0-9+/=_-]{$ENV{LONG},})"}
         {"\"<base64 len=" . length($1) . " head=" . substr($1, 0, 16) . ">\""}ge
      ' \
    > "$SCANNABLE"

# data: lines → one JSON event per line (CR stripped, [DONE] dropped)
tr -d '\r' < "$SSE_RAW" \
    | grep '^data:' \
    | sed 's/^data:[[:space:]]*//' \
    | grep -v '^\[DONE\]$' \
    > "$EVENTS" \
    || true

echo
echo "SSE event: names (the wire's own event: lines):"
tr -d '\r' < "$SSE_RAW" \
    | grep '^event:' \
    | sed 's/^event:[[:space:]]*//' \
    | sort \
    | uniq -c \
    || true

echo
echo "JSON .type counts:"
jq -r '.type // "<no type field>"' "$EVENTS" | sort | uniq -c

# every event with long strings replaced by a marker — safe to open in an editor
jq -c --argjson long "$LONG" '
    walk(
        if type == "string" and length > $long
        then "<string len=\(length) head=\(.[0:16])>"
        else .
        end
    )
' "$EVENTS" > "$REDACTED"

echo
echo "where the base64 lives (event type → paths holding a long string):"
jq -c -n --argjson long "$LONG" '
    [ inputs
      | { type: (.type // "<no type field>"),
          paths: [ paths(type == "string" and length > $long)
                   | map(tostring) | join(".") ] }
      | select(.paths | length > 0)
    ]
    | group_by(.type)
    | map({ type: .[0].type, events: length, paths: (map(.paths) | add | unique) })
    | .[]
' "$EVENTS"

# what the API says it will run: a field missing here was dropped on the way in
echo
echo "image_generation tool as the API echoes it (response.created):"
jq -c '
    select(.type == "response.created")
    | .response.tools[]?
    | select(.type == "image_generation")
' "$REDACTED"

ECHOED_PARTIALS="$(
    jq -r '
        select(.type == "response.created")
        | .response.tools[]?
        | select(.type == "image_generation")
        | (.partial_images // "absent")
    ' "$REDACTED" | head -n 1
)"
PARTIAL_COUNT="$(jq -r 'select((.type // "") | test("partial")) | .type' "$EVENTS" | wc -l | tr -d ' ')"

echo
echo "partial_images requested: $PARTIALS"
echo "partial_images echoed:    ${ECHOED_PARTIALS:-<no response.created event>}"
echo "partial events received:  $PARTIAL_COUNT"

echo
echo "revised prompt:"
jq -r '
    select(.type == "response.output_item.done" and .item.type == "image_generation_call")
    | .item.revised_prompt // "<none>"
' "$REDACTED"

echo
echo "output items on the terminal event (redacted):"
jq -c '
    select(.type == "response.completed" or .type == "response.incomplete" or .type == "response.failed")
    | { type,
        status: .response.status,
        error: .response.error,
        incomplete_details: .response.incomplete_details,
        output: [ .response.output[]? | with_entries(select(.key != "result" or (.value | type) != "string")) + { result_present: (.result != null) } ],
        usage: .response.usage }
' "$REDACTED"

# decode every base64 image found anywhere in the stream; the sha256 makes it
# obvious when output_item.done and response.completed carry the same bytes.
# The index pass carries no payload: each image is pulled straight from its
# own event line into base64, so no multi-megabyte string goes through read
echo
echo "images:"
IMAGE_INDEX=0
while IFS=$'\t' read -r EVENT_INDEX EVENT_TYPE IMAGE_PATH PATH_JSON EXT; do
    [[ -z "${EXT:-}" ]] && continue
    SAFE_PATH="$(printf '%s' "$IMAGE_PATH" | tr -c 'a-zA-Z0-9' '_')"
    FILE="$OUT_DIR/image-${STEM}-$(printf '%03d' "$EVENT_INDEX")-${SAFE_PATH}.${EXT}"
    sed -n "$((EVENT_INDEX + 1)){p;q;}" "$EVENTS" \
        | jq -r --argjson p "$PATH_JSON" 'getpath($p)' \
        | base64 -d > "$FILE"
    SHA="$(sha12 "$FILE")"
    BYTES="$(wc -c < "$FILE" | tr -d ' ')"
    RECEIVED=""
    if [[ -s "$TIMELINE" ]]; then
        RECEIVED="$(awk -F'\t' -v i="$EVENT_INDEX" '$1 == i { print $3 }' "$TIMELINE")"
    fi
    echo "  event $EVENT_INDEX  $EVENT_TYPE  .$IMAGE_PATH${RECEIVED:+  received at ${RECEIVED}s}"
    echo "    →  $FILE  ($BYTES bytes, sha256 $SHA, $(file -b "$FILE" | cut -d, -f1-2))"
    IMAGE_INDEX=$((IMAGE_INDEX + 1))
done < <(
    jq -r -n --argjson long "$LONG" '
        [ inputs ] | to_entries[]
        | .key as $i
        | .value as $ev
        | $ev
        | paths(type == "string" and length > $long) as $p
        | ($ev | getpath($p)) as $v
        | ( if   ($v | startswith("iVBOR")) then "png"
            elif ($v | startswith("/9j/"))  then "jpeg"
            elif ($v | startswith("UklGR")) then "webp"
            else empty end ) as $ext
        | [ $i, ($ev.type // "<no type field>"), ($p | map(tostring) | join(".")), ($p | tojson), $ext ]
        | @tsv
    ' "$EVENTS"
)
echo "  $IMAGE_INDEX image(s) decoded"

jq -n \
    --arg model "$MODEL" \
    --arg imageModel "$IMAGE_MODEL" \
    --arg partialsEchoed "${ECHOED_PARTIALS:-}" \
    --argjson partialsRequested "$PARTIALS" \
    --argjson partialsReceived "$PARTIAL_COUNT" \
    --argjson long "$LONG" \
    --slurpfile events "$REDACTED" \
    --slurpfile raw "$EVENTS" \
    '{
        model: $model,
        imageModel: $imageModel,
        totalEvents: ($events | length),
        partialsRequested: $partialsRequested,
        partialsEchoed: $partialsEchoed,
        partialsReceived: $partialsReceived,
        order: [ $events[] | (.type // "<no type field>") ],
        counts: ( [ $events[] | (.type // "<no type field>") ]
                  | group_by(.) | map({ (.[0]): length }) | add ),
        base64Paths: ( [ $raw[]
                         | { type: (.type // "<no type field>"),
                             paths: [ paths(type == "string" and length > $long)
                                      | map(tostring) | join(".") ] }
                         | select(.paths | length > 0) ]
                       | group_by(.type)
                       | map({ (.[0].type): (map(.paths) | add | unique) }) | add ),
        firstOfEachType: ( [ $events[] ] | group_by(.type // "<no type field>") | map(.[0]) )
    }' > "$SUMMARY"

echo
echo "wrote scannable: $SCANNABLE   <- read this one"
echo "wrote timeline:  $TIMELINE"
echo "wrote events:    $EVENTS"
echo "wrote redacted:  $REDACTED"
echo "wrote summary:   $SUMMARY"

echo
echo "SSE byte count:"
wc -c "$SSE_RAW"
