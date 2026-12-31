#!/usr/bin/env bash
# Interactions only. The chat lane currently omits this tool.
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
  tools: [{type: "code_execution"}],
  input: [{type: "user_input", content: [{type: "text", text: $prompt}]}]
}')"
run_probe gemini https://generativelanguage.googleapis.com/v1beta/interactions "$auth" "$body"
