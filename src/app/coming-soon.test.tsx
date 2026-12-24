import { act, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { App } from "./App.tsx";
import { ui } from "./copy.ts";

// Every session in content/catalog.json is open now, but a session the
// catalog marks unavailable must still show "Coming soon" without loading the
// player. This file marks Childhood unavailable to keep that path tested.
vi.mock("./catalog.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("./catalog.ts")>();
  const catalog = real.catalog.map((entry) =>
    entry.slug === "childhood" ? { ...entry, available: false } : entry,
  );
  return {
    catalog,
    findCatalogEntry: (slug: string) =>
      catalog.find((entry) => entry.slug === slug),
  };
});

async function renderAt(path: string) {
  const location = memoryLocation({ path });
  await act(async () => {
    render(
      <Router hook={location.hook}>
        <App />
      </Router>,
    );
    await Promise.resolve();
  });
}

describe("a session the catalog marks unavailable", () => {
  it("is listed as Coming soon, as text that is not focusable", async () => {
    await renderAt("/");
    const list = screen.getByRole("list");
    const childhood = within(list).getByText("Childhood").closest("li");
    expect(childhood?.textContent).toBe(
      `1Childhood${ui.sessionList.comingSoon}`,
    );
    expect(
      childhood?.querySelectorAll("a, button, [tabindex]:not([tabindex='-1'])"),
    ).toHaveLength(0);
    expect(within(list).getAllByRole("link")).toHaveLength(13);
  });

  it.each(["/sessions/childhood", "/sessions/childhood/welcome"])(
    "%s shows Coming soon with a way back",
    async (path) => {
      await renderAt(path);
      const shown = screen.getByRole("heading", {
        level: 1,
        name: ui.errors.sessionComingSoon.heading,
      });
      expect(document.activeElement).toBe(shown);
      expect(
        screen
          .getByRole("link", { name: ui.backToSessions })
          .getAttribute("href"),
      ).toBe("/");
    },
  );
});
