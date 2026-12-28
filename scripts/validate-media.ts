// Checks every file under public/media (relative to the folder it is run
// from) against the media rules in docs/design/M0_DESIGN.md §4.1, and that
// every /media/ path in content/sessions/*.json is one of the files that
// passed. Exits 1 on any problem. It runs at build time only; the viewer
// never runs it. With --report <file>, it also writes what it found as a
// publishing report (#80, scripts/publishing-help).
// Usage: npm run validate-media [-- --report <file>]
import type { Dirent } from "node:fs";
import { readdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  checkAudible,
  checkAudioStreams,
  checkDuration,
  checkLoudness,
  checkPixels,
  checkSize,
  classifyPath,
  imageDimensions,
  imageFormatOf,
  type AudioFormat,
  type MediaType,
} from "./media/rules.ts";
import { soundCopyFile } from "./media/sounds.ts";
import {
  checkTools,
  decodeImage,
  measureLoudness,
  probeAudio,
} from "./media/tools.ts";
import {
  mediaReportProblem,
  type MediaFinding,
  type MediaUse,
} from "./publishing-help/media-report.ts";
import { slidePlace } from "./publishing-help/places.ts";
import type { MediaCode, Report } from "./publishing-help/report.ts";

const MEDIA = "public/media";
const SESSIONS = "content/sessions";

const reportFlag = process.argv.indexOf("--report");
const reportFile = reportFlag === -1 ? undefined : process.argv[reportFlag + 1];
if (reportFlag !== -1 && reportFile === undefined) {
  console.error("validate-media: --report needs a file name");
  process.exit(2);
}

/** Problems with files under public/media, printed with where each is used. */
const fileProblems: { readonly file: string; readonly message: string }[] = [];
/** Problems with references in session files. */
const problems: string[] = [];
const warnings: string[] = [];
const findings: MediaFinding[] = [];
const report = (file: string, message: string, code: MediaCode) => {
  fileProblems.push({ file, message });
  findings.push({ file, code });
};

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Every entry under public/media, depth first, with its path relative to it. */
async function walk(
  folder: string,
  relative = "",
): Promise<{ entry: Dirent; relative: string }[]> {
  const entries = await readdir(folder, { withFileTypes: true });
  const found: { entry: Dirent; relative: string }[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const path = relative === "" ? entry.name : `${relative}/${entry.name}`;
    if (entry.isDirectory())
      found.push(...(await walk(join(folder, entry.name), path)));
    else found.push({ entry, relative: path });
  }
  return found;
}

async function mediaEntries() {
  try {
    return await walk(MEDIA);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

/** Every string at a "src" key in a session file: picture and sound paths. */
function mediaReferences(
  value: unknown,
  path = "",
): { path: string; src: string }[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      mediaReferences(item, `${path}[${String(index)}]`),
    );
  }
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, item]) => {
    const here = path === "" ? key : `${path}.${key}`;
    if (key === "src" && typeof item === "string")
      return [{ path: here, src: item }];
    return mediaReferences(item, here);
  });
}

const entries = await mediaEntries();
const checks: ({ readonly file: string } & MediaType)[] = [];
for (const { entry, relative } of entries) {
  const file = `${MEDIA}/${relative}`;
  if (!entry.isFile()) {
    report(
      file,
      entry.isSymbolicLink()
        ? "media must be regular files, not symbolic links"
        : "media must be regular files",
      "unreadable",
    );
    continue;
  }
  const kind = classifyPath(relative);
  if (!kind.ok) {
    report(file, kind.message, "wrong-type");
    continue;
  }
  checks.push({ file, ...kind });
}

/**
 * A sound staff uploaded must be one usable recording, at most a minute
 * long, with sound in it. Its loudness does not matter: the build makes the
 * copy the site plays at -16 LUFS (#62), and that copy is what is measured.
 */
async function checkSound(file: string, format: AudioFormat): Promise<void> {
  const probe = await probeAudio(file);
  const streamProblems = checkAudioStreams(
    format,
    probe.container,
    probe.streams,
  );
  for (const message of streamProblems) report(file, message, "sound-format");
  if (streamProblems.length > 0) return;
  if (probe.duration === undefined) {
    report(
      file,
      "its length could not be read; it may be damaged",
      "unreadable",
    );
    return;
  }
  const tooLong = checkDuration(probe.duration);
  if (tooLong !== undefined) {
    report(file, tooLong, "sound-too-long");
    return;
  }
  const silent = checkAudible((await measureLoudness(file)).integrated);
  if (silent !== undefined) {
    report(file, silent, "sound-silent");
    return;
  }
  const copy = await soundCopyFile(process.cwd(), file.slice("public".length));
  for (const message of checkLoudness(await measureLoudness(copy)))
    report(
      file,
      `the copy made at the site's loudness: ${message}`,
      "sound-loudness",
    );
}

// The tools are needed only when there is media to inspect.
const passed = new Set<string>();
if (checks.length > 0) {
  try {
    for (const version of await checkTools())
      console.log(`validate-media: using ${version}`);
  } catch (error) {
    console.error(`validate-media: ${describe(error)}`);
    process.exit(1);
  }
}

for (const check of checks) {
  const { file } = check;
  const before = fileProblems.length;
  try {
    const { size } = await stat(file);
    const sizeCheck = checkSize(check.kind, size);
    if (sizeCheck.warning !== undefined)
      warnings.push(`${file}: ${sizeCheck.warning}`);
    if (sizeCheck.problem !== undefined) {
      // Too big to inspect further: report and do not decode it.
      report(file, sizeCheck.problem, "too-large");
      continue;
    }
    if (check.kind === "image") {
      // At most 2 MB, checked above, so reading it whole is bounded.
      const bytes = await readFile(file);
      const actual = imageFormatOf(bytes.subarray(0, 64));
      if (actual !== check.format) {
        report(
          file,
          `file contents are ${actual ?? "not a supported image"}, not the ${check.format} format its extension says`,
          "wrong-type",
        );
        continue;
      }
      const dimensions = imageDimensions(bytes, check.format);
      const pixelProblem = checkPixels(dimensions);
      if (pixelProblem !== undefined) {
        // Never handed to the decoder.
        report(file, pixelProblem, "too-many-pixels");
        continue;
      }
      const decodeError = await decodeImage(file);
      if (decodeError !== undefined)
        report(
          file,
          `image could not be decoded: ${decodeError}`,
          "unreadable",
        );
    } else {
      await checkSound(file, check.format);
    }
  } catch (error) {
    report(file, describe(error), "unreadable");
  }
  if (fileProblems.length === before) passed.add(file);
}

// References must point at files that passed, so a rejected file, a symbolic
// link or a missing file cannot satisfy them.
let sessionFiles: string[] = [];
try {
  sessionFiles = (await readdir(SESSIONS))
    .filter((name) => name.endsWith(".json"))
    .sort();
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}
const uses = new Map<string, MediaUse & { readonly sessionFile: string }>();
for (const name of sessionFiles) {
  const sessionFile = `${SESSIONS}/${name}`;
  let data: unknown;
  try {
    data = JSON.parse(await readFile(sessionFile, "utf8"));
  } catch {
    continue; // validate-content reports unreadable or malformed sessions.
  }
  for (const { path, src } of mediaReferences(data)) {
    if (!src.startsWith("/media/")) continue; // validate-content rejects these.
    const file = `public${src}`;
    if (!uses.has(file))
      uses.set(file, { sessionData: data, path, sessionFile });
    if (!passed.has(file)) {
      problems.push(
        `${sessionFile}: ${path}: ${src} is not a valid media file (${file} is missing or failed its checks)`,
      );
      // A file that failed its own checks is already reported with its reason.
      if (!findings.some((finding) => finding.file === file))
        findings.push({ file, code: "missing-file" });
    }
  }
}

if (reportFile !== undefined) {
  const result: Report = {
    version: 1,
    problems: findings.map((finding) =>
      mediaReportProblem(finding, uses.get(finding.file)),
    ),
  };
  await writeFile(reportFile, `${JSON.stringify(result, null, 2)}\n`);
}

/** Where a file is used, such as ' (used on slide 7 "sounds" in content/sessions/food-planning.json)'. */
function usedOn(file: string): string {
  const use = uses.get(file);
  if (use === undefined) return " (not used on any slide)";
  const slide = slidePlace(use.sessionData, use.path)?.slide;
  const name =
    slide === undefined
      ? ""
      : ` on slide ${String(slide.number)}${slide.id === undefined ? "" : ` "${slide.id}"`}`;
  return ` (used${name} in ${use.sessionFile})`;
}

for (const warning of warnings) console.warn(`warning: ${warning}`);
for (const { file, message } of fileProblems)
  console.error(`${file}: ${message}${usedOn(file)}`);
for (const problem of problems) console.error(problem);
const count = `${String(entries.length)} media file${entries.length === 1 ? "" : "s"}`;
const total = fileProblems.length + problems.length;
if (total > 0) {
  console.error(`\nvalidate-media: ${String(total)} problem(s) in ${count}.`);
  process.exitCode = 1;
} else {
  console.log(`validate-media: ${count} in ${MEDIA}, no problems.`);
}
