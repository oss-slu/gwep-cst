// The site's only server code (#43 follow-up). Cloudflare runs it just for
// /assets/* and /admin/assets/* (run_worker_first in wrangler.jsonc); every
// page, the editor and media are served as static files without it.
//
// Those folders hold only built scripts, styles, WebAssembly and fonts, which
// public/_headers caches for a year as "immutable". For a file that does not
// exist, Cloudflare's single-page-application fallback would answer with the
// app page and that same cache, so a browser asking for a script from an older
// deployment would keep the page under the script's name for a year (and get
// it again after a rollback). Any HTML answer here therefore means "missing",
// and becomes a 404 that is never cached.

/** The site's static files, as Cloudflare provides them to this Worker. */
export interface Env {
  ASSETS: { fetch: (request: Request) => Promise<Response> };
}

export const MISSING_ASSET_HEADERS: Readonly<Record<string, string>> = {
  "content-type": "text/plain; charset=utf-8",
  "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "x-robots-tag": "noindex",
};

export async function handleAssetRequest(
  request: Request,
  env: Env,
): Promise<Response> {
  const response = await env.ASSETS.fetch(request);
  const type = response.headers.get("content-type") ?? "";
  if (!type.startsWith("text/html")) return response;
  await response.body?.cancel();
  return new Response("Not found\n", {
    status: 404,
    headers: MISSING_ASSET_HEADERS,
  });
}

export default { fetch: handleAssetRequest };
