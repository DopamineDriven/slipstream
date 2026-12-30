#!/usr/bin/env bash
# Compare the action in output_item.added, output_item.done and response.completed.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
# The server's isGrokReasoningEffortModel excludes 4.20-0309-reasoning.
MODEL="$(probe_choice "${1:-}" grok-4.7)"
EFFORT=xhigh
auth="$(probe_header 'Authorization: Bearer ' XAI_API_KEY X_AI_KEY)"
body="$(probe_body '{
  model: $model, stream: true, store: false, parallel_tool_calls: true,
  reasoning: {effort: $effort}, tool_choice: "auto",
  include: ["reasoning.encrypted_content"],
  tools: [{type: "web_search", filters: {enable_image_understanding: true}}],
  input: [{role: "user", content: [{type: "input_text", text: $prompt}]}]
}')"
run_probe xai https://api.x.ai/v1/responses "$auth" "$body"
