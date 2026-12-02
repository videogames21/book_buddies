import { describe, expect, it } from "vitest";
import { createReportDocument, REPORT_FILENAME } from "./report-download";

describe("child-data report document", () => {
  it("creates a standalone, readable HTML document rather than raw JSON", () => {
    const markup =
      '<article><h2>Stored information</h2><table><caption>Parent note</caption><tbody><tr><th scope="row">Note</th><td>Why: context for recommendations</td><td>&lt;b&gt;Ocean stories&lt;/b&gt;</td></tr></tbody></table></article>';
    const document = createReportDocument(markup, "table { width: 100%; }");

    expect(REPORT_FILENAME).toBe("bookbuddies-child-data-report.html");
    expect(document).toMatch(/^<!doctype html>/);
    expect(document).toContain('<html lang="en">');
    expect(document).toContain("<table>");
    expect(document).toContain("Why: context for recommendations");
    expect(document).toContain("&lt;b&gt;Ocean stories&lt;/b&gt;");
    expect(document).toContain('<meta name="referrer" content="no-referrer">');
    expect(document).toContain("default-src 'none'; img-src data:");
    expect(document).not.toContain('"schemaVersion"');
    expect(document).not.toContain("<script");
  });

  it("keeps the same rendered markup and CSS used by the on-screen report", () => {
    const markup = '<article class="report_abc"><p>Puffin</p></article>';
    const css = ".report_abc { color: rgb(15, 23, 42); }";
    const document = createReportDocument(markup, css);

    expect(document).toContain(markup);
    expect(document).toContain(css);
  });
});
