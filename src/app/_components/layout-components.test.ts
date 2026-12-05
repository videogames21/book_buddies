import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ActionRow } from "./action-row";
import { AppHeader } from "./app-header";
import { BackLink } from "./back-link";
import { buttonClass } from "./buttons";
import { Shell } from "./shell";

// Issue #171 Stage B: the shared layout components of architecture §8.2.12.

const textOf = (html: string) =>
  html
    .split(/<[^>]*>/)
    .filter(Boolean)
    .join("");

describe("BackLink", () => {
  const html = renderToStaticMarkup(
    createElement(BackLink, { href: "/child/shelf", page: "my shelf" }),
  );

  it("opens the fixed page it is given and names it", () => {
    expect(html).toMatch(/^<a [^>]*href="\/child\/shelf"/);
    expect(textOf(html)).toBe("← Back to my shelf");
  });

  it("hides the arrow from screen readers", () => {
    expect(html).toContain(
      '<span aria-hidden="true">← </span>Back to my shelf',
    );
  });
});

describe("ActionRow", () => {
  const main = createElement("button", { type: "submit" }, "Save");
  const secondary = createElement("button", { type: "button" }, "Cancel");

  it("puts the secondary action before the main one, so the main one is on the right", () => {
    const text = textOf(
      renderToStaticMarkup(createElement(ActionRow, { main, secondary })),
    );
    expect(text).toBe("CancelSave");
  });

  it("renders the main action alone when there is no secondary one", () => {
    const html = renderToStaticMarkup(createElement(ActionRow, { main }));
    expect(textOf(html)).toBe("Save");
    expect(html.match(/<button/g)).toHaveLength(1);
  });
});

describe("AppHeader", () => {
  it("shows the app name first, then the identity and Sign out", () => {
    const html = renderToStaticMarkup(
      createElement(AppHeader, {
        identity: createElement("span", null, "Robin"),
        signOut: createElement("button", { type: "submit" }, "Sign out"),
      }),
    );
    expect(html).toMatch(/^<header/);
    expect(textOf(html)).toBe("BookBuddiesRobinSign out");
  });

  it("shows only the app name when it is given nothing else", () => {
    const html = renderToStaticMarkup(createElement(AppHeader, {}));
    expect(textOf(html)).toBe("BookBuddies");
    expect(html).not.toContain("<div");
  });
});

describe("Shell", () => {
  it("marks its audience and keeps header, page and footer in that order", () => {
    const html = renderToStaticMarkup(
      createElement(Shell, {
        audience: "child",
        header: createElement("header", null, "H"),
        footer: createElement("footer", null, "F"),
        children: createElement("main", null, "M"),
      }),
    );
    expect(html).toContain('data-audience="child"');
    expect(textOf(html)).toBe("HMF");
  });
});

describe("buttonClass", () => {
  it("gives each kind its own class beside the shared one", () => {
    const kinds = ["primary", "secondary", "danger"] as const;
    const classes = kinds.map((kind) => buttonClass(kind).split(" "));
    for (const parts of classes) expect(parts).toHaveLength(2);
    expect(new Set(classes.map((parts) => parts[0])).size).toBe(1);
    expect(new Set(classes.map((parts) => parts[1])).size).toBe(3);
  });
});
