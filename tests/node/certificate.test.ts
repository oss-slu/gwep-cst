import { describe, expect, it } from "vitest";
import {
  certificateProblem,
  daysLeft,
  WARNING_DAYS,
} from "../../scripts/monitor/certificate.ts";

const now = new Date("2026-12-23T12:00:00Z");
const inDays = (days: number) =>
  new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toUTCString();

describe("certificate check", () => {
  it("counts whole days left, rounded down", () => {
    expect(daysLeft(new Date("2026-12-24T11:59:59Z"), now)).toBe(0);
    expect(daysLeft(new Date("2026-12-24T12:00:00Z"), now)).toBe(1);
    expect(daysLeft(new Date("2026-12-22T12:00:00Z"), now)).toBe(-1);
  });

  it("passes a certificate with the warning period or more left", () => {
    expect(certificateProblem(inDays(WARNING_DAYS), now)).toBeUndefined();
    expect(certificateProblem("Jun 21 15:32:10 2027 GMT", now)).toBeUndefined();
  });

  it("warns inside the warning period, with the date", () => {
    expect(certificateProblem(inDays(WARNING_DAYS - 1), now)).toBe(
      `the certificate expires in ${String(WARNING_DAYS - 1)} day(s), on 2027-01-12`,
    );
  });

  it("fails an expired certificate", () => {
    expect(certificateProblem(inDays(-3), now)).toBe(
      "the certificate expired on 2026-12-20",
    );
  });

  it("fails an expiry date it cannot read", () => {
    expect(certificateProblem("soon", now)).toBe(
      `the certificate's expiry date could not be read ("soon")`,
    );
  });
});
