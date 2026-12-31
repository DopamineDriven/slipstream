#!/usr/bin/env bash
# Add the interpreter outputs include to the Grok chat request.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
MODEL="$(probe_choice "${1:-}" grok-4.7)"
EFFORT=xhigh
auth="$(probe_header 'Authorization: Bearer ' XAI_API_KEY X_AI_KEY)"
body="$(probe_body '{
  model: $model, stream: true, store: false, parallel_tool_calls: true,
  reasoning: {effort: $effort}, tool_choice: "auto",
  include: ["reasoning.encrypted_content", "code_interpreter_call.outputs"],
  tools: [{type: "code_interpreter"}],
  input: [{role: "user", content: [{type: "input_text", text: $prompt}]}]
}')"
run_probe xai https://api.x.ai/v1/responses "$auth" "$body"
