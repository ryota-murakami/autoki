/**
 * Turn off Vitest 3.2's worker RPC timer before `vitest run`.
 *
 * `npm test` runs this, then Vitest. `npm ci` restores the published file,
 * so the next test run applies the change again. Vitest 4 does the same
 * thing in `createRuntimeRpc` (`timeout: -1`, vitest-dev/vitest#8297).
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const chunksDir = path.join(process.cwd(), "node_modules/vitest/dist/chunks");

/**
 * Set the worker birpc client timeout to `-1`.
 *
 * birpc's default is 60s (`DEFAULT_TIMEOUT`). The timer starts when the
 * worker sends `onTaskUpdate`, then the worker runs the test file. V8
 * coverage makes `src/lib/llms-txt.test.ts` one synchronous stretch: 80s
 * on the failing GitHub run, 63s in a parallel local run. The event loop
 * cannot read the reply until that stretch ends, so the 60s timer rejects
 * after every test passed. `-1` skips the timer (`timeout >= 0` is the
 * only path that arms it). A stuck run still ends at the Actions job limit.
 *
 * @returns Nothing.
 * @throws When the Vitest 3.2 worker RPC chunk is not there to patch.
 */
function disableWorkerRpcTimeout() {
  const names = readdirSync(chunksDir).filter((name) => name.endsWith(".js"));
  for (const name of names) {
    const file = path.join(chunksDir, name);
    const text = readFileSync(file, "utf8");
    if (!text.includes("function createRuntimeRpc")) continue;
    // A second `npm test` must leave the chunk as it is.
    if (text.includes("...options,\n\t\ttimeout: -1")) return;
    const needle = "\t\t...options\n\t}));";
    if (!text.includes(needle)) {
      throw new Error(
        `${name} has createRuntimeRpc but not the worker birpc options this script patches`,
      );
    }
    const next = text.replace(needle, "\t\t...options,\n\t\ttimeout: -1\n\t}));");
    writeFileSync(file, next);
    return;
  }
  throw new Error("vitest worker RPC chunk (createRuntimeRpc) was not found");
}

disableWorkerRpcTimeout();
