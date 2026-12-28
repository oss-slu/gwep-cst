// Test-only player page: the real SessionPlayer and production slide types,
// playing tests/visual/player-session.json, or meal-session.json with
// session=meal; both pass the production session schema. The address is
// kept in memory, so this page never touches the app's routes.
// /tests/visual/player.html?slide=<slide id>&session=<fixture | meal>
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Route, Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import "../../src/app/global.css";
import "../../src/app/app.css";
import { SESSION_ROUTE } from "../../src/app/paths.ts";
import { sessionSchema } from "../../src/content/session-schema.ts";
import { StaticContentSource } from "../../src/content/static-content-source.ts";
import { createPlayerData } from "../../src/player/player-data.ts";
import { SessionPlayer } from "../../src/player/SessionPlayer.tsx";
import { slideRegistry } from "../../src/slides/registry.ts";
import meal from "./meal-session.json" with { type: "json" };
import session from "./player-session.json" with { type: "json" };

const params = new URLSearchParams(window.location.search);
const slideId = params.get("slide");
const slug = params.get("session") ?? "fixture";
const source = new StaticContentSource({
  loaders: {
    "/tests/visual/fixture.json": () => Promise.resolve(session),
    "/tests/visual/meal.json": () => Promise.resolve(meal),
  },
  schema: sessionSchema,
});
const data = createPlayerData(source, slideRegistry);
const location = memoryLocation({
  path: `/sessions/${slug}${slideId === null ? "" : `/${slideId}`}`,
});

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");
createRoot(root).render(
  <StrictMode>
    <Router hook={location.hook}>
      <Route path={SESSION_ROUTE}>
        {(params) => (
          <SessionPlayer
            data={data}
            slug={params.slug}
            slideId={params.slideId}
          />
        )}
      </Route>
    </Router>
  </StrictMode>,
);
