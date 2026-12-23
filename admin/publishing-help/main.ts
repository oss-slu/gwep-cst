// /admin/publishing-help/ (#80): why Publish is blocked on each change the
// signed-in editor has saved, read from the "Publishing help" statuses with
// the editor's own GitHub token. Read only: it never changes anything. All
// text is set with textContent, never as HTML.
import catalog from "../../content/catalog.json";
import {
  changeState,
  editorChanges,
  readToken,
  REPOSITORY,
  type ChangeState,
  type EditorChange,
} from "./changes.ts";
import { text } from "./text.ts";

const API = `https://api.github.com/repos/${REPOSITORY}`;

class SignInRanOut extends Error {}

function sessionTitle(slug: string): string {
  return catalog.sessions.find((entry) => entry.slug === slug)?.title ?? slug;
}

async function api(path: string, token: string): Promise<unknown> {
  const response = await fetch(`${API}${path}`, {
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
    },
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 401) throw new SignInRanOut();
  if (!response.ok)
    throw new Error(`GitHub answered ${String(response.status)}`);
  return response.json();
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  content = "",
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = content;
  return node;
}

function renderChange(change: EditorChange, state: ChangeState): HTMLElement {
  const section = element("section");
  section.className = `change change-${state.kind}`;
  section.append(element("h2", text.change(sessionTitle(change.session))));
  section.append(element("p", text.states[state.kind]));
  if (state.kind === "blocked") {
    const list = element("ul");
    for (const reason of state.reasons) list.append(element("li", reason));
    section.append(list);
  }
  return section;
}

async function check(results: HTMLElement, status: HTMLElement) {
  results.replaceChildren();
  status.textContent = text.checking;
  const token = readToken(localStorage);
  if (token === undefined) {
    status.textContent = text.signedOut;
    return;
  }
  try {
    const changes = editorChanges(
      await api("/pulls?state=open&per_page=50", token),
    );
    if (changes.length === 0) {
      status.textContent = text.noChanges;
      return;
    }
    const sections = await Promise.all(
      changes.map(async (change) =>
        renderChange(
          change,
          changeState(
            await api(`/commits/${change.sha}/statuses?per_page=100`, token),
          ),
        ),
      ),
    );
    results.replaceChildren(...sections);
    status.textContent = "";
  } catch (error) {
    status.textContent =
      error instanceof SignInRanOut ? text.signInRanOut : text.unavailable;
  }
}

function start() {
  const main = element("main");
  main.append(element("h1", text.title), element("p", text.intro));
  const status = element("p");
  status.setAttribute("role", "status");
  status.className = "status";
  const results = element("div");
  const actions = element("p");
  actions.className = "actions";
  const again = element("button", text.checkAgain);
  again.type = "button";
  const back = element("a", text.backToEditor);
  back.href = "/admin/";
  actions.append(again, back);
  main.append(actions, status, results);
  document.body.replaceChildren(main);
  again.addEventListener("click", () => {
    void check(results, status);
  });
  void check(results, status);
}

start();
