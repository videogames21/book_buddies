import { Collection } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { auth } from "@/server/identity-access/auth";
import { getDb } from "@/server/lib/db";
import { ensureIndexes } from "@/server/setup/ensure-indexes";
import { listRemovedBooksForParent } from "@/server/shelf/parent-shelf";
import { insertBook } from "../../../../../../../tests/fixtures/catalog";
import { insertChild } from "../../../../../../../tests/fixtures/children";
import { insertConsentedMainParent } from "../../../../../../../tests/fixtures/family";
import {
  insertFinishConfirmation,
  insertRating,
  insertShelfEntry,
} from "../../../../../../../tests/fixtures/shelf";
import { insertUserWithRole } from "../../../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../../../tests/integration/db";
import { loadRemovedBooks } from "./actions";

// UC-SHLF-parent-view-shelf 3b. Invented data only.

vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));

const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);
const signInAs = (userId: string | null) =>
  mockedAuth.mockResolvedValue(userId ? { user: { id: userId } } : null);

describe("removed confirmed books (UC-SHLF-parent-view-shelf 3b)", () => {
  let familyId: string;
  let childId: string;
  let otherChildId: string;

  /** A confirmed book that is not on the shelf, unless the test shelves it. */
  async function confirmedBook(
    title: string,
    child = childId,
    status: "active" | "blocked" | "draft" = "active",
  ) {
    const bookId = await insertBook(status, title);
    await insertFinishConfirmation(child, bookId);
    return bookId;
  }

  beforeEach(async () => {
    await resetDatabase();
    await ensureIndexes(getDb());
    const parent = await insertConsentedMainParent();
    const other = await insertConsentedMainParent();
    familyId = parent.familyId;
    childId = await insertChild(familyId);
    otherChildId = await insertChild(other.familyId);
    signInAs(parent.userId);
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("lists, by title, only confirmed books that are off the shelf, with no rating", async () => {
    const zebra = await confirmedBook("Zebra Tales");
    const acorn = await confirmedBook("Acorn Days");
    await insertRating(childId, acorn, "lovedIt");
    await insertShelfEntry(
      childId,
      await confirmedBook("Still Shelved"),
      "readingNow",
    );
    await confirmedBook("Blocked Book", childId, "blocked");
    await confirmedBook("Draft Book", childId, "draft");
    await confirmedBook("Another Child's", otherChildId);
    // On no shelf and never confirmed.
    await insertBook("active", "Never Confirmed");

    expect(await loadRemovedBooks(childId)).toEqual({
      ok: true,
      data: [
        { bookId: acorn, title: "Acorn Days", author: "A. Writer" },
        { bookId: zebra, title: "Zebra Tales", author: "A. Writer" },
      ],
    });
  });

  it("is empty for a child with none", async () => {
    expect(await loadRemovedBooks(childId)).toEqual({ ok: true, data: [] });
  });

  it("gives the same answer for another family's child and a malformed ID", async () => {
    await confirmedBook("Theirs", otherChildId);
    expect(await listRemovedBooksForParent(familyId, otherChildId)).toBeNull();
    for (const id of [otherChildId, "not/a/child", 7]) {
      expect(await loadRemovedBooks(id)).toMatchObject({
        ok: false,
        error: { code: "CHILD_NOT_FOUND" },
      });
    }
  });

  it.each(["child", "admin"] as const)("refuses a %s session", async (role) => {
    signInAs((await insertUserWithRole(role)).userId);
    expect(await loadRemovedBooks(childId)).toMatchObject({
      ok: false,
      error: { code: "NOT_A_PARENT" },
    });
  });

  it("refuses a request with no session", async () => {
    signInAs(null);
    expect(await loadRemovedBooks(childId)).toMatchObject({
      ok: false,
      error: { code: "NOT_SIGNED_IN" },
    });
  });

  it("says a failed read failed, with an error ID and no detail", async () => {
    await confirmedBook("Acorn Days");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(Collection.prototype, "find").mockImplementation(() => {
      throw new Error("injected read failure");
    });

    const result = await loadRemovedBooks(childId);

    expect(result).toMatchObject({
      ok: false,
      error: { code: "LOAD_FAILED" },
    });
    expect(JSON.stringify(result)).not.toContain("injected");
  });
});
