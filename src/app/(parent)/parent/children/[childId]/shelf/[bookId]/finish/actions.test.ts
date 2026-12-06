import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ScreenResult } from "@/server/safety-flagging/screen-note";
import { confirmFinish, declineFinish, saveFinishNote } from "./actions";

const mocks = vi.hoisted(() => ({
  getChildForFamily: vi.fn(),
  requireParent: vi.fn(),
  revalidatePath: vi.fn(),
  saveConfirmation: vi.fn(),
  saveDecline: vi.fn(),
  saveNote: vi.fn(),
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
  declineFinish: mocks.saveDecline,
  saveFinishNote: mocks.saveNote,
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

describe("declineFinish action (UC-SHLF-par-finish-book 4b)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireParent.mockResolvedValue(session);
    mocks.getChildForFamily.mockResolvedValue(true);
    mocks.saveDecline.mockResolvedValue({
      ok: true,
      data: { state: "declined" },
    });
  });

  it("passes the page fields, never a note, and the session's parent to Shelf", async () => {
    const result = await declineFinish(null, form("ignored note"));

    expect(result).toEqual({ ok: true, data: { state: "declined" } });
    expect(mocks.screenNote).not.toHaveBeenCalled();
    expect(mocks.saveDecline).toHaveBeenCalledWith(session.data, {
      childId: "child-finish-screening",
      bookId: "book-finish-screening",
      expectedEntryId: "dddddddddddddddddddddddd",
      expectedWriteVersion: 0,
      attemptId: "eeeeeeeeeeeeeeeeeeeeeeee",
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/child/shelf");
  });

  it("refuses a malformed attempt ID before reaching Shelf", async () => {
    const data = form();
    data.set("attemptId", "not-an-object-id");

    const result = await declineFinish(null, data);

    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(mocks.saveDecline).not.toHaveBeenCalled();
  });

  it("refuses a child outside the family before reaching Shelf", async () => {
    mocks.getChildForFamily.mockResolvedValue(null);

    const result = await declineFinish(null, form());

    expect(result).toMatchObject({
      ok: false,
      error: { code: "CHILD_NOT_FOUND" },
    });
    expect(mocks.saveDecline).not.toHaveBeenCalled();
  });
});

describe("saveFinishNote action (UC-SHLF-par-finish-book 4c)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireParent.mockResolvedValue(session);
    mocks.getChildForFamily.mockResolvedValue(true);
    mocks.saveNote.mockResolvedValue({ ok: true, data: { saved: true } });
  });

  it("screens the trimmed note and passes only the child, book and note", async () => {
    const screening = {
      state: "none" as const,
      version: "unit-test-list",
      passages: [],
    };
    mocks.screenNote.mockReturnValue(screening);

    const result = await saveFinishNote(null, form("  Edited note  "));

    expect(result).toEqual({ ok: true, data: { saved: true } });
    expect(mocks.screenNote).toHaveBeenCalledWith("Edited note");
    expect(mocks.saveNote).toHaveBeenCalledWith(
      session.data,
      {
        childId: "child-finish-screening",
        bookId: "book-finish-screening",
        note: "Edited note",
      },
      screening,
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith(
      "/parent/children/child-finish-screening/shelf",
    );
  });

  it("an empty note clears it without screening", async () => {
    const result = await saveFinishNote(null, form("   "));

    expect(result.ok).toBe(true);
    expect(mocks.screenNote).not.toHaveBeenCalled();
    expect(mocks.saveNote).toHaveBeenCalledWith(
      session.data,
      expect.objectContaining({ note: "" }),
      null,
    );
  });

  it("refuses a 251-character note and saves nothing", async () => {
    const result = await saveFinishNote(null, form("x".repeat(251)));

    expect(result).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(mocks.saveNote).not.toHaveBeenCalled();
  });
});
