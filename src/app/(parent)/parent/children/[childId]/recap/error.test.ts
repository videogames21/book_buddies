import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import RecapError from "./error";

// The header's Sign out reads the router; a server render has none mounted.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

// UC-PAR-view-growth-report 3b, the recap's own error page (design/par.md, Tests).

describe("recap error page (3b)", () => {
  it("shows the retry message, Try again and the back link to home, and nothing about the error or the child", () => {
    const page = renderToStaticMarkup(
      createElement(RecapError, { retry: () => {} }),
    );
    expect(page).toContain("We couldn’t load this recap just now.");
    expect(page).toMatch(
      /<button type="button" class="[^"]*">Try again<\/button>/,
    );
    expect(page).toMatch(
      /<a [^>]*href="\/parent"[^>]*>.*Back to home<\/span><\/a>/,
    );
    expect(page).toContain("<h1>Recap</h1>");
    expect(page).not.toMatch(/error|Error|failed/);
  });
});
