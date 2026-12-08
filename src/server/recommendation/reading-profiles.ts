import "server-only";
import { MongoError, MongoServerError, ObjectId } from "mongodb";
import { listExcludedBookIds } from "@/server/accounts-family/book-reports";
import {
  getChildForFamily,
  lockChildForWrite,
} from "@/server/accounts-family/child-accounts";
import { lockConsentForWrite } from "@/server/accounts-family/families";
import { findActiveBookIds } from "@/server/catalog/books";
import {
  interestKeys,
  listRuleHistoryTags,
} from "@/server/catalog/rule-candidates";
import type { ParentSession } from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { now } from "@/server/lib/clock";
import { getDb, withTransaction, type Tx } from "@/server/lib/db";
import { logUnexpectedError } from "@/server/lib/log";
import { SAVE_OUTCOME_UNKNOWN_MESSAGE } from "@/shared/recommendation/reading-profile";
import { catalogKeysForInterest, type InterestKey } from "./interests";
import { READING_PROFILES } from "./reading-profile-schema";

export type OnboardingProfileInput = {
  interests: InterestKey[];
  favoriteBookIds: string[];
};

/**
 * The save's consent refusal (PRE-4, 5b), whether the action's check or the transaction's
 * lock refuses. It says consent may have been withdrawn (design/rec.md).
 */
export const SAVE_CONSENT_MESSAGE =
  "Your family's consent is not confirmed or has been withdrawn, so the reading profile was not saved.";

export type SaveOnboardingProfileCode =
  | "CHILD_NOT_FOUND"
  | "CONSENT_NOT_CONFIRMED"
  | "INVALID_BOOK"
  | "ONBOARDING_ALREADY_COMPLETE"
  | "SAVE_FAILED"
  | "OUTCOME_UNKNOWN";

/** The refusals a save can meet inside its transaction; each aborts it. */
type ProfileRefusalCode =
  | "CHILD_NOT_FOUND"
  | "CONSENT_NOT_CONFIRMED"
  | "ONBOARDING_ALREADY_COMPLETE"
  | "INVALID_BOOK";

// ONBOARDING_ALREADY_COMPLETE's message does not reach the parent from the form, which
// shows its own 1a sentence ("This reading profile has already been saved.").
const REFUSAL_MESSAGES: Record<ProfileRefusalCode, string> = {
  CHILD_NOT_FOUND: "We couldn't find that child.",
  CONSENT_NOT_CONFIRMED: SAVE_CONSENT_MESSAGE,
  ONBOARDING_ALREADY_COMPLETE: "Onboarding is already complete for this child.",
  INVALID_BOOK:
    "One of the books you chose is not in the catalog. Please choose again.",
};

class ProfileRefusal extends Error {
  constructor(readonly code: ProfileRefusalCode) {
    super(code);
  }
}

type ReadingProfileDocument = {
  _id: ObjectId;
  childId: string;
  interests: InterestKey[];
  favoriteBookIds: string[];
  onboardingComplete: true;
  savedAt: Date;
};

const DUPLICATE_KEY = 11000;

/**
 * UC-REC-kid-onboarding step 5. The family comes from the session, and the child is
 * checked against it first. Then one transaction (§8.2.8, design/rec.md "Order inside
 * the transaction"):
 * (1) lockChildForWrite, so a save racing the child's deletion leaves no profile
 *     (UC-PAR-delete-kid-account);
 * (2) lockConsentForWrite, so a save racing a revocation saves nothing (PRE-4, 5b);
 * (3) no profile exists yet for the child (1a), read before the books so that a stale
 *     retry whose book has since left the catalog meets 1a, not 4a;
 * (4) every chosen book is an active catalog book, and (5) none is excluded for this
 *     child (4a, KD-book-exclusion), both read after the locks;
 * (6) one insert that the unique `childId` index refuses if a completed profile exists,
 *     so two simultaneous saves leave one (1a).
 * An error whose commit result is unknown is `OUTCOME_UNKNOWN`, because the profile may
 * have been saved; saving again then saves it or meets 1a (5a, design/rec.md Key
 * decisions). Any other error means nothing was committed and is `SAVE_FAILED`.
 */
export async function saveOnboardingProfile(
  session: ParentSession,
  childId: string,
  input: OnboardingProfileInput,
): Promise<ActionResult<null, SaveOnboardingProfileCode>> {
  try {
    if (!(await getChildForFamily(session.familyId, childId))) {
      return fail("CHILD_NOT_FOUND", REFUSAL_MESSAGES.CHILD_NOT_FOUND);
    }

    await withTransaction(async (tx) => {
      if (!(await lockChildForWrite(tx, childId))) {
        throw new ProfileRefusal("CHILD_NOT_FOUND");
      }
      if (!(await lockConsentForWrite(tx, session.familyId))) {
        throw new ProfileRefusal("CONSENT_NOT_CONFIRMED");
      }
      if (
        await getDb()
          .collection<ReadingProfileDocument>(READING_PROFILES)
          .findOne(
            { childId, onboardingComplete: true },
            { projection: { _id: 1 }, session: tx },
          )
      ) {
        throw new ProfileRefusal("ONBOARDING_ALREADY_COMPLETE");
      }
      const active = new Set(
        await findActiveBookIds(input.favoriteBookIds, tx),
      );
      const excluded = new Set(await listExcludedBookIds(childId, tx));
      if (
        input.favoriteBookIds.some((id) => !active.has(id) || excluded.has(id))
      ) {
        throw new ProfileRefusal("INVALID_BOOK");
      }
      await getDb()
        .collection<ReadingProfileDocument>(READING_PROFILES)
        .insertOne(
          {
            _id: new ObjectId(),
            childId,
            interests: input.interests,
            favoriteBookIds: input.favoriteBookIds,
            onboardingComplete: true,
            savedAt: now(),
          },
          { session: tx },
        );
    });
    return ok(null);
  } catch (err) {
    if (err instanceof ProfileRefusal) {
      return fail(err.code, REFUSAL_MESSAGES[err.code]);
    }
    if (err instanceof MongoServerError && err.code === DUPLICATE_KEY) {
      return fail(
        "ONBOARDING_ALREADY_COMPLETE",
        REFUSAL_MESSAGES.ONBOARDING_ALREADY_COMPLETE,
      );
    }
    const errorId = logUnexpectedError("saveOnboardingProfile", err);
    if (
      err instanceof MongoError &&
      err.hasErrorLabel("UnknownTransactionCommitResult")
    ) {
      return fail("OUTCOME_UNKNOWN", SAVE_OUTCOME_UNKNOWN_MESSAGE, errorId);
    }
    return fail(
      "SAVE_FAILED",
      "We couldn't save the reading profile. Nothing was saved; please try again.",
      errorId,
    );
  }
}

/**
 * UC-PAR-delete-kid-account: the child's reading profile. Batches and reactions have
 * their own deleteChildRecords in batches.ts and reactions.ts.
 */
export async function deleteChildRecords(
  tx: Tx,
  childId: string,
): Promise<void> {
  await getDb()
    .collection(READING_PROFILES)
    .deleteMany({ childId }, { session: tx });
}

/** Whether a completed profile exists for a child of this family (PRE-3). */
export async function isOnboardingComplete(
  familyId: string,
  childId: string,
): Promise<boolean> {
  if (!(await getChildForFamily(familyId, childId))) return false;
  const profile = await getDb()
    .collection(READING_PROFILES)
    .findOne({ childId, onboardingComplete: true }, { projection: { _id: 1 } });
  return profile !== null;
}

/** Derives ranking weights for the session's child without returning their stored profile. */
export async function getQuizOnboardingWeights(
  childId: string,
  tx?: Tx,
): Promise<Map<string, number>> {
  const profile = await getDb()
    .collection<ReadingProfileDocument>(READING_PROFILES)
    .findOne<OnboardingProfileInput>(
      { childId, onboardingComplete: true },
      { projection: { _id: 0, interests: 1, favoriteBookIds: 1 }, session: tx },
    );

  const weights = new Map<string, number>();
  if (!profile) return weights;

  for (const interest of new Set(profile.interests)) {
    for (const key of catalogKeysForInterest(interest)) {
      weights.set(key, (weights.get(key) ?? 0) + 2);
    }
  }
  for (const tags of (
    await listRuleHistoryTags(profile.favoriteBookIds, tx)
  ).values()) {
    for (const key of interestKeys(tags)) {
      weights.set(key, (weights.get(key) ?? 0) + 1);
    }
  }
  return weights;
}
