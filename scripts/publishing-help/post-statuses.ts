// Posts the "Publishing help" statuses on an editor's change (#80). Run only
// by .github/workflows/publishing-help.yml, with main's code, after CI on a
// cms/* branch starts or finishes. Settings come from the environment:
//   GITHUB_TOKEN      the workflow's token (statuses: write)
//   GITHUB_REPOSITORY owner/name
//   HEAD_SHA          the editor's commit
//   RUN_ID            the CI run's id
//   RUN_EVENT         "requested" or "completed"
//   RUN_CONCLUSION    the CI run's conclusion, when completed
//   REPORT_DIR        where the publishing-report artifact was downloaded
// Usage: node scripts/publishing-help/post-statuses.ts
import { checkTarget, postStatuses, readReport } from "./github.ts";
import { registeredFields } from "./messages.ts";
import { statusesFor, type RunState } from "./statuses.ts";

const env = (name: string): string => process.env[name] ?? "";

async function main(): Promise<void> {
  const target = {
    repository: env("GITHUB_REPOSITORY"),
    sha: env("HEAD_SHA"),
    token: env("GITHUB_TOKEN"),
  };
  checkTarget(target);
  const runId = env("RUN_ID");
  if (!/^\d{1,20}$/.test(runId)) throw new Error("RUN_ID is not a number");
  const event = env("RUN_EVENT");
  let run: RunState;
  if (event === "requested") run = { event };
  else if (event === "completed")
    run = {
      event,
      conclusion: env("RUN_CONCLUSION"),
      report:
        env("REPORT_DIR") === ""
          ? undefined
          : await readReport(env("REPORT_DIR")),
    };
  else throw new Error('RUN_EVENT must be "requested" or "completed"');

  const runUrl = `https://github.com/${target.repository}/actions/runs/${runId}`;
  const statuses = statusesFor(run, runUrl, registeredFields());
  await postStatuses(statuses, target);
  for (const status of statuses)
    console.log(`${status.context}: ${status.state}: ${status.description}`);
}

main().catch((error: unknown) => {
  console.error(
    `post-statuses: ${error instanceof Error ? error.message : String(error)}`,
  );
  process.exitCode = 1;
});
