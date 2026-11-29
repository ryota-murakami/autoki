import path from "node:path";
import { spawn } from "node:child_process";

const root = process.cwd();
const coverageOn = process.env.E2E_COVERAGE !== "0";

/**
 * Build the app the E2E servers will start.
 *
 * `E2E_COVERAGE=1` turns browser source maps on and minify off in
 * `next.config.ts`, so client branches map back onto `src/`. This process
 * does not set `NODE_V8_COVERAGE`. Static generation runs on the server and
 * is outside the coverage total. Vercel never runs this file.
 *
 * @returns Resolves when `next build` exits 0.
 */
async function build() {
  const env = { ...process.env, E2E_COVERAGE: coverageOn ? "1" : "0" };
  // A parent shell may still have a coverage directory. The build must not write one.
  delete env.NODE_V8_COVERAGE;
  // Time-difference pages read this while static pages are generated.
  // Other pages keep the real clock. Production never sets the variable.
  if (env.E2E_FREEZE_TIME === "1") {
    console.log("E2E time-difference pages quote 2026-11-29");
  }
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, "node_modules/next/dist/bin/next"), "build"], {
      stdio: "inherit",
      env,
    });
    child.on("error", reject);
    child.on("exit", (code, signal) => {
      if (code === 0) {
        resolve();
        return;
      }
      reject(new Error(`next build exited ${code ?? signal}`));
    });
  });
}

await build();
