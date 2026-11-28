#!/bin/sh
# Print the pitch deck to docs/pitch-deck.pdf with headless Chrome.
set -eu
cd "$(dirname "$0")/.."
chrome=""
for bin in google-chrome google-chrome-stable chromium chromium-browser; do
  if command -v "$bin" >/dev/null 2>&1; then
    chrome="$bin"
    break
  fi
done
if [ -z "$chrome" ]; then
  echo "Chrome or Chromium is required to export the deck." >&2
  exit 1
fi
"$chrome" --headless --print-to-pdf=docs/pitch-deck.pdf "file://$(pwd)/docs/pitch-deck.html"
echo "Wrote docs/pitch-deck.pdf"
