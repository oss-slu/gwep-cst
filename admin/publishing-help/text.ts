// The words on /admin/publishing-help/ (#80), for GWEP staff. Plain language;
// the reasons themselves come from the "Publishing help" statuses.
export const text = {
  title: "Why can't I publish?",
  intro:
    "This page lists your saved changes that are not published yet, and what to do about each one.",
  checking: "Checking your changes…",
  checkAgain: "Check again",
  backToEditor: "Back to the editor",
  signedOut:
    "Sign in to the editor first, then come back to this page. The editor opens in this tab.",
  signInRanOut:
    "Your sign-in has run out. Open the editor, sign in again, then come back to this page.",
  unavailable:
    "Your changes could not be checked right now. Wait a minute, then choose Check again.",
  noChanges: "You have no saved changes waiting to be published.",
  states: {
    waiting:
      "The site has not started checking this change yet. Wait a few minutes, then choose Check again.",
    running:
      "The site is checking this change. Wait about 10 minutes, then publish it in the editor.",
    ready: "All checks passed. You can publish this change in the editor.",
    blocked: "Publish is blocked. Fix the following, save, and check again:",
  },
  /** Heading for one change, such as "Orientation". */
  change: (session: string) => `Change to ${session}`,
} as const;
