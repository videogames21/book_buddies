import { beforeEach, describe, expect, it, vi } from "vitest";
import { insertBook } from "../../../../../../../tests/fixtures/catalog";
import { insertChild } from "../../../../../../../tests/fixtures/children";
import { insertConsentRecord } from "../../../../../../../tests/fixtures/family";
import { insertParent } from "../../../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../../../tests/integration/db";

// UC-REC-kid-onboarding step 2 (issue #176): the page sends the form no book list, so
// the catalog never reaches the browser. Invented data only.

vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));
const { auth } = await import("@/server/identity-access/auth");
const catalog = await import("@/server/catalog/books");
const { default: ReadingProfilePage } = await import("./page");
const { ReadingProfileForm } = await import("./reading-profile-form");

const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);

/** Every element in a rendered tree, depth first. */
function elements(node: unknown): { type: unknown; props: object }[] {
  if (Array.isArray(node)) return node.flatMap(elements);
  if (typeof node !== "object" || node === null || !("props" in node)) {
    return [];
  }
  const element = node as { type: unknown; props: { children?: unknown } };
  return [element, ...elements(element.props.children)];
}

describe("reading-profile page (UC-REC-kid-onboarding step 2, #176)", () => {
  beforeEach(async () => {
    await resetDatabase();
    mockedAuth.mockReset();
  });

  it("2, no catalog sent: the form gets no book list, and the rendered page holds no fixture book's title", async () => {
    const parent = await insertParent({ parentRole: "main" });
    await insertConsentRecord(parent, true);
    const childId = await insertChild(parent.familyId);
    await insertBook("active", "Lantern Hill Fixture");
    await insertBook("active", "Moon Garden Fixture");
    const reads = [
      vi.spyOn(catalog, "listPickerBooks"),
      vi.spyOn(catalog, "searchPickerBooks"),
    ];
    mockedAuth.mockResolvedValue({ user: { id: parent.userId } });

    const page = await ReadingProfilePage({
      params: Promise.resolve({ childId }),
    });

    const form = elements(page).find(
      (element) => element.type === ReadingProfileForm,
    );
    expect(form?.props).toEqual({
      childId,
      interests: expect.any(Array) as unknown,
      privacyNoticeUrl: expect.any(String) as unknown,
    });
    const rendered = JSON.stringify(page);
    expect(rendered).not.toContain("Lantern Hill Fixture");
    expect(rendered).not.toContain("Moon Garden Fixture");
    for (const read of reads) expect(read).not.toHaveBeenCalled();
  });
});
