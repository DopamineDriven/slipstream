#!/usr/bin/env bash
# DRY_RUN=1 prints the request without reading a key or contacting a provider.
source "$(dirname "${BASH_SOURCE[0]}")/../hosted-tool-probe.sh"

OUT_DIR=src/test/code-execution/__out__
PROMPT="${PROMPT:-Use the hosted code execution tool exactly once. Use the native Python cell if available, otherwise Bash. Compute the sum of the squares of 17, 23 and 41. Print TOTAL= followed by the number to stdout and CHECK=ok to stderr. If the sandbox supports downloadable files, also save just the TOTAL line to probe.txt in its output directory in that same execution. No network, no other tools. Answer with only the total and a link to the file if available.}"
