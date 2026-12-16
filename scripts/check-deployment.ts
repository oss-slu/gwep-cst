// Checks a deployed copy of the site against the repository (#43):
// - the home page, the Orientation session, every Orientation slide, an
//   unknown address and the editor load (200, HTML);
// - every response has the headers public/_headers gives its path, including
//   the noindex header that keeps staging and previews out of search engines;
// - a built script loads as JavaScript with its long-term cache header;
// - with dist/ present, the site serves that build before anything is checked;
// - problems are checked again every few seconds for up to 2 minutes before
//   the check fails, while Cloudflare finishes rolling out a deployment;
// - /admin and /admin/index.html redirect to /admin/ with status 307;
// - a missing file under /assets/ or /admin/assets/ is a 404 that is never
//   cached (worker/index.ts).
// Usage: node scripts/check-deployment.ts https://gwep-cst.<subdomain>.workers.dev
// Only staging, pull request previews and the local emulator are accepted.
import { existsSync, readFileSync } from "node:fs";
import { parseHeadersFile } from "./headers.ts";
import {
  checkDeployment,
  deploymentOrigin,
  firstScript,
  MISSING_ASSETS,
  pagePaths,
  REDIRECTS,
  retryUntilPass,
} from "./deployment-checks.ts";

const READY_TIMEOUT_MS = 90_000;
// Once the site serves this build, a Cloudflare location can still answer
// with the old files for a short while (#88): check again before failing.
const CHECK_TIMEOUT_MS = 120_000;
const CHECK_INTERVAL_MS = 5_000;

const base = deploymentOrigin(process.argv[2] ?? "");
if (base === undefined) {
  console.error(
    "Usage: node scripts/check-deployment.ts https://gwep-cst.<subdomain>.workers.dev\n" +
      "Only this site's staging and preview addresses on workers.dev, or the local emulator at http://127.0.0.1:<port>, are accepted.",
  );
  process.exit(2);
}

const rules = parseHeadersFile(readFileSync("public/_headers", "utf8"));
const orientation = JSON.parse(
  readFileSync("content/sessions/orientation.json", "utf8"),
) as { slides: { id: string }[] };
const pages = pagePaths(
  "orientation",
  orientation.slides.map((slide) => slide.id),
);

// A new deployment can take a few seconds to reach every Cloudflare location,
// and until then the old version still answers. With the build that was
// deployed in dist/ (as in CI), wait until the site serves that build: its
// home page loads the same built script. Otherwise wait for any answer.
const BUILD = "dist/index.html";
const expected = existsSync(BUILD)
  ? firstScript(readFileSync(BUILD, "utf8"))
  : undefined;
const deadline = Date.now() + READY_TIMEOUT_MS;
let served: string | undefined;
for (;;) {
  const response = await fetch(base).catch(() => undefined);
  if (response?.status === 200) {
    served = firstScript(await response.text());
    if (expected === undefined || served === expected) break;
  }
  if (Date.now() > deadline) {
    console.error(
      expected === undefined || response?.status !== 200
        ? `check-deployment: ${base} did not answer 200 in time.`
        : `check-deployment: ${base} still serves ${String(served)}, not this build's ${expected}, after ${String(READY_TIMEOUT_MS / 1000)} s.`,
    );
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, 3000));
}
console.log(
  expected === undefined
    ? `check-deployment: ${base} answers (no local build to compare with).`
    : `check-deployment: ${base} serves this build (${expected}).`,
);

const problems = await retryUntilPass(
  () => checkDeployment(base, rules, pages),
  {
    timeoutMs: CHECK_TIMEOUT_MS,
    intervalMs: CHECK_INTERVAL_MS,
    log: (found, attempt) => {
      console.log(
        `check-deployment: try ${String(attempt)} found ${String(found.length)} problem(s), checking again in ${String(CHECK_INTERVAL_MS / 1000)} s:`,
      );
      for (const problem of found) console.log(`  ${problem}`);
    },
  },
);

if (problems.length > 0) {
  console.error(
    `check-deployment: ${String(problems.length)} problem(s) at ${base}:`,
  );
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
console.log(
  `check-deployment: ${base} passed: ${String(pages.length)} pages, a built script, ${String(Object.keys(REDIRECTS).length)} redirects and ${String(MISSING_ASSETS.length)} missing files, with the expected headers.`,
);
