// What /admin/publishing-help/ shows for each change waiting to be published
// (#80), worked out from GitHub's answers. The answers are checked against
// small schemas first; anything unexpected is left out, never guessed at.
import { z } from "zod/mini";
import { CONTEXT } from "../../scripts/publishing-help/context.ts";

/** The repository the editor saves to (backend.repo in scripts/cms/config.ts). */
export const REPOSITORY = "oss-slu/gwep-cst";
/** Where the editor keeps its signed-in user (Sveltia CMS 0.273.1). */
export const USER_KEY = "sveltia-cms.user";
/** The editor's branches for a session: cms/sessions/<slug>. */
const EDITOR_BRANCH = /^cms\/sessions\/([a-z0-9]+(?:-[a-z0-9]+)*)$/;

const pullsSchema = z.array(
  z.object({
    number: z.number(),
    title: z.string(),
    head: z.object({
      ref: z.string(),
      sha: z.string().check(z.regex(/^[0-9a-f]{40}$/)),
      repo: z.nullable(z.object({ full_name: z.string() })),
    }),
  }),
);

const statusesSchema = z.array(
  z.object({
    context: z.string(),
    state: z.string(),
    description: z.nullable(z.string()),
    target_url: z.nullable(z.string()),
  }),
);

/** A change saved in the editor and not yet published. */
export interface EditorChange {
  /** The session's slug, such as "orientation". */
  readonly session: string;
  readonly sha: string;
}

export type ChangeState =
  | { readonly kind: "waiting" | "running" | "ready" }
  | { readonly kind: "blocked"; readonly reasons: readonly string[] };

/** The open pull requests that are changes saved by the editor. */
export function editorChanges(pulls: unknown): EditorChange[] {
  const parsed = pullsSchema.safeParse(pulls);
  if (!parsed.success) return [];
  return parsed.data.flatMap((pull) => {
    const match = EDITOR_BRANCH.exec(pull.head.ref);
    if (match?.[1] === undefined || pull.head.repo?.full_name !== REPOSITORY)
      return [];
    return [{ session: match[1], sha: pull.head.sha }];
  });
}

/** The number of an extra status, "Publishing help (3)" is 3. */
function extraNumber(context: string): number | undefined {
  const prefix = `${CONTEXT} (`;
  if (!context.startsWith(prefix) || !context.endsWith(")")) return undefined;
  const number = Number(context.slice(prefix.length, -1));
  return Number.isInteger(number) && number >= 2 ? number : undefined;
}

/**
 * The state of one change from its commit's statuses, newest first as GitHub
 * lists them. Only the newest "Publishing help" status counts, with the
 * extra reasons posted by the same CI run (same target_url).
 */
export function changeState(statuses: unknown): ChangeState {
  const parsed = statusesSchema.safeParse(statuses);
  if (!parsed.success) return { kind: "waiting" };
  const newest = new Map<string, (typeof parsed.data)[number]>();
  for (const status of parsed.data)
    if (!newest.has(status.context)) newest.set(status.context, status);

  const main = newest.get(CONTEXT);
  if (main === undefined) return { kind: "waiting" };
  if (main.state === "pending") return { kind: "running" };
  if (main.state === "success") return { kind: "ready" };

  const extras = [...newest.values()]
    .map((status) => ({ status, number: extraNumber(status.context) }))
    .filter(
      (extra): extra is { status: typeof main; number: number } =>
        extra.number !== undefined &&
        extra.status.target_url === main.target_url,
    )
    .sort((a, b) => a.number - b.number)
    .map((extra) => extra.status);
  const reasons = [main, ...extras].flatMap((status) =>
    status.description === null || status.description === ""
      ? []
      : [status.description],
  );
  return { kind: "blocked", reasons };
}

/**
 * The editor's GitHub token from the browser's storage, or undefined if
 * nobody is signed in or the token has run out. Never logged or stored.
 */
export function readToken(storage: Pick<Storage, "getItem">, now = Date.now()) {
  let user: unknown;
  try {
    user = JSON.parse(storage.getItem(USER_KEY) ?? "null");
  } catch {
    return undefined;
  }
  if (typeof user !== "object" || user === null) return undefined;
  const { token, tokenExpiresAt } = user as {
    token?: unknown;
    tokenExpiresAt?: unknown;
  };
  if (typeof token !== "string" || token === "") return undefined;
  const expires =
    typeof tokenExpiresAt === "number"
      ? tokenExpiresAt
      : typeof tokenExpiresAt === "string"
        ? Date.parse(tokenExpiresAt)
        : Number.NaN;
  return Number.isNaN(expires) || expires > now ? token : undefined;
}
