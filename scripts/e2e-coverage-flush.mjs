/**
 * Flush V8 coverage when the E2E server is signalled.
 *
 * `NODE_V8_COVERAGE` writes on a normal exit. A raw SIGTERM from
 * {@link globalSetup}, or the SIGINT Next sends its static workers, skips
 * that dump. This import turns the signal into `process.exit` so the
 * process writes coverage first.
 */
function exitForCoverage() {
  process.exit(0);
}

process.on("SIGTERM", exitForCoverage);
process.on("SIGINT", exitForCoverage);
