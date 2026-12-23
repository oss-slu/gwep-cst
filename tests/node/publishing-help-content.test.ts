// @vitest-environment node
import { describe, expect, it } from "vitest";
import { contentReportProblem } from "../../scripts/publishing-help/content-report.ts";
import { slidePlace } from "../../scripts/publishing-help/places.ts";

const file = "content/sessions/orientation.json";
const session = {
  slug: "orientation",
  slides: [
    { type: "title", id: "welcome", heading: "" },
    {
      type: "reveal",
      id: "landmark-state",
      image: { src: "/media/orientation/a.png", alt: "", decorative: false },
    },
    {
      type: "reveal",
      id: "landmark-country",
      image: { src: "/media/orientation/b.png", alt: "Arch", decorative: true },
    },
    { type: "title", id: "<script>", heading: "x" },
  ],
};
const problem = (path: string) => ({ file, path, message: "any" });

describe("contentReportProblem (#80)", () => {
  it("tells a missing picture description from a decorative one with text", () => {
    expect(
      contentReportProblem(problem("slides[1].image.alt"), {
        sessionData: session,
      }),
    ).toEqual({
      kind: "content",
      code: "picture-description",
      slide: { number: 2, id: "landmark-state", type: "reveal" },
      field: "image.alt",
    });
    expect(
      contentReportProblem(problem("slides[2].image.alt"), {
        sessionData: session,
      }).code,
    ).toBe("decorative-description");
  });

  it("tells an unreadable picture from size fields only developers write", () => {
    expect(
      contentReportProblem(problem("slides[1].image.src"), {
        sessionData: session,
        picture: true,
      }).code,
    ).toBe("picture-file");
    expect(
      contentReportProblem(problem("slides[1].image.width"), {
        sessionData: session,
        picture: true,
      }).code,
    ).toBe("field");
  });

  it("sends the locked session fields and the catalog to the developers", () => {
    for (const path of ["slug", "number", "title"])
      expect(
        contentReportProblem(problem(path), { sessionData: session }).code,
      ).toBe("session-details");
    expect(
      contentReportProblem(problem("slides[0].heading"), {
        sessionData: undefined,
        catalog: true,
      }).code,
    ).toBe("session-details");
  });

  it("reports an unreadable file and a problem outside any slide", () => {
    expect(
      contentReportProblem(problem(""), { sessionData: undefined }),
    ).toEqual({ kind: "content", code: "unreadable" });
    expect(
      contentReportProblem(problem("slides"), { sessionData: session }),
    ).toEqual({ kind: "content", code: "field" });
  });
});

describe("slidePlace (#80)", () => {
  it("leaves out a slide id or type that is not in the allowed form", () => {
    expect(slidePlace(session, "slides[3].heading")).toEqual({
      slide: { number: 4, type: "title" },
      field: "heading",
    });
  });

  it("keeps the slide but not a field path in another form", () => {
    expect(slidePlace(session, "slides[0].a b")).toEqual({
      slide: { number: 1, id: "welcome", type: "title" },
    });
  });

  it("is undefined for paths that are not on a slide", () => {
    expect(slidePlace(session, "title")).toBeUndefined();
  });
});
