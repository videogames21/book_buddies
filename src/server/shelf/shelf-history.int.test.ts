import { Collection, ObjectId } from "mongodb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { insertBook } from "../../../tests/fixtures/catalog";
import { insertShelfEntry } from "../../../tests/fixtures/shelf";
import { resetDatabase } from "../../../tests/integration/db";
import type { RatingValue } from "./shelf-collections";

const { listShelfHistoryForChild, listTimedShelfHistoryForChild } =
  await import("./shelf-history");
const { getDb } = await import("@/server/lib/db");
const { resetClock, setClock } = await import("@/server/lib/clock");

// UC-SHLF-kid-dashboard step 6 (design/shlf.md, Tests "6, history", "6a", "6b").
// Invented data only. The test zone is America/Chicago (tests/integration/setup.ts),
// UTC−6 in these weeks. NOW is 12:00 on 1 December there.
const NOW = new Date("2026-12-01T18:00:00Z");
const CHILD = "child-history-1";

async function confirm(childId: string, bookId: string, confirmedAt: Date) {
  await getDb().collection("finishConfirmations").insertOne({
    childId,
    bookId,
    confirmedByParentId: new ObjectId(),
    confirmedAt,
  });
}

async function rate(
  childId: string,
  bookId: string,
  value: RatingValue,
  ratedAt: Date,
) {
  await getDb()
    .collection("ratings")
    .insertOne({ childId, bookId, value, ratedAt });
}

const history = () => listShelfHistoryForChild(CHILD);

/** Each group's lines as "kind:title[:word]", for readable expectations. */
async function summary() {
  return Object.fromEntries(
    (await history()).map(({ group, lines }) => [
      group,
      lines.map((line) =>
        [
          line.kind,
          line.title,
          line.kind === "shelved" ? line.category : "",
          line.kind === "rated" ? line.rating : "",
        ]
          .filter(Boolean)
          .join(":"),
      ),
    ]),
  );
}

beforeEach(async () => {
  await resetDatabase();
  setClock(() => NOW);
});
afterEach(() => {
  vi.restoreAllMocks();
  resetClock();
});

describe("listShelfHistoryForChild (UC-SHLF-kid-dashboard 6)", () => {
  it("6, groups: newest first in Today, This week and Earlier by the local date, at 23:59 and 00:00 and six days back; same-time lines by title", async () => {
    const at = async (title: string, when: string) =>
      insertShelfEntry(
        CHILD,
        await insertBook("active", title),
        "readingNow",
        new Date(when),
      );
    await at("Midnight", "2026-12-01T06:00:00Z"); // 00:00 1 Dec: Today
    await at("Noon", "2026-12-01T18:00:00Z"); // now: Today
    await at("Late", "2026-12-01T05:59:00Z"); // 23:59 30 Nov: This week
    await at("Six Back", "2026-11-25T06:00:00Z"); // 00:00 25 Nov: This week
    await at("Seven Back", "2026-11-25T05:59:00Z"); // 23:59 24 Nov: Earlier
    await at("Bravo", "2026-11-28T12:00:00Z");
    await at("Alpha", "2026-11-28T12:00:00Z");

    expect(await summary()).toEqual({
      today: ["shelved:Noon:readingNow", "shelved:Midnight:readingNow"],
      thisWeek: [
        "shelved:Late:readingNow",
        "shelved:Alpha:readingNow",
        "shelved:Bravo:readingNow",
        "shelved:Six Back:readingNow",
      ],
      earlier: ["shelved:Seven Back:readingNow"],
    });
  });

  it("6, finished only once a parent confirmed: an unconfirmed Finished entry and a rating with no confirmation give no line; a confirmed book shows its place, its finish and the child's own rating word", async () => {
    const waiting = await insertBook("active", "Waiting");
    await insertShelfEntry(
      CHILD,
      waiting,
      "finished",
      new Date("2026-11-30T12:00:00Z"),
    );
    const stray = await insertBook("active", "Stray");
    await insertShelfEntry(
      CHILD,
      stray,
      "wantToRead",
      new Date("2026-11-29T12:00:00Z"),
    );
    await rate(CHILD, stray, "lovedIt", new Date("2026-11-30T13:00:00Z"));
    const done = await insertBook("active", "Done");
    // Confirmed, then moved back to Reading Now by the child.
    await confirm(CHILD, done, new Date("2026-11-28T12:00:00Z"));
    await rate(CHILD, done, "notForMe", new Date("2026-11-29T09:00:00Z"));
    await insertShelfEntry(
      CHILD,
      done,
      "readingNow",
      new Date("2026-11-30T09:00:00Z"),
    );

    expect(await summary()).toEqual({
      today: [],
      thisWeek: [
        "shelved:Done:readingNow",
        "shelved:Stray:wantToRead",
        "rated:Done:notForMe",
        "finished:Done",
      ],
      earlier: [],
    });
  });

  it("6, cut to the 50 newest lines with no indicator of more", async () => {
    for (let n = 0; n < 60; n++) {
      await insertShelfEntry(
        CHILD,
        await insertBook("active", `Book ${String(n).padStart(2, "0")}`),
        "wantToRead",
        new Date(Date.UTC(2026, 9, 1 + n, 12)),
      );
    }
    const groups = await history();
    const lines = groups.flatMap((g) => g.lines);
    expect(lines).toHaveLength(50);
    expect(lines[0].title).toBe("Book 59");
    expect(lines[49].title).toBe("Book 10");
    expect(Object.keys(groups[0]).sort()).toEqual(["group", "lines"]);
  });

  it("6a: with no activity every group is empty", async () => {
    expect(await history()).toEqual([
      { group: "today", lines: [] },
      { group: "thisWeek", lines: [] },
      { group: "earlier", lines: [] },
    ]);
  });

  it("6b: a parent-removed book (rating and confirmation kept), a blocked or draft book, a book excluded for this child and another child's books give no line", async () => {
    const removed = await insertBook("active", "Removed");
    await confirm(CHILD, removed, new Date("2026-11-30T12:00:00Z"));
    await rate(CHILD, removed, "lovedIt", new Date("2026-11-30T13:00:00Z"));
    const blocked = await insertBook("blocked", "Blocked");
    const draft = await insertBook("draft", "Draft");
    const reported = await insertBook("active", "Reported");
    const kept = await insertBook("active", "Kept");
    for (const id of [blocked, draft, reported, kept]) {
      await insertShelfEntry(
        CHILD,
        id,
        "readingNow",
        new Date("2026-11-30T12:00:00Z"),
      );
    }
    await getDb().collection("childBookExclusions").insertOne({
      childId: CHILD,
      bookId: reported,
      reportId: new ObjectId(),
      createdAt: NOW,
    });
    const theirs = await insertBook("active", "Theirs");
    await insertShelfEntry("child-history-2", theirs, "readingNow", NOW);

    expect(await summary()).toEqual({
      today: [],
      thisWeek: ["shelved:Kept:readingNow"],
      earlier: [],
    });
  });

  it("6b, added again: a book back on the shelf shows its kept confirmation and rating at their original times", async () => {
    const back = await insertBook("active", "Back");
    await confirm(CHILD, back, new Date("2026-11-01T12:00:00Z"));
    await rate(CHILD, back, "likedIt", new Date("2026-11-02T12:00:00Z"));
    await insertShelfEntry(
      CHILD,
      back,
      "wantToRead",
      new Date("2026-12-01T12:00:00Z"),
    );
    expect(await summary()).toEqual({
      today: ["shelved:Back:wantToRead"],
      thisWeek: [],
      earlier: ["rated:Back:likedIt", "finished:Back"],
    });
  });

  it("2a: a failed read throws", async () => {
    await insertShelfEntry(CHILD, await insertBook("active"), "readingNow");
    vi.spyOn(Collection.prototype, "find").mockImplementationOnce(() => {
      throw new Error("invented read failure");
    });
    await expect(history()).rejects.toThrow();
  });
});

describe("listTimedShelfHistoryForChild (for UC-PAR-view-growth-report)", () => {
  it("every line with its stored time, newest first and uncapped, under the same rules as the child's history", async () => {
    for (let n = 0; n < 55; n++) {
      await insertShelfEntry(
        CHILD,
        await insertBook("active", `Book ${String(n).padStart(2, "0")}`),
        "wantToRead",
        new Date(Date.UTC(2026, 9, 1 + n, 12)),
      );
    }
    const waiting = await insertBook("active", "Waiting");
    await insertShelfEntry(CHILD, waiting, "finished", NOW);
    const done = await insertBook("active", "Done");
    const finishedAt = new Date("2026-11-30T10:00:00Z");
    const ratedAt = new Date("2026-11-30T11:00:00Z");
    await insertShelfEntry(CHILD, done, "finished", finishedAt);
    await confirm(CHILD, done, finishedAt);
    await rate(CHILD, done, "likedIt", ratedAt);

    const timed = await listTimedShelfHistoryForChild(CHILD);
    // 55 shelved lines, and Done's place, finish and rating; Waiting is unconfirmed.
    expect(timed).toHaveLength(58);
    expect(timed.slice(0, 3)).toEqual([
      {
        at: ratedAt,
        line: { kind: "rated", bookId: done, title: "Done", rating: "likedIt" },
      },
      {
        at: finishedAt,
        line: {
          kind: "shelved",
          bookId: done,
          title: "Done",
          category: "finished",
        },
      },
      {
        at: finishedAt,
        line: { kind: "finished", bookId: done, title: "Done" },
      },
    ]);
    expect(timed.at(-1)?.line.title).toBe("Book 00");
  });
});
