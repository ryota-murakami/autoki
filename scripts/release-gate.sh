#!/usr/bin/env bash
# Release gate. Runs VRT without rewriting baselines.
# Update snapshots only after the HTML report shows every diff was intended.
# See AGENTS.md.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "VRT gate: compare against the committed Linux Chromium baselines."
echo "This command does not update snapshots."
pnpm exec playwright test -c playwright.visual.config.ts --update-snapshots=none "$@"
echo "VRT passed. Diff report, if a previous run failed, is playwright-report-visual/index.html."
