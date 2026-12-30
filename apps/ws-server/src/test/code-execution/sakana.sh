#!/usr/bin/env bash
# Check Fugu's support for the hosted tool without an optional include.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
MODEL="$(probe_choice "${1:-}" fugu)"
EFFORT=high
auth="$(probe_header 'Authorization: Bearer ' SAKANA_API_KEY)"
body="$(probe_body '{
  model: $model, stream: true, store: false, parallel_tool_calls: true,
  reasoning: {effort: $effort},
  tools: [{type: "code_interpreter", container: {type: "auto"}}],
  input: [{role: "user", content: [{type: "input_text", text: $prompt}]}]
}')"
run_probe sakana https://api.sakana.ai/v1/responses "$auth" "$body"
