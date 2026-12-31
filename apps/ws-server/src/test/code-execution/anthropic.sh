#!/usr/bin/env bash
# anthropic.sh [model] [tool version]. Keep the model and prompt fixed across versions.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
MODEL="$(probe_choice "${1:-}" claude-opus-5-6 claude-fable-5-2)"
VERSION="$(probe_choice "${2:-}" code_execution_20260521 code_execution_20260120 code_execution_20250825)"
EFFORT=max
auth="$(probe_header 'x-api-key: ' ANTHROPIC_API_KEY)"
body="$(probe_body --arg version "$VERSION" '{
  model: $model, stream: true, max_tokens: 128000,
  thinking: {type: "adaptive", display: "summarized"},
  output_config: {effort: $effort},
  tool_choice: {type: "auto"}, service_tier: "auto",
  tools: [{type: $version, name: "code_execution"}],
  messages: [{role: "user", content: [{type: "text", text: $prompt}]}]
}')"
run_probe "anthropic-$VERSION" https://api.anthropic.com/v1/messages "$auth" "$body" \
  -H 'anthropic-version: 2023-06-01' -H 'anthropic-beta: files-api-2025-04-14'
