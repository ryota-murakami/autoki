#!/usr/bin/env bash
# One Next server, one libsql file, then Playwright. Browser coverage is
# merged after Playwright exits. The server does not record V8 coverage.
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
