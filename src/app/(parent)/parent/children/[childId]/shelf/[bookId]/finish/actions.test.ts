import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ScreenResult } from "@/server/safety-flagging/screen-note";
import { confirmFinish } from "./actions";

const mocks = vi.hoisted(() => ({
  getChildForFamily: vi.fn(),
  requireParent: vi.fn(),
  revalidatePath: vi.fn(),
  saveConfirmation: vi.fn(),
  screenNote: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/server/accounts-family/child-accounts", () => ({
  getChildForFamily: mocks.getChildForFamily,
}));
vi.mock("@/server/identity-access/sessions", () => ({
  requireParent: mocks.requireParent,
}));
vi.mock("@/server/safety-flagging/screen-note", () => ({
  screenNote: mocks.screenNote,
}));
vi.mock("@/server/shelf/finish", () => ({
  confirmFinish: mocks.saveConfirmation,
}));

const session = {
  ok: true as const,
  data: {
    userId: "aaaaaaaaaaaaaaaaaaaaaaaa",
    familyId: "bbbbbbbbbbbbbbbbbbbbbbbb",
    parentRole: "main" as const,
    confirmedAt: new Date(0),
    sessionId: "cccccccccccccccccccccccc",
  },
};

function form(note = "A book note"): FormData {
  const data = new FormData();
  data.set("childId", "child-finish-screening");
  data.set("bookId", "book-finish-screening");
  data.set("expectedEntryId", "dddddddddddddddddddddddd");
  data.set("expectedWriteVersion", "0");
  data.set("attemptId", "eeeeeeeeeeeeeeeeeeeeeeee");
  data.set("note", note);
  return data;
}

describe("confirmFinish note screening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireParent.mockResolvedValue(session);
    mocks.getChildForFamily.mockResolvedValue(true);
    mocks.saveConfirmation.mockResolvedValue({
      ok: true,
      data: { state: "confirmed" },
    });
  });

  it.each([
    {
      screening: {
        state: "flagged" as const,
        version: "unit-test-list",
        passages: [{ start: 0, end: 4, category: "test" }],
      },
    },
    {
      screening: {
        state: "none" as const,
        version: "unit-test-list",
        passages: [],
      },
    },
  ])(
    "passes the $screening.state note state to the save",
    async ({ screening }) => {
      mocks.screenNote.mockReturnValue(screening satisfies ScreenResult);

      const result = await confirmFinish(null, form());

      expect(result).toEqual({ ok: true, data: { state: "confirmed" } });
      expect(mocks.saveConfirmation).toHaveBeenCalledWith(
        session.data,
        expect.objectContaining({ note: "A book note" }),
        screening,
      );
    },
  );

  it("fails open to a null screening when the check throws", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.screenNote.mockImplementation(() => {
      throw new Error("screening unavailable");
    });

    try {
      const result = await confirmFinish(null, form());

      expect(result.ok).toBe(true);
      expect(mocks.saveConfirmation).toHaveBeenCalledWith(
        session.data,
        expect.objectContaining({ note: "A book note" }),
        null,
      );
    } finally {
      log.mockRestore();
    }
  });
});
