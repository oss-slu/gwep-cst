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

/** Built files that do not exist: worker/index.ts must answer 404, uncached. */
export const MISSING_ASSETS: readonly string[] = [
  "/assets/no-such-file-deployment-check.js",
  "/admin/assets/no-such-file-deployment-check.js",
];

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Staging (gwep-cst.<subdomain>.workers.dev) and previews (pr-<n>-gwep-cst...). */
const DEPLOYED_HOST =
  /^(?:pr-\d{1,6}-)?gwep-cst\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.workers\.dev$/;
const LOCAL_HOSTS: ReadonlySet<string> = new Set(["127.0.0.1", "localhost"]);

/**
 * The origin to check, or undefined if `address` is not one of this site's
 * own deployments: https staging or a preview on workers.dev, or Cloudflare's
 * local emulator over http. Refusing any other address keeps the checker from
 * sending requests wherever a command line points it.
 */
export function deploymentOrigin(address: string): string | undefined {
  if (!URL.canParse(address)) return undefined;
  const url = new URL(address);
  if (url.username !== "" || url.password !== "") return undefined;
  if (url.pathname !== "/" || url.search !== "" || url.hash !== "") {
    return undefined;
  }
  if (
    url.protocol === "https:" &&
    url.port === "" &&
    DEPLOYED_HOST.test(url.hostname)
  ) {
    return `https://${url.hostname}`;
  }
  if (url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname)) {
    return url.port === ""
      ? `http://${url.hostname}`
      : `http://${url.hostname}:${url.port}`;
  }
  return undefined;
}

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
 * Checks a deployment at `address` and returns every problem found, each
 * starting with the path it concerns. An empty list means it passed.
 */
export async function checkDeployment(
  address: string,
  rules: readonly HeaderRule[],
  pages: readonly string[],
  fetchPage: Fetch = fetch,
): Promise<string[]> {
  const base = deploymentOrigin(address);
  if (base === undefined) return [`${address}: not a deployment of this site`];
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

  for (const path of MISSING_ASSETS) {
    const response = await get(path);
    const cache = response.headers.get("cache-control") ?? "";
    if (response.status !== 404 || cache !== "no-store") {
      problems.push(
        `${path}: status ${String(response.status)}, cache "${cache}", expected 404, cache "no-store"`,
      );
    }
  }

  return problems;
}

/** How `retryUntilPass` waits, tells the time and reports a failed try. */
export interface RetryOptions {
  timeoutMs: number;
  intervalMs: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  log?: (problems: readonly string[], attempt: number) => void;
}

/**
 * Runs `check` until it finds no problems or `timeoutMs` has passed, waiting
 * `intervalMs` between tries, and returns the last problems (empty if it
 * passed). Just after a deployment, a Cloudflare location can serve the new
 * home page before its script (#88); a real problem keeps failing until the
 * time runs out.
 */
export async function retryUntilPass(
  check: () => Promise<string[]>,
  {
    timeoutMs,
    intervalMs,
    now = Date.now,
    sleep = (ms) =>
      new Promise((resolve) => {
        setTimeout(resolve, ms);
      }),
    log = () => undefined,
  }: RetryOptions,
): Promise<string[]> {
  const deadline = now() + timeoutMs;
  for (let attempt = 1; ; attempt++) {
    const problems = await check();
    if (problems.length === 0 || now() + intervalMs > deadline) {
      return problems;
    }
    log(problems, attempt);
    await sleep(intervalMs);
  }
}
