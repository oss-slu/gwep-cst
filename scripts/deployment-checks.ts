// What a deployed copy of the site (staging or a pull request preview) must
// serve, checked over HTTP by scripts/check-deployment.ts (#43).
import { effectiveHeaders, type HeaderRule } from "./headers.ts";

/** An address no page uses: it must still load the app, which says "not found". */
export const UNKNOWN_PATH = "/no-such-page-deployment-check";

/** The editor's addresses that Cloudflare redirects, and where to. */
export const REDIRECTS: Readonly<Record<string, string>> = {
  "/admin": "/admin/",
  "/admin/index.html": "/admin/",
};

/** The redirect status Cloudflare uses for those addresses. */
export const REDIRECT_STATUS = 307;

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Every address that must answer 200 with an HTML page. */
export function pagePaths(sessionSlug: string, slideIds: readonly string[]) {
  return [
    "/",
    `/sessions/${sessionSlug}`,
    ...slideIds.map((id) => `/sessions/${sessionSlug}/${id}`),
    UNKNOWN_PATH,
    "/admin/",
  ];
}

/** Differences between the headers a path should get and those it got. */
export function headerProblems(
  expected: Readonly<Record<string, string>>,
  actual: Headers,
): string[] {
  const problems: string[] = [];
  for (const [name, value] of Object.entries(expected)) {
    const received = actual.get(name);
    if (received === null) problems.push(`missing ${name}`);
    else if (received !== value)
      problems.push(`${name} is "${received}", expected "${value}"`);
  }
  return problems;
}

/** The first module script the home page loads, such as /assets/index-abc.js. */
export function firstScript(html: string): string | undefined {
  return /<script\b[^>]*\bsrc="(\/assets\/[^"]+\.js)"/i.exec(html)?.[1];
}

/**
 * Checks a deployment at `base` and returns every problem found, each
 * starting with the path it concerns. An empty list means it passed.
 */
export async function checkDeployment(
  base: string,
  rules: readonly HeaderRule[],
  pages: readonly string[],
  fetchPage: Fetch = fetch,
): Promise<string[]> {
  const problems: string[] = [];
  const get = (path: string) =>
    fetchPage(new URL(path, base).href, { redirect: "manual" });
  const expectHeaders = (path: string, response: Response) => {
    for (const problem of headerProblems(
      effectiveHeaders(rules, path),
      response.headers,
    )) {
      problems.push(`${path}: ${problem}`);
    }
  };

  let script: string | undefined;
  for (const path of pages) {
    const response = await get(path);
    if (response.status !== 200) {
      problems.push(`${path}: status ${String(response.status)}, expected 200`);
      continue;
    }
    const type = response.headers.get("content-type") ?? "";
    if (!type.startsWith("text/html")) {
      problems.push(`${path}: content type "${type}", expected text/html`);
    }
    expectHeaders(path, response);
    if (path === "/") script = firstScript(await response.text());
  }

  if (script === undefined) {
    problems.push("/: no /assets/ module script found in the home page");
  } else {
    const response = await get(script);
    const type = response.headers.get("content-type") ?? "";
    if (response.status !== 200 || !type.includes("javascript")) {
      problems.push(
        `${script}: status ${String(response.status)} "${type}", expected 200 JavaScript`,
      );
    } else {
      expectHeaders(script, response);
    }
  }

  for (const [path, target] of Object.entries(REDIRECTS)) {
    const response = await get(path);
    const location = response.headers.get("location");
    const destination =
      location === null ? null : new URL(location, base).pathname;
    if (response.status !== REDIRECT_STATUS || destination !== target) {
      problems.push(
        `${path}: status ${String(response.status)} to ${String(destination)}, expected ${String(REDIRECT_STATUS)} to ${target}`,
      );
    }
  }

  return problems;
}
