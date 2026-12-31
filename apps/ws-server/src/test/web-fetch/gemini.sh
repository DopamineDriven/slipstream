#!/usr/bin/env bash
# Interactions. Ask for two URLs to check batching and per-URL status.
PROMPT="${PROMPT:-Use URL context to fetch https://www.iana.org/help/example-domains and https://example.com/ together in one call. Reply with just the two page titles.}"
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
MODEL="$(probe_choice "${1:-}" gemini-4-neon gemini-3.1-pro-preview)"
EFFORT=high
auth="$(probe_header 'x-goog-api-key: ' GOOGLE_API_KEY)"
body="$(probe_body '{
  model: $model, stream: true, store: false,
  response_format: [{type: "text", mime_type: "text/plain"}],
  generation_config: {
    tool_choice: "auto", thinking_summaries: "auto", thinking_level: $effort
  },
  tools: [{type: "url_context"}],
  input: [{type: "user_input", content: [{type: "text", text: $prompt}]}]
}')"
run_probe gemini https://generativelanguage.googleapis.com/v1beta/interactions "$auth" "$body"
