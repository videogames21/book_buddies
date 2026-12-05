"use server";

import { revalidatePath } from "next/cache";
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

const INPUT_MESSAGES = {
  INVALID_INPUT: "Please choose a shelf from this page.",
  INVALID_CATEGORY: "Please choose a shelf from this page.",
} as const;

const SAVE_FAILED = "That didn’t save. Try moving it again.";

function revalidateShelves(childId: string): void {
  try {
    revalidatePath(CHILD_SHELF_PATH);
    revalidatePath(`/parent/children/${childId}/shelf`);
  } catch (err) {
    logUnexpectedError("moveBook revalidate", err);
  }
}

/**
 * UC-SHLF-kid-move-book steps 3 to 6 (§8.2.3): the session, then validation, then Shelf.
 * The child comes from the session, never the request. The shelf stays on screen, so
 * the answer is returned rather than redirected.
 */
export async function moveBook(input: unknown): Promise<MoveActionResult> {
  try {
    const session = await requireChild();
    if (!session.ok) return session;

    const parsed = moveBookSchema.safeParse(input);
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      const code = field === "category" ? "INVALID_CATEGORY" : "INVALID_INPUT";
      return fail(code, INPUT_MESSAGES[code]);
    }

    const result = await moveShelfBook(session.data, parsed.data);
    // A refusal for a book that has gone also refreshes the shelf (2a).
    if (
      result.ok
        ? result.data.outcome === "moved"
        : result.error.code === "BOOK_NOT_FOUND" ||
          result.error.code === "NOT_ON_SHELF"
    ) {
      revalidateShelves(session.data.childId);
    }
    return result;
  } catch (err) {
    return fail(
      "SAVE_FAILED",
      SAVE_FAILED,
      logUnexpectedError("moveBook", err),
    );
  }
}
