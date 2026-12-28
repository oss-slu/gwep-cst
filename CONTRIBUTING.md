# Contributing

Thank you for helping with the CST Platform. It delivers Cognitive Stimulation Therapy sessions to older adults, many living with dementia, low vision or hearing loss, so accessibility and privacy come before everything else.

Before you start, read:

- [`docs/PROJECT_CONTEXT.md`](docs/PROJECT_CONTEXT.md): what the project is, what has been decided, and the roadmap.
- [`AGENTS.md`](AGENTS.md): the conventions, the accessibility and privacy rules, and the review checklist. They apply to everyone, not only AI agents.
- [`README.md`](README.md): how to run, test and deploy the app.

## Changing session content

GWEP staff change text, pictures and sounds through the content editor at `/admin`, not through code. See [`docs/STAFF_GUIDE.md`](docs/STAFF_GUIDE.md). Session content is clinical material approved by GWEP: developers do not change its meaning, and raise concerns in an issue instead.

## Changing code

1. **Start from an issue** that says what is needed and why.
2. **Post a short plan on the issue and wait for a maintainer to approve it** before you change code, configuration or content. Say what changes, which files, the risks, and how you will test it, and answer the Gate 1 questions in [`docs/AI_DEVELOPMENT_SECURITY_REVIEW.md`](docs/AI_DEVELOPMENT_SECURITY_REVIEW.md). If the work needs to change from the plan, ask again.
3. **Work on a branch** (`feat/<short-name>`, `fix/<short-name>` or `docs/<short-name>`), never on `main`. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
4. **Open a pull request** that starts with `Closes #<issue>`, says what changed and how it was tested, and reports the Gate 2 results with evidence.
5. **Reviewers check it against the AGENTS.md checklist.** A maintainer approves and merges it.

Ask before adding any dependency, and give a one-line reason in the pull request.

## Checks every pull request must pass

```sh
npm run lint
npm run typecheck
npm test
npm run validate-content
npm run validate-media   # needs FFmpeg, see the README
npm run build
npm run test:e2e
```

CI runs these, plus a dependency audit, secret scanning, CodeQL, SonarCloud and Lighthouse.

## Rules that are never relaxed

- Slide text at least 24 px, contrast at least 4.5:1 (aim for 7:1), every action by keyboard and by a single click or tap, visible focus, targets at least 44 px, and zero serious or critical axe findings.
- No analytics, tracking, cookies, third-party scripts or personal data.
- No secrets, tokens or passwords anywhere in the repository.
- Content lives in `content/`, never in components.

## Conduct

Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

By contributing, you agree that your code is released under the [MIT License](LICENSE). Session content, pictures and sounds are not covered by it (see the README).
