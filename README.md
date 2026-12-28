# CST Platform

Web app for the fourteen Cognitive Stimulation Therapy (CST) group sessions at Saint Louis University. Read `docs/PROJECT_CONTEXT.md` for the background and `AGENTS.md` for the working rules.

## Getting started

You need Node 24 (see `.nvmrc`).

```sh
npm ci
npx playwright install chromium
npm run dev
```

To build with media under `public/media/`, or to run the media tests, you also need FFmpeg (`ffmpeg` and `ffprobe`) on `PATH`. See [Media](#media).

The repository's `.npmrc` turns off dependency install scripts (`ignore-scripts=true`). npm therefore also skips `pre*` and `post*` script hooks, so every check is a script you call by name.

## Running the Orientation demo

The production build with the Orientation demo, served locally (FFmpeg must be on `PATH` for the build's media check):

```sh
npm ci
npm run build
npm run preview
```

Then open http://localhost:4173/ and choose Orientation. The demo uses placeholder pictures, sounds and answers (see `docs/MEDIA_PROVENANCE.md`).

## Commands

| Command             | What it does                                                  |
| ------------------- | ------------------------------------------------------------- |
| `npm run dev`       | Start the development server                                  |
| `npm run build`     | Check content and media, type-check, then build for production into `dist/` |
| `npm run preview`   | Serve the production build locally                            |
| `npm run lint`      | ESLint and Prettier check                                     |
| `npm run format`    | Format files with Prettier                                    |
| `npm run typecheck` | TypeScript check                                              |
| `npm test`          | Unit and component tests (Vitest)                             |
| `npm run test:timezones` | Calendar date tests, once per time zone, each in a process started with `TZ` set |
| `npm run test:e2e`  | Browser and accessibility tests (Playwright with axe-core)    |
| `npm run validate-content` | Check every file in `content/sessions/` against the content schema |
| `npm run validate-media` | Check every file in `public/media/` against the media rules (needs FFmpeg when there is media) |
| `npm run cms:generate` | Regenerate `public/admin/config.yml` from the slide registry |
| `npm run cms:check` | Fail if `public/admin/config.yml` is out of date (runs in CI) |
| `npm run cms:demo-copy` | Make a disposable copy of this repository for the local content editor (see below) |
| `npm run check:bundle` | Fail if the initial JavaScript is over 100 kB gzip (run after `build`) |
| `npm run check:lighthouse` | Lighthouse budgets, median of three mobile runs (run after `build`; needs Google Chrome). Give addresses after `--` to test a deployment instead |
| `npm run check:deployment -- <address>` | Check a deployed copy of the site: deep links, headers, redirects (see Staging deployment) |

## Content

Each session is one JSON file, `content/sessions/<slug>.json`, checked against the zod schema in `src/content/schema.ts`. `npm run validate-content` runs before every production build and in CI; any problem stops the build and is printed as `file: field.path: message`. The app loads a session only when it is opened, and checks it again with the same schema.

Slides are checked against the slide types registered in `src/slides/registry.ts`. Each slide type is one module made with `defineSlide()`: a strict schema, a lazily loaded component, and its CMS fields. A slide whose type is not registered, or that has fields its type does not define, fails validation. The registered types are `title` (welcome and closing), `calendar-day`, `calendar-month`, `calendar-year`, `weather`, `reveal` and `sounds`.

The calendar slides show today's date as plain large text, with no marks around it. "Today" is read each time a calendar slide renders, from the current moment in the viewer's time zone (the facilitator's screen). A player left open overnight shows the new date the next time the slide renders. Tests pin the date with `TodayProvider`, and `npm run test:timezones` checks the unpinned path near midnight in several time zones.

`tests/visual/slides.html` is a test-only page that renders one slide from its URL with a fixed date. The browser tests use it, through the Vite dev server, to check legibility, contrast and fit at phone, tablet and shared-screen sizes. It is never part of the production build.

Code in `src/content/` and `src/slides/` imports with explicit `.ts` extensions, because the scripts run it directly with Node. Slide modules are `.ts` files that load their component with `import()`, so Node never loads React components.

## Media

Pictures and sounds live in `public/media/<folder>/<file>`. `npm run validate-media` runs before every production build and in CI, and stops the build on any problem, printed as `file: problem and the limit it breaks`. It runs only at build time; nothing is added to the app.

| Rule | Limit |
| --- | --- |
| Pictures | `.jpg`, `.jpeg`, `.png`, `.webp` or `.avif`, whose contents really are that format and decode fully; at most 2,000,000 bytes and 16,000,000 pixels (read from the header before decoding, and enforced again by the decoder). Above 500,000 bytes prints a warning (a target, not a limit) |
| Sounds | `.mp3` (MP3), `.m4a` (AAC) or `.ogg` (Vorbis or Opus), with exactly one audio stream (mono or stereo) and no cover art; at most 5,000,000 bytes and 60 seconds per clip; not silent (quieter than -60 LUFS fails). The recording level does not matter |
| Loudness | Checked on the copy the site plays (below): integrated loudness from -17.0 to -15.0 LUFS (target -16), and true peak at or below -1.0 dBTP, as measured by FFmpeg's `loudnorm` filter (ITU-R BS.1770) |
| References | Every `/media/` path in `content/sessions/*.json` must be a file that passed these checks |

Sizes are decimal: 1 MB = 1,000,000 bytes. Files must be regular files (not symbolic links), and other files, including hidden ones such as `.DS_Store`, fail.

### Sound loudness

Staff upload a sound as it is (#62). The build makes the copy the site plays: two-pass `loudnorm` to -16 LUFS with a true peak at most -1.5 dBTP (`linear=true`), mixed to mono, 48 kHz MP3 at 96 kbit/s, without the original's metadata (`makeSoundCopy` in `scripts/media/tools.ts`, the same step `scripts/make-placeholder-media.ts` uses). The session the app loads points each sound at `/media-copies/<folder>/<file>/sound.mp3`; the uploaded file in `public/media/` is never changed. `validate-media` makes each copy and measures it, so the build fails rather than ship a clip at the wrong loudness. Copies are never committed: they are kept in `node_modules/.cache/sound-copies`, named by the recording's contents and the settings, so an unchanged sound is not converted again, and the dev server makes each one on first request.

Build time: `validate-media` takes about 3.8 s with no cached copies and 3.5 s with them (2.4 s before #62), for the 49 placeholder files; CI starts with no cache and needs no cache step at this size.

### Picture sizes and smaller copies

A picture in a session file gives only `src`, `alt` and, if it adds nothing to the slide, `"decorative": true` (`"decorative": false`, which the editor writes on every save, means the same as leaving it out). Never type a picture's size or list smaller copies; `validate-content` asks for any such field to be removed.

- **Size:** read from the picture file's header (`scripts/media/pictures.ts`) by `validate-content` and by the build, which adds it to the session the app loads, so the page reserves the picture's space before it loads.
- **Smaller copies:** the build makes WebP copies 400, 800 and 1600 px wide (only those narrower than the picture) with FFmpeg, at `dist/media-copies/<folder>/<file>/<width>.webp`, and the browser picks one by screen width. The dev server makes each copy on first request. Copies are never committed: they are kept in `node_modules/.cache/picture-copies`, named by the picture's contents, so an unchanged picture is not converted again. Copies carry none of the original's metadata.

The check uses FFmpeg 6 or later. CI installs Ubuntu's `ffmpeg` package on `ubuntu-24.04` with `scripts/ci/install-ffmpeg.sh`, which gives a slow mirror 3 minutes per try, tries 3 times, and logs the version (#71). Locally, use `brew install ffmpeg` on macOS, or, without admin rights, a release build from [ffmpeg.martin-riedl.de](https://ffmpeg.martin-riedl.de): download `ffmpeg.zip` and `ffprobe.zip` and their `.sha256` files, check them with `shasum -a 256 -c`, unzip into a folder you own (for example `~/.local/ffmpeg`), and add it to `PATH`. Without FFmpeg, `validate-media` fails with install instructions when there is media to check; the media tests are skipped outside CI.

Where each media file came from, and its rights, is recorded in `docs/MEDIA_PROVENANCE.md`. The Orientation demo's placeholder media is generated by `scripts/make-placeholder-media.ts`.

## Local content editor (demo)

GWEP staff edit content in [Sveltia CMS](https://sveltiacms.app/) at `/admin`, signed in with a username and password (see [Staff sign-in](#staff-sign-in)). On your own computer you can also try it with no account at all, on a **disposable copy** of the repository, so edits never touch your working copy or GitHub.

Once, make the copy next to this repository, as `../gwep-cst-cms-demo` (the command takes no arguments, and refuses if the copy already exists):

```sh
npm run cms:demo-copy
```

Then start the copy's site and editor (FFmpeg on `PATH` if you want to run the validators in the copy):

```sh
cd ../gwep-cst-cms-demo
npm run dev
```

Type or paste the commands as shown, without trailing comments: zsh, the macOS shell, does not treat `#` as a comment when typing commands, so anything after it is passed to the command.

Open http://localhost:5173/admin/ in **Google Chrome or Microsoft Edge** (local editing uses the browser's folder access, which other browsers do not have). Choose **Work with Local Repository** and pick the `gwep-cst-cms-demo` folder. Edit, then **Save**: the editor writes the changed files straight into the copy. The player at http://localhost:5173/ shows the change after a reload, and `npm run validate-content` and `npm run validate-media` in the copy check it. The editor does not commit; commit in the copy yourself if you want a history.

**Reset:** delete the copy and make a new one from the current commit (`cd` back to the repository first):

```sh
rm -rf ../gwep-cst-cms-demo
npm run cms:demo-copy
```

Safeguards:

- `cms:demo-copy` takes no arguments and always makes `../gwep-cst-cms-demo`. It clones the current commit onto a local `main`, removes every git remote, sets the commit identity to `CMS demo <cms-demo@localhost>`, links `node_modules` (excluded from git) and writes a marker in `.git/`.
- The editor opens only such a copy. Any folder without the marker, or with a git remote, is refused before anything is read or written, with a message saying how to recover (`admin/folder-guard.ts`).
- Uploads go to `public/media/<session>/` and are referenced as `/media/<session>/<file>`, the path rule both validators enforce. Before saving, the editor converts each uploaded picture to WebP (iPhone HEIC photos included), shrinks it to at most 2048 px, makes its file name safe for that rule, and refuses one still over 2 MB. Staff give only the picture and its description; the build reads its size and makes smaller copies (see [Picture sizes and smaller copies](#picture-sizes-and-smaller-copies)). Stock photo services are turned off.
- A save is refused, with the slide and what to fix, when a picture has no description (and is not marked decorative), a decorative picture has one, a picture is not a usable file type or name, or a picture the session already used has lost its file from the demo copy and was not uploaded again under the same name (`admin/picture-check.ts`). The missing-file check needs the opened folder, so it works only for local editing until production sign-in (#44); `validate-content` and `validate-media` stay the checks in CI.
- The editor is bundled from the exactly pinned `@sveltia/cms` package and served from this site, never from a CDN: `npm run build` builds it into `dist/admin/` (`vite.admin.config.ts`), and the dev server builds the same editor on the first `/admin` request and serves it as plain files, without Vite's live-reload client, which could reload the page while the editor saves.

Headers: `public/_headers` gives `/admin` its own content security policy: scripts, fonts and connections from this site only, no `'unsafe-eval'`, inline styles, and `blob:`/`data:` for picture previews and uploads. The dev and preview servers send exactly the same headers. Sveltia's built-in check of GitHub's status page is refused by that policy, so it never leaves the browser.

Manual check, after editor changes: Playwright cannot operate the browser's native folder picker, so the tests use a stand-in folder. Once, in Chrome, choose **Work with Local Repository**, pick the real `gwep-cst-cms-demo` folder and save an edit; then pick this repository's own folder and confirm it is refused.

Slide list: Sveltia CMS 0.263.0 renders list items only as they scroll into view, which left later slides out of the Tab order and hidden from screen readers. `admin/render-at-once.ts` has the slides in the edit pane's slide list rendered at once, so Tab reaches every slide; a test reaches slide 7 and the closing slide by Tab alone. Remove it once Sveltia renders every list item itself.

On your own computer the sign-in page also shows the staff username and password form; it signs in to the real service, so use Work with Local Repository for trying things out.

## Staff sign-in

Guides for GWEP staff, in plain language: the [staff guide](docs/STAFF_GUIDE.md) (sign in, edit, publish) and the [admin guide](docs/ADMIN_GUIDE.md) (accounts and roles). Update them when the editor or the sign-in service changes how a step looks.

Staff sign in to `/admin` on staging with a username and password, with no GitHub account (#44). The sign-in service is [Sveltia CMS Additions](https://sveltiacms.app/docs/additions), deployed by hand from `additions/` (see its README) at `https://gwep-cst-additions.<subdomain>.workers.dev`, and named in `scripts/cms/config.ts` (`ADDITIONS_URL`).

- **How a save works:** the service gives the signed-in editor a GitHub token that lasts about an hour and covers only this repository. Every save goes to its own branch and pull request (`publish_mode: editorial_workflow`), which CI checks: content and media rules, accessibility and the rest. Once the checks pass, staff choose **Publish** in the editor and the change reaches `main`, and so staging, with no maintainer involved. The password never leaves the browser: the service receives only a hash derived from it.
- **What staff cannot change:** `.github/CODEOWNERS` gives every file except `content/` and `public/media/` to the maintainers, and the `main` ruleset requires a code owner's review for those. Staff never edit them through the editor; the rule stops a misused or stolen staff account from changing code or reaching the deploy token.
- **Roles:** GWEP's admins are Max Zubatsky and Marla Berg-Weger, with the maintainer for setup. Admins add people, give them a role and reset passwords under **Administration**; editors edit and save; viewers only read. A new person, or one whose password was reset, signs in with a temporary password and must choose a new one (at least 12 characters) first. Disabling someone or changing their role ends their GitHub token at once.
- **Policy:** `/admin` may connect only to the service (`https:` and `wss:`) and the GitHub API, and may send a form only to `github.com`, for the setup wizard (`public/_headers`).
- **Previews:** only staging is on the service's list of allowed sites, so a pull request preview's `/admin` cannot sign in.

### One-time setup

Protect the repository **before** connecting the GitHub App, because the App can write to the repository and the Cloudflare token must be out of reach of anything it pushes.

1. Deploy the service with a setup code (`ADMIN_SECRET`), as `additions/README.md` says.
2. Merge the change that runs deploys in the `staging` and `preview` environments (`.github/workflows/ci.yml`). GitHub creates both environments on that first run.
3. **Repository protections** (a repository admin, #53), all before step 5:
   - a ruleset on `main` that requires a pull request with **0 approvals** and **review from Code Owners**, requires the status checks `checks`, `e2e`, `audit` and `secrets` to pass, and blocks force pushes and deletion;
   - until there is a second maintainer, give the maintainer (`@MATHEW-SHERENI`) the **Maintain** role and put only the **Maintain** role on the bypass list, **for pull requests only**, so their own code pull requests can be merged. Nothing else goes on the bypass list, never the GitHub App;
   - environment `staging`: deployment branches limited to `main`; environment `preview`: a maintainer as required reviewer;
   - add `CLOUDFLARE_API_TOKEN` as a secret of **both** environments, then **delete the repository secret**. The two variables stay repository variables;
   - check that the next push to `main` still deploys staging, and that a pull request's preview waits for approval and then deploys.
4. On `https://gwep-cst.<subdomain>.workers.dev/admin/`, choose **Use Admin Secret**, enter the code and create the first admin account. Do this on staging, not on a computer's own copy: it adds staging to the service's allowed sites.
5. An oss-slu owner runs **Use Admin Secret** in their own browser: the wizard opens GitHub's form to create the project's GitHub App, filled in, and then asks to install it. Install it on **Only select repositories → oss-slu/gwep-cst** (#53). Then check that the App is not on the ruleset's bypass list.
6. Change the setup code: set a new `ADMIN_SECRET` with `npx wrangler secret put ADMIN_SECRET` in `additions/`, then open **Use Admin Secret** with the new code; the wizard asks for the previous one once to re-protect the stored data.

### Checks before inviting staff

On staging, with two test editor accounts (A and B) and the admin, record the results on #44:

1. A signs in and saves a content change: it becomes a pull request, CI checks it, and A publishes it from the editor with no maintainer review. A's token works only on this repository.
2. A pull request from A's token that changes a code file cannot be merged without a code owner's review.
3. A pushing straight to `main` with that token is refused.
4. With A's editor open in a tab, the admin disables A: A's already-issued token is refused by GitHub, and A's next save in that tab fails. B keeps working.
5. The admin demotes B to viewer: B's write token stops working and B's next token is read-only.
6. **Sign Out Everywhere** and **Reset Password** end the person's sessions; after a reset, the temporary password leads to the new-password screen.
7. The admin's reset and disable steps, and the staff sign-in and new-password screens, work by keyboard alone and pass axe with no serious or critical findings.
8. A pull request preview's `/admin` cannot sign in.

## CMS config

`public/admin/config.yml` is generated from the slide modules by `npm run cms:generate`; never edit it by hand. CI runs `npm run cms:check`, which fails if the committed file is out of date. The file is JSON, which is also valid YAML.

## Continuous integration

Every pull request and every push to `main` runs the CI workflow, `.github/workflows/ci.yml`. It uses a read-only token. The only secret is the Cloudflare deploy token, used by the `deploy` job alone, which runs in the `staging` or `preview` environment and never for pull requests from forks or Dependabot.

| Check | What it runs |
| --- | --- |
| `checks` | `npm ci`, FFmpeg, lint, typecheck, content and media checks, unit tests, build, bundle budget |
| `e2e` | Playwright with axe, including the security-header test |
| `audit` | `node scripts/audit.ts` for the site and editor, `npm audit --audit-level=high` for `additions/` (fails on high or critical findings; see Dependency audit) |
| `lighthouse` | Lighthouse budgets; reports are kept as workflow artifacts, never uploaded publicly |
| `secrets` | gitleaks on the full git history (binary checked against its SHA-256 checksum) |
| `publishing-report` | Only on changes saved by the content editor (`cms/*` branches): both content checks, kept as a report for Publishing help. Not a required check |
| `deploy` | After the checks above pass: deploys staging (push to `main`) or a preview (pull request, except `cms/*` branches), then checks it (see Staging deployment) |
| `Site check` (separate workflow) | Daily at 07:23 UTC: checks staging and its certificate, and opens an issue when either fails (see Site monitoring). Not a pull request check |
| CodeQL | GitHub's CodeQL default setup, configured in the repository's code security settings. `.github/workflows/codeql.yml` is kept but only runs when started by hand, because default setup rejects its results |

Dependabot (`.github/dependabot.yml`) proposes npm and GitHub Actions updates weekly, and waits 14 days after each release. Actions are pinned to full commit SHAs.

**Required checks for `main`:** `checks`, `e2e`, `audit` and `secrets`. Add `lighthouse` once it passes reliably on GitHub's runner. The CodeQL check from default setup can also be required.

### Dependency audit

`scripts/audit.ts` runs `npm audit` and fails on any high or critical advisory, except those listed in `audit-exceptions.json`. Each exception names one advisory, the exact package path it comes through, the reason and an expiry date. The check also fails when an exception has expired, when the advisory shows up through any other path, and when an exception no longer matches anything, so remove it then.

The current exceptions cover two `domutils` advisories that reach us only through Sveltia CMS's `svgo`. No `svgo` release has a fix yet. Sveltia runs `svgo` only when the editor config turns on SVG optimisation, which ours does not, and the editor build replaces it with `admin/svgo-stub.ts`. `tests/node/editor-svgo.test.ts` keeps both true. When the exceptions expire on 2027-03-22, check whether Sveltia or `svgo` has a fixed release; renew them only with a reason.

Security headers live in `public/_headers` (Cloudflare format). `/admin` keeps every site header but replaces the content security policy with the editor's own.

## Publishing help

When a check fails on a change saved in the content editor, Publish is blocked, and the reason used to be only in CI logs staff cannot read (#80). Staff now open `/admin/publishing-help/`, signed in to the editor, and see each blocked change with plain reasons, for example "Slide 7 (landmark-state): the picture is larger than 2 MB. Make it smaller and upload it again." A failure the change did not cause says so: "This is not caused by your change. Try again later or contact OSS."

How it works:

1. On a `cms/*` pull request, the `publishing-report` job runs `validate-content` and `validate-media` with `--report`, which write what they found as codes and places only (`scripts/publishing-help/report.ts`), and uploads them.
2. `.github/workflows/publishing-help.yml` runs when CI starts and when it finishes. It is a `workflow_run` workflow, so it always runs `main`'s code, never the branch's, with only `actions: read` and `statuses: write`. It reads the report as untrusted data (size cap, strict schema) and posts up to five "Publishing help" commit statuses (`scripts/publishing-help/post-statuses.ts`). The messages are built only by `scripts/publishing-help/messages.ts`, using the editor's own field labels. None of these statuses is a required check.
3. `/admin/publishing-help/` (`admin/publishing-help/`) reads the open `cms/*` pull requests and their statuses with the signed-in editor's GitHub token, which may read statuses but not CI logs. It only reads, shows text as text, and connects only to `api.github.com`, under the editor's existing policy.

Changes saved by the editor get no preview deployment: a preview cannot sign in to the editor, and waiting for its approval would keep CI from finishing, so Publishing help would never arrive.

When a new check is added to `validate-content` or `validate-media`, give its problem a code in `scripts/publishing-help/report.ts` and a message in `messages.ts`; the tests check that every code has a message that fits a commit status (140 characters).

## Staging deployment

The site is deployed to Cloudflare Workers as static files (`wrangler.jsonc`), on the organisation-owned Cloudflare account. Nothing is deployed until `checks`, `e2e` and `lighthouse` pass.

- **Staging:** every push to `main` deploys `https://gwep-cst.<subdomain>.workers.dev`, then checks it and runs Lighthouse on the home page and a deep link.
- **Previews:** each pull request from this repository gets `https://pr-<number>-gwep-cst.<subdomain>.workers.dev`, checked the same way. Pull requests from forks and Dependabot are not deployed.
- **Not in search engines:** every page sends `X-Robots-Tag: noindex` (`public/_headers`). Remove it when the site launches at its public address (M3).
- **One small Worker:** `worker/index.ts` runs only for `/assets/` and `/admin/assets/`. Existing files pass through unchanged; a missing one gets a 404 that is never cached, instead of the app page with a one-year cache. Its requests count against the free plan's 100,000 a day; browsers cache built files for a year, so only first downloads count.
- **Editor sign-in:** staff sign in at `/admin` on staging (see [Staff sign-in](#staff-sign-in)). Deploys run in the `staging` and `preview` environments, which hold the Cloudflare token.

### One-time setup (an account administrator)

1. In Cloudflare, open **Workers & Pages** and choose the account's `workers.dev` subdomain (for example `gwep-oss`). It becomes part of every address above.
2. Under **My Profile → API Tokens → Create Token → Create Custom Token**, give it one permission, **Account → Workers Scripts → Edit**, for this account only, with an expiry date (for example the May 2027 handover). If the first deploy names another missing permission, add only that one.
3. In GitHub, under **Settings → Environments**, add the token as the secret `CLOUDFLARE_API_TOKEN` of both the `staging` and `preview` environments (not as a repository secret, see [Staff sign-in, one-time setup](#one-time-setup)), and under **Settings → Secrets and variables → Actions** add the repository variables `CLOUDFLARE_ACCOUNT_ID` (from the dashboard address or the account's overview page) and `CLOUDFLARE_WORKERS_SUBDOMAIN` (from step 1). Paste the token only there; never in an issue, chat or file.

Until all three are set, the `deploy` job says so and skips.

### Checking a deployment

`npm run check:deployment -- https://gwep-cst.<subdomain>.workers.dev` checks every Orientation deep link, an unknown address (the app's own "not found" page), the editor, a built script, the headers each path should get from `public/_headers`, that `/admin` and `/admin/index.html` redirect to `/admin/` with status 307, and that a missing file under `/assets/` or `/admin/assets/` is an uncached 404. When `dist/` holds the deployed build, as in CI, it first waits up to 90 s until the site serves that build, so it never checks the previous deployment. `check:lighthouse` tries a run again (up to three attempts) only when Lighthouse itself fails, printing why; a page over budget is never retried. To try the same against Cloudflare's local emulator: `npm run build`, then `./node_modules/.bin/wrangler dev --port 8790`, then check `http://127.0.0.1:8790`.

### Site monitoring

`.github/workflows/monitor.yml` checks staging every day at 07:23 UTC, and whenever someone runs **Actions → Site check → Run workflow**:

- `npm run check:deployment` against staging, as after a deploy (pages, headers, redirects, missing files);
- `node scripts/check-certificate.ts`: the HTTPS certificate must be trusted and valid for at least 21 more days (`scripts/monitor/certificate.ts`). Cloudflare renews `workers.dev` certificates itself, so this should only fail if something is wrong.

When a check fails, the workflow opens one issue, **Site check failed**, labelled `site-check`, with a link to the run, or adds a comment to the one already open. The next passing run closes it. GitHub notifies the people who watch the repository; GWEP staff have no GitHub accounts and are not notified, so the maintainer tells GWEP when the site is down for more than a short while. The workflow runs `main`'s code only, with read access to the repository and permission to write issues.

GitHub turns off scheduled workflows in a public repository after 60 days with no commits. If the Actions page shows **Site check** as disabled, open it and choose **Enable workflow**. Check this at handover and whenever the repository has been quiet for a while. When the site moves to its own address (M3), add that address to the workflow.

### Rolling back

In the Cloudflare dashboard, open **Workers & Pages → gwep-cst → Deployments**, choose the last good version and **Rollback**. From a terminal with the token set, `./node_modules/.bin/wrangler rollback` does the same. The next push to `main` deploys again, so also revert the pull request that caused the problem.

## License

The code is released under the [MIT License](LICENSE), copyright SLU Open Source and SLU GWEP. Session content, pictures and sounds (`content/` and `public/media/`) are not covered by it: their rights belong to GWEP or the sources recorded in `docs/MEDIA_PROVENANCE.md`. See [`CONTRIBUTING.md`](CONTRIBUTING.md) to take part, and [`CITATION.cff`](CITATION.cff) to cite the project. Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).
