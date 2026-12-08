"use server";

import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { logUnexpectedError } from "@/server/lib/log";
import { listExcludedBookIds } from "@/server/accounts-family/book-reports";
import { searchPickerBooks, type PickerBook } from "@/server/catalog/books";
import {
  isOnboardingComplete,
  SAVE_CONSENT_MESSAGE,
  saveOnboardingProfile,
} from "@/server/recommendation/reading-profiles";
import { requireOwnChildWithConsent, type ConsentAccessCode } from "./access";
import {
  favoriteBookSearchSchema,
  firstErrorCode,
  READING_PROFILE_MESSAGES,
  readingProfileSchema,
  SEARCH_RESULT_LIMIT,
  type ReadingProfileErrorCode,
} from "./schema";

export type SaveReadingProfileCode =
  | ConsentAccessCode
  | ReadingProfileErrorCode
  | "ONBOARDING_ALREADY_COMPLETE"
  | "SAVE_FAILED"
  | "OUTCOME_UNKNOWN";

/**
 * UC-REC-kid-onboarding steps 3 to 5. Session and family first, then consent, then
 * validation, then Recommendation (§8.2.3). The family comes from the session, never
 * the request, and a foreign child is refused before anything else is revealed.
 */
export async function saveReadingProfile(
  input: unknown,
): Promise<ActionResult<null, SaveReadingProfileCode>> {
  try {
    const childId =
      typeof input === "object" && input !== null && "childId" in input
        ? input.childId
        : undefined;
    const access = await requireOwnChildWithConsent(
      childId,
      SAVE_CONSENT_MESSAGE,
    );
    if (!access.ok) return access;

    const parsed = readingProfileSchema.safeParse(input);
    if (!parsed.success) {
      const code = firstErrorCode(parsed.error);
      return fail(code, READING_PROFILE_MESSAGES[code]);
    }

    const saved = await saveOnboardingProfile(
      access.data.session,
      parsed.data.childId,
      parsed.data,
    );
    return saved.ok ? ok(null) : saved;
  } catch (err) {
    return fail(
      "SAVE_FAILED",
      "We couldn't save the reading profile. Nothing was saved; please try again.",
      logUnexpectedError("saveReadingProfile", err),
    );
  }
}

export type SearchFavoriteBooksCode =
  | ConsentAccessCode
  | "INVALID_INPUT"
  | "ONBOARDING_ALREADY_COMPLETE"
  | "SEARCH_FAILED";

// The sentences for CONSENT_NOT_CONFIRMED and ONBOARDING_ALREADY_COMPLETE are the
// design's; INVALID_INPUT and SEARCH_FAILED are the developer's (design/rec.md, as built).
const SEARCH_MESSAGES = {
  CONSENT_NOT_CONFIRMED:
    "Your family's consent must be confirmed before you can search for favorite books.",
  INVALID_INPUT: "Type 1 to 100 characters to search for a book.",
  ONBOARDING_ALREADY_COMPLETE: "This reading profile is already complete.",
  SEARCH_FAILED: "We couldn't search the books. Please try again.",
} as const;

/**
 * UC-REC-kid-onboarding step 4 (issue #176). In order (§8.2.3, design/rec.md): session,
 * parent role, the child ID's shape, the child in the session's family, then consent
 * (PRE-4, 5b); validation; then completion (PRE-3, 1a). Only then are the child's
 * exclusions and the Catalog read (4a). It writes nothing and returns only the books.
 * Neither the query nor the child ID is logged (§8.2.7).
 */
export async function searchFavoriteBooks(
  input: unknown,
): Promise<ActionResult<{ books: PickerBook[] }, SearchFavoriteBooksCode>> {
  try {
    const childId =
      typeof input === "object" && input !== null && "childId" in input
        ? input.childId
        : undefined;
    const access = await requireOwnChildWithConsent(
      childId,
      SEARCH_MESSAGES.CONSENT_NOT_CONFIRMED,
    );
    if (!access.ok) return access;

    const parsed = favoriteBookSearchSchema.safeParse(input);
    if (!parsed.success) {
      return fail("INVALID_INPUT", SEARCH_MESSAGES.INVALID_INPUT);
    }
    const { familyId } = access.data.session;
    if (await isOnboardingComplete(familyId, parsed.data.childId)) {
      return fail(
        "ONBOARDING_ALREADY_COMPLETE",
        SEARCH_MESSAGES.ONBOARDING_ALREADY_COMPLETE,
      );
    }

    const excludedIds = await listExcludedBookIds(parsed.data.childId);
    const books = await searchPickerBooks(
      parsed.data.query,
      excludedIds,
      SEARCH_RESULT_LIMIT,
    );
    return ok({ books });
  } catch (err) {
    return fail(
      "SEARCH_FAILED",
      SEARCH_MESSAGES.SEARCH_FAILED,
      logUnexpectedError("searchFavoriteBooks", err),
    );
  }
}
