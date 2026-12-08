# Staff sign-in service (#44)

GWEP staff sign in to the content editor at `/admin` with a username and password. This folder deploys the service that checks them: [Sveltia CMS Additions](https://github.com/sveltia/sveltia-cms-additions) (MIT), a Cloudflare Worker with a Durable Object that stores the accounts, on the Workers Free plan. It has no code of its own: everything comes from the exactly pinned `@sveltia/cms-additions` package.

- Address: `https://gwep-cst-additions.<account subdomain>.workers.dev`, in the same Cloudflare account as the site.
- Staff never need GitHub. The service saves their edits through the project's GitHub App, installed on `oss-slu/gwep-cst` only, with a token that lasts about an hour and covers only that repository.
- `src/index.js` and `wrangler.jsonc` are the package's own template (v1.0.2), unchanged apart from the Worker's `name`. Keep them that way, so they can be compared at each update.

## Deploying (a maintainer, from their own computer)

The service is not deployed by CI: the CI token is used by pull request previews, and the service holds the GitHub App's key and the staff accounts. Deploy it by hand, signed in to Cloudflare yourself:

```sh
cd additions
npm ci
npx wrangler login
npx wrangler secret put ADMIN_SECRET
npm run deploy
```

- Make the admin secret with `openssl rand -base64 32`, keep it in a password manager, and type or paste it only into the `wrangler secret put` prompt. Never put it in the repository, an issue, chat or email.
- `npm ci` does not run install scripts (`.npmrc`), as in the rest of the repository. The package asks for Node 26 for its own development tools; the service runs on Cloudflare's runtime, so the Node 24 used here is enough and the engine check is off for this folder only.
- After deploying, `https://gwep-cst-additions.<account subdomain>.workers.dev/version` reports the version and `setup.admin_secret: "ok"`.

## Updating

Dependabot proposes new releases 14 days after they come out. Read the release notes, merge, then deploy again as above. Change `wrangler.jsonc` only if the notes say to.
