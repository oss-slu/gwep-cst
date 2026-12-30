// @vitest-environment node
import { execFile } from "node:child_process";
import {
  chmod,
  copyFile,
  cp,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  parseReport,
  type ReportProblem,
} from "../../scripts/publishing-help/report.ts";

// The script always checks content/sessions/ in the folder it runs from, so
// each case runs it from its own small project folder.
const SCRIPT = fileURLToPath(
  new URL("../../scripts/validate-content.ts", import.meta.url),
);
const SESSIONS = "content/sessions";

function fixture(name: string): string {
  return fileURLToPath(
    new URL(`../fixtures/sessions/${name}`, import.meta.url),
  );
}

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

function runValidator(
  cwd: string,
  args: readonly string[] = [],
): Promise<RunResult> {
  return new Promise((resolve) => {
    execFile("node", [SCRIPT, ...args], { cwd }, (error, stdout, stderr) => {
      const code =
        error === null ? 0 : typeof error.code === "number" ? error.code : 1;
      resolve({ code, stdout, stderr });
    });
  });
}

/** Runs a test in a temporary project folder and always removes it. */
async function inTempProject(
  test: (project: string) => Promise<void>,
): Promise<void> {
  const project = await mkdtemp(join(tmpdir(), "validate-content-"));
  try {
    await test(project);
  } finally {
    await rm(project, { recursive: true, force: true });
  }
}

describe("validate-content", () => {
  it("passes valid sessions that use the registered slide types", async () => {
    const result = await runValidator(fixture("valid"));
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("2 session files in content/sessions");
    expect(result.stderr).toBe("");
  });

  it("rejects slides of unregistered types; there is no fallback schema", async () => {
    const result = await runValidator(fixture("unregistered-types"));
    const registered =
      "Registered types: title, calendar-day, calendar-month, calendar-year, weather, reveal, sounds";
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      `${SESSIONS}/childhood.json: slides[0].type: Unknown slide type "no-such-slide-type". ${registered}`,
    );
    expect(result.stderr).toContain(
      `${SESSIONS}/orientation.json: slides[1].type: Unknown slide type "not-a-slide-type". ${registered}`,
    );
  });

  it("reports invalid session fields with their file and path", async () => {
    const result = await runValidator(fixture("invalid-fields"));
    const file = `${SESSIONS}/orientation.json`;
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`${file}: number: `);
    expect(result.stderr).toContain(`${file}: Unrecognized key: "titel"`);
  });

  it("reports invalid data for a registered slide type at its field path", async () => {
    const result = await runValidator(fixture("invalid-slide"));
    const file = `${SESSIONS}/orientation.json`;
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      `${file}: slides[0].heading: Heading must not be empty`,
    );
    expect(result.stderr).toContain(
      `${file}: slides[1]: Unrecognized key: "date"`,
    );
    expect(result.stderr).toContain(
      `${file}: slides[2].id: Slide id must use lowercase letters, digits and single hyphens`,
    );
  });

  it("reports duplicate slide ids", async () => {
    const result = await runValidator(fixture("duplicate-ids"));
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      `${SESSIONS}/orientation.json: slides[1].id: Slide id "day" is used more than once`,
    );
  });

  it("reports a level slide out of order at its level (#132)", async () => {
    const result = await runValidator(fixture("misplaced-level"));
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      `${SESSIONS}/orientation.json: slides[2].level: This slide's level comes after a higher level. Put all Level 1 slides first, then Level 2, then Level 3`,
    );
  });

  it("reports malformed JSON with the line and column on Node 24", async () => {
    const result = await runValidator(fixture("malformed"));
    expect(result.code).toBe(1);
    expect(result.stderr).toMatch(
      /content\/sessions\/broken\.json: Not valid JSON: .*\(line 4 column 3\)/,
    );
  });

  it("reports problems across files", async () => {
    const result = await runValidator(fixture("set-problems"));
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      `${SESSIONS}/copy.json: slug: Slug "orientation" must match the file name "copy"`,
    );
    expect(result.stderr).toContain(
      `${SESSIONS}/orientation.json: number: Session number 9 is also used by ${SESSIONS}/copy.json`,
    );
  });

  it("checks the catalog against the session files", async () => {
    const result = await runValidator(fixture("catalog-problems"));
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      `${SESSIONS}/orientation.json: number: Session number 3 does not match number 9 for "orientation" in content/catalog.json`,
    );
    expect(result.stderr).toContain(
      'content/catalog.json: sessions[0].available: Session "childhood" is marked available but has no file childhood.json',
    );
  });

  it("fails when the catalog is missing and names it", async () => {
    await inTempProject(async (project) => {
      await mkdir(join(project, SESSIONS), { recursive: true });
      const result = await runValidator(project);
      expect(result.code).toBe(1);
      expect(result.stderr).toContain(
        "content/catalog.json: Cannot read file: ENOENT",
      );
    });
  });

  it("reports catalog schema problems at their path", async () => {
    await inTempProject(async (project) => {
      await mkdir(join(project, SESSIONS), { recursive: true });
      await writeFile(
        join(project, "content/catalog.json"),
        JSON.stringify({ sessions: [] }),
      );
      const result = await runValidator(project);
      expect(result.code).toBe(1);
      expect(result.stderr).toContain(
        "content/catalog.json: sessions: The catalog must list all 14 sessions",
      );
    });
  });

  it("reads picture sizes from the files and explains pictures that cannot be used", async () => {
    await inTempProject(async (project) => {
      // The real content and its pictures.
      for (const folder of ["content", "public/media"]) {
        await cp(folder, join(project, folder), { recursive: true });
      }
      expect((await runValidator(project)).code).toBe(0);

      const file = join(project, SESSIONS, "orientation.json");
      const session = JSON.parse(await readFile(file, "utf8")) as {
        slides: { image?: Record<string, unknown> }[];
      };
      const [first, second] = session.slides.flatMap((slide, index) =>
        slide.image === undefined ? [] : [{ slide, index }],
      );
      if (first?.slide.image === undefined || second?.slide.image === undefined)
        throw new Error("Orientation needs two pictures for this test");
      first.slide.image.width = 1200;
      first.slide.image.variants = [];
      second.slide.image.src = "/media/orientation/missing.png";
      await writeFile(file, JSON.stringify(session));

      const result = await runValidator(project);
      expect(result.code).toBe(1);
      const at = (index: number) =>
        `${SESSIONS}/orientation.json: slides[${String(index)}].image`;
      expect(result.stderr).toContain(
        `${at(first.index)}.width: Remove "width": picture sizes and smaller copies now come from the picture file`,
      );
      expect(result.stderr).toContain(
        `${at(first.index)}.variants: Remove "variants": picture sizes and smaller copies now come from the picture file`,
      );
      expect(result.stderr).toContain(
        `${at(second.index)}.src: /media/orientation/missing.png could not be read as a picture. Upload it again as a JPEG, PNG, WebP or AVIF file`,
      );
    });
  });

  it("passes an existing empty folder", async () => {
    const result = await runValidator(fixture("empty"));
    expect(result.code).toBe(0);
    expect(result.stdout).toContain("0 session files in content/sessions");
  });

  it("fails when the session folder is missing and names it", async () => {
    await inTempProject(async (project) => {
      const result = await runValidator(project);
      expect(result.code).toBe(1);
      expect(result.stderr).toContain(
        `cannot read session folder "${SESSIONS}"`,
      );
      expect(result.stderr).toContain("ENOENT");
    });
  });

  it("fails when the session folder is unreadable and names it", async (context) => {
    await inTempProject(async (project) => {
      const folder = join(project, SESSIONS);
      await mkdir(folder, { recursive: true });
      await chmod(folder, 0o000);
      try {
        const stillReadable = await readdir(folder).then(
          () => true,
          () => false,
        );
        if (stillReadable) {
          context.skip(
            "Removing permissions has no effect for this account (for example root)",
          );
        }
        const result = await runValidator(project);
        expect(result.code).toBe(1);
        expect(result.stderr).toContain(
          `cannot read session folder "${SESSIONS}"`,
        );
        expect(result.stderr).toContain("EACCES");
      } finally {
        await chmod(folder, 0o700);
      }
    });
  });

  it("rejects a symbolic link named like a session file", async () => {
    await inTempProject(async (project) => {
      const folder = join(project, SESSIONS);
      await mkdir(folder, { recursive: true });
      const target = join(project, "outside.txt");
      await copyFile(
        join(fixture("valid"), SESSIONS, "orientation.json"),
        target,
      );
      await symlink(target, join(folder, "orientation.json"));

      const result = await runValidator(project);

      expect(result.code).toBe(1);
      expect(result.stderr).toContain(
        `${SESSIONS}/orientation.json: Session files must be regular files, not symbolic links`,
      );
    });
  });

  it("rejects a folder named like a session file", async () => {
    await inTempProject(async (project) => {
      await mkdir(join(project, SESSIONS, "orientation.json"), {
        recursive: true,
      });

      const result = await runValidator(project);

      expect(result.code).toBe(1);
      expect(result.stderr).toContain(
        `${SESSIONS}/orientation.json: Session files must be regular files`,
      );
    });
  });
});

describe("validate-content --report (#80)", () => {
  /** Runs the validator on a fixture and reads its report as main's code does. */
  async function reportFor(
    name: string,
  ): Promise<{ code: number; problems: ReportProblem[] }> {
    const folder = await mkdtemp(join(tmpdir(), "content-report-"));
    try {
      const file = join(folder, "report.json");
      const result = await runValidator(fixture(name), ["--report", file]);
      const report = parseReport(await readFile(file, "utf8"));
      if (report === undefined) throw new Error("the report was not accepted");
      return { code: result.code, problems: report.problems };
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }
  const codes = (problems: ReportProblem[]) =>
    problems.map((problem) => problem.code);

  it("writes an empty report for valid content", async () => {
    expect(await reportFor("valid")).toEqual({ code: 0, problems: [] });
  });

  it("reports each slide problem by slide number, id, type and field", async () => {
    const { code, problems } = await reportFor("invalid-slide");
    expect(code).toBe(1);
    expect(problems).toContainEqual(
      expect.objectContaining({ code: "field", field: "heading" }) as unknown,
    );
    const slideId = problems.find((problem) => problem.code === "slide-id");
    expect(slideId?.slide?.number).toBe(3);
  });

  it("names duplicate slide ids, misplaced levels, unreadable files and catalog problems", async () => {
    expect((await reportFor("duplicate-ids")).problems).toEqual([
      {
        kind: "content",
        code: "slide-id",
        slide: { number: 2, id: "day", type: "calendar-month" },
        field: "id",
      },
    ]);
    expect((await reportFor("misplaced-level")).problems).toEqual([
      {
        kind: "content",
        code: "slide-level",
        slide: { number: 3, id: "easier", type: "title" },
        field: "level",
      },
    ]);
    expect(codes((await reportFor("malformed")).problems)).toContain(
      "unreadable",
    );
    const catalog = codes((await reportFor("catalog-problems")).problems);
    expect(catalog.length).toBeGreaterThan(0);
    expect(new Set(catalog)).toEqual(new Set(["session-details"]));
  });

  it("needs a file name after --report", async () => {
    const result = await runValidator(fixture("valid"), ["--report"]);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain("--report needs a file name");
  });
});
