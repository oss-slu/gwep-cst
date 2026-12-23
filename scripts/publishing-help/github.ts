// Reading the publishing report parts and posting commit statuses (#80), for
// scripts/publishing-help/post-statuses.ts. Inputs come from the workflow and
// the report from an editor's branch, so everything is checked first.
import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  MAX_REPORT_BYTES,
  mergeReports,
  parseReport,
  type Report,
} from "./report.ts";
import type { Status } from "./statuses.ts";

/** The report parts the publishing-report job uploads. */
export const REPORT_PARTS = ["content.json", "media.json"] as const;

/**
 * Reads the report parts in a folder. A missing, too large or malformed part
 * is left out; undefined if no part could be read.
 */
export async function readReport(folder: string): Promise<Report | undefined> {
  const parts: Report[] = [];
  for (const name of REPORT_PARTS) {
    const file = join(folder, name);
    let text: string;
    try {
      // Checked before reading: a link or a huge file is never read.
      const info = await lstat(file);
      if (!info.isFile() || info.size > MAX_REPORT_BYTES) continue;
      text = await readFile(file, "utf8");
    } catch {
      continue;
    }
    const part = parseReport(text);
    if (part !== undefined) parts.push(part);
  }
  return parts.length === 0 ? undefined : mergeReports(parts);
}

export interface Target {
  /** "owner/name". */
  readonly repository: string;
  /** The editor's commit, 40 hexadecimal characters. */
  readonly sha: string;
  readonly token: string;
}

const REPOSITORY = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const SHA = /^[0-9a-f]{40}$/;

export function checkTarget(target: Target): void {
  if (!REPOSITORY.test(target.repository))
    throw new Error("the repository name is not in the form owner/name");
  if (!SHA.test(target.sha))
    throw new Error("the commit is not a 40-character hexadecimal id");
  if (target.token === "") throw new Error("no token was given");
}

/** Posts each status in order; stops at the first one GitHub refuses. */
export async function postStatuses(
  statuses: readonly Status[],
  target: Target,
  fetchImpl: typeof fetch = fetch,
): Promise<void> {
  checkTarget(target);
  for (const status of statuses) {
    const response = await fetchImpl(
      `https://api.github.com/repos/${target.repository}/statuses/${target.sha}`,
      {
        method: "POST",
        headers: {
          accept: "application/vnd.github+json",
          authorization: `Bearer ${target.token}`,
          "content-type": "application/json",
          "x-github-api-version": "2022-11-28",
        },
        body: JSON.stringify(status),
        signal: AbortSignal.timeout(15_000),
      },
    );
    // Only the status code: the response could echo request details.
    if (!response.ok)
      throw new Error(
        `GitHub refused the "${status.context}" status (HTTP ${String(response.status)})`,
      );
  }
}
