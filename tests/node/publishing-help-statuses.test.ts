// @vitest-environment node
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  checkTarget,
  postStatuses,
  readReport,
} from "../../scripts/publishing-help/github.ts";
import {
  NOT_YOUR_CHANGE,
  READY,
  registeredFields,
  RUNNING,
} from "../../scripts/publishing-help/messages.ts";
import type { Report } from "../../scripts/publishing-help/report.ts";
import {
  CONTEXT,
  MAX_STATUSES,
  statusesFor,
} from "../../scripts/publishing-help/statuses.ts";

const fields = registeredFields();
const RUN = "https://github.com/oss-slu/gwep-cst/actions/runs/1";
const report = (count: number): Report => ({
  version: 1,
  problems: Array.from({ length: count }, (_, index) => ({
    kind: "media" as const,
    code: "too-large" as const,
    media: "picture" as const,
    slide: { number: index + 1, id: `slide-${String(index + 1)}` },
  })),
});

describe("statusesFor (#80)", () => {
  it("says the checks are running when CI starts", () => {
    expect(statusesFor({ event: "requested" }, RUN, fields)).toEqual([
      {
        context: CONTEXT,
        state: "pending",
        description: RUNNING,
        target_url: RUN,
      },
    ]);
  });

  it("says the change can be published when CI passed", () => {
    expect(
      statusesFor(
        { event: "completed", conclusion: "success", report: report(0) },
        RUN,
        fields,
      ),
    ).toEqual([
      {
        context: CONTEXT,
        state: "success",
        description: READY,
        target_url: RUN,
      },
    ]);
  });

  it("gives one plain reason per content problem, all from the same run", () => {
    const statuses = statusesFor(
      { event: "completed", conclusion: "failure", report: report(2) },
      RUN,
      fields,
    );
    expect(statuses.map((status) => status.context)).toEqual([
      CONTEXT,
      `${CONTEXT} (2)`,
    ]);
    expect(statuses[1]).toEqual({
      context: `${CONTEXT} (2)`,
      state: "failure",
      description:
        "Slide 2 (slide-2): the picture is larger than 2 MB. Make it smaller and upload it again.",
      target_url: RUN,
    });
  });

  it("keeps the list short and says how many more problems there are", () => {
    const statuses = statusesFor(
      { event: "completed", conclusion: "failure", report: report(9) },
      RUN,
      fields,
    );
    expect(statuses).toHaveLength(MAX_STATUSES);
    expect(statuses[MAX_STATUSES - 1]?.description).toBe(
      "And 5 more problems. Fix the ones above, save, and check this page again.",
    );
  });

  it.each([
    ["failed with no content problem", "failure", report(0)],
    ["failed with no readable report", "failure", undefined],
    ["was cancelled", "cancelled", undefined],
    ["timed out", "timed_out", report(0)],
  ])(
    "says it is not the editor's change when CI %s",
    (_name, conclusion, found) => {
      expect(
        statusesFor(
          { event: "completed", conclusion, report: found },
          RUN,
          fields,
        ),
      ).toEqual([
        {
          context: CONTEXT,
          state: "failure",
          description: NOT_YOUR_CHANGE,
          target_url: RUN,
        },
      ]);
    },
  );

  it("never posts under the name of a required check", () => {
    const required = new Set(["checks", "e2e", "audit", "secrets"]);
    const all = [
      ...statusesFor({ event: "requested" }, RUN, fields),
      ...statusesFor(
        { event: "completed", conclusion: "failure", report: report(20) },
        RUN,
        fields,
      ),
    ];
    for (const status of all) {
      expect(required.has(status.context)).toBe(false);
      expect(status.context.startsWith(CONTEXT)).toBe(true);
    }
  });
});

describe("readReport (#80)", () => {
  let folder: string;
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "publishing-report-"));
  });
  afterEach(async () => {
    await rm(folder, { recursive: true, force: true });
  });

  it("joins the content and media parts", async () => {
    await writeFile(join(folder, "content.json"), JSON.stringify(report(1)));
    await writeFile(join(folder, "media.json"), JSON.stringify(report(2)));
    expect((await readReport(folder))?.problems).toHaveLength(3);
  });

  it("leaves out a part that is not a valid report", async () => {
    await writeFile(
      join(folder, "content.json"),
      '{"version":1,"problems":[{"kind":"x"}]}',
    );
    await writeFile(join(folder, "media.json"), JSON.stringify(report(1)));
    expect((await readReport(folder))?.problems).toHaveLength(1);
  });

  it("never reads a part over the size limit", async () => {
    await writeFile(join(folder, "content.json"), " ".repeat(70_000));
    expect(await readReport(folder)).toBeUndefined();
  });

  it("is undefined when no part can be read", async () => {
    expect(await readReport(folder)).toBeUndefined();
  });
});

describe("postStatuses (#80)", () => {
  const target = {
    repository: "oss-slu/gwep-cst",
    sha: "a".repeat(40),
    token: "test-token",
  };
  const status = {
    context: CONTEXT,
    state: "pending" as const,
    description: RUNNING,
    target_url: RUN,
  };

  it("posts each status to the commit", async () => {
    const calls: { url: string; body: unknown }[] = [];
    await postStatuses([status, status], target, (url, init) => {
      const body = typeof init?.body === "string" ? init.body : "";
      const href = url instanceof Request ? url.url : url.toString();
      calls.push({ url: href, body: JSON.parse(body) as unknown });
      return Promise.resolve(new Response(null, { status: 201 }));
    });
    expect(calls).toHaveLength(2);
    expect(calls[0]).toEqual({
      url: `https://api.github.com/repos/oss-slu/gwep-cst/statuses/${"a".repeat(40)}`,
      body: status,
    });
  });

  it("reports a refusal by its status code only", async () => {
    await expect(
      postStatuses([status], target, () =>
        Promise.resolve(new Response("secret details", { status: 403 })),
      ),
    ).rejects.toThrow('GitHub refused the "Publishing help" status (HTTP 403)');
  });

  it.each([
    ["a repository name with a path", { ...target, repository: "a/b/../c" }],
    ["a commit that is not an id", { ...target, sha: "main" }],
    ["no token", { ...target, token: "" }],
  ])("refuses %s before any request", (_name, bad) => {
    expect(() => {
      checkTarget(bad);
    }).toThrow();
  });
});
