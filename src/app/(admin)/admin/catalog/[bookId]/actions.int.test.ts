import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { insertBook } from "../../../../../../tests/fixtures/catalog";
import {
  insertParent,
  insertUserWithRole,
} from "../../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../../tests/integration/db";
import { auth } from "@/server/identity-access/auth";
import { endCurrentSession } from "@/server/identity-access/sessions";
import { getDb } from "@/server/lib/db";
import { editCatalogBook, signOutCatalogAdmin } from "./actions";

vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/server/identity-access/sessions", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/server/identity-access/sessions")>();
  return { ...actual, endCurrentSession: vi.fn() };
});

const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);
const endSession = vi.mocked(endCurrentSession);

beforeEach(resetDatabase);
afterEach(() => {
  mockedAuth.mockReset();
  endSession.mockReset();
  vi.mocked(revalidatePath).mockReset();
  vi.restoreAllMocks();
});

it("refuses unauthenticated and non-admin edits without writing an audit", async () => {
  const id = await insertBook("draft");
  const request = { id, revision: 0, intent: "save", fields: {} };
  mockedAuth.mockResolvedValue(null);
  expect(await editCatalogBook(request)).toMatchObject({
    ok: false,
    error: { code: "NOT_SIGNED_IN" },
  });
  for (const userId of [
    (await insertParent({ parentRole: "main" })).userId,
    (await insertUserWithRole("child")).userId,
  ]) {
    mockedAuth.mockResolvedValue({ user: { id: userId } });
    expect(await editCatalogBook(request)).toMatchObject({
      ok: false,
      error: { code: "NOT_AN_ADMIN" },
    });
  }
  expect(await getDb().collection("auditLog").countDocuments()).toBe(0);
  expect(
    await getDb().collection<{ _id: string }>("books").findOne({ _id: id }),
  ).not.toHaveProperty("catalogRevision");
});

it("rejects malformed request metadata before writing", async () => {
  const id = await insertBook("draft");
  const { userId } = await insertUserWithRole("admin");
  mockedAuth.mockResolvedValue({ user: { id: userId } });
  for (const input of [
    { id, revision: -1, intent: "save", fields: {} },
    { id, revision: 0.5, intent: "save", fields: {} },
    { id, revision: 0, intent: "archive", fields: {} },
    { id, revision: 0, intent: "save", fields: [] },
  ]) {
    expect(await editCatalogBook(input)).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
  }
  expect(await getDb().collection("auditLog").countDocuments()).toBe(0);
});

it("revalidates the Catalog list and editor only after a saved edit", async () => {
  const id = await insertBook("draft");
  const { userId } = await insertUserWithRole("admin");
  mockedAuth.mockResolvedValue({ user: { id: userId } });
  const request = {
    id,
    revision: 0,
    intent: "save",
    fields: {
      title: "Edited draft",
      author: "A. Writer",
      year: "2001",
      noIsbn: true,
    },
  };
  expect(await editCatalogBook(request)).toMatchObject({
    ok: true,
    data: { kind: "saved" },
  });
  expect(vi.mocked(revalidatePath).mock.calls).toEqual([
    ["/admin/catalog"],
    [`/admin/catalog/${id}`],
  ]);
  vi.mocked(revalidatePath).mockClear();
  expect(await editCatalogBook(request)).toMatchObject({
    ok: true,
    data: { kind: "stale" },
  });
  expect(revalidatePath).not.toHaveBeenCalled();
});

it("ends a signed-in admin's session", async () => {
  const { userId } = await insertUserWithRole("admin");
  mockedAuth.mockResolvedValue({ user: { id: userId } });
  await expect(signOutCatalogAdmin()).resolves.toEqual({
    ok: true,
    data: null,
  });
  expect(endSession).toHaveBeenCalledOnce();
});

it("refuses sign-out without an admin session", async () => {
  mockedAuth.mockResolvedValue(null);
  await expect(signOutCatalogAdmin()).resolves.toMatchObject({
    ok: false,
    error: { code: "NOT_SIGNED_IN" },
  });
  mockedAuth.mockResolvedValue({ user: { id: new ObjectId().toHexString() } });
  await expect(signOutCatalogAdmin()).resolves.toMatchObject({ ok: false });
  expect(endSession).not.toHaveBeenCalled();
});

it.each(["auth", "session"] as const)(
  "returns a safe sign-out error when %s fails",
  async (point) => {
    const { userId } = await insertUserWithRole("admin");
    const cause = new Error("private database detail");
    if (point === "auth") mockedAuth.mockRejectedValue(cause);
    else {
      mockedAuth.mockResolvedValue({ user: { id: userId } });
      endSession.mockRejectedValue(cause);
    }
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await signOutCatalogAdmin();
    expect(result).toMatchObject({
      ok: false,
      error: {
        code: "SIGN_OUT_FAILED",
        errorId: expect.any(String) as unknown,
      },
    });
    expect(JSON.stringify(result)).not.toContain(cause.message);
  },
);
