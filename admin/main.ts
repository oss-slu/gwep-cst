// The content editor at /admin: Sveltia CMS, with the local folder picker
// limited to the disposable demo copy.
import { init, registerEventListener } from "@sveltia/cms";
import { guardFolderPicker } from "./folder-guard.ts";
import { messages } from "./messages.ts";
import { createNotice } from "./notice.ts";
import {
  missingPictures,
  pictureNotice,
  picturesToFix,
  watchUploads,
} from "./picture-check.ts";
import { renderSlideListAtOnce } from "./render-at-once.ts";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

const notice = createNotice(document);
// The demo copy the editor opened, for the picture check below.
let folder: FileSystemDirectoryHandle | undefined;
guardFolderPicker(window, notice.show, notice.clear, (opened) => {
  folder = opened;
});
// On this computer, say how to open the demo copy: GitHub sign-in is not set
// up until the editor is deployed (M1).
if (
  LOOPBACK.has(location.hostname) &&
  window.showDirectoryPicker !== undefined
) {
  notice.show(messages.start, false);
}
// Every slide in the Tab order and to screen readers (render-at-once.ts).
renderSlideListAtOnce(globalThis);
// A picture that cannot be used stops the save (#45). The editor shows the
// error in its own dialog, which takes focus; the notice stays afterwards
// with the list of what to fix.
const uploaded = watchUploads(document);
registerEventListener({
  name: "preSave",
  handler: async ({ entry }) => {
    const { data, path } = entry.toJS();
    const missing =
      folder === undefined
        ? new Set<string>()
        : await missingPictures(folder, path, data, uploaded);
    const problems = picturesToFix(data, missing);
    if (problems.length === 0) return;
    notice.show(pictureNotice(problems), false);
    throw new Error(`Nothing was saved. ${problems.join(" ")}`);
  },
});

await init();
