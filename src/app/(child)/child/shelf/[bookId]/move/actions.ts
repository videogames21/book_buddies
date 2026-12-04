"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  requireChild,
  type ChildSessionErrorCode,
} from "@/server/identity-access/sessions";
import { fail, type ActionResult } from "@/server/lib/action-result";
import { logUnexpectedError } from "@/server/lib/log";
import {
  moveShelfBook,
  type MoveBookData,
  type MoveBookErrorCode,
} from "@/server/shelf/move-book";
import { CHILD_SHELF_PATH } from "../../../paths";
import { moveBookSchema } from "./schema";

export type MoveActionErrorCode =
  | MoveBookErrorCode
  | ChildSessionErrorCode
  | "INVALID_INPUT"
  | "INVALID_CATEGORY";

export type MoveActionResult = ActionResult<MoveBookData, MoveActionErrorCode>;

const MESSAGES: Record<MoveActionErrorCode, string> = {
  NOT_SIGNED_IN: "Something went wrong. Please ask a grown-up.",
  NOT_A_CHILD: "Something went wrong. Please ask a grown-up.",
  BOOK_NOT_FOUND: "This book isn’t on your shelf right now.",
  NOT_ON_SHELF: "This book isn’t on your shelf right now.",
  FINISH_ALREADY_CONFIRMED:
    "Your parent already confirmed this book. Choose a category if you still want to move it.",
  CHILD_NOT_FOUND: "Something went wrong. Please ask a grown-up.",
  CONSENT_NOT_CONFIRMED: "Something went wrong. Please ask a grown-up.",
  INVALID_INPUT: "Please choose a category from this page.",
  INVALID_CATEGORY: "Please choose a category from this page.",
  SAVE_FAILED: "That didn’t save. Tap the category again.",
  OUTCOME_UNKNOWN:
    "We couldn’t check that it saved. Look at the book on your shelf before trying again.",
};

function revalidateShelves(childId: string): void {
  try {
    revalidatePath(CHILD_SHELF_PATH);
    revalidatePath(`/parent/children/${childId}/shelf`);
  } catch (err) {
    logUnexpectedError("moveBook revalidate", err);
  }
}

export async function moveBook(
  bookId: string,
  previous: MoveActionResult | null,
  formData: FormData,
): Promise<MoveActionResult> {
  let result: MoveActionResult;
  let childId: string;
  try {
    // Authentication deliberately precedes every FormData or route-parameter read.
    const session = await requireChild();
    if (!session.ok) return session;

    const category = formData.get("category");
    const retractCategory = formData.get("retractCategory");
    if (
      retractCategory !== null &&
      (category !== null ||
        !previous?.ok ||
        previous.data.outcome !== "retraction-required" ||
        previous.data.category !== retractCategory)
    ) {
      return fail("INVALID_INPUT", MESSAGES.INVALID_INPUT);
    }
    const parsed = moveBookSchema.safeParse({
      bookId,
      category: retractCategory ?? category,
      retractConfirmed: retractCategory !== null,
    });
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      const code = field === "category" ? "INVALID_CATEGORY" : "INVALID_INPUT";
      return fail(code, MESSAGES[code]);
    }

    childId = session.data.childId;
    result = await moveShelfBook(session.data, parsed.data);
  } catch (err) {
    return fail(
      "SAVE_FAILED",
      MESSAGES.SAVE_FAILED,
      logUnexpectedError("moveBook", err),
    );
  }

  if (result.ok && result.data.outcome !== "retraction-required") {
    revalidateShelves(childId);
    if (result.data.outcome === "moved" && result.data.awaitingConfirmation) {
      redirect(`${CHILD_SHELF_PATH}?move=awaiting-parent`);
    }
    redirect(CHILD_SHELF_PATH);
  }
  if (
    !result.ok &&
    (result.error.code === "BOOK_NOT_FOUND" ||
      result.error.code === "NOT_ON_SHELF")
  ) {
    redirect(`${CHILD_SHELF_PATH}?move=unavailable`);
  }
  return result;
}
