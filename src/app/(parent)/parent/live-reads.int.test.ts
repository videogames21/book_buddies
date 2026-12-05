import { beforeEach, describe, expect, it, vi } from "vitest";

import { auth } from "@/server/identity-access/auth";
import { insertBook } from "../../../../tests/fixtures/catalog";
import { insertChild } from "../../../../tests/fixtures/children";
import { insertConsentedMainParent } from "../../../../tests/fixtures/family";
import { insertShelfEntry } from "../../../../tests/fixtures/shelf";
import { insertUserWithRole } from "../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../tests/integration/db";
import { loadAwaitingFinishes } from "./awaiting-actions";
import { loadParentShelf } from "./children/[childId]/shelf/actions";

// The reads an open parent page repeats to pick up a child's moves (design/shlf.md,
// "Open pages update themselves"). Invented data only.

vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));

const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);
const signInAs = (userId: string | null) =>
  mockedAuth.mockResolvedValue(userId ? { user: { id: userId } } : null);

describe("a parent's live reads", () => {
  let childId: string;
  let otherChildId: string;

  beforeEach(async () => {
    await resetDatabase();
    const parent = await insertConsentedMainParent();
    const other = await insertConsentedMainParent();
    childId = await insertChild(parent.familyId);
    otherChildId = await insertChild(other.familyId);
    await insertShelfEntry(
      childId,
      await insertBook("active", "Mine"),
      "finished",
    );
    await insertShelfEntry(
      otherChildId,
      await insertBook("active", "Theirs"),
      "finished",
    );
    signInAs(parent.userId);
  });

  it("read the family's own shelf and books to confirm", async () => {
    const shelf = await loadParentShelf(childId);
    const awaiting = await loadAwaitingFinishes();

    for (const result of [shelf, awaiting]) {
      expect(result.ok).toBe(true);
      expect(JSON.stringify(result)).toContain("Mine");
      expect(JSON.stringify(result)).not.toContain("Theirs");
    }
  });

  it("give the same answer for another family's child and a malformed ID", async () => {
    for (const id of [otherChildId, "not/a/child", 7]) {
      expect(await loadParentShelf(id)).toMatchObject({
        ok: false,
        error: { code: "CHILD_NOT_FOUND" },
      });
    }
  });

  it.each(["child", "admin"] as const)("refuse a %s session", async (role) => {
    signInAs((await insertUserWithRole(role)).userId);

    for (const result of [
      await loadParentShelf(childId),
      await loadAwaitingFinishes(),
    ]) {
      expect(result).toMatchObject({
        ok: false,
        error: { code: "NOT_A_PARENT" },
      });
    }
  });

  it("refuse a request with no session", async () => {
    signInAs(null);

    for (const result of [
      await loadParentShelf(childId),
      await loadAwaitingFinishes(),
    ]) {
      expect(result).toMatchObject({
        ok: false,
        error: { code: "NOT_SIGNED_IN" },
      });
    }
  });
});
