"use server";

import { revalidatePath } from "next/cache";
import {
  requireChild,
  type ChildSessionErrorCode,
} from "@/server/identity-access/sessions";
import { fail, type ActionResult } from "@/server/lib/action-result";
import { logUnexpectedError } from "@/server/lib/log";
import {
  removeBookForChild,
  type ChildRemovalErrorCode,
} from "@/server/shelf/child-removal";
import { CHILD_SHELF_PATH } from "../../../paths";
import {
  firstErrorCode,
  removeFromMyShelfSchema,
  type RemoveFromMyShelfInputErrorCode,
} from "./schema";

export type RemoveFromMyShelfCode =
  | ChildSessionErrorCode
  | RemoveFromMyShelfInputErrorCode
  | ChildRemovalErrorCode;

const INPUT_MESSAGES: Record<RemoveFromMyShelfInputErrorCode, string> = {
  INVALID_INPUT: "Something went wrong. Please ask a grown-up.",
  NOT_CONFIRMED: "Tap “Remove from my shelf” to take the book off.",
};

const OUTCOME_UNKNOWN_MESSAGE =
  "We’re not sure that worked. Look at your shelf to check.";

/** Step 6: the shelf the child returns to no longer lists the book. A failure is only logged. */
function revalidateShelf(): void {
  try {
    revalidatePath(CHILD_SHELF_PATH);
  } catch (err) {
    logUnexpectedError("revalidateChildShelfAfterRemoval", err);
  }
}

/**
 * UC-SHLF-kid-remove-book steps 4 to 6 (§8.2.3): the session, then validation, then
 * Shelf. The child comes from the session, never the request.
 */
export async function removeBookFromMyShelf(
  input: unknown,
): Promise<ActionResult<null, RemoveFromMyShelfCode>> {
  try {
    const session = await requireChild();
    if (!session.ok) return session;

    const parsed = removeFromMyShelfSchema.safeParse(input);
    if (!parsed.success) {
      const code = firstErrorCode(parsed.error);
      return fail(code, INPUT_MESSAGES[code]);
    }

    const result = await removeBookForChild(session.data, {
      bookId: parsed.data.bookId,
    });
    if (result.ok) revalidateShelf();
    return result;
  } catch (err) {
    // Until 5a is built, an unexpected error never claims the book is still on the shelf.
    return fail(
      "OUTCOME_UNKNOWN",
      OUTCOME_UNKNOWN_MESSAGE,
      logUnexpectedError("removeBookFromMyShelf", err),
    );
  }
}
