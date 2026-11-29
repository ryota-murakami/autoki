#!/usr/bin/env bash
# Build once, then one Next server and one libsql file per shard.
# Playwright --shard splits the specs. Workers stay at 1 unless --workers
# is passed: one file has one writer.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"

SHARDS=4
WORKERS=1
SKIP_BUILD=0
EXTRA=()

while [[ $# -gt 0 ]]; do
  case "$1" in
    --shards)
      SHARDS="$2"
      shift 2
      ;;
    --workers)
      WORKERS="$2"
      shift 2
      ;;
    --skip-build)
      SKIP_BUILD=1
      shift
      ;;
    *)
      EXTRA+=("$1")
      shift
      ;;
  esac
done

if ! [[ "$SHARDS" =~ ^[1-9][0-9]*$ ]]; then
  echo "E2E refused: --shards must be a positive integer, got ${SHARDS}" >&2
  exit 1
fi

mkdir -p coverage-raw data
rm -rf blob-report coverage-raw coverage-e2e
mkdir -p coverage-raw/browser coverage-raw/v8-server

for i in $(seq 1 "$SHARDS"); do
  port=$((43122 + i))
  if ! node -e "const n=require('net'); const s=n.createServer(); s.once('error',()=>process.exit(1)); s.listen(${port},'127.0.0.1',()=>s.close(()=>process.exit(0)));"; then
    echo "E2E refused: port ${port} is already in use. Stop npm run dev and retry." >&2
    exit 1
  fi
done

if [[ "$SKIP_BUILD" != "1" ]]; then
  echo "E2E build with source maps"
  E2E_COVERAGE=1 pnpm exec next build
fi

pids=()
cleanup() {
  local pid
  for pid in "${pids[@]:-}"; do
    if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
      # The group owns next start, which flushes V8 coverage on SIGTERM.
      kill -TERM "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
    fi
  done
  sleep 2
}
trap cleanup EXIT

for i in $(seq 1 "$SHARDS"); do
  port=$((43122 + i))
  echo "E2E reset shard ${i} on port ${port}"
  E2E_DB_FILE="e2e-shard-${i}.db" pnpm exec tsx scripts/e2e-db-reset.ts
  setsid env \
    E2E_SKIP_BUILD=1 \
    E2E_COVERAGE=1 \
    E2E_SHARD_INDEX="$i" \
    E2E_PORT="$port" \
    E2E_DB_FILE="e2e-shard-${i}.db" \
    TURSO_DATABASE_URL="file:${ROOT}/data/e2e-shard-${i}.db" \
    TURSO_AUTH_TOKEN= \
    ANALYTICS_API_KEY=e2e-analytics-key \
    node scripts/e2e-server.mjs \
    >"coverage-raw/server-${i}.log" 2>&1 &
  pids+=("$!")
done

echo "E2E waiting for ${SHARDS} servers"
for i in $(seq 1 "$SHARDS"); do
  port=$((43122 + i))
  ready=0
  for _ in $(seq 1 180); do
    if curl -sf "http://127.0.0.1:${port}/api/events/e2eFixEvt01" >/dev/null; then
      ready=1
      break
    fi
    sleep 1
  done
  if [[ "$ready" != "1" ]]; then
    echo "E2E shard ${i} did not become ready. Log:" >&2
    tail -n 40 "coverage-raw/server-${i}.log" >&2 || true
    exit 1
  fi
done

fail=0
run_pids=()
for i in $(seq 1 "$SHARDS"); do
  port=$((43122 + i))
  (
    E2E_PARALLEL_MODE=1 \
      E2E_PORT="$port" \
      E2E_WORKERS="$WORKERS" \
      SHARD_INDEX="$i" \
      E2E_COVERAGE=1 \
      E2E_BROWSER_COVERAGE_DIR="${ROOT}/coverage-raw/browser" \
      pnpm exec playwright test --shard="${i}/${SHARDS}" ${EXTRA[@]+"${EXTRA[@]}"}
  ) &
  run_pids+=("$!")
done

for pid in "${run_pids[@]}"; do
  if ! wait "$pid"; then
    fail=1
  fi
done

cleanup
trap - EXIT
pids=()

if compgen -G "blob-report/shard-*/*.zip" >/dev/null; then
  mkdir -p blob-report/merged-input
  find blob-report/shard-* -name '*.zip' -exec cp {} blob-report/merged-input/ \;
  # CI stops the HTML reporter from serving the report and holding the script.
  CI=1 pnpm exec playwright merge-reports --reporter=html blob-report/merged-input || true
fi

node scripts/e2e-coverage-report.mjs
exit "$fail"
