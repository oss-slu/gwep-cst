import { describe, expect, it } from "vitest";
import {
  missingPictures,
  nameKey,
  pictureNotice,
  picturePaths,
  picturesToFix,
  watchUploads,
} from "../../admin/picture-check.ts";

const picture = (fields: Record<string, unknown>) => ({
  src: "/media/orientation/a.webp",
  ...fields,
});

describe("picturesToFix", () => {
  it("passes described pictures and decorative pictures with no description", () => {
    expect(
      picturesToFix({
        slides: [
          {
            id: "a",
            image: picture({ alt: "A lighthouse", decorative: false }),
          },
          { id: "b", image: picture({ alt: "", decorative: true }) },
          { id: "c", clips: [{ src: "/media/o/a.mp3", description: "" }] },
        ],
      }),
    ).toEqual([]);
  });

  it("names the slide and says what to do, in plain language", () => {
    expect(
      picturesToFix({
        slides: [
          { id: "title" },
          { id: "landmark", image: picture({ alt: "  " }) },
          { id: "swirl", image: picture({ alt: "Swirl", decorative: true }) },
          { image: picture({}) },
        ],
      }),
    ).toEqual([
      "Slide 2 (landmark): add a picture description for people who cannot see it, or tick “Decorative picture” if it adds nothing to the slide.",
      "Slide 3 (swirl): a decorative picture has no description. Clear the picture description, or untick “Decorative picture”.",
      "Slide 4: add a picture description for people who cannot see it, or tick “Decorative picture” if it adds nothing to the slide.",
    ]);
  });

  it("asks for a usable picture file in place of one the site cannot use", () => {
    expect(
      picturesToFix({
        slides: [
          { id: "a", image: { src: "/media/orientation/b.gif", alt: "B" } },
          {
            id: "c",
            image: { src: "/media/orientation/my photo.png", alt: "C" },
          },
        ],
      }),
    ).toEqual([
      "Slide 1 (a): “b.gif” cannot be used as a picture. Choose Replace and upload a JPEG, PNG, WebP or iPhone photo.",
      "Slide 2 (c): “my photo.png” cannot be used as a picture. Choose Replace and upload a JPEG, PNG, WebP or iPhone photo.",
    ]);
  });

  it("asks for a missing picture to be replaced", () => {
    expect(
      picturesToFix(
        { slides: [{ id: "a", image: picture({ alt: "A" }) }] },
        new Set(["/media/orientation/a.webp"]),
      ),
    ).toEqual([
      "Slide 1 (a): the picture file “a.webp” is missing. Choose Replace and upload the picture again.",
    ]);
  });

  it("ignores data without slides", () => {
    expect(picturesToFix(undefined)).toEqual([]);
    expect(picturesToFix({ title: "x" })).toEqual([]);
  });
});

describe("pictureNotice", () => {
  it("says nothing was saved and lists each fix as a step", () => {
    expect(pictureNotice(["Fix one.", "Fix two."])).toEqual({
      heading: "Not saved: check the pictures",
      text: "Nothing was saved. Fix the following, then select Save again.",
      steps: ["Fix one.", "Fix two."],
    });
  });
});

/** A small in-memory folder with the File System Access calls the check uses. */
function folder(files: Record<string, string>): FileSystemDirectoryHandle {
  const at = (prefix: string): unknown => ({
    getDirectoryHandle: (name: string) => {
      const path = `${prefix}${name}/`;
      return Object.keys(files).some((file) => file.startsWith(path))
        ? Promise.resolve(at(path))
        : Promise.reject(new DOMException("Not found", "NotFoundError"));
    },
    getFileHandle: (name: string) => {
      const text = files[`${prefix}${name}`];
      return text === undefined
        ? Promise.reject(new DOMException("Not found", "NotFoundError"))
        : Promise.resolve({ getFile: () => Promise.resolve(new Blob([text])) });
    },
  });
  return at("") as FileSystemDirectoryHandle;
}

describe("missingPictures", () => {
  const session = (...srcs: string[]) => ({
    slides: srcs.map((src, index) => ({
      id: `s${String(index)}`,
      image: { src, alt: "x" },
    })),
  });
  const entry = "content/sessions/orientation.json";

  it("reports pictures the saved session already used whose files are gone", async () => {
    const copy = folder({
      [entry]: JSON.stringify(
        session("/media/o/kept.png", "/media/o/gone.png"),
      ),
      "public/media/o/kept.png": "png",
    });
    expect(
      await missingPictures(
        copy,
        entry,
        session("/media/o/kept.png", "/media/o/gone.png"),
      ),
    ).toEqual(new Set(["/media/o/gone.png"]));
  });

  it("does not report a new path: a fresh upload is written during the save", async () => {
    const copy = folder({
      [entry]: JSON.stringify(session("/media/o/old.png")),
      "public/media/o/old.png": "png",
    });
    expect(
      await missingPictures(copy, entry, session("/media/o/new.webp")),
    ).toEqual(new Set());
  });

  it("does not report a missing picture uploaded again under the same name", async () => {
    const copy = folder({
      [entry]: JSON.stringify(session("/media/o/my-photo.webp")),
    });
    const current = session("/media/o/my-photo.webp");
    expect(await missingPictures(copy, entry, current)).toEqual(
      new Set(["/media/o/my-photo.webp"]),
    );
    expect(
      await missingPictures(copy, entry, current, new Set(["my-photo"])),
    ).toEqual(new Set());
  });

  it("reports nothing when there is no saved file to compare with", async () => {
    expect(
      await missingPictures(folder({}), entry, session("/media/o/a.png")),
    ).toEqual(new Set());
  });

  it("finds picture paths in slides, not sounds", () => {
    expect(
      picturePaths({
        slides: [
          { image: { src: "/media/o/a.png" } },
          { clips: [{ src: "/media/o/a.mp3" }] },
        ],
      }),
    ).toEqual(["/media/o/a.png"]);
  });
});

describe("upload names", () => {
  it("matches an uploaded file to the path the editor saves it at", () => {
    expect(nameKey("My Photo.PNG")).toBe("my-photo");
    expect(nameKey("/media/o/my-photo.webp")).toBe("my-photo");
    expect(nameKey("cms-replacement.png")).toBe(
      nameKey("/media/orientation/cms-replacement.webp"),
    );
  });

  it("collects the names of files chosen or dropped on the page", () => {
    const uploaded = watchUploads(document);
    const input = document.createElement("input");
    input.type = "file";
    document.body.append(input);
    // jsdom has no DataTransfer; a list of files stands in for a FileList.
    Object.defineProperty(input, "files", {
      value: [new File(["x"], "Beach Day.jpg")],
    });
    input.dispatchEvent(new Event("change", { bubbles: true }));

    const drop = new Event("drop", { bubbles: true });
    Object.defineProperty(drop, "dataTransfer", {
      value: { files: [new File(["y"], "map.png")] },
    });
    document.body.dispatchEvent(drop);

    expect([...uploaded]).toEqual(["beach-day", "map"]);
    input.remove();
  });
});
