import { spawn, type ChildProcess } from "node:child_process";
import net from "node:net";
import { e2eDatabaseUrl, repoRoot } from "../db/env";
import { resetE2eDatabase } from "../db/reset";
import { BASELINE_EVENT_ID } from "../fixtures/baseline";
import { VISUAL_PORT } from "./server";

/**
 * Reset `data/e2e-visual.db` and boot a clock-frozen Next server.
 *
 * Playwright runs this before visual specs. The functional suite uses
 * another file and another port, so the two can be prepared separately.
 * Baselines are Linux Chromium only. Another OS fails here instead of
 * writing a second snapshot tree.
 *
 * @returns Teardown that stops the server process group.
 */
export default async function globalSetup(): Promise<() => Promise<void>> {
  if (process.platform !== "linux") {
    throw new Error(
      "Visual baselines are Linux + Chromium only. Run pnpm test:visual on Linux. See AGENTS.md.",
    );
  }

  process.env.E2E_DB_FILE = "e2e-visual.db";
  await resetE2eDatabase();
  if (!(await portIsFree(VISUAL_PORT))) {
    throw new Error(
      `VRT refused: port ${VISUAL_PORT} is already in use. Stop the other visual server and retry.`,
    );
  }

  const child = spawn(process.execPath, ["scripts/e2e-server.mjs"], {
    cwd: repoRoot(),
    env: {
      ...process.env,
      TURSO_DATABASE_URL: e2eDatabaseUrl(),
      TURSO_AUTH_TOKEN: "",
      E2E_PORT: String(VISUAL_PORT),
      E2E_DB_FILE: "e2e-visual.db",
      E2E_COVERAGE: "0",
      E2E_FREEZE_TIME: "1",
      E2E_SHARD_INDEX: "visual",
      ANALYTICS_API_KEY: "e2e-analytics-key",
    },
    detached: true,
    stdio: "inherit",
  });

  try {
    await waitForFixture(child);
  } catch (error) {
    await stopServer(child);
    throw error;
  }

  return () => stopServer(child);
}

/**
 * True when the visual port is free.
 *
 * @param port - TCP port the visual server binds as `localhost`.
 * @returns Whether this process could bind it.
 */
function portIsFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.once("listening", () => {
      server.close(() => resolve(true));
    });
    // `next start --hostname localhost` listens on ::1. A 127.0.0.1 probe would miss it.
    server.listen(port, "localhost");
  });
}

/**
 * Poll the seeded event until the frozen server answers.
 *
 * @param child - Server process. An early exit fails the wait.
 */
async function waitForFixture(child: ChildProcess): Promise<void> {
  const url = `http://localhost:${VISUAL_PORT}/api/events/${BASELINE_EVENT_ID}`;
  const deadline = Date.now() + 180_000;
  let last = "not started";
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Visual server exited ${child.exitCode} before it was ready (${last})`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Visual server was not ready at ${url} (${last})`);
}

/**
 * Stop the visual server process group.
 *
 * @param child - Process spawned with `detached: true`.
 */
async function stopServer(child: ChildProcess): Promise<void> {
  const pid = child.pid;
  if (!pid || child.exitCode !== null) return;
  try {
    process.kill(-pid, "SIGTERM");
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ESRCH") return;
    throw error;
  }
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      try {
        process.kill(-pid, "SIGKILL");
      } catch {
        // Already exited.
      }
      resolve();
    }, 10_000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
