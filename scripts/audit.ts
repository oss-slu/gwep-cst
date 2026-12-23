// npm audit for the main project, with the reviewed exceptions in
// audit-exceptions.json (see README, "Dependency audit"). Fails on any high
// or critical advisory that is not listed, on an expired or stale exception,
// and whenever the audit output cannot be read.
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { auditProblems, parseAudit, parseExceptions } from "./audit/check.ts";

const EXCEPTIONS_FILE = "audit-exceptions.json";

/**
 * The npm that ships with the running Node, by full path, so nothing earlier
 * on PATH can stand in for it. This is the layout of the official Node
 * builds, which setup-node installs in CI.
 */
const NPM_CLI = join(
  dirname(process.execPath),
  "..",
  "lib",
  "node_modules",
  "npm",
  "bin",
  "npm-cli.js",
);

/** `npm audit --json` exits 1 when it finds anything, so read stdout either way. */
function npmAudit(): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(
      process.execPath,
      [NPM_CLI, "audit", "--json"],
      { timeout: 120_000, maxBuffer: 20_000_000 },
      (error, stdout) => {
        if (stdout.trim() !== "") resolve(stdout);
        else reject(error ?? new Error("npm audit printed nothing"));
      },
    );
  });
}

async function main(): Promise<number> {
  const exceptions = parseExceptions(await readFile(EXCEPTIONS_FILE, "utf8"));
  const audit = parseAudit(await npmAudit());
  const today = new Date().toISOString().slice(0, 10);
  const problems = auditProblems(audit, exceptions, today);
  for (const problem of problems) console.error(`audit: ${problem}`);
  if (problems.length > 0) return 1;
  console.log(
    `audit: no high or critical advisories outside ${String(exceptions.length)} reviewed exception(s) in ${EXCEPTIONS_FILE}.`,
  );
  return 0;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(
      `audit: could not check the audit: ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exitCode = 1;
  },
);
