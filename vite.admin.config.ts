import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

// The content editor at /admin (admin/index.html), built on its own after the
// site (npm run build), so nothing it bundles can end up in the viewer's
// files. Output goes to dist/admin/, next to the config.yml copied there from
// public/admin/. The dev server serves admin/index.html directly.
export default defineConfig({
  root: "admin",
  base: "/admin/",
  publicDir: false,
  cacheDir: "../.vite",
  resolve: {
    alias: [
      // Leaves svgo, and the advisories it carries, out of the editor
      // (audit-exceptions.json); see admin/svgo-stub.ts.
      {
        find: /^svgo\/browser$/,
        replacement: fileURLToPath(
          new URL("admin/svgo-stub.ts", import.meta.url),
        ),
      },
    ],
  },
  build: {
    outDir: "../dist/admin",
    // The site's build has already filled dist/; keep it.
    emptyOutDir: false,
    // Sveltia CMS is one large bundle by design (about 2.6 MB); it loads
    // only on /admin.
    chunkSizeWarningLimit: 4000,
    rolldownOptions: {
      input: {
        editor: "admin/index.html",
        // Why Publish is blocked, for staff (#80). It does not load Sveltia.
        "publishing-help": "admin/publishing-help/index.html",
      },
    },
  },
});
