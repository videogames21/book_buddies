import { ObjectId } from "mongodb";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertBatch } from "../../../../../tests/fixtures/batches";
import { insertBook } from "../../../../../tests/fixtures/catalog";
import { insertSignedInChild } from "../../../../../tests/fixtures/child-session";
import {
  insertFinishConfirmation,
  insertRating,
  insertShelfEntry,
} from "../../../../../tests/fixtures/shelf";
import { insertSuggestion } from "../../../../../tests/fixtures/suggestions";
import {
  insertParent,
  insertUserWithRole,
} from "../../../../../tests/fixtures/users";
import { resetDatabase } from "../../../../../tests/integration/db";
import type { InterestKey } from "@/server/recommendation/interests";

// UC-SHLF-kid-dashboard (design/shlf.md, Tests). Invented data only. The page is a
// server component, so what reaches the browser is its rendered markup.

vi.mock("@/server/identity-access/auth", () => ({ auth: vi.fn() }));
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) =>
        jar.has(name) ? { name, value: jar.get(name) } : undefined,
      delete: (name: string) => jar.delete(name),
    }),
}));

const { default: ChildDashboardPage } = await import("./page");
const { auth } = await import("@/server/identity-access/auth");
const { sessionCookie } =
  await import("@/server/identity-access/session-cookie");
const { getDb, withTransaction } = await import("@/server/lib/db");
const { resetClock, setClock } = await import("@/server/lib/clock");
const { insertChildIdentity } =
  await import("@/server/child-identity/child-identity");
const catalog = await import("@/server/catalog/rule-candidates");
const reactions = await import("@/server/recommendation/reactions");
const interestSignals =
  await import("@/server/recommendation/interest-signals");
const shelfHistory = await import("@/server/shelf/shelf-history");
const mockedAuth = vi.mocked(
  auth as unknown as () => Promise<{ user: { id: string } } | null>,
);

// 12:00 on 1 December in the test zone, America/Chicago.
const NOW = new Date("2026-12-01T18:00:00Z");
const HOUR = 3_600_000;

/** A child of invented data with the age the recommendation reads need. */
async function child(nickname = "Starfish") {
  const created = await insertSignedInChild(nickname);
  await withTransaction((tx) =>
    insertChildIdentity(tx, { childId: created.childId, age: 7, grade: "2" }),
  );
  return created;
}

async function signedIn(nickname?: string) {
  const created = await child(nickname);
  jar.set(sessionCookie().name, created.session.sessionToken);
  mockedAuth.mockResolvedValue({ user: { id: created.userId } });
  return created;
}

async function render(): Promise<string> {
  return renderToStaticMarkup(await ChildDashboardPage());
}

/** The text a child sees, tag by tag, with entities decoded. */
const visibleText = (html: string) =>
  html
    .split(/<[^>]*>/)
    .filter(Boolean)
    .map((t) => t.replaceAll("&amp;", "&").replaceAll("&#x27;", "'"));

/** The digest Next.js gives a redirect or a 404 thrown while rendering. */
async function digestOf(run: () => Promise<unknown>): Promise<string> {
  try {
    await run();
  } catch (err) {
    return (err as { digest?: string }).digest ?? "thrown";
  }
  return "rendered";
}

/** A batch a parent confirmed an hour before its deadline. */
function confirmedBatch(childId: string, bookIds: string[]) {
  return insertBatch({
    childId,
    bookIds,
    status: "released",
    releasedAt: new Date(NOW.getTime() - 2 * HOUR),
    handoffDeadline: new Date(NOW.getTime() - HOUR),
  });
}

async function onboarding(childId: string, interests: InterestKey[]) {
  await getDb()
    .collection("readingProfiles")
    .insertOne({
      _id: new ObjectId(),
      childId,
      interests,
      favoriteBookIds: [],
      onboardingComplete: true,
      savedAt: new Date("2026-11-01T12:00:00Z"),
    });
}

/** Everything the use case must leave unchanged (POST-2). */
async function snapshot() {
  const all = (name: string) => getDb().collection(name).find().toArray();
  return {
    shelf: await all("shelfEntries"),
    ratings: await all("ratings"),
    confirmations: await all("finishConfirmations"),
    batches: await all("recommendationBatches"),
    reactions: await all("recommendationReactions"),
    profiles: await all("readingProfiles"),
    suggestions: await all("parentSuggestions"),
  };
}

/** A child with an approved book, three interests and shelf activity. */
async function fullDashboard(childId: string) {
  const pick = await insertBook("active", "Owl Night", { author: "B. Hooter" });
  await confirmedBatch(childId, [pick]);
  // fantasy, adventure and mystery: three current interests.
  await onboarding(childId, ["fantasy", "adventure", "mystery"]);
  const reading = await insertBook("active", "Moon Garden");
  await insertShelfEntry(childId, reading, "readingNow", NOW);
  const done = await insertBook("active", "Crab Cove");
  await insertShelfEntry(childId, done, "finished");
  await insertFinishConfirmation(childId, done);
  await insertRating(childId, done, "lovedIt");
  return { pick };
}

beforeEach(async () => {
  await resetDatabase();
  setClock(() => NOW);
  jar.clear();
  mockedAuth.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
  resetClock();
});

describe("/child/dashboard (UC-SHLF-kid-dashboard)", () => {
  it("main: the nickname, avatar and three sections with the child's own data only", async () => {
    const other = await child("Otter");
    await insertShelfEntry(
      other.childId,
      await insertBook("active", "Their Book"),
      "readingNow",
      NOW,
    );
    await onboarding(other.childId, ["non-fiction"]);
    const { childId } = await signedIn("Starfish");
    await fullDashboard(childId);

    const html = await render();
    expect(visibleText(html)).toEqual([
      "Starfish",
      "My Dashboard",
      "Recommended for You",
      "Owl Night",
      "B. Hooter",
      "My Interests",
      // The chart's labels in the fixed list's order, then the hidden list, all tied.
      "Fantasy",
      "Mystery",
      "Adventure",
      "Fantasy",
      "Mystery",
      "Adventure",
      "My Shelf History",
      "Today",
      "Moon Garden is in Reading Now",
      "Earlier",
      // The fixtures: moved 1 Nov, rated 2 Nov, confirmed 3 Nov.
      "You finished Crab Cove",
      "You rated Crab Cove: Loved it",
      "Crab Cove is in Finished",
      "Back to My Shelf",
    ]);
    expect(html).toContain("<svg");
    expect(html).toContain("1-1.png");
    expect(html).not.toContain("Their Book");
    expect(html).not.toMatch(/Otter|True stories|non-fiction/i);
  });

  it("no metrics: the markup holds no count, total, date, time, child ID, age, grade, reading level or strength; the chart's text is the interest names only", async () => {
    const { childId, userId } = await signedIn();
    await fullDashboard(childId);
    const html = await render();
    const text = visibleText(html).join(" ");

    expect(text).not.toMatch(/\d/);
    expect(text).not.toMatch(/grade|level|age\b|streak|page/i);
    for (const id of [childId, userId]) expect(html).not.toContain(id);
    expect(html).not.toMatch(/strength|2026|T\d\d:/i);
    const svgText = /<svg.*<\/svg>/s.exec(html)?.[0] ?? "";
    expect(visibleText(svgText)).toEqual(["Fantasy", "Mystery", "Adventure"]);
  });

  it("who may call: no session goes to the child sign-in; a parent and an admin get a 404; the page takes no child ID from the request", async () => {
    mockedAuth.mockResolvedValue(null);
    expect(await digestOf(() => ChildDashboardPage())).toContain(
      ";/child/sign-in;",
    );
    const parent = await insertParent({ parentRole: "main" });
    const admin = await insertUserWithRole("admin");
    for (const userId of [parent.userId, admin.userId]) {
      mockedAuth.mockResolvedValue({ user: { id: userId } });
      expect(await digestOf(() => ChildDashboardPage())).toContain("404");
    }
    // The page has no props: there is no parameter a child ID could come from.
    expect(ChildDashboardPage.length).toBe(0);
  });

  it("nothing written (POST-2): the child's records are identical before and after a load", async () => {
    const { childId } = await signedIn();
    await fullDashboard(childId);
    const before = await snapshot();
    await render();
    expect(await snapshot()).toEqual(before);
  });

  it("2a: when any one of the three reads throws, the page throws and renders no section", async () => {
    const { childId } = await signedIn();
    await fullDashboard(childId);
    const reads = [
      vi.spyOn(reactions, "listApprovedPicksForChild"),
      vi.spyOn(interestSignals, "getInterestProfileForChild"),
      vi.spyOn(shelfHistory, "listShelfHistoryForChild"),
    ];
    for (const read of reads) {
      read.mockRejectedValueOnce(new Error("invented read failure"));
      expect(await digestOf(() => ChildDashboardPage())).toBe("thrown");
    }
    expect(await render()).toContain("Owl Night");
  });

  it("4a: with no approved book, a batch still pending and a parent suggestion, the short message shows and names no parent; with the quiz unavailable, no link", async () => {
    const { childId } = await signedIn();
    await insertBatch({
      childId,
      bookIds: [await insertBook("active", "Waiting")],
      createdAt: new Date(NOW.getTime() - HOUR),
      handoffDeadline: new Date(NOW.getTime() + HOUR),
    });
    await insertSuggestion(childId, await insertBook("active", "Suggested"));
    const message = "No picks yet. Tap Get recommendations to ask for some!";

    let html = await render();
    expect(visibleText(html)).toContain(message);
    expect(visibleText(html).join(" ")).not.toMatch(
      /Waiting|Suggested|parent|grown-up|approv/i,
    );
    expect(html).toContain('href="/child/recommendations/quiz"');

    vi.spyOn(catalog, "getQuizCatalogGuard").mockReturnValue(undefined);
    html = await render();
    expect(visibleText(html)).toContain(message);
    expect(html).not.toContain('href="/child/recommendations/quiz"');
  });

  it("4b: a book blocked after approval is left out with no notice", async () => {
    const { childId } = await signedIn();
    const kept = await insertBook("active", "Kept");
    const blocked = await insertBook("active", "Gone");
    await confirmedBatch(childId, [kept, blocked]);
    await getDb()
      .collection<{ _id: string }>("books")
      .updateOne({ _id: blocked }, { $set: { status: "blocked" } });
    const html = await render();
    expect(html).toContain("Kept");
    expect(html).not.toMatch(/Gone|blocked|removed|unavailable/i);
  });

  it("5a, 5b: fewer than three interests are listed by name with no chart; none shows the short message and no empty chart", async () => {
    const { childId } = await signedIn();
    await onboarding(childId, ["fantasy", "mystery"]);
    let html = await render();
    expect(html).not.toContain("<svg");
    expect(visibleText(html)).toEqual(
      expect.arrayContaining(["Fantasy", "Mystery"]),
    );

    await getDb().collection("readingProfiles").deleteMany({});
    html = await render();
    expect(html).not.toContain("<svg");
    expect(visibleText(html)).toContain(
      "Your chart fills in as you pick books.",
    );
  });

  it("5c: more than six interests draw the six strongest", async () => {
    const { childId } = await signedIn();
    // Every option: six genres and the subject "animals", all tied; list order keeps
    // the six genres.
    await onboarding(childId, [
      "realistic-fiction",
      "fantasy",
      "animals",
      "adventure",
      "mystery",
      "non-fiction",
    ]);
    const svg = /<svg.*<\/svg>/s.exec(await render())?.[0] ?? "";
    expect(svg.match(/<line /g)).toHaveLength(6);
    expect(visibleText(svg)).not.toContain("Animals");
  });

  it("6a: with no shelf activity the section shows the short message and no zero or count", async () => {
    await signedIn();
    const text = visibleText(await render());
    expect(text).toContain(
      "Nothing here yet. What you do with your books shows up here.",
    );
    expect(text.join(" ")).not.toMatch(/\d|none|zero/i);
  });

  it("7, 7a: each recommended book links to the child's recommendation list", async () => {
    const { childId } = await signedIn();
    await confirmedBatch(childId, [
      await insertBook("active", "Alpha"),
      await insertBook("active", "Bravo"),
    ]);
    const html = await render();
    expect(html.match(/href="\/child\/recommendations"/g)).toHaveLength(2);
    expect(html).toContain('href="/child/shelf"');
  });
});
