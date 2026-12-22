// Which "Publishing help" commit statuses to post on an editor's change (#80),
// from how its CI run went and what its publishing report found. Staff read
// them on /admin/publishing-help/. All statuses of one run share its URL as
// target_url, so the page can tell them from an earlier run's on the same
// commit. None of them is a required check.
import {
  describeProblem,
  NOT_YOUR_CHANGE,
  READY,
  RUNNING,
  type FieldsByType,
} from "./messages.ts";
import type { Report } from "./report.ts";
import { CONTEXT } from "./context.ts";

/** The first status's context; the others add " (2)" to " (5)". */
export { CONTEXT };
/** At most this many statuses per run, so the list stays short. */
export const MAX_STATUSES = 5;

export interface Status {
  readonly context: string;
  readonly state: "pending" | "success" | "failure";
  readonly description: string;
  readonly target_url: string;
}

export type RunState =
  | { readonly event: "requested" }
  | {
      readonly event: "completed";
      /** The CI run's conclusion, such as "success" or "failure". */
      readonly conclusion: string;
      /** The checked report, or undefined if none could be read. */
      readonly report: Report | undefined;
    };

function context(index: number): string {
  return index === 0 ? CONTEXT : `${CONTEXT} (${String(index + 1)})`;
}

/** Plain reasons for the problems, without repeats, at most MAX_STATUSES. */
function reasons(report: Report, fieldsByType: FieldsByType): string[] {
  const unique = [
    ...new Set(
      report.problems.map((problem) => describeProblem(problem, fieldsByType)),
    ),
  ];
  if (unique.length <= MAX_STATUSES) return unique;
  const more = unique.length - (MAX_STATUSES - 1);
  return [
    ...unique.slice(0, MAX_STATUSES - 1),
    `And ${String(more)} more problems. Fix the ones above, save, and check this page again.`,
  ];
}

export function statusesFor(
  run: RunState,
  runUrl: string,
  fieldsByType: FieldsByType,
): Status[] {
  const one = (state: Status["state"], description: string): Status[] => [
    { context: CONTEXT, state, description, target_url: runUrl },
  ];
  if (run.event === "requested") return one("pending", RUNNING);
  if (run.conclusion === "success") return one("success", READY);
  const found =
    run.report === undefined ? [] : reasons(run.report, fieldsByType);
  if (found.length === 0) return one("failure", NOT_YOUR_CHANGE);
  return found.map((description, index) => ({
    context: context(index),
    state: "failure",
    description,
    target_url: runUrl,
  }));
}
