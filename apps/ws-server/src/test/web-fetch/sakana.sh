#!/usr/bin/env bash
# Fugu Responses. Check whether a direct URL yields a page action or a search.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
MODEL="$(probe_choice "${1:-}" fugu)"
EFFORT=high
auth="$(probe_header 'Authorization: Bearer ' SAKANA_API_KEY)"
body="$(probe_body '{
  model: $model, stream: true, store: false, parallel_tool_calls: true,
  reasoning: {effort: $effort},
  tools: [{type: "web_search"}],
  input: [{role: "user", content: [{type: "input_text", text: $prompt}]}]
}')"
run_probe sakana https://api.sakana.ai/v1/responses "$auth" "$body"
