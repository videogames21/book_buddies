"use server";

import {
  requireParent,
  type SessionErrorCode,
} from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { logUnexpectedError } from "@/server/lib/log";
import {
  getShelfForParent,
  listRemovedBooksForParent,
  type ParentShelfView,
  type RemovedBook,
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

export type LoadRemovedBooksResult = ActionResult<
  RemovedBook[],
  SessionErrorCode | "CHILD_NOT_FOUND" | "LOAD_FAILED"
>;

/** UC-SHLF-parent-view-shelf 3b: read when the "Removed books" pop-up opens. */
export async function loadRemovedBooks(
  childId: unknown,
): Promise<LoadRemovedBooksResult> {
  try {
    const session = await requireParent();
    if (!session.ok) return session;
    const parsed = finishRecordId.safeParse(childId);
    if (!parsed.success) return fail("CHILD_NOT_FOUND", NOT_FOUND);
    const books = await listRemovedBooksForParent(
      session.data.familyId,
      parsed.data,
    );
    return books ? ok(books) : fail("CHILD_NOT_FOUND", NOT_FOUND);
  } catch (error) {
    return fail(
      "LOAD_FAILED",
      "We couldn't read the removed books.",
      logUnexpectedError("loadRemovedBooks action", error),
    );
  }
}
