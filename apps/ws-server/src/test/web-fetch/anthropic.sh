#!/usr/bin/env bash
# Messages, with the same server tool and document citations as the chat lane.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
MODEL="$(probe_choice "${1:-}" claude-opus-5-6 claude-fable-5-2)"
EFFORT=max
auth="$(probe_header 'x-api-key: ' ANTHROPIC_API_KEY)"
body="$(probe_body '{
  model: $model, stream: true, max_tokens: 128000,
  thinking: {type: "adaptive", display: "summarized"},
  output_config: {effort: $effort},
  tool_choice: {type: "auto"}, service_tier: "auto",
  tools: [{
    type: "web_fetch_20250910", name: "web_fetch",
    citations: {enabled: true}, max_uses: 1
  }],
  messages: [{role: "user", content: [{type: "text", text: $prompt}]}]
}')"
run_probe anthropic https://api.anthropic.com/v1/messages "$auth" "$body" \
  -H 'anthropic-version: 2023-06-01' -H 'anthropic-beta: web-fetch-2025-09-10'
