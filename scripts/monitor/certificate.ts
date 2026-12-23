// Rules for the daily site check's certificate test (README, "Site
// monitoring"): the certificate must not expire within the warning period
// the Scope of Work asks for. Trust is checked by the TLS connection itself
// (scripts/check-certificate.ts), which refuses an untrusted certificate.

/** Days of warning before a certificate expires (SOW deliverable 2). */
export const WARNING_DAYS = 21;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days left until the certificate expires, rounded down. */
export function daysLeft(validTo: Date, now: Date): number {
  return Math.floor((validTo.getTime() - now.getTime()) / DAY_MS);
}

/** The problem with a certificate, or undefined when it is fine. */
export function certificateProblem(
  /** As Node's TLS socket gives it, for example "Jun 21 15:32:10 2027 GMT". */
  validTo: string,
  now: Date,
): string | undefined {
  const expires = new Date(validTo);
  if (Number.isNaN(expires.getTime())) {
    return `the certificate's expiry date could not be read ("${validTo}")`;
  }
  const left = daysLeft(expires, now);
  if (left < WARNING_DAYS) {
    return left < 0
      ? `the certificate expired on ${expires.toISOString().slice(0, 10)}`
      : `the certificate expires in ${String(left)} day(s), on ${expires.toISOString().slice(0, 10)}`;
  }
  return undefined;
}
