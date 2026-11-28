#!/bin/sh
# Builds StudyRescue, serves it, and checks the home page.
set -eu
cd "$(dirname "$0")/.."

if ! node --test; then
  echo FAIL
  exit 1
fi

if ! docker compose up -d --build; then
  echo FAIL
  exit 1
fi

ok=0
i=0
while [ "$i" -lt 20 ]; do
  if curl -fsS http://localhost:3000 | grep -q StudyRescue; then
    ok=1
    break
  fi
  i=$((i + 1))
  sleep 1
done

docker compose down >/dev/null 2>&1 || true

if [ "$ok" -eq 1 ]; then
  echo PASS
  exit 0
fi

echo FAIL
exit 1
