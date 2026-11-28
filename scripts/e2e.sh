#!/bin/sh
# Build StudyRescue, wait until it is healthy, then check the pages the judges open.
set -eu
cd "$(dirname "$0")/.."

fail() {
  echo FAIL
  docker compose down >/dev/null 2>&1 || true
  exit 1
}

docker compose up -d --build || fail

i=0
ok=0
while [ "$i" -lt 30 ]; do
  status="$(docker compose ps --format '{{.Health}}' 2>/dev/null || true)"
  if printf '%s\n' "$status" | grep -qx healthy; then
    ok=1
    break
  fi
  i=$((i + 1))
  sleep 2
done
if [ "$ok" -ne 1 ]; then
  fail
fi

check() {
  url="$1"
  expect="$2"
  body="$(mktemp)"
  code="$(curl -sS -D - -o "$body" "$url" || true)"
  printf '%s' "$code" | head -n 1 | grep -q '200' || { rm -f "$body"; fail; }
  printf '%s' "$code" | grep -i "$expect" >/dev/null || { rm -f "$body"; fail; }
  rm -f "$body"
}

port="${PORT:-3000}"
base="http://localhost:${port}"
headers="$(curl -sSI "$base/" || true)"
printf '%s' "$headers" | head -n 1 | grep -q '200' || fail
printf '%s' "$headers" | grep -qi 'content-security-policy' || fail

page="$(curl -fsS "$base/" || true)"
printf '%s' "$page" | grep -q 'StudyRescue' || fail
printf '%s' "$page" | grep -q 'Welcome to nginx' && fail

check "$base/css/base.css" 'content-type: text/css'
check "$base/js/main.js" 'content-type: application/javascript'
check "$base/shared/index.js" 'content-type: application/javascript'
check "$base/sw.js" 'content-type: application/javascript'
check "$base/manifest.webmanifest" 'content-type: application/manifest'
check "$base/icons/icon.svg" 'content-type: image/svg'
check "$base/icons/icon-192.png" 'content-type: image/png'
check "$base/icons/icon-512.png" 'content-type: image/png'
check "$base/icons/icon-maskable-512.png" 'content-type: image/png'
check "$base/icons/apple-touch-icon.png" 'content-type: image/png'

sw="$(curl -sSI "$base/sw.js" || true)"
printf '%s' "$sw" | grep -qi 'cache-control: no-cache' || fail
printf '%s' "$sw" | grep -qi 'service-worker-allowed: /' || fail

docker compose down >/dev/null 2>&1 || true
echo PASS
