// @vitest-environment node
import { describe, expect, it } from "vitest";
import worker, { type Env, MISSING_ASSET_HEADERS } from "../../worker/index.ts";

const IMMUTABLE = "public, max-age=31536000, immutable";

/** Cloudflare's static files: one built script, and the app page for anything else. */
function assets(): { env: Env; requested: string[] } {
  const requested: string[] = [];
  const env: Env = {
    ASSETS: {
      fetch: (request) => {
        const { pathname } = new URL(request.url);
        requested.push(pathname);
        if (pathname === "/assets/index-abc123.js") {
          return Promise.resolve(
            new Response("export {};", {
              headers: {
                "content-type": "text/javascript",
                "cache-control": IMMUTABLE,
                etag: '"abc"',
              },
            }),
          );
        }
        return Promise.resolve(
          new Response("<!doctype html><title>App</title>", {
            headers: {
              "content-type": "text/html; charset=utf-8",
              "cache-control": IMMUTABLE,
            },
          }),
        );
      },
    },
  };
  return { env, requested };
}

const request = (path: string) =>
  new Request(`https://gwep-cst.example.workers.dev${path}`);

describe("asset worker", () => {
  it("passes an existing built file through unchanged", async () => {
    const { env, requested } = assets();
    const response = await worker.fetch(
      request("/assets/index-abc123.js"),
      env,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("text/javascript");
    expect(response.headers.get("cache-control")).toBe(IMMUTABLE);
    expect(response.headers.get("etag")).toBe('"abc"');
    expect(await response.text()).toBe("export {};");
    expect(requested).toEqual(["/assets/index-abc123.js"]);
  });

  it.each(["/assets/old-chunk-xyz.js", "/admin/assets/old-editor.css"])(
    "answers a missing file (%s) with a 404 that is never cached",
    async (path) => {
      const { env } = assets();
      const response = await worker.fetch(request(path), env);
      expect(response.status).toBe(404);
      expect(Object.fromEntries(response.headers)).toEqual(
        MISSING_ASSET_HEADERS,
      );
      expect(await response.text()).toBe("Not found\n");
    },
  );
});
