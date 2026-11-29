#!/usr/bin/env bash
# One Next server, one libsql file, then Playwright. Coverage is merged after
# the server exits so Node can flush NODE_V8_COVERAGE.
set -euo pipefail
cd "$(dirname "$0")/.."

export E2E_COVERAGE="${E2E_COVERAGE:-1}"

set +e
pnpm exec playwright test "$@"
code=$?
set -e

if [[ "$E2E_COVERAGE" != "0" ]]; then
  node scripts/e2e-coverage-report.mjs
fi

exit "$code"
