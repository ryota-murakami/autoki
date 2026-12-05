import { llmsTxtResponse } from "@/lib/llms-txt";

export const dynamic = "force-static";

/**
 * Agent overview for the whole site.
 *
 * The file lives in the Japanese route group so the URL stays `/llms.txt`.
 * There is no root layout outside the groups. Route handlers are not wrapped
 * by the document shell, so the page-view tracker never mounts for this
 * response. {@link isUntrackedDocumentPath} is the backup if a client
 * navigation ever records the path.
 *
 * @returns The bilingual llms.txt document.
 * @example GET /llms.txt
 */
export function GET(): Response {
  return llmsTxtResponse();
}

/**
 * Headers for `HEAD /llms.txt`, without the body.
 *
 * Agents and `curl -I` use this. The status and content type match {@link GET}.
 *
 * @returns 200 and the same headers as the GET response.
 * @example HEAD /llms.txt
 */
export function HEAD(): Response {
  const full = llmsTxtResponse();
  return new Response(null, { status: full.status, headers: full.headers });
}
