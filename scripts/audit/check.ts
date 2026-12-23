// The dependency audit gate: every high or critical advisory fails, unless
// audit-exceptions.json lists it with the exact package path it comes
// through and a date it expires. Anything unexpected fails, so a new
// finding, a stale exception or unreadable audit output can never pass.
import { z } from "zod/mini";

const BLOCKING = new Set(["high", "critical"]);
const ADVISORY_ID = /^GHSA(-[23456789cfghjmpqrvwx]{4}){3}$/;

const advisorySchema = z.object({
  url: z.string(),
  severity: z.string(),
  title: z.string(),
});

const vulnerabilitySchema = z.object({
  name: z.string(),
  isDirect: z.boolean(),
  via: z.array(z.union([z.string(), advisorySchema])),
});

const auditSchema = z.object({
  auditReportVersion: z.literal(2),
  vulnerabilities: z.record(z.string(), vulnerabilitySchema),
});

const exceptionSchema = z.strictObject({
  advisory: z.string().check(z.regex(ADVISORY_ID)),
  path: z.array(z.string()).check(z.minLength(2)),
  reason: z.string().check(z.minLength(20)),
  expires: z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/)),
});

export const exceptionsSchema = z.array(exceptionSchema);

export type AuditException = z.infer<typeof exceptionSchema>;
type Audit = z.infer<typeof auditSchema>;

/** One high or critical advisory, on the package it was reported for. */
interface Finding {
  readonly advisory: string;
  readonly title: string;
  readonly paths: readonly string[];
}

/** Reads `npm audit --json` output; throws when it is not a v2 report. */
export function parseAudit(text: string): Audit {
  return auditSchema.parse(JSON.parse(text));
}

/** Reads audit-exceptions.json; throws on any unknown or malformed entry. */
export function parseExceptions(text: string): AuditException[] {
  return exceptionsSchema.parse(JSON.parse(text));
}

/** Every chain from a direct dependency down to `name`, as "a > b > name". */
function pathsTo(
  audit: Audit,
  name: string,
  seen: readonly string[] = [],
): string[] {
  const here = [...seen, name];
  const parents = Object.values(audit.vulnerabilities).filter((v) =>
    v.via.includes(name),
  );
  const entry = audit.vulnerabilities[name];
  const own = entry?.isDirect === true ? [[...here].reverse().join(" > ")] : [];
  return [
    ...own,
    ...parents
      .filter((p) => !here.includes(p.name))
      .flatMap((p) => pathsTo(audit, p.name, here)),
  ];
}

function blockingFindings(audit: Audit): Finding[] {
  return Object.values(audit.vulnerabilities).flatMap((entry) =>
    entry.via.flatMap((via) => {
      if (typeof via === "string" || !BLOCKING.has(via.severity)) return [];
      const advisory = via.url.split("/").at(-1) ?? via.url;
      return [
        { advisory, title: via.title, paths: pathsTo(audit, entry.name) },
      ];
    }),
  );
}

/**
 * The reasons the audit fails, or an empty list when it passes. `today` is
 * an ISO date (YYYY-MM-DD); an exception is valid up to and including its
 * expiry date.
 */
export function auditProblems(
  audit: Audit,
  exceptions: readonly AuditException[],
  today: string,
): string[] {
  const problems: string[] = [];
  const used = new Set<AuditException>();
  for (const finding of blockingFindings(audit)) {
    const exception = exceptions.find((e) => e.advisory === finding.advisory);
    const allowed = exception?.path.join(" > ");
    const elsewhere = finding.paths.filter((p) => p !== allowed);
    if (exception === undefined) {
      problems.push(
        `${finding.advisory} (${finding.title}) through ${finding.paths.join(", ")}`,
      );
      continue;
    }
    used.add(exception);
    if (exception.expires < today) {
      problems.push(
        `${finding.advisory}: the exception expired on ${exception.expires}. Check for a fix, or renew it with a reason.`,
      );
    }
    if (elsewhere.length > 0 || finding.paths.length === 0) {
      problems.push(
        `${finding.advisory} also comes through ${elsewhere.join(", ") || "an unknown path"}, which the exception does not cover.`,
      );
    }
  }
  for (const exception of exceptions) {
    if (!used.has(exception)) {
      problems.push(
        `${exception.advisory} is no longer reported. Remove its exception from audit-exceptions.json.`,
      );
    }
  }
  return problems;
}
