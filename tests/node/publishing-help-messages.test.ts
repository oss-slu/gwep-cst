// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  describeProblem,
  fieldPlace,
  fitStatus,
  MAX_MESSAGE_LENGTH,
  NOT_YOUR_CHANGE,
  READY,
  registeredFields,
  RUNNING,
} from "../../scripts/publishing-help/messages.ts";
import {
  CONTENT_CODES,
  MAX_PROBLEMS,
  MAX_REPORT_BYTES,
  MEDIA_CODES,
  mergeReports,
  parseReport,
  type ReportProblem,
} from "../../scripts/publishing-help/report.ts";

const fields = registeredFields();
const reveal = { number: 7, id: "landmark-state", type: "reveal" };

describe("parseReport (#80)", () => {
  const valid = {
    version: 1,
    problems: [
      {
        kind: "content",
        code: "picture-description",
        slide: reveal,
        field: "image.alt",
      },
      { kind: "media", code: "too-large", media: "picture", slide: reveal },
    ],
  };

  it("reads a report written by the checks", () => {
    expect(parseReport(JSON.stringify(valid))).toEqual(valid);
  });

  it.each([
    ["not JSON", "{"],
    ["another version", JSON.stringify({ ...valid, version: 2 })],
    [
      "an unknown code",
      JSON.stringify({
        version: 1,
        problems: [{ kind: "content", code: "delete-everything" }],
      }),
    ],
    [
      "free text where only codes belong",
      JSON.stringify({
        version: 1,
        problems: [
          { kind: "content", code: "field", message: "Click this link" },
        ],
      }),
    ],
    [
      "a slide id that is not a slide id",
      JSON.stringify({
        version: 1,
        problems: [
          {
            kind: "content",
            code: "field",
            slide: { number: 1, id: "<b>visit evil.example</b>" },
          },
        ],
      }),
    ],
    [
      "a field path with other characters",
      JSON.stringify({
        version: 1,
        problems: [{ kind: "content", code: "field", field: "image/../x" }],
      }),
    ],
    [
      "too many problems",
      JSON.stringify({
        version: 1,
        problems: Array.from({ length: MAX_PROBLEMS + 1 }, () => ({
          kind: "content",
          code: "unreadable",
        })),
      }),
    ],
    ["a report over the size limit", " ".repeat(MAX_REPORT_BYTES + 1)],
  ])("rejects %s", (_name, text) => {
    expect(parseReport(text)).toBeUndefined();
  });

  it("joins the content and media parts, keeping at most the limit", () => {
    const part = {
      version: 1 as const,
      problems: Array.from({ length: 150 }, (): ReportProblem => ({
        kind: "content",
        code: "unreadable",
      })),
    };
    expect(mergeReports([part, part]).problems).toHaveLength(MAX_PROBLEMS);
  });
});

describe("fieldPlace (#80)", () => {
  it("finds the editor's label for a field inside a slide", () => {
    const revealFields = fields.get("reveal") ?? [];
    expect(fieldPlace(revealFields, "image.alt")).toEqual({
      label: "Picture description",
    });
    expect(fieldPlace(revealFields, "id")).toEqual({ label: "Slide id" });
  });

  it("names the item of a list, counted from 1", () => {
    expect(
      fieldPlace(fields.get("sounds") ?? [], "clips[1].sound.description"),
    ).toEqual({ label: "Sound description", item: 2 });
  });

  it("finds nothing for a path the slide type does not have", () => {
    expect(fieldPlace(fields.get("reveal") ?? [], "clips[0]")).toBeUndefined();
  });
});

describe("describeProblem (#80)", () => {
  it("names the slide and the box in the editor's own words", () => {
    expect(
      describeProblem(
        {
          kind: "content",
          code: "picture-description",
          slide: reveal,
          field: "image.alt",
        },
        fields,
      ),
    ).toBe(
      "Slide 7 (landmark-state): describe the picture in “Picture description”, or switch on “Decorative picture”.",
    );
    expect(
      describeProblem(
        { kind: "content", code: "field", slide: reveal, field: "prompt" },
        fields,
      ),
    ).toBe(
      "Slide 7 (landmark-state): check “Question”. It may be empty, too long or not filled in correctly.",
    );
  });

  it("says how levels must be ordered, naming the slide's Level box (#132)", () => {
    const message = describeProblem(
      { kind: "content", code: "slide-level", slide: reveal, field: "level" },
      fields,
    );
    expect(message).toBe(
      "Slide 7 (landmark-state): check “Level”. The order is Level 1, then 2, then 3, with Every level slides before or after them.",
    );
    expect(message.length).toBeLessThanOrEqual(MAX_MESSAGE_LENGTH);
  });

  it("gives the exact reason for a picture or sound file", () => {
    expect(
      describeProblem(
        { kind: "media", code: "too-large", media: "picture", slide: reveal },
        fields,
      ),
    ).toBe(
      "Slide 7 (landmark-state): the picture is larger than 2 MB. Make it smaller and upload it again.",
    );
    expect(
      describeProblem(
        {
          kind: "media",
          code: "sound-silent",
          media: "sound",
          slide: { number: 6, id: "sounds", type: "sounds" },
        },
        fields,
      ),
    ).toBe(
      "Slide 6 (sounds): the sound is silent. Check the recording and upload it again.",
    );
  });

  it("asks for a file no slide uses to be removed", () => {
    expect(
      describeProblem(
        { kind: "media", code: "too-large", media: "sound", name: "dog.mp3" },
        fields,
      ),
    ).toBe(
      "The sound dog.mp3 is not used on any slide and cannot be published as it is. Ask OSS to remove it.",
    );
  });

  it("falls back to plain advice when the field is not known", () => {
    expect(
      describeProblem(
        { kind: "content", code: "field", slide: reveal, field: "colour" },
        fields,
      ),
    ).toBe(
      "Slide 7 (landmark-state): something on this slide is not filled in correctly. Contact OSS if you cannot find it.",
    );
  });

  const longSlide = { number: 999, id: "a".repeat(60), type: "sounds" };
  const everyProblem: ReportProblem[] = [
    ...CONTENT_CODES.flatMap((code): ReportProblem[] => [
      { kind: "content", code },
      {
        kind: "content",
        code,
        slide: longSlide,
        field: "clips[5].sound.description",
      },
    ]),
    ...MEDIA_CODES.flatMap((code) =>
      (["picture", "sound"] as const).flatMap((media): ReportProblem[] => [
        { kind: "media", code, media, slide: longSlide },
        { kind: "media", code, media, name: `${"b".repeat(76)}.mp3` },
        { kind: "media", code, media },
      ]),
    ),
  ];

  it.each(everyProblem.map((problem) => [JSON.stringify(problem), problem]))(
    "fits a commit status: %s",
    (_name, problem) => {
      const message = describeProblem(problem, fields);
      expect(message.length).toBeGreaterThan(20);
      expect(message.length).toBeLessThanOrEqual(MAX_MESSAGE_LENGTH);
    },
  );

  it("keeps the fixed messages within a commit status", () => {
    for (const message of [READY, RUNNING, NOT_YOUR_CHANGE])
      expect(message.length).toBeLessThanOrEqual(MAX_MESSAGE_LENGTH);
    expect(fitStatus("x".repeat(200))).toHaveLength(MAX_MESSAGE_LENGTH);
  });
});
