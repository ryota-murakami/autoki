#!/usr/bin/env bash
# One Next server and one libsql file per Playwright worker.
# gitbox uses one Postgres per shard (default 12) and keeps workers at 1
# because those workers would share a database. Here each worker gets its
# own file, so workers can run side by side. sqld is not used: a libsql file
# is already a database, and a daemon per slot would spend RAM the browsers need.
#
# Usage: bash scripts/e2e-parallel.sh [--shards N] [--workers N] [--skip-build] [playwright args...]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
# shellcheck source=scripts/e2e-slots.sh
source "$ROOT/scripts/e2e-slots.sh"

# Highest count that stayed green on this 4-CPU VM: 16 files.
# 24 files started crashing Chromium. 32 files were OOM-killed.
# 4×4 was faster than 8×2 at the same file count.
SHARDS=4
WORKERS=4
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

if [[ ! "$SHARDS" =~ ^[0-9]+$ ]] || [[ "$SHARDS" -lt 1 ]]; then
  echo "shards must be a positive integer" >&2
  exit 1
fi
if [[ ! "$WORKERS" =~ ^[0-9]+$ ]] || [[ "$WORKERS" -lt 1 ]]; then
  echo "workers must be a positive integer" >&2
  exit 1
fi

PIDS=()
cleanup() {
  local pid
  for pid in "${PIDS[@]:-}"; do
    [[ -n "$pid" ]] || continue
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
  done
  # Reap the leaders so the next run does not see their ports.
  for pid in "${PIDS[@]:-}"; do
    [[ -n "$pid" ]] || continue
    wait "$pid" 2>/dev/null || true
  done
}
trap cleanup EXIT

# A previous run can still be closing its sockets. Wait, then refuse.
for ((slot = 0; slot < SHARDS * WORKERS; slot++)); do
  port=$((E2E_PORT_ORIGIN + slot))
  free=0
  for _ in $(seq 1 30); do
    if node -e "
      const n = require('net');
      const s = n.createServer();
      s.once('error', () => process.exit(1));
      s.listen(${port}, '127.0.0.1', () => s.close(() => process.exit(0)));
    "; then
      free=1
      break
    fi
    sleep 0.5
  done
  if [[ "$free" != "1" ]]; then
    echo "E2E refused: port ${port} is already in use" >&2
    exit 1
  fi
done

if [[ "$SKIP_BUILD" != "1" ]]; then
  echo "Building once for ${SHARDS} shards × ${WORKERS} workers ($((SHARDS * WORKERS)) databases)"
  E2E_COVERAGE="${E2E_COVERAGE:-1}" node scripts/e2e-next-build.mjs
fi

mkdir -p "$ROOT/blob-report" "$ROOT/coverage-raw/browser" "$ROOT/coverage-raw/v8-server" /tmp/e2e-shards
rm -rf "$ROOT/blob-report/shard-"* "$ROOT/coverage-raw/v8-server/shard-"* "$ROOT/coverage-raw/browser/"*.json

# Each slot is its own file. Resets do not share a writer, so they run together.
RESET_PIDS=()
for ((i = 1; i <= SHARDS; i++)); do
  for ((w = 0; w < WORKERS; w++)); do
    E2E_DB_FILE="$(e2e_slot_db "$i" "$w")" npx tsx scripts/e2e-db-reset.ts &
    RESET_PIDS+=("$!")
  done
done
for pid in "${RESET_PIDS[@]}"; do
  wait "$pid"
done

PIDFILE="$(mktemp)"
for ((i = 1; i <= SHARDS; i++)); do
  for ((w = 0; w < WORKERS; w++)); do
    e2e_start_slot "$i" "$w" "$WORKERS" "/tmp/e2e-shard-${i}-w${w}.log" "$PIDFILE"
  done
done
mapfile -t PIDS <"$PIDFILE"
rm -f "$PIDFILE"

WAIT_PIDS=()
for ((i = 1; i <= SHARDS; i++)); do
  for ((w = 0; w < WORKERS; w++)); do
    (
      if ! e2e_wait_slot "$i" "$w" "$WORKERS"; then
        cat "/tmp/e2e-shard-${i}-w${w}.log" >&2 || true
        exit 1
      fi
    ) &
    WAIT_PIDS+=("$!")
  done
done
for pid in "${WAIT_PIDS[@]}"; do
  wait "$pid"
done

FAIL=0
PW_PIDS=()
for ((i = 1; i <= SHARDS; i++)); do
  port="$(e2e_slot_port "$i" 0 "$WORKERS")"
  echo "Shard ${i}/${SHARDS} on port ${port} with ${WORKERS} database(s)"
  (
    cd "$ROOT"
    E2E_PARALLEL_MODE=1 \
      E2E_PORT="$port" \
      E2E_WORKERS="$WORKERS" \
      SHARD_INDEX="$i" \
      E2E_SHARD_INDEX="$i" \
      npx playwright test --shard="${i}/${SHARDS}" ${EXTRA[@]+"${EXTRA[@]}"}
  ) >"/tmp/e2e-playwright-${i}.log" 2>&1 &
  PW_PIDS+=("$!")
done

# Wait on Playwright only. The Next servers stay up until the trap.
for pid in "${PW_PIDS[@]}"; do
  if ! wait "$pid"; then
    FAIL=1
  fi
done

for ((i = 1; i <= SHARDS; i++)); do
  echo "----- shard ${i} -----"
  tail -n 20 "/tmp/e2e-playwright-${i}.log" || true
done

if [[ "$FAIL" != "0" ]]; then
  exit "$FAIL"
fi

# Node writes V8 coverage on exit. Stop the servers before the report reads it.
cleanup
trap - EXIT

mkdir -p "$ROOT/blob-report/merged"
rm -f "$ROOT/blob-report/merged/"*.zip
for ((i = 1; i <= SHARDS; i++)); do
  cp "$ROOT/blob-report/shard-${i}/"*".zip" "$ROOT/blob-report/merged/" 2>/dev/null || true
done
if compgen -G "$ROOT/blob-report/merged/*.zip" >/dev/null; then
  CI=1 npx playwright merge-reports --reporter html "$ROOT/blob-report/merged"
fi

if [[ "${E2E_COVERAGE:-1}" != "0" ]]; then
  # The flush lands just after SIGTERM. Give the files a moment to appear.
  for _ in $(seq 1 20); do
    if find "$ROOT/coverage-raw/v8-server" -name 'coverage-*.json' -print -quit | grep -q .; then
      break
    fi
    sleep 0.5
  done
  node scripts/e2e-coverage-report.mjs
fi
