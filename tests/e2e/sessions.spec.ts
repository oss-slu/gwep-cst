import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import catalog from "../../content/catalog.json" with { type: "json" };
import site from "../../content/site.json" with { type: "json" };
import { sessionLevels } from "../../src/content/levels.ts";
import type { Level } from "../../src/content/schema.ts";
import { positionText } from "./level-content.ts";

// Every session the catalog opens, read from its content file. GWEP staff
// replace the placeholder content through the editor, so these tests check
// only what must stay true for any content: each session opens from the
// list, and each slide opens by its address with no blocking axe issues.
// Calendar and weather slides are the same in every session and are tested
// in depth with Orientation, so they are not repeated here.

interface SessionFile {
  readonly slug: string;
  readonly title: string;
  readonly slides: readonly {
    readonly id: string;
    readonly type: string;
    readonly level?: Level;
  }[];
}

const SHARED = new Set([
  "calendar-day",
  "calendar-month",
  "calendar-year",
  "weather",
]);

const sessions = catalog.sessions
  .filter((entry) => entry.available)
  .map(
    (entry) =>
      JSON.parse(
        readFileSync(`content/sessions/${entry.slug}.json`, "utf8"),
      ) as SessionFile,
  );

async function expectNoBlockingAxe(page: Page, where: string) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    results.violations.filter(
      (violation) =>
        violation.impact === "serious" || violation.impact === "critical",
    ),
    where,
  ).toEqual([]);
}

test("the list opens every session in the catalog", () => {
  expect(sessions.map((session) => session.slug)).toEqual(
    catalog.sessions.map((entry) => entry.slug),
  );
});

for (const session of sessions) {
  test(`${session.title}: opens from the list, and every slide opens with no blocking axe issues`, async ({
    page,
  }) => {
    await page.goto("/");
    await page.locator(`a[href="/sessions/${session.slug}"]`).click();
    if (sessionLevels(session.slides).length > 1) {
      // A session with two or more levels asks for one first (#131).
      await expect(
        page.getByRole("heading", { level: 2, name: site.ui.levels.choose }),
      ).toBeVisible();
      await expectNoBlockingAxe(page, `${session.slug} level choice`);
    } else {
      await expect(page.locator(".player__position")).toHaveText(
        positionText(session.slides, session.slides[0]?.id ?? ""),
      );
    }

    for (const slide of session.slides) {
      if (SHARED.has(slide.type)) continue;
      await page.goto(`/sessions/${session.slug}/${slide.id}`);
      await expect(page.locator(".player__position")).toHaveText(
        positionText(session.slides, slide.id),
      );
      await expect(page.locator(".player__slide .slide")).toBeVisible();
      await expectNoBlockingAxe(page, `${session.slug}/${slide.id}`);
    }
  });
}
