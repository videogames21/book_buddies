"use server";

import { ObjectId } from "mongodb";
import { revalidatePath } from "next/cache";
import { getChildForFamily } from "@/server/accounts-family/child-accounts";
import {
  requireParent,
  type SessionErrorCode,
} from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { logUnexpectedError } from "@/server/lib/log";
import {
  screenNote,
  type ScreenResult,
} from "@/server/safety-flagging/screen-note";
import {
  confirmFinish as saveConfirmation,
  declineFinish as saveDecline,
  getFinishState,
  saveFinishNote as saveNote,
  type FinishErrorCode,
  type FinishNoteErrorCode,
  type FinishState,
} from "@/server/shelf/finish";
import {
  confirmFinishSchema,
  declineFinishSchema,
  finishRecordId,
  saveFinishNoteSchema,
} from "./schema";

export type FinishActionResult = ActionResult<
  { state: "confirmed" },
  FinishErrorCode | SessionErrorCode | "INVALID_INPUT"
>;

export type FinishDetails = { state: FinishState; attemptId: string };

export type LoadFinishResult = ActionResult<
  FinishDetails,
  SessionErrorCode | "FINISH_NOT_FOUND" | "LOAD_FAILED"
>;

const NOT_FOUND = "We couldn't find that book.";

/** UC-SHLF-par-finish-book step 3: what the finish pop-up shows, read when it opens. */
export async function loadFinish(
  childId: string,
  bookId: string,
): Promise<LoadFinishResult> {
  try {
    const session = await requireParent();
    if (!session.ok) return session;
    const child = finishRecordId.safeParse(childId);
    const book = finishRecordId.safeParse(bookId);
    if (!child.success || !book.success)
      return fail("FINISH_NOT_FOUND", NOT_FOUND);
    const state = await getFinishState(
      session.data.familyId,
      child.data,
      book.data,
    );
    if (!state) return fail("FINISH_NOT_FOUND", NOT_FOUND);
    return ok({ state, attemptId: new ObjectId().toHexString() });
  } catch (error) {
    return fail(
      "LOAD_FAILED",
      "We couldn't open that book. Try again.",
      logUnexpectedError("loadFinish action", error),
    );
  }
}

export async function confirmFinish(
  _previous: FinishActionResult | null,
  form: FormData,
): Promise<FinishActionResult> {
  try {
    const session = await requireParent();
    if (!session.ok) return session;
    const parsed = confirmFinishSchema.safeParse({
      childId: form.get("childId"),
      bookId: form.get("bookId"),
      expectedEntryId: form.get("expectedEntryId"),
      expectedWriteVersion: form.get("expectedWriteVersion"),
      attemptId: form.get("attemptId"),
      note: form.get("note") ?? undefined,
    });
    if (!parsed.success)
      return fail(
        "INVALID_INPUT",
        "Check the form before saving. A note can be up to 250 characters.",
      );
    const input = parsed.data;
    if (!(await getChildForFamily(session.data.familyId, input.childId))) {
      return fail("CHILD_NOT_FOUND", "We couldn't find that child.");
    }
    let screening: ScreenResult | null = null;
    if (input.note) {
      try {
        screening = screenNote(input.note);
      } catch (error) {
        logUnexpectedError("finish note screening", error);
      }
    }
    const result = await saveConfirmation(session.data, input, screening);
    if (result.ok) {
      try {
        revalidatePath("/parent");
        revalidatePath(`/parent/children/${input.childId}/shelf`);
        revalidatePath("/child/shelf");
      } catch (error) {
        logUnexpectedError("finish confirmation refresh", error);
      }
    }
    return result;
  } catch (error) {
    return fail(
      "SAVE_FAILED",
      "We couldn't save that. Nothing was saved.",
      logUnexpectedError("confirmFinish action", error),
    );
  }
}

export type DeclineActionResult = ActionResult<
  { state: "declined" },
  FinishErrorCode | SessionErrorCode | "INVALID_INPUT"
>;

/** UC-SHLF-par-finish-book 4b: session, then zod, then the family, then Shelf. */
export async function declineFinish(
  _previous: DeclineActionResult | null,
  form: FormData,
): Promise<DeclineActionResult> {
  try {
    const session = await requireParent();
    if (!session.ok) return session;
    const parsed = declineFinishSchema.safeParse({
      childId: form.get("childId"),
      bookId: form.get("bookId"),
      expectedEntryId: form.get("expectedEntryId"),
      expectedWriteVersion: form.get("expectedWriteVersion"),
      attemptId: form.get("attemptId"),
    });
    if (!parsed.success)
      return fail("INVALID_INPUT", "Reload the page before deciding again.");
    const input = parsed.data;
    if (!(await getChildForFamily(session.data.familyId, input.childId))) {
      return fail("CHILD_NOT_FOUND", "We couldn't find that child.");
    }
    const result = await saveDecline(session.data, input);
    if (result.ok) {
      try {
        revalidatePath("/parent");
        revalidatePath(`/parent/children/${input.childId}/shelf`);
        revalidatePath("/child/shelf");
      } catch (error) {
        logUnexpectedError("finish decline refresh", error);
      }
    }
    return result;
  } catch (error) {
    return fail(
      "SAVE_FAILED",
      "We couldn't save that. Nothing was saved.",
      logUnexpectedError("declineFinish action", error),
    );
  }
}

export type FinishNoteActionResult = ActionResult<
  { saved: true },
  FinishNoteErrorCode | SessionErrorCode | "INVALID_INPUT"
>;

/** UC-SHLF-par-finish-book 4c: session, zod, the family, screening, then Shelf. */
export async function saveFinishNote(
  _previous: FinishNoteActionResult | null,
  form: FormData,
): Promise<FinishNoteActionResult> {
  try {
    const session = await requireParent();
    if (!session.ok) return session;
    const parsed = saveFinishNoteSchema.safeParse({
      childId: form.get("childId"),
      bookId: form.get("bookId"),
      note: form.get("note") ?? undefined,
    });
    if (!parsed.success)
      return fail(
        "INVALID_INPUT",
        "Check the note before saving. It can be up to 250 characters.",
      );
    const input = parsed.data;
    if (!(await getChildForFamily(session.data.familyId, input.childId))) {
      return fail("CHILD_NOT_FOUND", "We couldn't find that child.");
    }
    let screening: ScreenResult | null = null;
    if (input.note) {
      try {
        screening = screenNote(input.note);
      } catch (error) {
        logUnexpectedError("finish note screening", error);
      }
    }
    const result = await saveNote(session.data, input, screening);
    if (result.ok) {
      try {
        revalidatePath(`/parent/children/${input.childId}/shelf`);
      } catch (error) {
        logUnexpectedError("finish note refresh", error);
      }
    }
    return result;
  } catch (error) {
    return fail(
      "SAVE_FAILED",
      "We couldn't save that. Nothing was saved.",
      logUnexpectedError("saveFinishNote action", error),
    );
  }
}
