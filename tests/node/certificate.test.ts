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

  it("passes a trusted certificate with the warning period or more left", () => {
    expect(
      certificateProblem(
        { validTo: inDays(WARNING_DAYS), authorized: true },
        now,
      ),
    ).toBeUndefined();
    expect(
      certificateProblem(
        { validTo: "Jun 21 15:32:10 2027 GMT", authorized: true },
        now,
      ),
    ).toBeUndefined();
  });

  it("warns inside the warning period, with the date", () => {
    expect(
      certificateProblem(
        { validTo: inDays(WARNING_DAYS - 1), authorized: true },
        now,
      ),
    ).toBe(
      `the certificate expires in ${String(WARNING_DAYS - 1)} day(s), on 2027-01-12`,
    );
  });

  it("fails an expired certificate", () => {
    expect(
      certificateProblem({ validTo: inDays(-3), authorized: true }, now),
    ).toBe("the certificate expired on 2026-12-20");
  });

  it("fails an untrusted certificate with the reason", () => {
    expect(
      certificateProblem(
        {
          validTo: inDays(90),
          authorized: false,
          authorizationError: "ERR_TLS_CERT_ALTNAME_INVALID",
        },
        now,
      ),
    ).toBe("the certificate is not trusted (ERR_TLS_CERT_ALTNAME_INVALID)");
  });

  it("fails an expiry date it cannot read", () => {
    expect(certificateProblem({ validTo: "soon", authorized: true }, now)).toBe(
      `the certificate's expiry date could not be read ("soon")`,
    );
  });
});
