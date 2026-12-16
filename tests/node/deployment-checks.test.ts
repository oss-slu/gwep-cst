// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { effectiveHeaders, parseHeadersFile } from "../../scripts/headers.ts";
import {
  checkDeployment,
  deploymentOrigin,
  firstScript,
  headerProblems,
  MISSING_ASSETS,
  pagePaths,
  REDIRECTS,
  retryUntilPass,
  UNKNOWN_PATH,
} from "../../scripts/deployment-checks.ts";

const rules = parseHeadersFile(readFileSync("public/_headers", "utf8"));
const BASE = "https://gwep-cst.example.workers.dev";
const SCRIPT = "/assets/index-abc123.js";
const pages = pagePaths("orientation", ["welcome", "closing"]);

type Fake = (path: string) => Response;

/** A deployment that behaves the way Cloudflare does with this repository. */
const healthy: Fake = (path) => {
  if (MISSING_ASSETS.includes(path)) {
    return new Response("Not found\n", {
      status: 404,
      headers: { "cache-control": "no-store" },
    });
  }
  const headers = new Headers(effectiveHeaders(rules, path));
  const target = REDIRECTS[path];
  if (target !== undefined) {
    headers.set("location", target);
    return new Response(null, { status: 307, headers });
  }
  if (path === SCRIPT) {
    headers.set("content-type", "text/javascript");
    return new Response("export {};", { headers });
  }
  headers.set("content-type", "text/html; charset=utf-8");
  return new Response(
    `<script type="module" crossorigin src="${SCRIPT}"></script>`,
    { headers },
  );
};

function serve(fake: Fake) {
  const requested: string[] = [];
  const fetchPage = (url: string, init: RequestInit) => {
    expect(init.redirect).toBe("manual");
    const { pathname } = new URL(url);
    requested.push(pathname);
    return Promise.resolve(fake(pathname));
  };
  return { requested, fetchPage };
}

describe("deploymentOrigin", () => {
  it("accepts staging, previews and the local emulator", () => {
    expect(deploymentOrigin("https://gwep-cst.gwep-oss.workers.dev")).toBe(
      "https://gwep-cst.gwep-oss.workers.dev",
    );
    expect(
      deploymentOrigin("https://pr-48-gwep-cst.gwep-oss.workers.dev/"),
    ).toBe("https://pr-48-gwep-cst.gwep-oss.workers.dev");
    expect(deploymentOrigin("http://127.0.0.1:8790")).toBe(
      "http://127.0.0.1:8790",
    );
    expect(deploymentOrigin("http://localhost:8790/")).toBe(
      "http://localhost:8790",
    );
  });

  it("refuses every other address", () => {
    for (const address of [
      "",
      "not a url",
      "https://example.com",
      "https://other-app.gwep-oss.workers.dev",
      "https://gwep-cst.gwep-oss.workers.dev.example.com",
      "http://gwep-cst.gwep-oss.workers.dev",
      "https://gwep-cst.gwep-oss.workers.dev:8443",
      "https://user:pass@gwep-cst.gwep-oss.workers.dev",
      "https://gwep-cst.gwep-oss.workers.dev/sessions",
      "https://gwep-cst.gwep-oss.workers.dev/?x=1",
      "https://127.0.0.1:8790",
      "http://169.254.169.254",
      "http://10.0.0.1:8790",
      "file:///etc/passwd",
    ]) {
      expect(deploymentOrigin(address), address).toBe(undefined);
    }
  });
});

describe("pagePaths", () => {
  it("lists the home page, the session, each slide, an unknown address and the editor", () => {
    expect(pages).toEqual([
      "/",
      "/sessions/orientation",
      "/sessions/orientation/welcome",
      "/sessions/orientation/closing",
      UNKNOWN_PATH,
      "/admin/",
    ]);
  });
});

describe("firstScript", () => {
  it("finds the first built module script", () => {
    expect(
      firstScript(
        '<link rel="modulepreload" href="/assets/a.js"><SCRIPT type="module" crossorigin src="/assets/index-x.js"></SCRIPT>',
      ),
    ).toBe("/assets/index-x.js");
    expect(
      firstScript('<script src="https://cdn.example/x.js"></script>'),
    ).toBe(undefined);
  });
});

describe("headerProblems", () => {
  it("reports missing and different headers, and ignores extra ones", () => {
    const actual = new Headers({
      "x-frame-options": "SAMEORIGIN",
      "cf-ray": "abc",
    });
    expect(
      headerProblems(
        { "x-frame-options": "DENY", "x-robots-tag": "noindex" },
        actual,
      ),
    ).toEqual([
      'x-frame-options is "SAMEORIGIN", expected "DENY"',
      "missing x-robots-tag",
    ]);
  });
});

describe("checkDeployment", () => {
  it("passes a deployment that serves what the repository describes", async () => {
    const { requested, fetchPage } = serve(healthy);
    expect(await checkDeployment(BASE, rules, pages, fetchPage)).toEqual([]);
    expect(requested).toEqual([
      ...pages,
      SCRIPT,
      "/admin",
      "/admin/index.html",
      ...MISSING_ASSETS,
    ]);
  });

  it("requests nothing from an address that is not this site", async () => {
    const { requested, fetchPage } = serve(healthy);
    expect(
      await checkDeployment("http://169.254.169.254", rules, pages, fetchPage),
    ).toEqual(["http://169.254.169.254: not a deployment of this site"]);
    expect(requested).toEqual([]);
  });

  it("reports a deep link that does not load", async () => {
    const { fetchPage } = serve((path) =>
      path === "/sessions/orientation/closing"
        ? new Response("Not found", { status: 404 })
        : healthy(path),
    );
    expect(await checkDeployment(BASE, rules, pages, fetchPage)).toEqual([
      "/sessions/orientation/closing: status 404, expected 200",
    ]);
  });

  it("reports the editor getting the site's policy instead of its own", async () => {
    const site = effectiveHeaders(rules, "/");
    const { fetchPage } = serve((path) => {
      const response = healthy(path);
      if (path !== "/admin/") return response;
      const headers = new Headers(response.headers);
      headers.set(
        "content-security-policy",
        site["content-security-policy"] ?? "",
      );
      return new Response("", { headers });
    });
    const problems = await checkDeployment(BASE, rules, pages, fetchPage);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^\/admin\/: content-security-policy is /);
  });

  it("reports a missing noindex header", async () => {
    const { fetchPage } = serve((path) => {
      const response = healthy(path);
      const headers = new Headers(response.headers);
      headers.delete("x-robots-tag");
      return new Response(response.body, { status: response.status, headers });
    });
    const problems = await checkDeployment(BASE, rules, pages, fetchPage);
    expect(problems).toContain("/: missing x-robots-tag");
  });

  it("reports a built script served as the app page", async () => {
    const { fetchPage } = serve((path) =>
      path === SCRIPT ? healthy("/") : healthy(path),
    );
    expect(await checkDeployment(BASE, rules, pages, fetchPage)).toEqual([
      `${SCRIPT}: status 200 "text/html; charset=utf-8", expected 200 JavaScript`,
    ]);
  });

  it("reports a missing built file answered with the app page and a long cache", async () => {
    const { fetchPage } = serve((path) =>
      path === MISSING_ASSETS[0]
        ? new Response("<!doctype html>", {
            headers: {
              "content-type": "text/html",
              "cache-control": "public, max-age=31536000, immutable",
            },
          })
        : healthy(path),
    );
    expect(await checkDeployment(BASE, rules, pages, fetchPage)).toEqual([
      `${String(MISSING_ASSETS[0])}: status 200, cache "public, max-age=31536000, immutable", expected 404, cache "no-store"`,
    ]);
  });

  it("reports a redirect with another status or destination", async () => {
    const { fetchPage } = serve((path) =>
      path === "/admin"
        ? new Response(null, {
            status: 301,
            headers: { location: `${BASE}/admin/` },
          })
        : path === "/admin/index.html"
          ? new Response(null, {
              status: 307,
              headers: { location: "/" },
            })
          : healthy(path),
    );
    expect(await checkDeployment(BASE, rules, pages, fetchPage)).toEqual([
      "/admin: status 301 to /admin/, expected 307 to /admin/",
      "/admin/index.html: status 307 to /, expected 307 to /admin/",
    ]);
  });
});

describe("retryUntilPass", () => {
  /** A fake clock: sleeping moves it on, nothing really waits. */
  const clock = () => {
    let time = 0;
    const waits: number[] = [];
    return {
      waits,
      now: () => time,
      sleep: (ms: number) => {
        waits.push(ms);
        time += ms;
        return Promise.resolve();
      },
    };
  };
  const results = (...answers: string[][]) => {
    let calls = 0;
    return {
      calls: () => calls,
      check: () => {
        const answer = answers[Math.min(calls, answers.length - 1)] ?? [];
        calls++;
        return Promise.resolve(answer);
      },
    };
  };
  const options = { timeoutMs: 120_000, intervalMs: 5_000 };

  it("checks once when the first try passes", async () => {
    const { now, sleep, waits } = clock();
    const { check, calls } = results([]);
    const logged: number[] = [];
    const problems = await retryUntilPass(check, {
      ...options,
      now,
      sleep,
      log: (_found, attempt) => logged.push(attempt),
    });
    expect(problems).toEqual([]);
    expect(calls()).toBe(1);
    expect(waits).toEqual([]);
    expect(logged).toEqual([]);
  });

  it("passes once a new deployment has reached the location", async () => {
    const { now, sleep, waits } = clock();
    const missing = [
      `${SCRIPT}: status 404 "text/plain; charset=utf-8", expected 200 JavaScript`,
    ];
    const { check, calls } = results(missing, missing, []);
    const logged: [readonly string[], number][] = [];
    const problems = await retryUntilPass(check, {
      ...options,
      now,
      sleep,
      log: (found, attempt) => logged.push([found, attempt]),
    });
    expect(problems).toEqual([]);
    expect(calls()).toBe(3);
    expect(waits).toEqual([5_000, 5_000]);
    expect(logged).toEqual([
      [missing, 1],
      [missing, 2],
    ]);
  });

  it("returns the last problems when they last until the time runs out", async () => {
    const { now, sleep, waits } = clock();
    const { check, calls } = results(["/: missing x-content-type-options"]);
    const problems = await retryUntilPass(check, { ...options, now, sleep });
    expect(problems).toEqual(["/: missing x-content-type-options"]);
    expect(calls()).toBe(25);
    expect(waits.reduce((sum, ms) => sum + ms, 0)).toBe(120_000);
  });
});
