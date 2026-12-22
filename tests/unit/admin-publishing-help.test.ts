import { describe, expect, it } from "vitest";
import {
  changeState,
  editorChanges,
  readToken,
  REPOSITORY,
  USER_KEY,
} from "../../admin/publishing-help/changes.ts";
import { buildCmsConfig } from "../../scripts/cms/config.ts";
import { CONTEXT } from "../../scripts/publishing-help/context.ts";

const SHA = "b".repeat(40);
const RUN_1 = "https://github.com/oss-slu/gwep-cst/actions/runs/1";
const RUN_2 = "https://github.com/oss-slu/gwep-cst/actions/runs/2";
const status = (
  context: string,
  state: string,
  description: string | null,
  target_url = RUN_2,
) => ({ context, state, description, target_url });

describe("publishing help page: changes (#80)", () => {
  it("reads the same repository the editor saves to", () => {
    expect(REPOSITORY).toBe(buildCmsConfig().backend.repo);
  });

  it("lists only the editor's own session branches in this repository", () => {
    const pull = (ref: string, repo: string | null = REPOSITORY) => ({
      number: 1,
      title: "Update Session “orientation”",
      head: { ref, sha: SHA, repo: repo === null ? null : { full_name: repo } },
    });
    expect(
      editorChanges([
        pull("cms/sessions/orientation"),
        pull("feat/something"),
        pull("cms/sessions/orientation", "someone/fork"),
        pull("cms/sessions/orientation", null),
        pull("cms/sessions/../../x"),
      ]),
    ).toEqual([{ session: "orientation", sha: SHA }]);
  });

  it("shows nothing for an answer that is not a list of pull requests", () => {
    expect(editorChanges({ message: "Bad credentials" })).toEqual([]);
    expect(
      editorChanges([
        { number: 1, title: "x", head: { ref: "cms/sessions/a" } },
      ]),
    ).toEqual([]);
  });

  it("is waiting until the first Publishing help status arrives", () => {
    expect(changeState([status("checks", "success", "")])).toEqual({
      kind: "waiting",
    });
    expect(changeState("not a list")).toEqual({ kind: "waiting" });
  });

  it("uses only the newest status, as GitHub lists them newest first", () => {
    expect(
      changeState([
        status(CONTEXT, "success", "All checks passed."),
        status(CONTEXT, "pending", "Checking"),
      ]),
    ).toEqual({ kind: "ready" });
    expect(changeState([status(CONTEXT, "pending", "Checking")])).toEqual({
      kind: "running",
    });
  });

  it("lists every reason from the newest run in order, never an older run's", () => {
    expect(
      changeState([
        status(`${CONTEXT} (3)`, "failure", "Third"),
        status(`${CONTEXT} (2)`, "failure", "Second"),
        status(CONTEXT, "failure", "First"),
        status(`${CONTEXT} (4)`, "failure", "From an older run", RUN_1),
        status(`${CONTEXT} (x)`, "failure", "Not one of ours"),
      ]),
    ).toEqual({ kind: "blocked", reasons: ["First", "Second", "Third"] });
  });
});

describe("publishing help page: the editor's sign-in (#80)", () => {
  const storage = (value: unknown) => ({
    getItem: (key: string) =>
      key === USER_KEY && value !== undefined ? JSON.stringify(value) : null,
  });
  const now = Date.parse("2026-12-22T12:00:00Z");

  it("uses the token while it is valid", () => {
    expect(
      readToken(
        storage({ token: "t", tokenExpiresAt: "2026-12-22T13:00:00Z" }),
        now,
      ),
    ).toBe("t");
  });

  it.each([
    ["nobody is signed in", undefined],
    [
      "the token has run out",
      { token: "t", tokenExpiresAt: "2026-12-22T11:00:00Z" },
    ],
    ["there is no token", { tokenExpiresAt: "2026-12-22T13:00:00Z" }],
    ["the token is not text", { token: 42 }],
  ])("has no token when %s", (_name, value) => {
    expect(readToken(storage(value), now)).toBeUndefined();
  });

  it("has no token when the stored value is not JSON", () => {
    expect(readToken({ getItem: () => "{" }, now)).toBeUndefined();
  });
});
