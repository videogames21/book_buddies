import { describe, expect, it } from "vitest";

import {
  confirmFinishSchema,
  finishNoteLength,
  MAX_FINISH_NOTE_LENGTH,
} from "./schema";

const validInput = {
  childId: "child-finish-schema",
  bookId: "book-finish-schema",
  expectedEntryId: "aaaaaaaaaaaaaaaaaaaaaaaa",
  expectedWriteVersion: "0",
  attemptId: "bbbbbbbbbbbbbbbbbbbbbbbb",
};

describe("finish note boundaries", () => {
  it.each([
    { length: 250, accepted: true },
    { length: 251, accepted: false },
  ])(
    "the schema accepts $length trimmed characters: $accepted",
    ({ length, accepted }) => {
      const parsed = confirmFinishSchema.safeParse({
        ...validInput,
        note: `  ${"x".repeat(length)} \n`,
      });

      expect(parsed.success).toBe(accepted);
      if (parsed.success) expect(parsed.data.note).toBe("x".repeat(length));
    },
  );

  it.each([
    { note: `  ${"x".repeat(250)} \n`, expected: 250 },
    { note: `  ${"x".repeat(251)} \n`, expected: 251 },
    { note: " \t\n ", expected: 0 },
  ])("the form counter uses the same trimmed length", ({ note, expected }) => {
    expect(finishNoteLength(note)).toBe(expected);
    expect(MAX_FINISH_NOTE_LENGTH).toBe(250);
  });

  it("counts an emoji's two UTF-16 code units at the same boundary", () => {
    const accepted = "😀".repeat(125);
    const refused = `${accepted}x`;

    expect(finishNoteLength(accepted)).toBe(250);
    expect(finishNoteLength(refused)).toBe(251);
    expect(
      confirmFinishSchema.safeParse({ ...validInput, note: accepted }).success,
    ).toBe(true);
    expect(
      confirmFinishSchema.safeParse({ ...validInput, note: refused }).success,
    ).toBe(false);
  });
});
