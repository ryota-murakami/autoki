/**
 * Stamp the Turso schema during a Vercel build, before traffic hits the new deployment.
 *
 * A cold `/e/[id]` used to spend the first request on CREATE TABLE and
 * column checks. {@link remoteSchemaTarget} is null for local builds and
 * for a file URL, so this does not open production from `pnpm build` or E2E.
 * Not part of the Vercel build command. A Turso call there kept the
 * previous deployment in front of traffic. The first request still runs
 * the idempotent init and stamps the version. Run this by hand with
 * `VERCEL=1` only when the build environment can reach Turso.
 */

import { createClient } from "@libsql/client/http";
import { applySchemaIfNeeded, remoteSchemaTarget } from "@/lib/db";

async function main(): Promise<void> {
  const url = remoteSchemaTarget();
  if (!url) {
    console.log("remote schema skipped");
    return;
  }

  const client = createClient({
    url,
    authToken: process.env.TURSO_AUTH_TOKEN,
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // A hung Turso call must not hold the Vercel build open.
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(new Error("remote schema timed out after 20s")),
        20_000,
      );
    });
    const result = await Promise.race([applySchemaIfNeeded(client), timeout]);
    console.log(`remote schema ${result}`);
  } finally {
    clearTimeout(timer);
    client.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
