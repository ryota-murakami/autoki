#!/usr/bin/env bash
# Release gate. Runs VRT without rewriting baselines.
# Update snapshots only after the HTML report shows every diff was intended.
# See AGENTS.md.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "Release gate: typecheck, lint, and Vitest coverage, then the visual compare."
echo "This command does not update snapshots."
pnpm typecheck
pnpm lint
pnpm test
echo "VRT gate: compare against the committed Linux Chromium baselines."
pnpm exec playwright test -c playwright.visual.config.ts --update-snapshots=none "$@"
echo "VRT passed. Diff report, if a previous run failed, is playwright-report-visual/index.html."
