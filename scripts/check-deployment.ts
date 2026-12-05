// Checks a deployed copy of the site against the repository (#43):
// - the home page, the Orientation session, every Orientation slide, an
//   unknown address and the editor load (200, HTML);
// - every response has the headers public/_headers gives its path, including
//   the noindex header that keeps staging and previews out of search engines;
// - a built script loads as JavaScript with its long-term cache header;
// - /admin and /admin/index.html redirect to /admin/ with status 307.
// It also reports, without failing, what a missing /assets/ file returns.
// Usage: node scripts/check-deployment.ts https://gwep-cst.<subdomain>.workers.dev
// Only staging, pull request previews and the local emulator are accepted.
import { readFileSync } from "node:fs";
import { parseHeadersFile } from "./headers.ts";
import {
  checkDeployment,
  deploymentOrigin,
  pagePaths,
  REDIRECTS,
} from "./deployment-checks.ts";

const READY_TIMEOUT_MS = 90_000;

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

// A new deployment can take a few seconds to reach every Cloudflare location.
const deadline = Date.now() + READY_TIMEOUT_MS;
for (;;) {
  const status = await fetch(base).then(
    (response) => response.status,
    () => 0,
  );
  if (status === 200) break;
  if (Date.now() > deadline) {
    console.error(`check-deployment: ${base} did not answer 200 in time.`);
    process.exit(1);
  }
  await new Promise((resolve) => setTimeout(resolve, 3000));
}

const problems = await checkDeployment(base, rules, pages);

const missing = await fetch(new URL("/assets/no-such-file.js", base), {
  redirect: "manual",
});
console.log(
  `check-deployment: a missing /assets/ file returns ${String(missing.status)} ${missing.headers.get("content-type") ?? ""}, cache "${missing.headers.get("cache-control") ?? ""}" (reported only).`,
);

if (problems.length > 0) {
  console.error(
    `check-deployment: ${String(problems.length)} problem(s) at ${base}:`,
  );
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
console.log(
  `check-deployment: ${base} passed: ${String(pages.length)} pages, a built script and ${String(Object.keys(REDIRECTS).length)} redirects, with the expected headers.`,
);
