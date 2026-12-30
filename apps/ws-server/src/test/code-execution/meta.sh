#!/usr/bin/env bash
# Meta exposes interpreter outputs through an explicit include.
source "$(dirname "${BASH_SOURCE[0]}")/_common.sh"
MODEL="$(probe_choice "${1:-}" muse-spark-1.3 muse-wonder-1.0)"
EFFORT=max
auth="$(probe_header 'Authorization: Bearer ' LLAMA_API_KEY)"
body="$(probe_body '{
  model: $model, stream: true, store: false, parallel_tool_calls: true,
  reasoning: {effort: $effort, summary: "detailed"},
  include: ["code_interpreter_call.outputs"],
  tools: [{type: "code_interpreter", container: {type: "auto"}}],
  input: [{role: "user", content: [{type: "input_text", text: $prompt}]}]
}')"
run_probe meta https://api.meta.ai/v1/responses "$auth" "$body"
