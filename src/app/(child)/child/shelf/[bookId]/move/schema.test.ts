import { describe, expect, it } from "vitest";
import { SHELF_CATEGORIES } from "@/server/shelf/shelf-collections";
import { moveBookSchema } from "./schema";

describe("moveBookSchema", () => {
  it.each(SHELF_CATEGORIES)(
    "accepts %s and an optional boolean retraction",
    (category) => {
      expect(
        moveBookSchema.parse({ bookId: "catalog / one:?#%", category }),
      ).toEqual({
        bookId: "catalog / one:?#%",
        category,
      });
      expect(
        moveBookSchema.parse({
          bookId: "book-1",
          category,
          retractConfirmed: true,
        }),
      ).toMatchObject({ retractConfirmed: true });
    },
  );

  it.each(["", "x".repeat(101)])(
    "rejects an invalid book ID of length %s",
    (bookId) => {
      expect(
        moveBookSchema.safeParse({ bookId, category: "readingNow" }).success,
      ).toBe(false);
    },
  );

  it.each(["", "READINGNOW", "bogus", null, undefined])(
    "rejects non-category input %s",
    (category) => {
      expect(
        moveBookSchema.safeParse({ bookId: "book-1", category }).success,
      ).toBe(false);
    },
  );

  it.each(["true", "false", 1, 0, null])(
    "rejects a non-boolean retraction value %s",
    (retractConfirmed) => {
      expect(
        moveBookSchema.safeParse({
          bookId: "book-1",
          category: "finished",
          retractConfirmed,
        }).success,
      ).toBe(false);
    },
  );
});
