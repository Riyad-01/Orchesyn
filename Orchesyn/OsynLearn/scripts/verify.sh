#!/bin/bash
# One-command verification gate. Run from stimuler/. Server must NOT be running
# for build; journeys need the server UP (pass --with-journeys after starting it).
set -e
cd "$(dirname "$0")/.."
echo "— typecheck"; ./node_modules/.bin/tsc --noEmit
echo "— unit tests"; ./node_modules/.bin/vitest run 2>&1 | grep -E "Tests|Test Files"
if [ -d .next ] && [ -f .next/app-build-manifest.json ]; then
  echo "— bundle budget (U1, SYSTEM-DESIGN.md)"
  node scripts/bundle-budget.mjs
else
  echo "— bundle budget SKIPPED (no production build)"
fi
if [ "$1" = "--with-journeys" ]; then
  echo "— e2e journeys (needs server on :3000)"
  node e2e/journeys.mjs 2>&1 | grep -E "FAIL|TOTAL"
fi
echo "VERIFY_DONE"
