"use server";

import { revalidatePath } from "next/cache";
import {
  requireChild,
  type ChildSessionErrorCode,
} from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { logUnexpectedError } from "@/server/lib/log";
import { markNoticeSeen } from "@/server/notification/child-notices";
import {
  getShelfForChild,
  type ChildShelfView,
} from "@/server/shelf/child-shelf";
import { CHILD_SHELF_PATH } from "../paths";
import { noticeIdSchema } from "./schema";

export type DismissNoticeCode =
  ChildSessionErrorCode | "INVALID_NOTICE" | "DISMISS_FAILED";

const TRY_AGAIN = "That didn’t work. Try again or ask a grown-up.";

export type LoadChildShelfResult = ActionResult<
  ChildShelfView,
  ChildSessionErrorCode | "LOAD_FAILED"
>;

/**
 * The shelf again, for an open page to pick up a parent's changes. The page asks on a
 * timer, so asking is not something the child did and does not hold off the idle time.
 */
export async function loadChildShelf(): Promise<LoadChildShelfResult> {
  try {
    const session = await requireChild({ countsAsActivity: false });
    if (!session.ok) return session;
    return ok(await getShelfForChild(session.data.childId));
  } catch (err) {
    return fail(
      "LOAD_FAILED",
      TRY_AGAIN,
      logUnexpectedError("loadChildShelf", err),
    );
  }
}

/**
 * Drops the browser's kept copy of the shelf, so Back cannot show the notice again. It
 * runs after the save, so a failure is only logged: the notice is already marked seen.
 */
function revalidateShelf(): void {
  try {
    revalidatePath(CHILD_SHELF_PATH);
  } catch (err) {
    logUnexpectedError("revalidateChildShelf", err);
  }
}

/**
 * The child tapped OK on a notice (UC-SHLF-kid-view-shelf 3d, 3f): the shelf's one
 * write. The child is the session's, never the request's. It answers `ok` whether or not
 * this call marked anything, so it does not show whether another child's notice exists.
 */
export async function dismissChildNotice(
  noticeId: unknown,
): Promise<ActionResult<null, DismissNoticeCode>> {
  try {
    const session = await requireChild();
    if (!session.ok) return session;
    const parsed = noticeIdSchema.safeParse(noticeId);
    if (!parsed.success) return fail("INVALID_NOTICE", TRY_AGAIN);
    await markNoticeSeen(session.data.childId, parsed.data);
    revalidateShelf();
    return ok(null);
  } catch (err) {
    return fail(
      "DISMISS_FAILED",
      TRY_AGAIN,
      logUnexpectedError("dismissChildNotice", err),
    );
  }
}
