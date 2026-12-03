/**
 * Stamp the Turso schema during a Vercel build, before traffic hits the new deployment.
 *
 * A cold `/e/[id]` used to spend the first request on CREATE TABLE and
 * column checks. {@link remoteSchemaTarget} is null for local builds and
 * for a file URL, so this does not open production from `pnpm build` or E2E.
 * Failure exits non-zero and Vercel keeps the previous deployment.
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
  try {
    const result = await applySchemaIfNeeded(client);
    console.log(`remote schema ${result}`);
  } finally {
    client.close();
  }
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exit(1);
});
