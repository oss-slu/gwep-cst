import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ADDITIONS_URL } from "../../scripts/cms/config.ts";

// The staff sign-in screens of the content editor (#44), on the production
// build at /admin/. The sign-in service (Sveltia CMS Additions, additions/)
// is faked inside the browser, so these tests never reach the live service.
// The fake answers as the service does: the password never reaches it, only
// a hash the editor derives from it, and until the project's GitHub App is
// connected a signed-in account has no GitHub token. Revoking access,
// refusing pull request previews and the real GitHub App are checked by hand
// on staging (#53).

const SITE = "http://localhost:4173";
// Sveltia CMS checks GitHub's status page; the editor's policy refuses it,
// so the request never leaves the browser.
const GITHUB_STATUS_ORIGIN = "https://www.githubstatus.com";
const PASSWORD = "correct horse battery";
const NEW_PASSWORD = "a brand new passphrase";

test.use({ viewport: { width: 1280, height: 900 } });

interface Service {
  /** Every request the editor sent to the service. */
  readonly requests: { method: string; path: string; body: string }[];
}

/**
 * Fakes the sign-in service. "wrong" has a wrong password, "new-staff" has
 * a temporary one to change, and everyone else signs in, but gets no GitHub
 * token: the GitHub App is not connected yet, as on staging today.
 */
async function fakeService(page: Page): Promise<Service> {
  const service: Service = { requests: [] };
  await page.route(`${ADDITIONS_URL}/**`, async (route) => {
    const request = route.request();
    const headers = {
      "access-control-allow-origin": SITE,
      "access-control-allow-headers": "accept, authorization, content-type",
      "access-control-allow-methods": "GET, POST, DELETE",
      "content-type": "application/json",
    };
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    const path = new URL(request.url()).pathname;
    const body = request.postData() ?? "";
    service.requests.push({ method: request.method(), path, body });
    const send = (status: number, json: unknown) =>
      route.fulfill({ status, headers, body: JSON.stringify(json) });
    const username =
      body === ""
        ? ""
        : String((JSON.parse(body) as { username?: unknown }).username);

    if (path === "/version") {
      await send(200, {
        name: "Sveltia CMS Additions",
        package: "@sveltia/cms-additions",
        version: "1.0.2",
        api: 1,
        kdf: "v1",
        site_id: "test-site",
        sign_in_methods: ["password"],
      });
    } else if (path === "/v1/auth/sign-in" && username === "wrong") {
      await send(401, {
        error: { code: "invalid_credentials", message: "Wrong" },
      });
    } else if (path === "/v1/auth/sign-in") {
      await send(200, {
        session_token: username === "new-staff" ? "temporary" : "session",
        user: { username, must_change_password: username === "new-staff" },
      });
    } else if (path === "/v1/auth/password") {
      await send(200, { session_token: "session" });
    } else if (path === "/v1/auth/session") {
      await send(200, {
        user: {
          username: "staff",
          name: "Staff",
          role: "editor",
          must_change_password: false,
        },
        git: null,
      });
    } else {
      await send(404, { error: { code: "not_found", message: path } });
    }
  });
  return service;
}

/** The origin of the address a policy message names, if any. */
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

/** Policy violations other than the GitHub status check, and every origin requested. */
function watch(page: Page) {
  const violations: string[] = [];
  const origins = new Set<string>();
  page.on("console", (message) => {
    const text = message.text();
    if (
      text.includes("Content Security Policy") &&
      blockedOrigin(text) !== GITHUB_STATUS_ORIGIN
    )
      violations.push(text);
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

async function openSignIn(page: Page) {
  await page.goto("/admin/");
  await expect(page.getByRole("button", { name: "Sign In" })).toBeVisible();
}

test("staff get a username and password sign-in, with no GitHub option", async ({
  page,
}) => {
  const seen = watch(page);
  const service = await fakeService(page);
  await openSignIn(page);

  await expect(page.getByRole("textbox", { name: "Username" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Password" })).toBeVisible();
  // Nothing to press until both are filled in.
  await expect(page.getByRole("button", { name: "Sign In" })).toBeDisabled();
  await expect(page.getByRole("button", { name: /GitHub/ })).toHaveCount(0);
  expect(await blockingAxe(page)).toEqual([]);

  expect(service.requests.map((r) => `${r.method} ${r.path}`)).toEqual([
    "GET /version",
  ]);
  expect(seen.violations).toEqual([]);
  // Only this site and the sign-in service: GitHub's status check is
  // refused by the policy before it is even sent.
  expect([...seen.origins].sort()).toEqual([SITE, ADDITIONS_URL].sort());
});

test("a wrong password is refused with a message, using the keyboard alone", async ({
  page,
}) => {
  const seen = watch(page);
  const service = await fakeService(page);
  await openSignIn(page);

  const username = page.getByRole("textbox", { name: "Username" });
  for (let tries = 0; tries < 20; tries += 1) {
    if (await username.evaluate((field) => field === document.activeElement))
      break;
    await page.keyboard.press("Tab");
  }
  await expect(username).toBeFocused();
  await page.keyboard.type("wrong");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("textbox", { name: "Password" })).toBeFocused();
  await page.keyboard.type(PASSWORD);
  await page.keyboard.press("Enter");

  await expect(page.getByRole("alert")).toContainText(
    "The username or password is wrong.",
  );
  expect(await blockingAxe(page)).toEqual([]);

  const signIn = service.requests.find((r) => r.path === "/v1/auth/sign-in");
  expect(signIn?.method).toBe("POST");
  // The service gets a hash of the password, never the password itself.
  expect(JSON.parse(signIn?.body ?? "{}")).toEqual({
    username: "wrong",
    prehash: expect.any(String) as unknown,
  });
  expect(signIn?.body).not.toContain(PASSWORD);
  expect(seen.violations).toEqual([]);
});

test("a temporary password must be replaced, and the editor waits for the GitHub App", async ({
  page,
}) => {
  const seen = watch(page);
  const service = await fakeService(page);
  await openSignIn(page);

  await page.getByRole("textbox", { name: "Username" }).fill("new-staff");
  await page.getByRole("textbox", { name: "Password" }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign In" }).click();

  await expect(
    page.getByRole("heading", { name: "Choose a New Password" }),
  ).toBeVisible();
  expect(await blockingAxe(page)).toEqual([]);

  await page.getByRole("textbox", { name: "New password" }).fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Change Password" }).click();

  // Signed in, but with no GitHub token yet, the editor says what is missing
  // instead of opening.
  await expect(page.getByRole("alert")).toContainText(
    "not connected to GitHub yet",
  );
  expect(await blockingAxe(page)).toEqual([]);

  const change = service.requests.find((r) => r.path === "/v1/auth/password");
  expect(change?.method).toBe("POST");
  expect(change?.body).not.toContain(NEW_PASSWORD);
  expect(change?.body).not.toContain(PASSWORD);
  expect(service.requests.some((r) => r.body.includes(PASSWORD))).toBe(false);
  expect(seen.violations).toEqual([]);
  // No GitHub request without a token.
  expect(seen.origins.has("https://api.github.com")).toBe(false);
});
