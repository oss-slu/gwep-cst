import { execFile, spawn, type ChildProcess } from "node:child_process";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { ADDITIONS_URL } from "../../scripts/cms/config.ts";
import { imageDimensions } from "../../scripts/media/rules.ts";
import {
  described,
  editorTypeName,
  readOrientation,
  type OrientationSlide,
} from "./orientation-content.ts";

// The local content editor end to end, in a disposable copy made by
// npm run cms:demo-copy: Sveltia CMS at /admin, built and served by the
// copy's own dev server, working on the copy's folder. Nothing here touches
// this repository's content. The dev server gets a free port chosen at run
// time, so a demo left running or an earlier run does not get in the way.
//
// Playwright cannot operate the browser's native folder picker: it aborts
// showDirectoryPicker. So the page gets a picker that returns a folder in
// the browser's private storage, filled with the copy's files, and what the
// editor saves there is written back to the copy. The editor's folder guard
// runs on top of this picker exactly as it does on the real one. Choosing
// the real copy with the native picker is a manual check (README).
const run = promisify(execFile);
/** The copy's dev server, as its "Local:" line reports it. */
let SITE = "";
const UPLOAD = "tests/fixtures/media/cms-replacement.png";
const NEW_PROMPT = "Demo edit: which state is this landmark in?";
const NEW_ALT = "Replacement placeholder picture for the demo edit.";
const LOCAL = "Work with Local Repository";
// The demo copy holds Orientation as committed. GWEP staff edit it, so the
// tests use its first Reveal slide with a described picture, wherever it is.
const committed = readOrientation();
const firstReveal = committed
  .ofType("reveal")
  .find(({ slide }) => described(slide.image));
const REVEAL = {
  n: firstReveal?.n ?? 0,
  id: firstReveal?.slide.id ?? "",
  picture: firstReveal?.slide.image ?? { src: "", alt: "" },
  /** The slide's group in the editor's slide list. */
  item: `Item ${String(firstReveal?.n ?? 0)} of ${String(committed.total)}`,
  /** A field of the slide's picture, by the editor's key path. */
  field: (name: "src" | "alt") =>
    `slides.${String((firstReveal?.n ?? 0) - 1)}.image.${name}`,
};
const PICTURE_FILE = REVEAL.picture.src.split("/").pop() ?? "";
function needsReveal() {
  test.skip(
    firstReveal === undefined,
    "Orientation has no Reveal slide with a described picture",
  );
}
/** The text fields of a slide, which saving another slide must not change. */
const wording = ({ id, type, heading, prompt, answer }: OrientationSlide) => ({
  id,
  type,
  heading,
  prompt,
  answer,
});
// Sveltia CMS checks GitHub's status page; the editor's policy refuses it,
// so the request never leaves the browser.
const GITHUB_STATUS_ORIGIN = "https://www.githubstatus.com";

// Terminal colour codes: ESC "[" digits "m".
const COLOUR_CODES = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, "g");

let root: string;
let copy: string;
const servers: ChildProcess[] = [];

interface Entry {
  readonly path: string;
  readonly data: string;
}

test.describe.configure({ mode: "serial" });
test.use({ viewport: { width: 1400, height: 1000 }, actionTimeout: 20_000 });

test.beforeAll(async () => {
  test.setTimeout(180_000);
  root = await mkdtemp(join(tmpdir(), "cms-editor-"));
  // cms:demo-copy takes no arguments and makes ../gwep-cst-cms-demo, so run
  // it from a temporary clone of this repository.
  const clone = join(root, "gwep-cst");
  await run("git", ["clone", "--quiet", process.cwd(), clone]);
  await symlink(
    join(process.cwd(), "node_modules"),
    join(clone, "node_modules"),
  );
  await run(
    process.execPath,
    [join(process.cwd(), "scripts/cms-demo-copy.ts")],
    { cwd: clone },
  );
  copy = join(root, "gwep-cst-cms-demo");
  const server = spawn(
    process.execPath,
    [
      "node_modules/vite/bin/vite.js",
      "--port",
      String(await freePort()),
      "--strictPort",
    ],
    { cwd: copy },
  );
  servers.push(server);
  await new Promise<void>((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => {
      reject(new Error(`Dev server not ready:\n${output}`));
    }, 60_000);
    const watch = (chunk: Buffer) => {
      output += chunk.toString().replace(COLOUR_CODES, "");
      const local = /Local:\s+(http:\/\/localhost:\d+)/.exec(output)?.[1];
      if (local !== undefined) {
        SITE = local;
        clearTimeout(timer);
        resolve();
      }
    };
    server.stdout.on("data", watch);
    server.stderr.on("data", watch);
  });
});

test.afterAll(async () => {
  // Wait for each server to exit, so its port is free for the next run.
  await Promise.all(
    servers.map(
      (server) =>
        new Promise<void>((resolve) => {
          if (server.exitCode !== null || server.signalCode !== null) {
            resolve();
            return;
          }
          server.once("exit", () => {
            resolve();
          });
          server.kill("SIGTERM");
        }),
    ),
  );
  await rm(root, { recursive: true, force: true });
});

/** A port no other program is listening on right now. */
function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "localhost", () => {
      const address = probe.address();
      probe.close(() => {
        if (typeof address === "object" && address !== null) {
          resolve(address.port);
        } else {
          reject(new Error("No port was assigned"));
        }
      });
    });
  });
}

async function walk(folder: string): Promise<string[]> {
  const entries = await readdir(join(copy, folder), { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) =>
      entry.isDirectory()
        ? walk(join(folder, entry.name))
        : Promise.resolve([join(folder, entry.name)]),
    ),
  );
  return nested.flat();
}

/** The copy's files the editor uses, with its git metadata. */
async function copyFiles(): Promise<Entry[]> {
  const paths = [
    ...(await walk("content")),
    ...(await walk("public/media")),
    ".git/HEAD",
    ".git/config",
    ".git/cms-demo-copy.json",
  ];
  return Promise.all(
    paths.map(async (path) => ({
      path,
      data: (await readFile(join(copy, path))).toString("base64"),
    })),
  );
}

/**
 * Opens /admin with the stand-in folder picker over a folder holding
 * `entries`, and waits for the editor's start screen.
 */
async function openEditor(page: Page, entries: readonly Entry[]) {
  // The sign-in page asks the staff sign-in service which sign-in methods
  // it offers. Local editing never needs it, so the test never contacts
  // the live service (tests/e2e/cms-sign-in.spec.ts fakes it).
  await page.route(`${ADDITIONS_URL}/**`, (route) => route.abort());
  await page.addInitScript(() => {
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle("repo", {
        create: true,
      });
  });
  await page.goto(`${SITE}/admin/`);
  await page.evaluate(async (files) => {
    const storage = await navigator.storage.getDirectory();
    await storage.removeEntry("repo", { recursive: true }).catch(() => {});
    const repo = await storage.getDirectoryHandle("repo", { create: true });
    for (const { path, data } of files) {
      const parts = path.split("/");
      let folder = repo;
      for (const part of parts.slice(0, -1)) {
        folder = await folder.getDirectoryHandle(part, { create: true });
      }
      const file = await folder.getFileHandle(parts.at(-1) ?? "", {
        create: true,
      });
      const writable = await file.createWritable();
      await writable.write(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)));
      await writable.close();
    }
  }, entries);
  await page.reload();
  await expect(page.getByRole("button", { name: LOCAL })).toBeVisible();
}

/** The files the editor saved in the stand-in folder, written to the copy. */
async function saveToCopy(page: Page, before: readonly Entry[]) {
  const known = new Map(before.map((entry) => [entry.path, entry.data]));
  const saved = await page.evaluate(async () => {
    const read = async (
      folder: FileSystemDirectoryHandle,
      prefix: string,
    ): Promise<{ path: string; data: string }[]> => {
      const files: { path: string; data: string }[] = [];
      for await (const [name, handle] of folder.entries()) {
        const path = prefix === "" ? name : `${prefix}/${name}`;
        if (handle instanceof FileSystemDirectoryHandle) {
          files.push(...(await read(handle, path)));
        } else if (handle instanceof FileSystemFileHandle) {
          const bytes = new Uint8Array(
            await (await handle.getFile()).arrayBuffer(),
          );
          let text = "";
          for (const byte of bytes) text += String.fromCharCode(byte);
          files.push({ path, data: btoa(text) });
        }
      }
      return files;
    };
    const storage = await navigator.storage.getDirectory();
    return read(await storage.getDirectoryHandle("repo"), "");
  });
  const changed = saved.filter(
    (file) =>
      !file.path.startsWith(".git/") && known.get(file.path) !== file.data,
  );
  for (const file of changed) {
    await mkdir(dirname(join(copy, file.path)), { recursive: true });
    await writeFile(join(copy, file.path), Buffer.from(file.data, "base64"));
  }
  return changed.map((file) => file.path).sort();
}

/** A field in the edit pane (the preview pane repeats the same key paths). */
const field = (page: Page, keyPath: string) =>
  page
    .getByRole("group", { name: "Edit Content" })
    .locator(`[data-key-path="${keyPath}"]`);

/** Scrolls the edit pane until a field has rendered (fields render as they come into view). */
async function reachField(page: Page, keyPath: string) {
  const target = field(page, keyPath);
  const parent = field(page, keyPath.split(".").slice(0, -1).join("."));
  for (let tries = 0; tries < 30 && (await target.count()) === 0; tries += 1) {
    if ((await parent.count()) > 0) await parent.scrollIntoViewIfNeeded();
    await page.mouse.move(300, 600);
    await page.mouse.wheel(0, tries % 2 === 0 ? 200 : -100);
    await page.waitForTimeout(150);
  }
  await target.scrollIntoViewIfNeeded();
  return target;
}

/**
 * Presses the down arrow until `target` has focus. The editor's session list
 * takes one Tab, and its arrow keys move from row to row.
 */
async function arrowTo(page: Page, target: Locator, limit = 20) {
  for (let presses = 0; presses < limit; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement))
      return;
    await page.keyboard.press("ArrowDown");
  }
  throw new Error(`The down arrow did not reach ${target.toString()}`);
}

/** Presses Tab (or Shift+Tab) until `target` has focus: keyboard reachable. */
async function tabTo(
  page: Page,
  target: Locator,
  direction: "forward" | "backward" = "forward",
  limit = 80,
) {
  for (let presses = 0; presses < limit; presses += 1) {
    // A control that has not rendered yet appears as Tab scrolls to it.
    if (
      (await target.count()) === 1 &&
      (await target.evaluate((element) => element === document.activeElement))
    )
      return;
    await page.keyboard.press(direction === "forward" ? "Tab" : "Shift+Tab");
    await page.waitForTimeout(40);
  }
  throw new Error(`Tab did not reach ${target.toString()}`);
}

/** The focused control shows a visible focus indicator. */
async function expectFocusVisible(target: Locator) {
  await expect(target).toBeFocused();
  const style = await target.evaluate((element) => {
    const s = getComputedStyle(element);
    return {
      outline: s.outlineStyle,
      width: s.outlineWidth,
      shadow: s.boxShadow,
    };
  });
  const ring =
    (style.outline !== "none" && parseFloat(style.width) > 0) ||
    style.shadow !== "none";
  expect(ring, `${target.toString()}: ${JSON.stringify(style)}`).toBe(true);
}

/** The origin of the URL a policy violation names, if it names one. */
function blockedOrigin(text: string): string | undefined {
  // Chrome names the URL in quotes in one message and bare in the other.
  const url = /https?:\/\/[^\s'"]+/.exec(text)?.[0];
  if (url === undefined) return undefined;
  try {
    return new URL(url).origin;
  } catch {
    return undefined;
  }
}

/** Policy violations other than the refused GitHub status check. */
function watchPolicy(page: Page): string[] {
  const violations: string[] = [];
  page.on("console", (message) => {
    const text = message.text();
    if (
      text.includes("Content Security Policy") &&
      blockedOrigin(text) !== GITHUB_STATUS_ORIGIN
    )
      violations.push(text);
  });
  return violations;
}

async function blockingAxe(page: Page, state: string, found: string[]) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  for (const violation of results.violations) {
    if (violation.impact === "serious" || violation.impact === "critical") {
      found.push(
        `${state}: ${violation.id} (${violation.impact}) x${String(violation.nodes.length)}`,
      );
    }
  }
}

/** Orientation's content with the first Reveal slide's picture replaced. */
function withRevealPicture(text: string, src: string): string {
  const session = JSON.parse(text) as { slides: OrientationSlide[] };
  session.slides = session.slides.map((slide) =>
    slide.id === REVEAL.id && slide.image !== undefined
      ? { ...slide, image: { ...slide.image, src } }
      : slide,
  );
  return `${JSON.stringify(session, null, 2)}\n`;
}

/** The text of a slide's Expand or Collapse button: its number and type. */
function toggleText(n: number, type: string): RegExp {
  const name = editorTypeName(type).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`${String(n)} ${name}`);
}

/** The first Reveal slide with a described picture, expanded in the edit pane. */
/**
 * Orientation as the editor saved it, read straight from the editor's own
 * folder, leaving the shared copy as it was for the tests that follow.
 */
function savedOrientation(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const storage = await navigator.storage.getDirectory();
    let folder = await storage.getDirectoryHandle("repo");
    for (const name of ["content", "sessions"]) {
      folder = await folder.getDirectoryHandle(name);
    }
    const file = await folder.getFileHandle("orientation.json");
    return (await file.getFile()).text();
  });
}

async function openFirstReveal(page: Page) {
  await page.getByRole("button", { name: "Collapse All" }).first().click();
  const item = page.getByRole("group", { name: REVEAL.item });
  // Slides render as they scroll into view.
  for (let tries = 0; tries < 30 && (await item.count()) === 0; tries += 1) {
    await page.mouse.move(300, 700);
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(150);
  }
  await item.getByRole("button", { name: "Expand" }).click();
  await expect(item.getByRole("textbox", { name: "Question" })).toBeVisible();
  return item;
}

test("/admin is served with the deployed editor policy, and redirects like the host", async ({
  request,
}) => {
  const deployed =
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self'; connect-src 'self' blob: data: https://gwep-cst-additions.gwepcst.workers.dev wss://gwep-cst-additions.gwepcst.workers.dev https://api.github.com; manifest-src 'self' blob:; frame-src blob:; object-src 'none'; base-uri 'none'; form-action https://github.com; frame-ancestors 'none'";
  for (const path of ["/admin", "/admin/index.html"]) {
    const response = await request.get(`${SITE}${path}`, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location, path).toBe("/admin/");
    expect(response.headers()["content-security-policy"], path).toBe(deployed);
  }
  const page = await request.get(`${SITE}/admin/`);
  expect(page.status()).toBe(200);
  const headers = page.headers();
  expect(headers["content-security-policy"]).toBe(deployed);
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  // The built editor: no live-reload client, no inline script.
  const html = await page.text();
  expect(html).not.toContain("/@vite/client");
  expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/i);
});

test("the editor shows how to open the demo copy, and opens it with no account", async ({
  page,
}) => {
  const violations = watchPolicy(page);
  await openEditor(page, await copyFiles());
  const notice = page.getByRole("status").filter({
    has: page.getByRole("heading", { name: "Editing on this computer" }),
  });
  await expect(notice).toContainText("gwep-cst-cms-demo");
  await page.getByRole("button", { name: LOCAL }).click();
  await expect(page.getByRole("row", { name: "Orientation" })).toBeVisible();
  await expect(notice).toHaveCount(0);
  expect(violations).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);
});

test("another folder is refused with recovery steps, and nothing opens", async ({
  page,
}) => {
  const files = await copyFiles();
  for (const [folder, heading] of [
    [
      files.filter((file) => file.path !== ".git/cms-demo-copy.json"),
      "This folder is not the demo copy",
    ],
    [
      files.map((file) =>
        file.path === ".git/config"
          ? {
              path: file.path,
              data: Buffer.from(
                `${Buffer.from(file.data, "base64").toString()}[remote "origin"]\n\turl = https://github.com/oss-slu/gwep-cst.git\n`,
              ).toString("base64"),
            }
          : file,
      ),
      "This copy is linked to GitHub",
    ],
  ] as const) {
    await openEditor(page, folder);
    await page.getByRole("button", { name: LOCAL }).click();
    const alert = page.getByRole("alert").filter({
      has: page.getByRole("heading", { name: heading }),
    });
    await expect(alert).toBeVisible();
    await expect(alert.getByRole("listitem").first()).toBeVisible();
    await expect(page.getByRole("heading", { name: heading })).toBeFocused();
    await expect(page.getByRole("row", { name: "Orientation" })).toHaveCount(0);
    // Hide returns focus to where it was.
    await alert.getByRole("button", { name: "Hide this message" }).click();
    await expect(alert).toHaveCount(0);
  }
});

test("without a folder picker, the editor says local editing needs Chrome or Edge", async ({
  page,
}) => {
  await page.route(`${ADDITIONS_URL}/**`, (route) => route.abort());
  await page.addInitScript(() => {
    delete window.showDirectoryPicker;
  });
  await page.goto(`${SITE}/admin/`);
  await expect(
    page.getByRole("heading", { name: "Local editing needs Chrome or Edge" }),
  ).toBeVisible();
});

test("axe finds no serious or critical issues in the editor", async ({
  page,
}) => {
  const found: string[] = [];
  await openEditor(page, await copyFiles());
  await blockingAxe(page, "start", found);
  await page.getByRole("button", { name: LOCAL }).click();
  await page.getByRole("row", { name: "Orientation" }).waitFor();
  await blockingAxe(page, "collection", found);
  await page.getByRole("row", { name: "Orientation" }).click();
  await page.getByRole("textbox", { name: "Session title" }).waitFor();
  await blockingAxe(page, "entry", found);
  needsReveal();
  await openFirstReveal(page);
  await blockingAxe(page, "reveal slide", found);
  await (
    await reachField(page, REVEAL.field("src"))
  )
    .getByRole("button", { name: "Replace" })
    .click();
  await page.getByRole("dialog", { name: "Select Image" }).waitFor();
  await blockingAxe(page, "image dialog", found);
  test.info().annotations.push({
    type: "axe (editor)",
    description: found.join("; ") || "none",
  });
  expect(found).toEqual([]);
});

test("the session's web address name, number and title are shown but cannot be changed, and a save keeps them (#92)", async ({
  page,
}) => {
  needsReveal();
  const before = await copyFiles();
  const original = JSON.parse(
    await readFile(join(copy, "content/sessions/orientation.json"), "utf8"),
  ) as { slug: string; number: number; title: string };
  await openEditor(page, before);
  await page.getByRole("button", { name: LOCAL }).click();
  await page.getByRole("row", { name: "Orientation" }).click();
  const title = page.getByRole("textbox", { name: "Session title" });
  await title.waitFor();
  const slug = page.getByRole("textbox", { name: "Web address name" });
  const number = page.getByRole("spinbutton", { name: "Session number" });
  for (const input of [slug, number, title]) {
    await expect(input).toBeVisible();
    await expect(input).not.toBeEditable();
  }
  await expect(slug).toHaveValue(original.slug);
  await expect(number).toHaveValue(String(original.number));
  await expect(title).toHaveValue(original.title);
  // Typing into a locked field changes nothing.
  await title.click();
  await page.keyboard.press("End");
  await page.keyboard.type("s");
  await expect(title).toHaveValue(original.title);

  // A wording change on a slide is still saved, with the three untouched.
  const reveal = await openFirstReveal(page);
  await reveal.getByRole("textbox", { name: "Question" }).fill(NEW_PROMPT);
  await page.getByRole("button", { name: "Save" }).click();
  const savedText = () => savedOrientation(page);
  await expect.poll(savedText, { timeout: 15_000 }).toContain(NEW_PROMPT);
  const saved = JSON.parse(await savedText()) as {
    slug: string;
    number: number;
    title: string;
  };
  expect({
    slug: saved.slug,
    number: saved.number,
    title: saved.title,
  }).toEqual({
    slug: original.slug,
    number: original.number,
    title: original.title,
  });
});

test("a slide's Level is chosen by name and saved as a number; slides left at Every level have none (#132)", async ({
  page,
}) => {
  needsReveal();
  type Levels = { slides: { id: string; level?: unknown }[] };
  const levelsOf = ({ slides }: Levels) =>
    slides.map(({ id, level }) => ({ id, level }));
  const before = await copyFiles();
  const original = JSON.parse(
    await readFile(join(copy, "content/sessions/orientation.json"), "utf8"),
  ) as Levels;
  test.skip(
    original.slides.some((slide) => slide.id === REVEAL.id && "level" in slide),
    "The first Reveal slide already has a level",
  );
  await openEditor(page, before);
  await page.getByRole("button", { name: LOCAL }).click();
  await page.getByRole("row", { name: "Orientation" }).click();
  await page.getByRole("textbox", { name: "Session title" }).waitFor();
  const reveal = await openFirstReveal(page);
  const levels = reveal.getByRole("radiogroup", { name: "Level" });
  const names = [
    "Every level",
    "Level 1: Basic",
    "Level 2: Intermediate",
    "Level 3: Advanced",
  ];
  await expect(levels.getByRole("radio")).toHaveCount(names.length);
  for (const [index, name] of names.entries())
    await expect(levels.getByRole("radio").nth(index)).toHaveAccessibleName(
      name,
    );
  await expect(
    levels.getByRole("radio", { name: "Every level" }),
  ).toBeChecked();
  await levels.getByRole("radio", { name: "Level 2: Intermediate" }).click();
  await page.getByRole("button", { name: "Save" }).click();

  const savedText = () => savedOrientation(page);
  await expect.poll(savedText, { timeout: 15_000 }).toContain('"level"');
  // Only the chosen slide changed: every other slide keeps its level, and a
  // slide at Every level is saved with no level at all (toEqual tells a
  // missing level from null).
  const saved = JSON.parse(await savedText()) as Levels;
  expect(levelsOf(saved)).toEqual(
    levelsOf(original).map((slide) =>
      slide.id === REVEAL.id ? { id: slide.id, level: 2 } : slide,
    ),
  );
});

test("a picture without a description is not saved, and the editor says what to fix", async ({
  page,
}) => {
  await openEditor(page, await copyFiles());
  await page.getByRole("button", { name: LOCAL }).click();
  await page.getByRole("row", { name: "Orientation" }).click();
  await page.getByRole("textbox", { name: "Session title" }).waitFor();
  needsReveal();
  await openFirstReveal(page);
  const alt = (await reachField(page, REVEAL.field("alt"))).getByRole(
    "textbox",
    { name: "Picture description" },
  );
  await alt.fill("");
  await page.getByRole("button", { name: "Save" }).click();

  const sentence = `Slide ${String(REVEAL.n)} (${REVEAL.id}): add a picture description for people who cannot see it, or tick “Decorative picture” if it adds nothing to the slide.`;
  // The editor's own error dialog takes focus and gives the reason.
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(`Nothing was saved. ${sentence}`);
  const ok = dialog.getByRole("button", { name: "OK" });
  await expect(ok).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);
  // The notice stays, listing what to fix.
  const notice = page.getByRole("status").filter({
    has: page.getByRole("heading", { name: "Not saved: check the pictures" }),
  });
  await expect(notice.getByRole("listitem")).toHaveText([sentence]);
  // The session file in the folder still has the old description.
  const saved = await page.evaluate(async () => {
    const storage = await navigator.storage.getDirectory();
    let folder = await storage.getDirectoryHandle("repo");
    for (const name of ["content", "sessions"]) {
      folder = await folder.getDirectoryHandle(name);
    }
    const file = await folder.getFileHandle("orientation.json");
    return (await file.getFile()).text();
  });
  expect(saved).toContain(JSON.stringify(REVEAL.picture.alt));
});

test("a picture whose file is missing is not saved, and the editor says how to replace it", async ({
  page,
}) => {
  // A copy whose first Reveal picture file has gone, as after a deletion.
  needsReveal();
  const files = (await copyFiles()).filter(
    (file) => file.path !== `public${REVEAL.picture.src}`,
  );
  await openEditor(page, files);
  await page.getByRole("button", { name: LOCAL }).click();
  await page.getByRole("row", { name: "Orientation" }).click();
  await page.getByRole("textbox", { name: "Session title" }).waitFor();
  const item = await openFirstReveal(page);
  await item.getByRole("textbox", { name: "Question" }).fill(NEW_PROMPT);
  await page.getByRole("button", { name: "Save" }).click();

  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(
    `Nothing was saved. Slide ${String(REVEAL.n)} (${REVEAL.id}): the picture file “${PICTURE_FILE}” is missing. Choose Replace and upload the picture again.`,
  );
  await dialog.getByRole("button", { name: "OK" }).click();
  const saved = await page.evaluate(async () => {
    const storage = await navigator.storage.getDirectory();
    let folder = await storage.getDirectoryHandle("repo");
    for (const name of ["content", "sessions"]) {
      folder = await folder.getDirectoryHandle(name);
    }
    const file = await folder.getFileHandle("orientation.json");
    return (await file.getFile()).text();
  });
  expect(saved).not.toContain(NEW_PROMPT);
});

test("a missing picture uploaded again under the same name is saved", async ({
  page,
}) => {
  // The first Reveal slide uses cms-replacement.webp, whose file has gone.
  // Uploading cms-replacement.png again is saved as that same .webp path.
  needsReveal();
  const files = (await copyFiles()).map((file) =>
    file.path === "content/sessions/orientation.json"
      ? {
          path: file.path,
          data: Buffer.from(
            withRevealPicture(
              Buffer.from(file.data, "base64").toString(),
              "/media/orientation/cms-replacement.webp",
            ),
          ).toString("base64"),
        }
      : file,
  );
  await openEditor(page, files);
  await page.getByRole("button", { name: LOCAL }).click();
  await page.getByRole("row", { name: "Orientation" }).click();
  await page.getByRole("textbox", { name: "Session title" }).waitFor();
  await openFirstReveal(page);
  await (
    await reachField(page, REVEAL.field("src"))
  )
    .getByRole("button", { name: "Replace" })
    .click();
  const dialog = page.getByRole("dialog", { name: "Select Image" });
  const chooser = page.waitForEvent("filechooser");
  await dialog.getByRole("button", { name: "Upload" }).click();
  await (await chooser).setFiles(UPLOAD);
  await expect(
    dialog.getByRole("option", { name: /cms-replacement/, selected: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Insert" }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Save" }).click();

  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const storage = await navigator.storage.getDirectory();
          let folder = await storage.getDirectoryHandle("repo");
          for (const name of ["public", "media", "orientation"]) {
            folder = await folder.getDirectoryHandle(name);
          }
          return folder.getFileHandle("cms-replacement.webp").then(
            () => true,
            () => false,
          );
        }),
      { timeout: 15_000 },
    )
    .toBe(true);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("every slide is in the Tab order: Tab alone reaches the first Reveal slide and the last slide", async ({
  page,
}) => {
  // Sveltia CMS 0.263.0 renders slides only as they scroll into view; at
  // this screen size Tab used to stop at slide 6 (admin/render-at-once.ts).
  test.setTimeout(120_000);
  needsReveal();
  const last = committed.at(committed.total);
  await openEditor(page, await copyFiles());
  await page.getByRole("button", { name: LOCAL }).click();
  await page.getByRole("row", { name: "Orientation" }).click();
  const title = page.getByRole("textbox", { name: "Session title" });
  await title.focus();
  for (const [item, heading] of [
    [REVEAL.item, toggleText(REVEAL.n, "reveal")],
    [
      `Item ${String(committed.total)} of ${String(committed.total)}`,
      toggleText(committed.total, last.type),
    ],
  ] as const) {
    // The slide's own Expand or Collapse button, which shows its number
    // and type.
    const toggle = page
      .getByRole("group", { name: item })
      .getByRole("button", { name: /^(Expand|Collapse)$/ })
      .first();
    await tabTo(page, toggle, "forward", 400);
    await expect(toggle).toHaveText(heading);
    await expectFocusVisible(toggle);
  }
});

test("the Orientation edit, by keyboard with visible focus: saved, valid and shown in the player", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const violations = watchPolicy(page);
  const before = await copyFiles();
  await openEditor(page, before);

  const start = page.getByRole("button", { name: LOCAL });
  await tabTo(page, start);
  await expectFocusVisible(start);
  await page.keyboard.press("Enter");

  const orientation = page.getByRole("row", { name: "Orientation" });
  await orientation.waitFor();
  await tabTo(page, page.getByRole("row").first());
  await arrowTo(page, orientation, await page.getByRole("row").count());
  await expectFocusVisible(orientation);
  await page.keyboard.press("Enter");
  await page.getByRole("textbox", { name: "Session title" }).waitFor();

  const collapse = page.getByRole("button", { name: "Collapse All" }).first();
  await tabTo(page, collapse);
  await expectFocusVisible(collapse);
  await page.keyboard.press("Enter");
  needsReveal();
  const item = page.getByRole("group", { name: REVEAL.item });
  const expand = item.getByRole("button", { name: "Expand" });
  await tabTo(page, expand);
  await expectFocusVisible(expand);
  await page.keyboard.press("Enter");

  const question = item.getByRole("textbox", { name: "Question" });
  await tabTo(page, question);
  await expectFocusVisible(question);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(NEW_PROMPT);

  const replace = field(page, REVEAL.field("src")).getByRole("button", {
    name: "Replace",
  });
  await tabTo(page, replace);
  await expectFocusVisible(replace);
  const dialog = page.getByRole("dialog", { name: "Select Image" });
  // Escape closes the picture dialog and returns focus to Replace Image.
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(replace).toBeFocused();
  await expect(replace).toHaveAccessibleName("Replace Image");
  await page.keyboard.press("Enter");
  const upload = dialog.getByRole("button", { name: "Upload" });
  await tabTo(page, upload);
  await expectFocusVisible(upload);
  // Enter on Upload makes the editor click its file input, which asks the
  // browser for its file chooser. Headless Chromium does not always open
  // that chooser for a keyboard-started click on a slow machine, so the
  // test checks the click reached the input, then gives the file to that
  // input directly: the change the chooser would make. The real chooser is
  // a manual check (README).
  await page.evaluate(() => {
    for (const input of document.querySelectorAll<HTMLInputElement>(
      'input[type="file"]',
    )) {
      input.addEventListener(
        "click",
        () => {
          input.dataset.keyboardClicked = "true";
        },
        { once: true },
      );
    }
  });
  await page.keyboard.press("Enter");
  const fileInput = page.locator(
    'input[type="file"][data-keyboard-clicked="true"]',
  );
  await expect(fileInput).toHaveCount(1);
  await fileInput.setInputFiles(UPLOAD);
  await expect(
    dialog.getByRole("option", {
      // The editor converts the upload to WebP before saving it (#45).
      name: /cms-replacement\.(?:png|webp)/,
      selected: true,
    }),
  ).toBeVisible();
  const insert = dialog.getByRole("button", { name: "Insert" });
  await tabTo(page, insert);
  await expectFocusVisible(insert);
  await page.keyboard.press("Enter");
  await expect(dialog).toHaveCount(0);

  // Only the description is typed: there are no size or smaller-copy fields
  // to fill in (#45).
  for (const name of [
    "Picture width in pixels",
    "Picture height in pixels",
    "Smaller copies",
  ]) {
    await expect(page.getByText(name, { exact: true })).toHaveCount(0);
  }
  const alt = field(page, REVEAL.field("alt")).getByRole("textbox", {
    name: "Picture description",
  });
  await tabTo(page, alt);
  await expectFocusVisible(alt);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(NEW_ALT);

  const save = page.getByRole("button", { name: "Save" });
  // Save is in the toolbar at the top, before every field.
  await tabTo(page, save, "backward", 300);
  await expectFocusVisible(save);
  await page.keyboard.press("Enter");
  // Saved once the session file in the folder has the new question.
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const storage = await navigator.storage.getDirectory();
          let folder = await storage.getDirectoryHandle("repo");
          for (const name of ["content", "sessions"]) {
            folder = await folder.getDirectoryHandle(name);
          }
          const file = await folder.getFileHandle("orientation.json");
          return (await file.getFile()).text();
        }),
      { timeout: 15_000 },
    )
    .toContain(NEW_PROMPT);

  // What the editor saved, written to the copy: the session and the picture.
  expect(await saveToCopy(page, before)).toEqual([
    "content/sessions/orientation.json",
    "public/media/orientation/cms-replacement.webp",
  ]);
  expect(violations).toEqual([]);

  const session = readOrientation(
    await readFile(join(copy, "content/sessions/orientation.json"), "utf8"),
  );
  const reveal = session.slides.find((candidate) => candidate.id === REVEAL.id);
  expect(reveal?.prompt).toBe(NEW_PROMPT);
  // The saved picture has its source and description only: the build reads
  // its size and makes its smaller copies.
  expect(reveal?.image).toMatchObject({
    src: "/media/orientation/cms-replacement.webp",
    alt: NEW_ALT,
  });
  for (const key of ["width", "height", "variants"]) {
    expect(reveal?.image).not.toHaveProperty(key);
  }
  // The 1000 x 750 PNG was saved as a WebP of the same size.
  const saved = await readFile(
    join(copy, "public/media/orientation/cms-replacement.webp"),
  );
  expect(saved.subarray(8, 12).toString("latin1")).toBe("WEBP");
  expect(imageDimensions(saved, "webp")).toEqual({ width: 1000, height: 750 });
  // The wording of every other slide is untouched.
  const others = (slides: readonly OrientationSlide[]) =>
    slides.filter((slide) => slide.id !== REVEAL.id).map(wording);
  expect(others(session.slides)).toEqual(others(committed.slides));

  // Both validators pass on the saved content and media.
  for (const script of [
    "scripts/validate-content.ts",
    "scripts/validate-media.ts",
  ]) {
    const { stdout } = await run(process.execPath, [join(copy, script)], {
      cwd: copy,
    });
    expect(stdout, script).toContain("no problems");
  }

  // The copy's player shows the edit. The dev server learns about the new
  // picture from its file watcher, so wait until it serves it.
  await expect
    .poll(
      async () =>
        (
          await page.request.get(
            `${SITE}/media/orientation/cms-replacement.webp`,
          )
        ).status(),
      { timeout: 15_000 },
    )
    .toBe(200);
  await page.goto(`${SITE}/sessions/orientation/${REVEAL.id}`);
  await expect(page.locator(".player__slide h2")).toHaveText(NEW_PROMPT);
  const picture = page.getByAltText(NEW_ALT);
  await expect(picture).toBeVisible();
  // At this window size the page shows the picture about 700 px wide, so
  // the browser picks the 800 px copy, which the dev server makes with
  // FFmpeg on first request: on a cold machine that takes a moment, so wait
  // until the picture has loaded before asking which file it used.
  await expect
    .poll(
      () =>
        picture.evaluate((image: HTMLImageElement) =>
          image.complete && image.naturalWidth > 0
            ? new URL(image.currentSrc).pathname
            : "",
        ),
      { timeout: 30_000 },
    )
    .toBe("/media-copies/orientation/cms-replacement.webp/800.webp");
  const smaller = await page.request.get(
    `${SITE}/media-copies/orientation/cms-replacement.webp/800.webp`,
  );
  expect(smaller.status()).toBe(200);
  expect(smaller.headers()["content-type"]).toBe("image/webp");
});
