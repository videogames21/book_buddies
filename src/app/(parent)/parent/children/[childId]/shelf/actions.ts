"use server";

import {
  requireParent,
  type SessionErrorCode,
} from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { logUnexpectedError } from "@/server/lib/log";
import {
  getShelfForParent,
  type ParentShelfView,
} from "@/server/shelf/parent-shelf";
import { finishRecordId } from "./[bookId]/finish/schema";

export type LoadParentShelfResult = ActionResult<
  ParentShelfView,
  SessionErrorCode | "CHILD_NOT_FOUND" | "LOAD_FAILED"
>;

const NOT_FOUND = "We couldn't find that child.";

/** The shelf again, for a parent's open page to pick up the child's changes. */
export async function loadParentShelf(
  childId: unknown,
): Promise<LoadParentShelfResult> {
  try {
    const session = await requireParent();
    if (!session.ok) return session;
    const parsed = finishRecordId.safeParse(childId);
    if (!parsed.success) return fail("CHILD_NOT_FOUND", NOT_FOUND);
    const view = await getShelfForParent(session.data.familyId, parsed.data);
    return view ? ok(view) : fail("CHILD_NOT_FOUND", NOT_FOUND);
  } catch (error) {
    return fail(
      "LOAD_FAILED",
      "We couldn't read the shelf.",
      logUnexpectedError("loadParentShelf action", error),
    );
  }
}
