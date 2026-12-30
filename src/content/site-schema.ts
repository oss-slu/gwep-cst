import { z } from "zod";

// content/site.json holds the site name and every piece of interface text.
// The app imports it directly; this schema checks it at build time.

const text = z.string().trim().min(1, "Text must not be empty");

function template(...placeholders: readonly string[]) {
  return text.refine(
    (value) => placeholders.every((name) => value.includes(`{${name}}`)),
    `Text must contain ${placeholders.map((name) => `{${name}}`).join(" and ")}`,
  );
}

const message = z.strictObject({ heading: text, text });

export const siteSchema = z.strictObject({
  name: text,
  ui: z.strictObject({
    loading: text,
    backToSessions: text,
    sessionList: z.strictObject({
      intro: text,
      heading: text,
      start: text,
      comingSoon: text,
      editContent: text,
    }),
    player: z.strictObject({
      previous: text,
      next: text,
      controls: text,
      position: template("current", "total"),
    }),
    // The names of the session levels (#132), by level number.
    levels: z.strictObject({
      every: text,
      names: z.strictObject({ 1: text, 2: text, 3: text }),
      // The player (#131): the question when a session opens, the name of
      // the row of level buttons, and the progress line at a level.
      choose: text,
      buttons: text,
      position: template("level", "current", "total"),
    }),
    slides: z.strictObject({
      reveal: z.strictObject({ show: text, hide: text }),
      discussion: z.strictObject({ show: text, hide: text }),
      quiz: z.strictObject({ correct: text, answer: template("answer") }),
      dragDrop: z.strictObject({
        tray: text,
        putIn: template("group"),
        putBack: text,
        startAgain: text,
        pickedUp: template("item"),
        moved: template("item", "group"),
        returned: template("item"),
        cancelled: text,
        revealed: text,
        hidden: text,
        restarted: text,
      }),
      meal: z.strictObject({
        chosen: template("item", "course"),
        cleared: template("course"),
        skipped: text,
      }),
      image: z.strictObject({ failed: text, retry: text, retrying: text }),
      sound: z.strictObject({
        play: text,
        stop: text,
        retry: text,
        loading: text,
        failed: text,
      }),
    }),
    errors: z.strictObject({
      pageNotFound: message,
      sessionNotFound: message,
      sessionComingSoon: message,
      slideNotFound: message.extend({ firstSlide: text }),
      invalidContent: message,
      loadFailed: message.extend({ retry: text, reload: text }),
    }),
  }),
});
