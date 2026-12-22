#!/usr/bin/env bash
# Analyse a suspicious PDF inside a locked-down container.
# Usage: scripts/sandbox-pdf/run.sh <file.pdf> [output-dir]
# The container has no network, a read-only root filesystem, no capabilities,
# and sees the PDF read-only, so the file cannot call home or change anything.
set -euo pipefail
pdf="${1:?usage: run.sh <file.pdf> [output-dir]}"
here="$(cd "$(dirname "$0")" && pwd)"
out="$(mkdir -p "${2:-./pdf-sandbox-out}" && cd "${2:-./pdf-sandbox-out}" && pwd)"
pdf="$(cd "$(dirname "$pdf")" && pwd)/$(basename "$pdf")"
docker build -q -t scamharbor-pdf-sandbox "$here" >/dev/null
docker run --rm --network none --read-only --tmpfs /tmp --cap-drop ALL \
  --security-opt no-new-privileges --memory 512m --pids-limit 128 \
  --user 10001:10001 \
  -v "$pdf:/in/sample.pdf:ro" -v "$out:/out" \
  scamharbor-pdf-sandbox
echo; echo "Report and page images are in: $out"
