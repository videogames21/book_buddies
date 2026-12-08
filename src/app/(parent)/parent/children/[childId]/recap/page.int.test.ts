import { ObjectId } from "mongodb";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertBook } from "../../../../../../../tests/fixtures/catalog";
import { insertChild } from "../../../../../../../tests/fixtures/children";
import { insertConsentRecord } from "../../../../../../../tests/fixtures/family";
import { insertShelfEntry } from "../../../../../../../tests/fixtures/shelf";
import {
  insertParent,
  insertUserWithRole,
} from "../../../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../../../tests/integration/db";

vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));
// The header's Sign out reads the router; a server render has none mounted.
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

const { default: RecapPage } = await import("./page");
const { auth } = await import("@/server/identity-access/auth");
const { getDb, withTransaction } = await import("@/server/lib/db");
const { resetClock, setClock } = await import("@/server/lib/clock");
const { insertChildIdentity } =
  await import("@/server/child-identity/child-identity");
const recap = await import("@/server/accounts-family/recap");
const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);

// UC-PAR-view-growth-report, the recap page (design/par.md, Tests). Invented data only.
// The page is a server component, so what reaches the browser is its rendered markup.

const NOW = new Date("2026-12-06T18:00:00Z");

type Outcome =
  { html: string } | { redirect: string | undefined } | { notFound: true };

async function open(childId: string, period?: string): Promise<Outcome> {
  try {
    const tree = await RecapPage({
      params: Promise.resolve({ childId }),
      searchParams: Promise.resolve(period ? { period } : {}),
    });
    return { html: renderToStaticMarkup(tree) };
  } catch (err) {
    const digest = (err as { digest?: string }).digest ?? "";
    if (digest.startsWith("NEXT_REDIRECT")) {
      return { redirect: digest.split(";")[2] };
    }
    if (digest.endsWith(";404")) return { notFound: true };
    throw err;
  }
}

async function html(childId: string, period?: string) {
  const outcome = await open(childId, period);
  if (!("html" in outcome)) throw new Error(JSON.stringify(outcome));
  return outcome.html;
}

/** A signed-in Main Parent with one child, Starfish, who added one book yesterday. */
async function signedInFamily() {
  const parent = await insertParent({ parentRole: "main" });
  await insertConsentRecord(parent, true);
  const childId = await insertChild(parent.familyId, { nickname: "Starfish" });
  await withTransaction((tx) =>
    insertChildIdentity(tx, { childId, age: 7, grade: "2" }),
  );
  const book = await insertBook("active", "Owl Night");
  await insertShelfEntry(
    childId,
    book,
    "readingNow",
    new Date(NOW.getTime() - 86_400_000),
  );
  mockedAuth.mockResolvedValue({ user: { id: parent.userId } });
  return { ...parent, childId };
}

beforeEach(async () => {
  await resetDatabase();
  mockedAuth.mockReset();
  setClock(() => NOW);
});
afterEach(() => {
  vi.restoreAllMocks();
  resetClock();
});

describe("/parent/children/[childId]/recap (UC-PAR-view-growth-report)", () => {
  it("steps 3-4: the back link to home, the child's heading, the period switch with the current one marked, the four sections and the dated line", async () => {
    const { childId } = await signedInFamily();
    const page = await html(childId);
    expect(page).toContain('href="/parent"');
    expect(page).toContain("Back to home");
    expect(page).toContain("Starfish’s recap</h1>");
    expect(page).toMatch(
      /<a aria-current="page" href="[^"]*recap\?period=week">Past week<\/a>/,
    );
    expect(page).toMatch(/<a href="[^"]*recap\?period=month">Past month<\/a>/);
    for (const heading of [
      "Summary",
      "Reading interests",
      "Recommendations you confirmed",
      "Bookshelf activity",
    ]) {
      expect(page).toContain(`>${heading}</h2>`);
    }
    expect(page).toContain(
      "In the past week, Starfish finished no books, rated no books and added or moved 1 book on the shelf.",
    );
    expect(page).toContain("Owl Night is in Reading Now");
    expect(page).toContain('dateTime="2026-12-05T18:00:00.000Z"');
  });

  it("period: month is read from the query and marked; anything else is week", async () => {
    const { childId } = await signedInFamily();
    expect(await html(childId, "month")).toMatch(
      /aria-current="page" href="[^"]*recap\?period=month"/,
    );
    expect(await html(childId, "year")).toMatch(
      /aria-current="page" href="[^"]*recap\?period=week"/,
    );
  });

  it("signed out: redirects to /sign-in, without next until sign-in takes it (#65)", async () => {
    const { childId } = await signedInFamily();
    mockedAuth.mockResolvedValue(null);
    expect(await open(childId, "month")).toEqual({ redirect: "/sign-in" });
  });

  it("not a parent: a child's or an admin's session answers not found", async () => {
    const { childId } = await signedInFamily();
    for (const role of ["child", "admin"] as const) {
      const { userId } = await insertUserWithRole(role);
      mockedAuth.mockResolvedValue({ user: { id: userId } });
      expect(await open(childId)).toEqual({ notFound: true });
    }
  });

  it("malformed child ID: not found, and no read is called", async () => {
    await signedInFamily();
    const read = vi.spyOn(recap, "getRecapForParent");
    expect(await open("not-a-uuid")).toEqual({ notFound: true });
    expect(read).not.toHaveBeenCalled();
  });

  it("another family's child, or an unknown one: not found, with no hint whether the child exists", async () => {
    const { childId } = await signedInFamily();
    const other = await insertParent({ parentRole: "main" });
    await insertConsentRecord(other, true);
    mockedAuth.mockResolvedValue({ user: { id: other.userId } });
    expect(await open(childId)).toEqual({ notFound: true });
    expect(await open("44444444-4444-4444-8444-444444444444")).toEqual({
      notFound: true,
    });
  });

  it("2b: a revoked family sees only the withdrawn message and the link to review or download child data, with the back link and no period switch or sections", async () => {
    const { childId, familyId } = await signedInFamily();
    await getDb()
      .collection("consentRecords")
      .updateOne(
        { familyId: new ObjectId(familyId) },
        { $set: { revokedAt: NOW } },
      );
    const page = await html(childId);
    expect(page).toContain("Back to home");
    expect(page).toContain(
      "Consent for your family was withdrawn, so this recap is no longer shown.",
    );
    expect(page).toMatch(
      /<a class="[^"]*" href="\/parent\/settings\/child-data">Review or download child data<\/a>/,
    );
    expect(page).not.toContain("Starfish");
    expect(page).not.toContain("Owl Night");
    expect(page).not.toContain("Past week");
    expect(page).not.toContain("<h2");
  });

  it("3a: with nothing in the period, the week or month empty-state message replaces the summary and the two dated sections, and reading interests still show", async () => {
    const { childId } = await signedInFamily();
    // Move Starfish's only shelf line outside both periods.
    await getDb()
      .collection("shelfEntries")
      .updateMany(
        { childId },
        { $set: { movedAt: new Date(NOW.getTime() - 40 * 86_400_000) } },
      );
    for (const [period, name] of [
      ["week", "past week"],
      ["month", "past month"],
    ] as const) {
      const page = await html(childId, period);
      expect(page).toContain(
        `Nothing new for Starfish in the ${name}. Their activity will show here.`,
      );
      expect(page).toContain(">Reading interests</h2>");
      for (const heading of [
        "Summary",
        "Recommendations you confirmed",
        "Bookshelf activity",
      ]) {
        expect(page).not.toContain(`>${heading}</h2>`);
      }
      expect(page).not.toContain("Owl Night");
      expect(page).not.toContain("<time");
    }
  });

  it("3b: a failed read throws to the route's error page, so nothing partial is rendered", async () => {
    const { childId } = await signedInFamily();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(recap, "getRecapForParent").mockResolvedValueOnce({
      ok: false,
      error: { code: "LOAD_FAILED", message: "x", errorId: "e1" },
    });
    await expect(open(childId)).rejects.toThrow();
  });
});
