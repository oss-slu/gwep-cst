// @vitest-environment node
// The audit exceptions for svgo (audit-exceptions.json) hold only while the
// editor never runs svgo and does not ship it. These tests keep that true.
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { describe, expect, it } from "vitest";
import { buildCmsConfig } from "../../scripts/cms/config.ts";
import { IMAGE_EXTENSIONS } from "../../scripts/media/rules.ts";

const CONFIG = fileURLToPath(
  new URL("../../vite.admin.config.ts", import.meta.url),
);

describe("svgo stays out of the editor", () => {
  it("the editor config never turns on SVG optimisation", () => {
    const { transformations } = buildCmsConfig().media_libraries.default.config;
    expect(Object.keys(transformations)).toEqual(["raster_image"]);
  });

  it("SVG pictures cannot be published", () => {
    expect(Object.keys(IMAGE_EXTENSIONS)).not.toContain("svg");
  });

  it("the editor build contains the stub, not svgo", async () => {
    const outDir = await mkdtemp(join(tmpdir(), "editor-build-"));
    try {
      await build({
        configFile: CONFIG,
        logLevel: "silent",
        build: { outDir, emptyOutDir: true },
      });
      const files = await readdir(join(outDir, "assets"));
      const code = await Promise.all(
        files
          .filter((f) => f.endsWith(".js"))
          .map((f) => readFile(join(outDir, "assets", f), "utf8")),
      );
      expect(files.filter((f) => f.includes("svgo.browser"))).toEqual([]);
      // domutils' removeSubsets: present in svgo's browser build, nowhere else.
      expect(code.filter((c) => c.includes("removeSubsets"))).toEqual([]);
      expect(code.some((c) => c.includes("SVG optimisation is not part"))).toBe(
        true,
      );
    } finally {
      await rm(outDir, { recursive: true, force: true });
    }
  }, 60_000);
});
