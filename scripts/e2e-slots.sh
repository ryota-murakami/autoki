# Shared by scripts/e2e-parallel.sh and scripts/e2e-ci-shard.sh.
# One slot is one Next server and one libsql file. A slot is a shard worker.
# gitbox starts one Postgres per shard because Postgres is a server. libsql
# is embedded, so a separate file is the same isolation without a sqld process.

E2E_PORT_ORIGIN="${E2E_PORT_ORIGIN:-43123}"

# TCP port for shard S (1-based) and worker W (0-based) when a shard has N workers.
e2e_slot_port() {
  local shard="$1"
  local worker="$2"
  local workers="$3"
  echo $((E2E_PORT_ORIGIN + (shard - 1) * workers + worker))
}

# Filename only. The reset step refuses anything outside this pattern.
e2e_slot_db() {
  local shard="$1"
  local worker="$2"
  echo "e2e-shard-${shard}-w${worker}.db"
}

# Reset one file, then start next start in its own process group.
# $1 shard $2 worker $3 workers $4 log file $5 file that receives the pid.
e2e_start_slot() {
  local shard="$1"
  local worker="$2"
  local workers="$3"
  local log="$4"
  local pidfile="$5"
  local port db
  port="$(e2e_slot_port "$shard" "$worker" "$workers")"
  db="$(e2e_slot_db "$shard" "$worker")"
  # setsid makes the server a group leader so teardown can signal the group.
  setsid env \
    E2E_PORT="$port" \
    E2E_DB_FILE="$db" \
    E2E_SHARD_INDEX="$shard" \
    E2E_WORKER_INDEX="$worker" \
    E2E_SKIP_BUILD=1 \
    E2E_COVERAGE="${E2E_COVERAGE:-1}" \
    NODE_V8_COVERAGE="${ROOT}/coverage-raw/v8-server/shard-${shard}-w${worker}" \
    ANALYTICS_API_KEY="${ANALYTICS_API_KEY:-e2e-analytics-key}" \
    TURSO_DATABASE_URL="file:${ROOT}/data/${db}" \
    TURSO_AUTH_TOKEN= \
    node scripts/e2e-server.mjs >"$log" 2>&1 &
  echo $! >>"$pidfile"
}

# Block until the baseline row answers on this slot.
e2e_wait_slot() {
  local shard="$1"
  local worker="$2"
  local workers="$3"
  local port
  port="$(e2e_slot_port "$shard" "$worker" "$workers")"
  local ready=0
  for _ in $(seq 1 60); do
    if curl -sf "http://127.0.0.1:${port}/api/events/e2eFixEvt01" >/dev/null; then
      ready=1
      break
    fi
    sleep 1
  done
  if [[ "$ready" != "1" ]]; then
    echo "Server for shard ${shard} worker ${worker} did not answer on port ${port}" >&2
    return 1
  fi
}
