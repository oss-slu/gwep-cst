// Validates content/catalog.json and every session file in content/sessions/
// (relative to the folder it is run from), and checks them against each other.
// Pictures get their sizes and smaller copies from public/media first, as in
// the build (scripts/media/pictures.ts), so the schema checks what the site
// serves. Exits 1 if any problem is found. With --report <file>, it also
// writes what it found as a publishing report (#80, scripts/publishing-help).
// Usage: npm run validate-content [-- --report <file>]
import type { Dirent } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { catalogSchema } from "../src/content/catalog-schema.ts";
import { sessionSchema, type Session } from "../src/content/session-schema.ts";
import {
  checkCatalogAgainstSessions,
  checkSessionData,
  checkSessionSet,
  checkSessionText,
  formatProblem,
  type ContentProblem,
} from "../src/content/validate.ts";
import { readPictureSize, resolvePictures } from "./media/pictures.ts";
import {
  contentReportProblem,
  type ContentProblemSource,
} from "./publishing-help/content-report.ts";
import type { Report, ReportProblem } from "./publishing-help/report.ts";

const folder = "content/sessions";
const reportFlag = process.argv.indexOf("--report");
const reportFile = reportFlag === -1 ? undefined : process.argv[reportFlag + 1];
if (reportFlag !== -1 && reportFile === undefined) {
  console.error("validate-content: --report needs a file name");
  process.exit(2);
}
const catalogFile = "content/catalog.json";

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

// Every *.json entry counts, whatever it is: Vite's session glob also picks up
// symbolic links, so anything that is not a regular file is reported, never
// skipped.
async function sessionEntries(): Promise<Dirent[]> {
  const entries = await readdir(folder, { withFileTypes: true });
  return entries
    .filter((entry) => entry.name.endsWith(".json"))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function notARegularFile(entry: Dirent): string {
  return entry.isSymbolicLink()
    ? "Session files must be regular files, not symbolic links"
    : "Session files must be regular files";
}

let entries: Dirent[];
try {
  entries = await sessionEntries();
} catch (error) {
  console.error(
    `validate-content: cannot read session folder "${folder}": ${describe(error)}`,
  );
  process.exit(1);
}

const problems: ContentProblem[] = [];
const reportProblems: ReportProblem[] = [];
const sessions: { file: string; session: Session }[] = [];
const dataByFile = new Map<string, unknown>();

/** Records problems for the printed list and for the publishing report. */
function add(found: readonly ContentProblem[], source: ContentProblemSource) {
  problems.push(...found);
  reportProblems.push(
    ...found.map((problem) => contentReportProblem(problem, source)),
  );
}
const unreadable: ContentProblemSource = { sessionData: undefined };

for (const entry of entries) {
  const file = join(folder, entry.name);
  if (!entry.isFile()) {
    add([{ file, path: "", message: notARegularFile(entry) }], unreadable);
    continue;
  }
  let text: string;
  try {
    text = await readFile(file, "utf8");
  } catch (error) {
    add(
      [{ file, path: "", message: `Cannot read file: ${describe(error)}` }],
      unreadable,
    );
    continue;
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    // Node's parser message includes the line and column when it knows them.
    add(
      [{ file, path: "", message: `Not valid JSON: ${describe(error)}` }],
      unreadable,
    );
    continue;
  }
  const pictures = resolvePictures(data, (src) =>
    readPictureSize(process.cwd(), src),
  );
  if (pictures.problems.length > 0) {
    // Fix the pictures first: the schema would only repeat that their sizes
    // are missing.
    add(
      pictures.problems.map((problem) => ({ file, ...problem })),
      { sessionData: data, picture: true },
    );
    continue;
  }
  const result = checkSessionData(file, pictures.data, sessionSchema);
  dataByFile.set(file, data);
  if (result.ok) sessions.push({ file, session: result.session });
  else add(result.problems, { sessionData: data });
}
for (const problem of checkSessionSet(sessions))
  add([problem], { sessionData: dataByFile.get(problem.file) });

// The catalog goes through the same JSON and schema checks as a session file.
let catalogText: string | undefined;
try {
  catalogText = await readFile(catalogFile, "utf8");
} catch (error) {
  add(
    [
      {
        file: catalogFile,
        path: "",
        message: `Cannot read file: ${describe(error)}`,
      },
    ],
    { sessionData: undefined, catalog: true },
  );
}
if (catalogText !== undefined) {
  const catalog = checkSessionText(catalogFile, catalogText, catalogSchema);
  if (catalog.ok) {
    add(
      checkCatalogAgainstSessions(
        catalogFile,
        catalog.session,
        entries.map((entry) => join(folder, entry.name)),
        sessions,
      ),
      { sessionData: undefined, catalog: true },
    );
  } else {
    add(catalog.problems, { sessionData: undefined, catalog: true });
  }
}

for (const problem of problems) console.error(formatProblem(problem));
if (reportFile !== undefined) {
  const report: Report = { version: 1, problems: reportProblems };
  await writeFile(reportFile, `${JSON.stringify(report, null, 2)}\n`);
}
const count = `${String(entries.length)} session file${entries.length === 1 ? "" : "s"}`;
if (problems.length > 0) {
  console.error(
    `\nvalidate-content: ${String(problems.length)} problem(s) in ${count}.`,
  );
  process.exitCode = 1;
} else {
  console.log(
    `validate-content: ${count} in ${folder} and ${catalogFile}, no problems.`,
  );
}
