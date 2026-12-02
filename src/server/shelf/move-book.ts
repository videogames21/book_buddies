import "server-only";
import { MongoError } from "mongodb";
import {
  getFamilyIdForChild,
  isConsentConfirmed,
  lockChildForWrite,
} from "@/server/accounts-family/child-accounts";
import { lockConsentForWrite } from "@/server/accounts-family/families";
import { findActiveBookIds, getBooksForShelf } from "@/server/catalog/books";
import type { ChildSession } from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { now } from "@/server/lib/clock";
import { getDb, withTransaction, type Tx } from "@/server/lib/db";
import { logUnexpectedError } from "@/server/lib/log";
import {
  FINISH_CONFIRMATIONS,
  SHELF_ENTRIES,
  type ShelfCategory,
  type ShelfEntryDocument,
} from "./shelf-collections";

// UC-SHLF-kid-move-book (design/shlf.md). Both reads and writes use only the
// authenticated child's ID. Dates and other family's books are never action payloads.

export type MovableBook = {
  bookId: string;
  title: string;
  category: ShelfCategory;
  awaitingConfirmation: boolean;
};

export type MoveBookErrorCode =
  | "BOOK_NOT_FOUND"
  | "NOT_ON_SHELF"
  | "FINISH_ALREADY_CONFIRMED"
  | "CHILD_NOT_FOUND"
  | "CONSENT_NOT_CONFIRMED"
  | "SAVE_FAILED"
  | "OUTCOME_UNKNOWN";

export type MoveBookOutcome = "moved" | "unchanged" | "retraction-required";

export type MoveBookData = {
  outcome: MoveBookOutcome;
  category: ShelfCategory;
  awaitingConfirmation: boolean;
};

export type MoveBookResult = ActionResult<MoveBookData, MoveBookErrorCode>;

export type MoveBookInput = {
  bookId: string;
  category: ShelfCategory;
  retractConfirmed?: boolean;
};

type RefusalCode = Exclude<
  MoveBookErrorCode,
  "SAVE_FAILED" | "OUTCOME_UNKNOWN"
>;

const ASK_A_GROWN_UP = "Something went wrong. Please ask a grown-up.";
const NOT_ON_YOUR_SHELF = "This book isn’t on your shelf right now.";

const MESSAGES: Record<MoveBookErrorCode, string> = {
  BOOK_NOT_FOUND: NOT_ON_YOUR_SHELF,
  NOT_ON_SHELF: NOT_ON_YOUR_SHELF,
  FINISH_ALREADY_CONFIRMED:
    "Your parent already confirmed this book. Choose a category if you still want to move it.",
  CHILD_NOT_FOUND: ASK_A_GROWN_UP,
  CONSENT_NOT_CONFIRMED: ASK_A_GROWN_UP,
  SAVE_FAILED: "That didn’t save. Tap the category again.",
  OUTCOME_UNKNOWN:
    "We couldn’t check that it saved. Look at the book on your shelf before trying again.",
};

class MoveRefused extends Error {
  constructor(readonly code: RefusalCode) {
    super(code);
  }
}

function isOutcomeUnknown(err: unknown): boolean {
  return (
    err instanceof MongoError &&
    err.hasErrorLabel("UnknownTransactionCommitResult")
  );
}

function confirmationExists(
  childId: string,
  bookId: string,
  session?: Tx,
): Promise<boolean> {
  return getDb()
    .collection(FINISH_CONFIRMATIONS)
    .findOne({ childId, bookId }, { projection: { _id: 1 }, session })
    .then((confirmation) => confirmation !== null);
}

/** The active book, this child's entry and the derived finish state for the page. */
export async function getMovableBook(
  childSession: ChildSession,
  bookId: string,
): Promise<ActionResult<MovableBook, RefusalCode>> {
  const { childId } = childSession;
  const familyId = await getFamilyIdForChild(childId);
  if (!familyId) return fail("CHILD_NOT_FOUND", MESSAGES.CHILD_NOT_FOUND);
  if (!(await isConsentConfirmed(familyId))) {
    return fail("CONSENT_NOT_CONFIRMED", MESSAGES.CONSENT_NOT_CONFIRMED);
  }

  const entry = await getDb()
    .collection<ShelfEntryDocument>(SHELF_ENTRIES)
    .findOne({ childId, bookId });
  if (!entry) return fail("NOT_ON_SHELF", MESSAGES.NOT_ON_SHELF);

  const book = (await getBooksForShelf([bookId])).at(0);
  if (!book) return fail("BOOK_NOT_FOUND", MESSAGES.BOOK_NOT_FOUND);

  const confirmed = await confirmationExists(childId, bookId);
  return ok({
    bookId,
    title: book.title,
    category: entry.category,
    awaitingConfirmation: entry.category === "finished" && !confirmed,
  });
}

/**
 * Moves one of the authenticated child's books. Every attempt resolves the child,
 * family and consent before any Catalog or shelf read. A same-category request and
 * a retraction prompt finish before any write lock, so neither changes a version.
 * Every real move takes the child and consent locks and conditionally increments
 * the observed entry's writeVersion; a conflicting change makes the driver rerun
 * the callback with fresh eligibility and confirmation reads.
 */
export async function moveShelfBook(
  childSession: ChildSession,
  input: MoveBookInput,
): Promise<MoveBookResult> {
  const { childId } = childSession;
  const { bookId, category, retractConfirmed = false } = input;

  try {
    return await withTransaction(async (tx): Promise<MoveBookResult> => {
      const familyId = await getFamilyIdForChild(childId, tx);
      if (!familyId) throw new MoveRefused("CHILD_NOT_FOUND");
      if (!(await isConsentConfirmed(familyId, tx))) {
        throw new MoveRefused("CONSENT_NOT_CONFIRMED");
      }

      if ((await findActiveBookIds([bookId], tx)).length === 0) {
        throw new MoveRefused("BOOK_NOT_FOUND");
      }

      const entry = await getDb()
        .collection<ShelfEntryDocument>(SHELF_ENTRIES)
        .findOne({ childId, bookId }, { session: tx });
      if (!entry) throw new MoveRefused("NOT_ON_SHELF");

      const confirmed = await confirmationExists(childId, bookId, tx);
      const sourceAwaitingConfirmation =
        entry.category === "finished" && !confirmed;

      if (entry.category === category) {
        return ok({
          outcome: "unchanged",
          category,
          awaitingConfirmation: sourceAwaitingConfirmation,
        });
      }

      // A stale retraction must not turn into a regular move after confirmation.
      if (retractConfirmed && confirmed) {
        throw new MoveRefused("FINISH_ALREADY_CONFIRMED");
      }

      if (sourceAwaitingConfirmation && !retractConfirmed) {
        return ok({
          outcome: "retraction-required",
          category,
          awaitingConfirmation: true,
        });
      }

      if (!(await lockChildForWrite(tx, childId))) {
        throw new MoveRefused("CHILD_NOT_FOUND");
      }
      if (!(await lockConsentForWrite(tx, familyId))) {
        throw new MoveRefused("CONSENT_NOT_CONFIRMED");
      }

      const awaitingConfirmation = category === "finished" && !confirmed;
      const previousCategory =
        awaitingConfirmation && entry.category !== "finished"
          ? entry.category
          : undefined;
      const result = await getDb()
        .collection<ShelfEntryDocument>(SHELF_ENTRIES)
        .updateOne(
          {
            _id: entry._id,
            childId,
            bookId,
            category: entry.category,
          },
          {
            $set: {
              category,
              movedAt: now(),
              ...(previousCategory && { previousCategory }),
            },
            ...(!awaitingConfirmation && {
              $unset: { previousCategory: 1 },
            }),
            $inc: { writeVersion: 1 },
          },
          { session: tx },
        );
      if (result.matchedCount !== 1) {
        throw new MoveRefused("NOT_ON_SHELF");
      }

      return ok({
        outcome: "moved",
        category,
        awaitingConfirmation,
      });
    });
  } catch (err) {
    if (err instanceof MoveRefused) return fail(err.code, MESSAGES[err.code]);
    if (isOutcomeUnknown(err)) {
      return fail(
        "OUTCOME_UNKNOWN",
        MESSAGES.OUTCOME_UNKNOWN,
        logUnexpectedError("moveShelfBook", err),
      );
    }
    return fail(
      "SAVE_FAILED",
      MESSAGES.SAVE_FAILED,
      logUnexpectedError("moveShelfBook", err),
    );
  }
}
