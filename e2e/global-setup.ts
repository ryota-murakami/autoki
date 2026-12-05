import { spawn, type ChildProcess } from "node:child_process";
import net from "node:net";
import { e2eDatabaseUrl, e2ePort, repoRoot } from "./db/env";
import { resetE2eDatabase } from "./db/reset";
import { BASELINE_EVENT_ID } from "./fixtures/baseline";

/**
 * Reset the real E2E database, then boot the production Next server.
 *
 * Playwright runs this before any spec. The webServer hook starts earlier
 * than globalSetup, so the server is spawned here, after
 * {@link resetE2eDatabase}, and the hook is not used. The returned function
 * stops the server when the suite ends.
 *
 * @returns Teardown that signals the server process group.
 */
export default async function globalSetup(): Promise<() => Promise<void>> {
  await resetE2eDatabase();
  // `npm run dev` binds the same port. Reusing it would test the wrong database.
  const port = e2ePort();
  if (!(await portIsFree(port))) {
    throw new Error(
      `E2E refused: port ${port} is already in use. Stop npm run dev and retry.`,
    );
  }

  const child = spawn(process.execPath, ["scripts/e2e-server.mjs"], {
    cwd: repoRoot(),
    env: {
      ...process.env,
      TURSO_DATABASE_URL: e2eDatabaseUrl(),
      TURSO_AUTH_TOKEN: "",
      E2E_PORT: String(port),
      // Maps in the E2E build only. Vercel never sets this.
      E2E_COVERAGE: process.env.E2E_COVERAGE === "0" ? "0" : "1",
      ANALYTICS_API_KEY: process.env.ANALYTICS_API_KEY || "e2e-analytics-key",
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
 * True when nothing is listening on the E2E port.
 *
 * {@link globalSetup} calls this before spawn. A listening socket means the
 * dev server would be the process Playwright talks to.
 *
 * @param port - TCP port the E2E server binds as `localhost` (`::1` on this machine).
 * @returns Whether this process could bind the port.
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
 * Poll the public event API until the fixture row is readable.
 *
 * {@link globalSetup} calls this after `next start`. A 200 means the server
 * opened the migrated file. A 5xx fails immediately because retrying will not
 * fix a schema error.
 *
 * @param child - Server process. An early exit fails the wait.
 */
async function waitForFixture(child: ChildProcess): Promise<void> {
  const url = `http://localhost:${e2ePort()}/api/events/${BASELINE_EVENT_ID}`;
  const deadline = Date.now() + 600_000;
  let last = "no response";
  while (Date.now() < deadline) {
    // The build or the server crashed. Surface that instead of waiting ten minutes.
    if (child.exitCode !== null) {
      throw new Error(`E2E server exited ${child.exitCode} before ${url} responded`);
    }
    try {
      const response = await fetch(url);
      if (response.ok) return;
      if (response.status >= 500) {
        throw new Error(`E2E app failed to read the fixture event (HTTP ${response.status})`);
      }
      last = `HTTP ${response.status}`;
    } catch (error) {
      // Connection refused while `next build` is still running.
      if (error instanceof Error && error.message.startsWith("E2E app failed")) throw error;
      last = error instanceof Error ? error.message : String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`E2E server was not ready at ${url} (${last})`);
}

/**
 * Stop the server process group started by {@link globalSetup}.
 *
 * The group includes `next build` / `next start`. SIGTERM is enough; SIGKILL
 * follows if the process is still there after ten seconds.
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
    // The process group is already gone.
    if (code === "ESRCH") return;
    throw error;
  }

  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      try {
        process.kill(-pid, "SIGKILL");
      } catch {
        // Already exited between the check and the signal.
      }
      resolve();
    }, 10_000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}
