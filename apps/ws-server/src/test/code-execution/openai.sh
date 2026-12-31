#!/usr/bin/env bash
# Mirror the chat lane's interpreter and programmatic callers on Sol.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
MODEL="$(probe_choice "${1:-}" gpt-6.2-sol)"
EFFORT=xhigh
auth="$(probe_header 'Authorization: Bearer ' OPENAI_API_KEY)"
body="$(probe_body '{
  model: $model, stream: true, store: false, parallel_tool_calls: true,
  reasoning: {effort: $effort, summary: "auto"},
  text: {verbosity: "high"}, truncation: "auto",
  include: ["reasoning.encrypted_content", "code_interpreter_call.outputs"],
  tools: [
    {type: "code_interpreter", container: {type: "auto"}, allowed_callers: ["direct", "programmatic"]},
    {type: "programmatic_tool_calling"}
  ],
  input: [{role: "user", content: [{type: "input_text", text: $prompt}]}]
}')"
run_probe openai https://api.openai.com/v1/responses "$auth" "$body"
