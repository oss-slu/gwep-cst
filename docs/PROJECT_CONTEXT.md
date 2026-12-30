# CST Platform: Project Context

Last updated: December 30, 2026. Owner: Mathew Shereni (developer, SLU Open Source).

This file explains where the project came from, what has been decided, and where it is going. Read it before writing or reviewing any code. `AGENTS.md` at the repository root holds the working rules and the review checklist.

## 1. What we are building

A modern, accessible web app that delivers the fourteen Cognitive Stimulation Therapy (CST) group sessions used by Saint Louis University. Facilitators run the sessions in person or over video calls. GWEP staff edit the content themselves through a simple content editor (CMS), and SLU Open Source (OSS) maintains the code long term as an open-source project.

The app replaces an old WordPress site whose sessions were built in Articulate Storyline and can no longer be edited.

## 2. Background

- **CST** is an evidence-based group intervention for older adults with mild to moderate dementia. A course has fourteen themed sessions that follow the CST protocol.
- SLU's Family Center for Healthy Aging runs a long-standing, HRSA-funded geriatric education grant (current cycle 2024 to 2029) under the Geriatric Workforce Enhancement Program (GWEP).
- SLU is the North America CST Training Center and trains facilitators and trainers several times a year.
- The platform's purpose is to make CST deliverable virtually as well as in person.

## 3. The existing system and why it is being replaced

| Item | Fact |
| --- | --- |
| Address | indigenousdata.com (the name is unrelated to CST). The domain is registered to November 2027 and is now controlled by Max Zubatsky (GWEP) and Mathew Shereni (OSS) |
| Platform | WordPress 6.8.3, Elementor and Elementor Pro, Header Footer Elementor, Essential Addons, Happy Addons |
| Home page | A list of fourteen "Discover" links to `/presentations/<slug>/` |
| Sessions | Articulate Storyline 360 published output, about 23 to 30 slides each, with audio, images and interactive activities. Content last revised June 2021 |
| Status | The certificate expired June 19, 2026, which made the site effectively offline. Since December 2026 the address shows only the registrar's parking page: the WordPress site, the fourteen Storyline sessions and their pictures and sounds are no longer online, and no copy is known to exist (none in the Internet Archive). The current certificate belongs to the parking page |
| Source files | The fourteen `.story` source files, the hosting (cPanel) login and the WordPress login are held by the original external developer, who has been largely unresponsive for about two years. The repository set up to receive the source files (`oss-slu/SLU-CST-Storyline360-Source`) is empty |

Published Storyline output cannot be meaningfully edited, so without the source files no correction can be made. Even with them, GWEP would stay tied to a paid proprietary tool. Hence the rebuild.

## 4. Decision status

- **Approved.** GWEP approved the rebuild in December 2026: all fourteen sessions rebuilt from scratch in React, hosted on Cloudflare, with a git-based CMS for GWEP editors, maintained by OSS. The M0 prototype had been demonstrated at the GWEP meeting on Monday, November 23, 2026.
- **Staff sign-in and publishing** (decided in December 2026, #44, #53): GWEP staff sign in to the editor with a username and password only, with no GitHub account. They edit and publish on their own once the automated checks pass, with no maintainer in the loop. Max Zubatsky and Marla Berg-Weger are the editor's GWEP admins. Max Zubatsky approves content for publication.
- **Session levels** (decided December 29, 2026, after Max Zubatsky's request): every session comes in three levels, Level 1 Basic, Level 2 Intermediate and Level 3 Advanced, with buttons to move from any level to any other. The content model, checks and editor (#132, section 7) and the player (#131) are in place: a session with levels asks which level to start with, and every level slide has buttons to the other levels. Childhood and Physical Games have placeholder levels for the GWEP meeting on January 4, 2027. Placeholder levels for every session (#130), with the rule that every session has all three, are still to come. To confirm with GWEP: whether Next at the end of a level goes on to the closing slides (built that way) or into the next level.
- The domain is back under GWEP and OSS control (section 3). The original source files, the published sessions and their media were not recovered and are no longer online, so every session's content comes from GWEP. The rebuild does not depend on recovery.
- The existing Scope of Work (SOW) was written for fixing the Storyline modules; its deliverables are now met through the rebuild (section 4.1). Code must not assume anything about money or contracts.

### 4.1 Scope of Work deliverables and where they stand

| SOW deliverable | How the rebuild meets it | Status |
| --- | --- | --- |
| 1. Recover access and source files | No longer on the critical path: the rebuild needs neither the `.story` files nor the WordPress logins | Domain recovered. Source files, sessions and media not recovered |
| 2. Restore HTTPS so it renews itself | The new site is on Cloudflare, which issues and renews certificates automatically. The old address now shows only a parking page (section 3) | Done for the new site. Expiry monitoring not built |
| 3. Common slide corrections (Session 14 name, no red circle, larger year, no "A, B, C") | Built into the shared slide types and the session list, so every session gets them | Done for Orientation and the session list; the other sessions get them in M2 |
| 4. Known defects (Beatles answer, broken or quiet audio) | The Number Games slide is rebuilt with 64. The build makes every clip the same loudness and `validate-media` measures the result, so a quiet clip cannot be published (#62) | Number Games in M2. GWEP's replacement audio still needed |
| 5. Exploratory testing and Site Condition Report | The old site is no longer online, so it cannot be tested. Audio quality is enforced instead by `validate-media` on every new clip | Cannot be done on the old site. What each session needs from GWEP is tracked in #65 |
| 6. Open source authoring tool evaluation | Not part of the rebuild's code; a separate written comparison | Not written |
| 7. Enhancements (single thermometer, Food Planning meal summary, Childhood question, four Orientation slides) | Built as slide types and content | Thermometer and the four Orientation slides done (Orientation media in #63). Childhood and Food Planning in M2 |
| 8. Operational handover | Staff guide and admin guide for the editor (#79), README runbooks, operations handbook | Guides in progress. Handbook and recorded handover session in M3 |

Gaps:

- No written authoring tool comparison (deliverable 6).
- No Site Condition Report, because the old site is gone; the content of the thirteen remaining sessions must come from GWEP (deliverable 5, #65).
- No uptime or certificate expiry monitoring for the new site yet (deliverable 2, and M0 design §2.5).
- GWEP's approved Orientation pictures, answers and audio, with confirmed rights (#63).
- No recorded handover session yet (deliverable 8).

## 5. Goals and non-goals

Goals:

1. All fourteen sessions rebuilt, following the CST protocol, with GWEP's known corrections built in.
2. GWEP staff can change text, pictures and audio without a developer.
3. Accessible for older adults and people living with dementia or hearing loss (WCAG 2.1 AA as the floor, see `AGENTS.md`).
4. Works on a shared screen in a room, over Zoom, and on computers, tablets and phones.
5. Nothing depends on one person: SLU-owned accounts, code in the OSS GitHub organization, MIT license.

Non-goals (for now):

- Native mobile apps. A responsive web app covers the use cases.
- Collecting personal or health data. The app stores no personal data unless GWEP explicitly asks and approves it (see section 12).
- Clinical content authoring. GWEP supplies and approves all content; developers only implement it.

## 6. Users and how the app is used

Decided items are marked; the rest are working assumptions until GWEP answers the requirements questions (section 11):

- **Facilitator** presents a session on a shared screen or in a video call and clicks through slides and activities with the group.
- **Participants** watch and respond out loud. They may not use a mouse themselves.
- **Editor** (GWEP staff) updates content in the CMS and publishes it once the checks pass (decided, section 4). Max Zubatsky and Marla Berg-Weger are the editor's admins.
- **Maintainer** (OSS developer) handles code, deployment and larger changes.
- Public, no viewer sign-in. Only the CMS requires a login (decided, section 4).

## 7. Architecture

| Concern | Choice | Notes |
| --- | --- | --- |
| Framework | React with TypeScript (strict), built with Vite | Static single-page app, no server code for viewers |
| Routing | wouter | `/` session list, `/sessions/:slug` player, `/sessions/:slug/:slide` deep links. Chosen in M0-06 (#9) |
| Content | JSON files in the repository, one per session, validated with zod at build time | Content never hardcoded in components |
| CMS | Sveltia CMS (git-based, reads the Decap CMS config format), at `/admin` | Bundled from the pinned npm package and served from this site. Edits become commits to GitHub. Locally it edits a disposable copy through the browser's folder access (Chrome or Edge). Staff sign in with a username and password through Sveltia CMS Additions, a Worker on the same Cloudflare account (`additions/`, #44, #53). Every save becomes a pull request that CI checks; staff then publish it from the editor with no maintainer review, and code files stay under maintainer review (#78). When a check blocks publishing, `/admin/publishing-help/` explains why in plain language (#80). Replaced Decap CMS in #30 for accessibility and a policy without `'unsafe-eval'` |
| Media | `public/media/<session>/...` in the repository for the prototype | Move large audio to Cloudflare R2 later if needed |
| Hosting | Cloudflare (static assets on Workers or Pages) | Automatic HTTPS and certificate renewal |
| Testing | Vitest and React Testing Library for units, Playwright for end-to-end, axe-core for automated accessibility checks | |
| Quality | ESLint, Prettier, TypeScript `strict`, `npm run validate-content` | |
| CI | GitHub Actions: lint, type-check, test, validate content, build | Runs on every pull request |
| License | MIT for code | Content and media rights are separate and still to be confirmed by GWEP |

### Content model (draft)

```json
{
  "slug": "orientation",
  "number": 9,
  "title": "Orientation Session",
  "slides": [
    { "type": "title", "id": "welcome", "heading": "Welcome to CST" },
    { "type": "calendar-day", "id": "day" },
    { "type": "weather", "id": "weather" },
    {
      "type": "reveal",
      "id": "landmark-1",
      "level": 1,
      "prompt": "What state is the famous landmark located in?",
      "image": { "src": "/media/orientation/landmark-1.jpg", "alt": "..." },
      "answer": "..."
    }
  ]
}
```

Each slide has a `type` that maps to one React component and a stable `id`. Shared slides (day, month, year, weather) are reusable types, so a fix to one applies to every session.

Any slide can have a `level`: 1 (Basic), 2 (Intermediate) or 3 (Advanced). A slide without one is shown at every level, like the welcome, the calendar and the closing. The level names are site text in `content/site.json`. In a session the slides run: slides for every level, then Level 1, Level 2 and Level 3, then slides for every level again; `validate-content` rejects any other order and names the slide (#132). In the player, a group at a level sees the shared slides and that level's own; the address names the level (`/sessions/childhood/day?level=2`), and a meal summary needs a meal builder before it on every level's path (#131).

## 8. Slide types (component catalogue)

| Type | Purpose | Notes |
| --- | --- | --- |
| `title` | Session title, welcome, closing | |
| `calendar-day`, `calendar-month`, `calendar-year` | Orientation slides | No red circle. Large calendar text |
| `weather` | Today's weather | One thermometer with a marker the facilitator can move (replaces separate hot and cold thermometers) |
| `sounds` | Play sound clips and guess | No "A, B, C" labels. Every clip normalized to one loudness target. Each clip has a text description |
| `reveal` | Picture or question, answer appears on click | Used heavily, including the four new Orientation slides |
| `image-choice` | Choose among pictures | |
| `drag-drop` | Sort items into groups | Works by click, tap and keyboard; dragging is an extra (#68). Matching pairs is not built until a session needs it |
| `quiz` | Question with options and a reveal | |
| `meal-builder` and `meal-summary` | Food Planning session: choose meal items, then show the whole meal together | One choice per course, kept in memory for the session only; the summary shows every course before it and says when nothing was chosen (#69) |
| `discussion` | Open prompt with an image | |

Every slide type has the shared fields `id`, `level` and `notes` (section 7), added through the base slide schema.

## 9. The fourteen sessions

| # | Title | Old path | New slug |
| --- | --- | --- | --- |
| 1 | Childhood | `/presentations/childhood/` | `childhood` |
| 2 | Physical Games | `/presentations/phisicalgames/` | `physical-games` |
| 3 | Food Planning | `/presentations/foodplanning/` | `food-planning` |
| 4 | Current Affairs | `/presentations/currentaffairs/` | `current-affairs` |
| 5 | Famous People | `/presentations/famouspeople/` | `famous-people` |
| 6 | Word Association | `/presentations/wordassociation/` | `word-association` |
| 7 | Art | `/presentations/artpresentation/` | `art` |
| 8 | Animal Categorization | `/presentations/animalpresentation` | `animals` |
| 9 | Orientation | `/presentations/orientation/` | `orientation` |
| 10 | Using Money | `/presentations/usingmoney/` | `using-money` |
| 11 | Number Games | `/presentations/numberspresentation/` | `number-games` |
| 12 | Word Games | `/presentations/wordgames/` | `word-games` |
| 13 | Transportation | `/presentations/transportation/` | `transportation` |
| 14 | Quiz Game (formerly "What Would Be Worst") | `/presentations/whatwoudlbeworse/` | `quiz-game` |

GWEP and OSS now control the old domain (section 3). If it is pointed at the new site, each old path gets a permanent redirect to its new slug.

## 10. Corrections and enhancements GWEP has already requested

From GWEP's document `CST virtual edits.docx`, to be built into the new sessions:

- Session 14 renamed to "Quiz Game Session".
- Day and Month slides: remove the red circle.
- Year slide: larger calendar text.
- Sounds slides: remove the "A, B, C" labels.
- Number Game: the Beatles question "When I'm ___" must reveal 64, not 65.
- Audio clips that do not play, play the wrong sound or are too quiet (Word Game, Food Planning, Childhood, Orientation). In the rebuild, all audio is checked and normalized.
- Weather slide: one thermometer with a movable marker.
- Food Planning: a final slide showing all of the meal choices together.
- Childhood: replace "When did you finish school?" with "How did you get to school?".
- Orientation: four new reveal slides from `orientation session updates.pptx` (landmark state, landmark country, food countries, clothing countries). We will request the original PowerPoint and its twelve images from GWEP for M1.

### Orientation reveal prompts (verbatim)

Source: the signed Scope of Work, Deliverable #7, which quotes GWEP's `orientation session updates.pptx`. Use these prompts exactly as written and in this order.

1. What state is the famous landmark located?
2. The famous landmark is located in what country?
3. What countries are known for this food?
4. What country is known for this type of clothing?

Each prompt is a `reveal` slide that pairs an image with an answer; the answer appears only when the facilitator activates the Reveal control. In M0, both the image and the answer are placeholders and are clearly labeled as placeholders.

Note: Mathew will ask GWEP to confirm whether prompt 1 is missing a final "in". Not yet confirmed (November 25, 2026), so the supplied wording above stays unchanged.

## 11. Questions sent to GWEP (answers requested by November 20, 2026)

Status on December 23, 2026:

1. How sessions are run (room, Zoom, own devices) and which devices are used most. **Open.**
2. Who uses the site, and whether it should be public or require sign-in. **Answered:** the site stays public; only the editor requires sign-in, for GWEP staff (section 4).
3. Whether the fourteen sessions keep their current order and slides. **Open.**
4. Which activities must work in every session. **Open.**
5. What editors need to change themselves, and whether changes need review before going live. **Answered:** staff change text, pictures and sounds and publish on their own once the automated checks pass; Max Zubatsky approves content for publication (section 4).
6. Accessibility needs beyond large text and clear audio (captions, transcripts, languages). **Open.**
7. Whether the site should collect any information (feedback, attendance). **Open.** Until GWEP answers in writing, nothing is collected (section 12).
8. Whether sessions ever run without reliable internet. **Open.**
9. Branding (SLU or GWEP logos, colors, site name). **Open.**
10. What the mid-December prototype must show to count as a success. **Open.**

Also resolved since the November 23 demo: the rebuild is approved, and staff edit and publish content (section 4). Still pending: who supplies the approved Orientation images, answers and audio, and confirms the rights to use them (#63).

For the open questions, follow the assumptions in section 6 and keep choices easy to change.

## 12. Constraints

- **Privacy:** no analytics, tracking, cookies or third-party scripts, and no personal data, unless GWEP approves in writing. GWEP is responsible for IRB and other regulatory requirements.
- **Media rights:** existing images and audio may be licensed stock from the original developer. Until GWEP confirms rights, the prototype uses clearly marked placeholder or openly licensed media.
- **Secrets:** no credentials, tokens or keys in the repository. Ever.
- **Ownership:** domain, Cloudflare and GitHub accounts belong to SLU or GWEP, with OSS as administrators.

## 13. Roadmap

| Milestone | Target date | Scope |
| --- | --- | --- |
| M0: Demo prototype | Monday, November 23, 2026 (done: demonstrated that day) | Session list, session player, core slide types, Orientation session with placeholder media, CMS editing shown locally |
| M1: MVP | Mid-December 2026 (by December 18) | Deployed on Cloudflare, CMS with editor login, Orientation complete with the four new slides, shared slides finished, accessibility checks passing in CI. **Done:** staging on Cloudflare (#43), staff sign-in (#44, #53), checks before inviting staff (#78), publishing help (#80), shared slides and the four Orientation slides with placeholder media, accessibility checks in CI. **Waiting:** GWEP's approved Orientation media (#63), the staff and admin guides (#79), GWEP staff starting to use the editor |
| M2: All sessions | End of February 2027 | Remaining thirteen sessions, all corrections built in, GWEP review of each session |
| M3: Launch | March 2027 | Accessibility review, testing with facilitators, editor training, operations handbook, switch to the new address |
| Handover | Before May 2027 | Documentation complete so other OSS developers can take over |

M1 target for December 18: one deployed, GWEP-approved Orientation session and one verified staff editing workflow.

Status reports go to GWEP every Friday before the biweekly Monday meetings (starting November 23, 2026).

## 14. Team and workflow

| Who | Role |
| --- | --- |
| Mathew Shereni | Developer and project owner. Final say on technical decisions and merges |
| Claude | Writes the code: features, tests and documentation, on feature branches with pull requests |
| Codex and Antigravity | Review every pull request against `AGENTS.md`. They comment and suggest; they do not push to the author's branch unless Mathew asks |
| Daniel Shown | OSS Program Director, kept informed |
| Max Zubatsky (GWEP) | CST program lead. Approves content for publication; editor admin |
| Marla Berg-Weger (GWEP) | Editor admin; tests the staff guide |
| GWEP contacts (both) | Requirements and acceptance |

Flow: issue, then branch `feat/<short-name>`, then pull request with a filled-in template, then reviews from Codex and Antigravity, then Mathew merges.
