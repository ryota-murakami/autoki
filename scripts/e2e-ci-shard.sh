#!/usr/bin/env bash
# One CI job is one Playwright shard. It resets and starts one libsql file
# and one Next server per worker, then runs that shard. The job machine is
# the only writer of those files.
#
# Requires SHARD_INDEX, SHARD_TOTAL, and a finished `next build`.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
# shellcheck source=scripts/e2e-slots.sh
source "$ROOT/scripts/e2e-slots.sh"

SHARD="${SHARD_INDEX:?SHARD_INDEX is required}"
TOTAL="${SHARD_TOTAL:?SHARD_TOTAL is required}"
WORKERS="${E2E_WORKERS:-1}"

PIDS=()
cleanup() {
  local pid
  for pid in "${PIDS[@]:-}"; do
    [[ -n "$pid" ]] || continue
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
  done
  for pid in "${PIDS[@]:-}"; do
    [[ -n "$pid" ]] || continue
    wait "$pid" 2>/dev/null || true
  done
}
trap cleanup EXIT

for ((w = 0; w < WORKERS; w++)); do
  E2E_DB_FILE="$(e2e_slot_db "$SHARD" "$w")" npx tsx scripts/e2e-db-reset.ts
done

PIDFILE="$(mktemp)"
for ((w = 0; w < WORKERS; w++)); do
  e2e_start_slot "$SHARD" "$w" "$WORKERS" "/tmp/e2e-shard-${SHARD}-w${w}.log" "$PIDFILE"
done
mapfile -t PIDS <"$PIDFILE"
rm -f "$PIDFILE"

for ((w = 0; w < WORKERS; w++)); do
  if ! e2e_wait_slot "$SHARD" "$w" "$WORKERS"; then
    cat "/tmp/e2e-shard-${SHARD}-w${w}.log" >&2 || true
    exit 1
  fi
done

port="$(e2e_slot_port "$SHARD" 0 "$WORKERS")"
E2E_PARALLEL_MODE=1 \
  E2E_PORT="$port" \
  E2E_WORKERS="$WORKERS" \
  SHARD_INDEX="$SHARD" \
  E2E_SHARD_INDEX="$SHARD" \
  npx playwright test --shard="${SHARD}/${TOTAL}"
