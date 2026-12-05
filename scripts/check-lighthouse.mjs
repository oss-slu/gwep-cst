// Runs Lighthouse three times against the production build and checks the
// median of each metric against the budgets in docs/design/M0_DESIGN.md §2.3.
// Uses Lighthouse's default mobile profile (simulated slow 4G, slowed CPU).
// Usage: npm run build && node scripts/check-lighthouse.mjs
// Or, against a deployment (no build or local server needed), one or more
// addresses: node scripts/check-lighthouse.mjs https://… https://…/sessions/…
import { execFile, spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { median, readMetrics } from "./lighthouse-metrics.mjs";

const PORT = 4174;
const LOCAL_URL = `http://localhost:${String(PORT)}/`;
const deployedUrls = process.argv.slice(2);
const RUNS = 3;
// A run that crashes (no report, or a report without the metrics) is tried
// again, up to this many attempts. A run that measures a page over budget is
// never retried: the median of three decides.
const ATTEMPTS = 3;
const STARTUP_TIMEOUT_MS = 30_000;
const REPORT_DIR = "lighthouse-reports";
const BIN = join("node_modules", ".bin");

const budgets = [
  { metric: "performance", label: "Performance score", min: 95 },
  { metric: "accessibility", label: "Accessibility score", min: 95 },
  { metric: "lcp", label: "Largest Contentful Paint (ms)", max: 2000 },
  { metric: "cls", label: "Cumulative Layout Shift", max: 0.1 },
];

const run = promisify(execFile);

async function waitForServer(server) {
  const deadline = Date.now() + STARTUP_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (server.exitCode !== null)
      throw new Error("Preview server exited early.");
    try {
      if ((await fetch(LOCAL_URL)).ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(
    `Preview server did not start within ${String(STARTUP_TIMEOUT_MS / 1000)} s.`,
  );
}

async function lighthouseRun(url, page, index) {
  const outputPath = join(
    REPORT_DIR,
    `${page === 1 ? "" : `page-${String(page)}-`}run-${String(index)}.json`,
  );
  try {
    await run(join(BIN, "lighthouse"), [
      url,
      "--only-categories=performance,accessibility",
      "--output=json",
      `--output-path=${outputPath}`,
      "--chrome-flags=--headless=new",
      "--quiet",
    ]);
  } catch (error) {
    // Lighthouse explains itself on its last line of error output.
    const reason = String(error?.stderr ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "")
      .pop();
    throw new Error(
      `Run ${String(index)}: Lighthouse failed: ${reason ?? String(error)}`,
      { cause: error },
    );
  }
  const report = JSON.parse(readFileSync(outputPath, "utf8"));
  if (report.runtimeError !== undefined) {
    throw new Error(
      `Run ${String(index)}: Lighthouse could not measure the page: ${String(report.runtimeError.code)} ${String(report.runtimeError.message ?? "")}`.trim(),
    );
  }
  return readMetrics(report, `Run ${String(index)}`);
}

/** One measured run, trying again if Lighthouse itself fails. */
async function measuredRun(url, page, index) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await lighthouseRun(url, page, index);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      if (attempt >= ATTEMPTS) {
        throw new Error(
          `${url}: run ${String(index)} failed ${String(ATTEMPTS)} times; last: ${reason}`,
          { cause: error },
        );
      }
      console.warn(
        `${url}: run ${String(index)} attempt ${String(attempt)} failed (${reason.split("\n")[0] ?? reason}); trying again.`,
      );
    }
  }
}

function report(results) {
  let passed = true;
  console.log(
    `\nMetric | ${results.map((_, i) => `Run ${String(i + 1)}`).join(" | ")} | Median | Budget | Result`,
  );
  for (const budget of budgets) {
    const values = results.map((result) => result[budget.metric]);
    const value = median(values);
    const ok =
      budget.min !== undefined ? value >= budget.min : value <= budget.max;
    passed &&= ok;
    const limit =
      budget.min !== undefined
        ? `>= ${String(budget.min)}`
        : `<= ${String(budget.max)}`;
    const format = (n) =>
      budget.metric === "cls" ? n.toFixed(3) : n.toFixed(0);
    console.log(
      `${budget.label} | ${values.map(format).join(" | ")} | ${format(value)} | ${limit} | ${ok ? "pass" : "FAIL"}`,
    );
  }
  return passed;
}

async function checkPages(urls) {
  let passed = true;
  for (const [page, url] of urls.entries()) {
    console.log(`\n${url}`);
    const results = [];
    for (let index = 1; index <= RUNS; index += 1) {
      results.push(await measuredRun(url, page + 1, index));
    }
    passed = report(results) && passed;
  }
  if (!passed) {
    console.error("\nLighthouse budgets not met.");
    process.exitCode = 1;
  }
}

mkdirSync(REPORT_DIR, { recursive: true });

if (deployedUrls.length > 0) {
  try {
    await checkPages(deployedUrls);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
  process.exit();
}

if (!existsSync(join("dist", "index.html"))) {
  console.error("No production build found. Run npm run build first.");
  process.exit(1);
}

const server = spawn(
  join(BIN, "vite"),
  ["preview", "--port", String(PORT), "--strictPort"],
  {
    stdio: "ignore",
  },
);
const stopServer = () => {
  if (server.exitCode === null) server.kill("SIGTERM");
};
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    stopServer();
    process.exit(1);
  });
}

try {
  await waitForServer(server);
  await checkPages([LOCAL_URL]);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  stopServer();
}
