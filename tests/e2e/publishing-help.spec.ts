import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { USER_KEY } from "../../admin/publishing-help/changes.ts";
import { text } from "../../admin/publishing-help/text.ts";
import { NOT_YOUR_CHANGE } from "../../scripts/publishing-help/messages.ts";

// /admin/publishing-help/ (#80) on the production build. GitHub is faked
// inside the browser, so these tests never reach the real repository. The
// "Publishing help" statuses are the ones .github/workflows/publishing-help.yml
// posts; scripts/publishing-help has their own tests.

const SITE = "http://localhost:4173";
const API = "https://api.github.com/repos/oss-slu/gwep-cst";
const TOKEN = "test-token-not-real";
const SHA_A = "a".repeat(40);
const SHA_B = "b".repeat(40);
const RUN = "https://github.com/oss-slu/gwep-cst/actions/runs/7";
const PICTURE =
  "Slide 7 (landmark-state): the picture is larger than 2 MB. Make it smaller and upload it again.";
const DESCRIPTION =
  "Slide 8 (landmark-country): describe the picture in “Picture description”, or switch on “Decorative picture”.";

test.use({ viewport: { width: 1280, height: 900 } });

const pull = (slug: string, sha: string) => ({
  number: 1,
  title: `Update Session “${slug}”`,
  head: {
    ref: `cms/sessions/${slug}`,
    sha,
    repo: { full_name: "oss-slu/gwep-cst" },
  },
});
const status = (context: string, state: string, description: string) => ({
  context,
  state,
  description,
  target_url: RUN,
});

interface FakeGitHub {
  readonly authorizations: string[];
}

/** Answers like GitHub's API for the given pull requests and statuses. */
async function fakeGitHub(
  page: Page,
  pulls: unknown,
  statuses: Record<string, unknown>,
  failWith?: number,
): Promise<FakeGitHub> {
  const fake: FakeGitHub = { authorizations: [] };
  await page.route("https://api.github.com/**", async (route) => {
    const request = route.request();
    const headers = {
      "access-control-allow-origin": SITE,
      "access-control-allow-headers":
        "accept, authorization, x-github-api-version",
      "content-type": "application/json",
    };
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    fake.authorizations.push(request.headers().authorization ?? "");
    if (failWith !== undefined) {
      await route.fulfill({ status: failWith, headers, body: "{}" });
      return;
    }
    const url = request.url();
    const body = url.startsWith(`${API}/pulls?`)
      ? pulls
      : (Object.entries(statuses).find(([sha]) =>
          url.startsWith(`${API}/commits/${sha}/statuses`),
        )?.[1] ?? []);
    await route.fulfill({ status: 200, headers, body: JSON.stringify(body) });
  });
  return fake;
}

async function signIn(page: Page, expires = "2099-01-01T00:00:00Z") {
  await page.addInitScript(
    ({ key, value }) => {
      localStorage.setItem(key, value);
    },
    {
      key: USER_KEY,
      value: JSON.stringify({ token: TOKEN, tokenExpiresAt: expires }),
    },
  );
}

/** Policy violations and every origin the page asked for. */
function watch(page: Page) {
  const violations: string[] = [];
  const origins = new Set<string>();
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy"))
      violations.push(message.text());
  });
  page.on("request", (request) => origins.add(new URL(request.url()).origin));
  return { violations, origins };
}

async function blockingAxe(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  return results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map((v) => `${v.id} (${String(v.impact)}) x${String(v.nodes.length)}`);
}

test.describe("Why can't I publish? (#80)", () => {
  test("lists each reason Publish is blocked, in plain words", async ({
    page,
  }) => {
    const seen = watch(page);
    await signIn(page);
    const github = await fakeGitHub(page, [pull("orientation", SHA_A)], {
      [SHA_A]: [
        status("Publishing help (2)", "failure", DESCRIPTION),
        status("Publishing help", "failure", PICTURE),
      ],
    });
    await page.goto("/admin/publishing-help/");

    const change = page.locator("section");
    await expect(
      page.getByRole("heading", { level: 2, name: "Change to Orientation" }),
    ).toBeVisible();
    await expect(change.getByText(text.states.blocked)).toBeVisible();
    await expect(change.getByRole("listitem")).toHaveText([
      PICTURE,
      DESCRIPTION,
    ]);
    expect(github.authorizations.every((a) => a === `Bearer ${TOKEN}`)).toBe(
      true,
    );
    expect(await blockingAxe(page)).toEqual([]);
    expect(seen.violations).toEqual([]);
    expect([...seen.origins].sort()).toEqual(
      ["https://api.github.com", SITE].sort(),
    );
  });

  test("says when a failure is not caused by the change", async ({ page }) => {
    await signIn(page);
    await fakeGitHub(page, [pull("orientation", SHA_A)], {
      [SHA_A]: [status("Publishing help", "failure", NOT_YOUR_CHANGE)],
    });
    await page.goto("/admin/publishing-help/");
    await expect(page.getByRole("listitem")).toHaveText([NOT_YOUR_CHANGE]);
  });

  test("tells checking changes from ready ones", async ({ page }) => {
    await signIn(page);
    await fakeGitHub(
      page,
      [pull("orientation", SHA_A), pull("childhood", SHA_B)],
      {
        [SHA_A]: [status("Publishing help", "pending", "Checking")],
        [SHA_B]: [status("Publishing help", "success", "Ready")],
      },
    );
    await page.goto("/admin/publishing-help/");
    await expect(page.getByText(text.states.running)).toBeVisible();
    await expect(page.getByText(text.states.ready)).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Change to Childhood" }),
    ).toBeVisible();
  });

  test("asks to sign in first, without asking GitHub", async ({ page }) => {
    const github = await fakeGitHub(page, [], {});
    await page.goto("/admin/publishing-help/");
    await expect(page.getByRole("status")).toHaveText(text.signedOut);
    expect(github.authorizations).toEqual([]);
    await expect(
      page.getByRole("link", { name: text.backToEditor }),
    ).toHaveAttribute("href", "/admin/");
  });

  test("says when the sign-in has run out", async ({ page }) => {
    await signIn(page);
    await fakeGitHub(page, [], {}, 401);
    await page.goto("/admin/publishing-help/");
    await expect(page.getByRole("status")).toHaveText(text.signInRanOut);
  });

  test("says when GitHub cannot be reached, and checks again on request", async ({
    page,
  }) => {
    await signIn(page);
    await fakeGitHub(page, [], {});
    // Added last, so it runs first: the first try cannot reach GitHub.
    let fail = true;
    await page.route(`${API}/pulls?**`, async (route) => {
      if (fail) {
        await route.abort();
        return;
      }
      await route.fallback();
    });
    await page.goto("/admin/publishing-help/");
    await expect(page.getByRole("status")).toHaveText(text.unavailable);

    fail = false;
    await page.keyboard.press("Tab");
    const again = page.getByRole("button", { name: text.checkAgain });
    await expect(again).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("status")).toHaveText(text.noChanges);
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("link", { name: text.backToEditor }),
    ).toBeFocused();
  });
});
