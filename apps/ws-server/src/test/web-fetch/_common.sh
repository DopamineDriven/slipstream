#!/usr/bin/env bash
source "$(dirname "${BASH_SOURCE[0]}")/../hosted-tool-probe.sh"

OUT_DIR=src/test/web-fetch/__out__
PROMPT="${PROMPT:-Use your web tool to open https://www.iana.org/help/example-domains directly. Find the phrase best effort on that page. Reply with just its Last revised date.}"
