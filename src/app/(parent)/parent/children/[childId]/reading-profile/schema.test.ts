import { describe, expect, it } from "vitest";
import {
  favoriteBookSearchSchema,
  firstErrorCode,
  MAX_FAVORITE_BOOKS,
  MAX_QUERY_LENGTH,
  MIN_QUERY_LENGTH,
  readingProfileSchema,
  SEARCH_RESULT_LIMIT,
} from "./schema";

const base = { childId: "child-1", interests: [], favoriteBookIds: [] };

describe("readingProfileSchema (UC-REC-kid-onboarding)", () => {
  it("accepts no interests and no books (steps 3 and 4)", () => {
    expect(readingProfileSchema.safeParse(base).success).toBe(true);
  });

  it("3: a value not on the interest list is INVALID_INTEREST", () => {
    const result = readingProfileSchema.safeParse({
      ...base,
      interests: ["fantasy", "my-own-text"],
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(firstErrorCode(result.error)).toBe("INVALID_INTEREST");
  });

  it("collapses duplicate interests and duplicate books", () => {
    const result = readingProfileSchema.parse({
      ...base,
      interests: ["fantasy", "fantasy", "mystery"],
      favoriteBookIds: ["a", "a", "b"],
    });
    expect(result.interests).toEqual(["fantasy", "mystery"]);
    expect(result.favoriteBookIds).toEqual(["a", "b"]);
  });

  it("4a: more than the cap of books is TOO_MANY_BOOKS, exactly the cap is fine", () => {
    const books = (n: number) =>
      Array.from({ length: n }, (_, i) => `book-${String(i)}`);
    expect(
      readingProfileSchema.safeParse({
        ...base,
        favoriteBookIds: books(MAX_FAVORITE_BOOKS),
      }).success,
    ).toBe(true);
    const result = readingProfileSchema.safeParse({
      ...base,
      favoriteBookIds: books(MAX_FAVORITE_BOOKS + 1),
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(firstErrorCode(result.error)).toBe("TOO_MANY_BOOKS");
  });

  it("duplicates do not count towards the cap", () => {
    const result = readingProfileSchema.safeParse({
      ...base,
      favoriteBookIds: Array.from({ length: 15 }, () => "same-book"),
    });
    expect(result.success).toBe(true);
  });

  it("refuses a non-string book ID and unknown fields are dropped", () => {
    const bad = readingProfileSchema.safeParse({
      ...base,
      favoriteBookIds: [1],
    });
    expect(bad.success).toBe(false);
    const parsed = readingProfileSchema.parse({
      ...base,
      age: 8,
      familyId: "other",
    });
    expect(parsed).not.toHaveProperty("age");
    expect(parsed).not.toHaveProperty("familyId");
  });
});

describe("favoriteBookSearchSchema (UC-REC-kid-onboarding step 4, #176)", () => {
  const parse = (query: unknown) =>
    favoriteBookSearchSchema.safeParse({ childId: "child-1", query });

  it("4, minimum length: exactly MIN_QUERY_LENGTH characters after trimming passes, and a shorter query is INVALID_INPUT", () => {
    const exact = "h".repeat(MIN_QUERY_LENGTH);
    expect(parse(`  ${exact}  `)).toMatchObject({
      success: true,
      data: { query: exact },
    });
    const shorter = parse(` ${"h".repeat(MIN_QUERY_LENGTH - 1)} `);
    expect(shorter.success).toBe(false);
    if (!shorter.success)
      expect(firstErrorCode(shorter.error)).toBe("INVALID_INPUT");
  });

  it("4, search input: an empty or whitespace-only query, one over 100 characters, or a non-string is INVALID_INPUT", () => {
    for (const query of ["", "   ", "x".repeat(101), 42, null, ["har"]]) {
      const result = parse(query);
      expect(result.success).toBe(false);
      if (!result.success)
        expect(firstErrorCode(result.error)).toBe("INVALID_INPUT");
    }
  });

  it("4, search input: spaces around the text are trimmed, and 100 characters pass", () => {
    expect(parse("  Harbor Cat \n")).toMatchObject({
      success: true,
      data: { query: "Harbor Cat" },
    });
    expect(parse("x".repeat(100)).success).toBe(true);
  });

  it("the limits are the design's: 1 character, 100 characters, 20 results", () => {
    expect([MIN_QUERY_LENGTH, MAX_QUERY_LENGTH, SEARCH_RESULT_LIMIT]).toEqual([
      1, 100, 20,
    ]);
  });
});
