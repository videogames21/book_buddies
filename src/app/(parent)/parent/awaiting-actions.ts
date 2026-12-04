"use server";

import {
  requireParent,
  type SessionErrorCode,
} from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { logUnexpectedError } from "@/server/lib/log";
import {
  listAwaitingFinishesForFamily,
  type AwaitingFinish,
} from "@/server/shelf/finish";

export type LoadAwaitingResult = ActionResult<
  AwaitingFinish[],
  SessionErrorCode | "LOAD_FAILED"
>;

/** "Books to confirm" again, for an open home page to pick up the children's moves. */
export async function loadAwaitingFinishes(): Promise<LoadAwaitingResult> {
  try {
    const session = await requireParent();
    if (!session.ok) return session;
    return ok(await listAwaitingFinishesForFamily(session.data.familyId));
  } catch (error) {
    return fail(
      "LOAD_FAILED",
      "We couldn't read the books to confirm.",
      logUnexpectedError("loadAwaitingFinishes action", error),
    );
  }
}
