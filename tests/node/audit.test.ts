// @vitest-environment node
import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import {
  auditProblems,
  parseAudit,
  parseExceptions,
  type AuditException,
} from "../../scripts/audit/check.ts";

const HIGH = "GHSA-42h4-gpjh-8xhf";
const OTHER = "GHSA-67qx-9g9r-35qr";
const PATH = ["@sveltia/cms", "svgo", "css-select", "domutils"];
const TODAY = "2026-12-22";

function advisory(id: string, severity = "high") {
  return {
    source: 1,
    name: "domutils",
    title: `advisory ${id}`,
    url: `https://github.com/advisories/${id}`,
    severity,
    range: "<=4.0.2",
  };
}

/** The shape npm audit --json reported for the svgo chain on 2026-12-22. */
function svgoAudit(advisories: object[], extra: object = {}) {
  return parseAudit(
    JSON.stringify({
      auditReportVersion: 2,
      vulnerabilities: {
        "@sveltia/cms": { name: "@sveltia/cms", isDirect: true, via: ["svgo"] },
        svgo: { name: "svgo", isDirect: false, via: ["css-select"] },
        "css-select": {
          name: "css-select",
          isDirect: false,
          via: ["domutils"],
        },
        domutils: { name: "domutils", isDirect: false, via: advisories },
        ...extra,
      },
      metadata: {},
    }),
  );
}

function exception(overrides: Partial<AuditException> = {}): AuditException {
  return {
    advisory: HIGH,
    path: PATH,
    reason: "Only reachable through svgo, which our editor never runs.",
    expires: "2027-03-22",
    ...overrides,
  };
}

describe("auditProblems", () => {
  it("passes when every high advisory has a matching exception", () => {
    expect(
      auditProblems(svgoAudit([advisory(HIGH)]), [exception()], TODAY),
    ).toEqual([]);
  });

  it("ignores moderate and low advisories", () => {
    const audit = svgoAudit([advisory(HIGH), advisory(OTHER, "moderate")]);
    expect(auditProblems(audit, [exception()], TODAY)).toEqual([]);
  });

  it("fails on a high or critical advisory with no exception", () => {
    const audit = svgoAudit([advisory(HIGH), advisory(OTHER, "critical")]);
    expect(auditProblems(audit, [exception()], TODAY)).toEqual([
      `${OTHER} (advisory ${OTHER}) through @sveltia/cms > svgo > css-select > domutils`,
    ]);
  });

  it("accepts an exception on its expiry date and fails the day after", () => {
    const audit = svgoAudit([advisory(HIGH)]);
    expect(
      auditProblems(audit, [exception({ expires: TODAY })], TODAY),
    ).toEqual([]);
    expect(
      auditProblems(audit, [exception({ expires: "2026-12-21" })], TODAY),
    ).toEqual([
      `${HIGH}: the exception expired on 2026-12-21. Check for a fix, or renew it with a reason.`,
    ]);
  });

  it("fails when the advisory also comes through another package", () => {
    const audit = svgoAudit([advisory(HIGH)], {
      cheerio: { name: "cheerio", isDirect: true, via: ["domutils"] },
    });
    expect(auditProblems(audit, [exception()], TODAY)).toEqual([
      `${HIGH} also comes through cheerio > domutils, which the exception does not cover.`,
    ]);
  });

  it("fails when the exception names a different path", () => {
    const audit = svgoAudit([advisory(HIGH)]);
    const wrong = exception({ path: ["other", "domutils"] });
    expect(auditProblems(audit, [wrong], TODAY)).toEqual([
      `${HIGH} also comes through @sveltia/cms > svgo > css-select > domutils, which the exception does not cover.`,
    ]);
  });

  it("fails on an exception that no longer matches anything", () => {
    const audit = svgoAudit([advisory(HIGH)]);
    expect(
      auditProblems(
        audit,
        [exception(), exception({ advisory: OTHER })],
        TODAY,
      ),
    ).toEqual([
      `${OTHER} is no longer reported. Remove its exception from audit-exceptions.json.`,
    ]);
  });

  it("fails when no direct dependency leads to the advisory", () => {
    const audit = parseAudit(
      JSON.stringify({
        auditReportVersion: 2,
        vulnerabilities: {
          domutils: {
            name: "domutils",
            isDirect: false,
            via: [advisory(HIGH)],
          },
        },
      }),
    );
    expect(auditProblems(audit, [exception()], TODAY)).toEqual([
      `${HIGH} also comes through an unknown path, which the exception does not cover.`,
    ]);
  });
});

describe("parseAudit", () => {
  it.each([
    ["not JSON", "npm ERR! network"],
    ["an npm error report", JSON.stringify({ error: { code: "ENOTFOUND" } })],
    [
      "an old report format",
      JSON.stringify({ auditReportVersion: 1, vulnerabilities: {} }),
    ],
    [
      "a malformed advisory",
      JSON.stringify({
        auditReportVersion: 2,
        vulnerabilities: {
          x: { name: "x", isDirect: true, via: [{ url: 1 }] },
        },
      }),
    ],
  ])("throws on %s", (_name, text) => {
    expect(() => parseAudit(text)).toThrow();
  });
});

describe("parseExceptions", () => {
  it.each([
    ["an unknown field", { ...exception(), approvedBy: "someone" }],
    ["a bad advisory id", exception({ advisory: "CVE-2026-1" })],
    ["a one-package path", exception({ path: ["domutils"] })],
    ["a short reason", exception({ reason: "fine" })],
    ["a date that is not ISO", exception({ expires: "22/03/2027" })],
  ])("rejects %s", (_name, entry) => {
    expect(() => parseExceptions(JSON.stringify([entry]))).toThrow();
  });

  it("reads the project's audit-exceptions.json", async () => {
    const text = await readFile(
      new URL("../../audit-exceptions.json", import.meta.url),
      "utf8",
    );
    expect(parseExceptions(text).map((e) => e.advisory)).toEqual([HIGH, OTHER]);
  });
});
