#!/usr/bin/env bash
# Request returned text, which the chat lane currently leaves out.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
MODEL="$(probe_choice "${1:-}" gpt-6.2-sol)"
EFFORT=xhigh
auth="$(probe_header 'Authorization: Bearer ' OPENAI_API_KEY)"
body="$(probe_body '{
  model: $model, stream: true, store: false, parallel_tool_calls: true,
  reasoning: {effort: $effort, summary: "auto"},
  text: {verbosity: "high"}, truncation: "auto",
  include: ["reasoning.encrypted_content", "web_search_call.action.sources", "web_search_call.results"],
  tools: [{
    type: "web_search", image_settings: {caption: true}, search_content_types: ["image", "text"]
  }],
  input: [{role: "user", content: [{type: "input_text", text: $prompt}]}]
}')"
run_probe openai https://api.openai.com/v1/responses "$auth" "$body"
