# Recommendation (REC) Design

**Project:** BookBuddies
**Team:** Team 05
**Area:** `UC-REC`

> **Realizes:** `UC-REC-kid-onboarding`, `FR-ONB-profile` (the interests and favorite books half), `FEAT-onboarding-profile`, `UC-REC-recommend-quiz-rules`, `FR-REC-rules`, `FR-REC-every-request`, `FEAT-recommendation-quiz`, `UC-REC-parent-review`, `UC-REC-kid-review`, `FR-REC-react`, `FR-REC-parent-suggest` (the child's half)
> **Depends on:** `BR-parent-creates-kid-account`, `BR-kid-data-stored`, `BR-reading-level-proxy`, `BR-no-reading-level-assessment`, `BR-child-structured-responses`, `BR-coppa-minimization`, `BR-admin-limited-view`, `BR-coppa-notice`, `BR-coppa-parent-rights`, `BR-coppa-retention`, `FR-DATA-notice`, `FR-DATA-review`, `DI-integrity`, `DI-catalog-status`, `DI-field-tables`, `SEC-role-authorization`, `KD-pii-segregation`, `KD-auth-sessions`, `KD-book-exclusion`, `KD-catalog-import-offline`, `BR-parent-report-book`, `BR-parent-ultimate-say`, `BR-parent-note`, `DI-report-exclusion`, `SAF-child-content`, `PER-recommendation-latency`; for `UC-REC-parent-review`: `BR-parent-rec-not-forced`, `KD-time-rules-on-read`, `CI-in-app-alerts`, `ROB-no-data-loss`, `OI-25`, `OI-32`, the batch that `UC-REC-recommend-quiz-rules` stores (Rules quiz data, below), and the batch contract and batch entry point of `UC-PAR-report-book` in [`design/par.md`](par.md); for `UC-REC-kid-review`: `BR-parent-rec-not-forced`, `BR-kid-no-metrics`, `BR-child-structured-responses`, `BR-kid-data-stored`, `BR-coppa-parental-consent`, `FR-SHLF-categories`, `FR-CHILD-structured`, `UI-kid-no-metrics`, `DI-acquire`, `KD-book-exclusion`, `OI-2`, `OI-58`, `OI-65`, `OI-66`, `OI-67`, `OI-73`, `requireChild()` and child sign-in in [`design/shlf.md`](shlf.md), `listReleasedBatchesForChild` (below), and `listSuggestionsForChild`, `removeSuggestionInTx` and the "appears once, as the suggestion" decision of `UC-PAR-suggest-book` in [`design/par.md`](par.md)
> **See:** [use cases, REC area](../docs/requirements/use-cases.md#uc-rec-kid-onboarding-capture-a-childs-reading-interests-and-favorite-books), [specification](../docs/requirements/software-requirements-specification.md), [business rules](../docs/requirements/business-rules.md), [glossary](../docs/requirements/project-glossary.md), [architecture-of-record](architectural-design.md), [PAR design](par.md), [field values to agree](rec-field-values.md)
> **Designed against:** `d8beec6` for onboarding, `8aadd95` for the rules quiz, and `10eebbc` for `UC-REC-parent-review` (after #115 merged; no batch code exists yet), and `273a5b1` for `UC-REC-kid-review` (after #124; no child route, `requireChild()`, batch or suggestion code exists yet; Shelf has `shelf-entries.ts` and Accounts & Family has both locks and `isExcluded`), and `332c84f` for the onboarding favorite-book search (issue #176; onboarding, `listExcludedBookIds` with its optional transaction handle, `getBooksForShelf` and the parent shelf's book details panel are built); revised in the review of #199 against `0d2614a`, where the shelf's pop-up (`src/app/_shelf/popup.tsx`, #194) is built.

---

## Overview

The Recommendation area owns each child's reading profile and, in later use cases, the recommender itself ([containers](architectural-design.md#51-containers), [use case areas and components](architectural-design.md#52-use-case-areas-and-components)). `UC-REC-kid-onboarding`, the first use case designed here, lets a parent record the child's reading interests and favorite books already read, and marks onboarding complete. It is entered from `UC-PAR-create-kid-account` step 9 at the route PAR already fixed, `/parent/children/[childId]/reading-profile`, and ends by redirecting to PAR's `/onboarding-complete` page (PAR step 10).

The profile is held by Recommendation under the opaque child ID. It is not identifying, so it stays out of the Child Identity Store, which keeps only age, grade and reading level (architecture §5.2, `KD-pii-segregation`). Onboarding never touches those three fields and never estimates a reading level (`BR-no-reading-level-assessment`). The favorite books are found by a search (issue #176, use cases v0.43): the page sends no books, and each search is one server action that returns at most 20 active catalog books, leaving out the child's **Per-Child Exclusions**, and only after it checks the family's consent (PRE-4) and that onboarding is not complete (PRE-3). A chosen book opens the same book details pop-up as the parent's shelf, and the favorite books chosen so far are held in the form until Save (step 5), as the interests are. Either parent role, Main or Sub, may onboard a child of their family (architecture §8.1).

`UC-REC-recommend-quiz-rules` adds the child’s recommendation request. Catalog filters the active and age-appropriate books against the quiz and the child's permanent exclusions. Recommendation ranks the results using that child's profile and history, then stores an ordered batch for [parent review](../docs/requirements/use-cases.md#uc-rec-parent-review-parent-reviews-a-childs-recommendation-batch). The child sees that the request was sent. The books become available through the downstream release flow.

`UC-REC-parent-review` sits between the batch that `UC-REC-recommend-quiz-rules` stores as `pending` and the child's reactions in `UC-REC-kid-review`. Everything it needs is the **Recommendation Batch** document itself, owned by Recommendation, so it adds no collection. The parent is told a batch is ready (step 1) by a list of pending batches on the parent home page, which Recommendation reads from the batches; no separate notice is stored. The parent opens one batch, sees each book's title and tags through the Catalog (steps 2–3), and may remove books one at a time, each removal saved at once (step 4). Confirming (step 5) is one conditional update that marks the batch `released`, or `empty` when no book is left (4a), and that update **is** the release (step 6): `UC-REC-kid-review` reads released batches, so there is no separate hand-off to fail or retry (6a). A batch the parent never confirms is released unchanged when the deadline the quiz stored on it, `handoffDeadline`, passes (2a). Every read applies that rule from that instant (`KD-time-rules-on-read`), and the stored state follows without anyone opening a page: the child's next quiz save records the release in its own transaction, and otherwise the daily Scheduled Cleanup run does. Either way the batch leaves `pending`, so the child's one pending slot (#115's partial unique index) is free for the next request. Either parent role may review (architecture §8.1, `OI-25`). A parent may report a book from the batch instead of only removing it; the report is `UC-PAR-report-book`'s, and this design supplies the batch function and the entry path that [`par.md`](par.md) left to it. Parent-suggested books do not pass through this review (`BR-parent-rec-not-forced`, the use case's Assumptions).

`UC-REC-kid-review` is where the child turns recommendations into shelf entries. The child opens `/child/recommendations` from the child home. The page shows one **recommendation list** merged from two owners: the child's pending parent suggestions (Accounts & Family, `listSuggestionsForChild`) first, newest first, then the books of released batches (`listReleasedBatchesForChild`) that the child has not reacted to, newest batch first and in each batch's ranked order. A book in both appears once, as the suggestion ([`par.md`](par.md), `UC-PAR-suggest-book` key decisions). Each book shows its title and author (no cover, `OI-65`); a suggestion also shows its note and "From your grown-up" (§8.2.11 exception). The child taps "Yes", "Maybe later" or "Not for me"; "Not for me" then offers the five decline reasons and "Skip". Each reaction is one server action and one transaction: it records the reaction, adds the shelf entry for "Yes" or "Maybe later" unless the book is already on the shelf (4a), and deletes the book's pending suggestion. Nothing is written to the batch: a batch book leaves the list because a reaction now names that batch. The reactions are the "reaction reader" the rules quiz already counts on (Rules quiz components). Nothing on the page counts anything (`BR-kid-no-metrics`, §8.2.11).

## Components & classes

Each file is marked as its first design described it: new, reused or changed. The onboarding files first marked new are now built (`docs/traceability.md`), and a later change to one is marked with its issue (*Added with #176*, *review of #199*) or as built. Paths follow §8.2.3 and §8.2.4.

**Changes `/implement` still makes** (designed here; each item points to where it is described). All are built: the transaction order, the consent sentence, the `childId` check, the search's checks and `Popup` with #176 part 1 (PR #212), and `OUTCOME_UNKNOWN`, `PARENT_HOME_PATH` and the form's 1a sentence with part 2:

- [x] The save's transaction order, passing `tx` to `findActiveBookIds` (its optional `tx` parameter is already built): `reading-profiles.ts` below, "Order inside the transaction", and the sequence diagram.
- [x] `OUTCOME_UNKNOWN` for a commit whose result is unknown: `reading-profiles.ts` below and Key decisions, "An unknown commit result is `OUTCOME_UNKNOWN`".
- [x] The save's `CONSENT_NOT_CONFIRMED` sentence in `access.ts`: `actions.ts` below.
- [x] The 100-character `childId` check in `requireOwnChild`: the `access.ts` note in the `interests.ts` bullet below, and `actions.ts`.
- [x] `PARENT_HOME_PATH` set to `/parent`: the page bullet below.
- [x] The search's consent and completion checks: `actions.ts` below and Key decisions, "The search enforces PRE-4 and PRE-3".
- [x] `Popup` in place of the inline panel: `favorite-book-picker.tsx` below and Key decisions, "Book details open in the shelf's pop-up".
- [x] The form's sentence for `ONBOARDING_ALREADY_COMPLETE` from the save: the page bullet below.

```mermaid
classDiagram
    direction LR
    class ReadingProfilePage {
        <<new, replaces placeholder>>
        /parent/children/[childId]/reading-profile
    }
    class readingProfileActions {
        <<new>>
        +saveReadingProfile(input) ActionResult
        +searchFavoriteBooks(input) ActionResult
    }
    class readingProfileSchema {
        <<new>>
        zod, shared by form and action
    }
    class readingProfiles {
        <<new, Recommendation>>
        +saveOnboardingProfile(session, childId, input)
        +isOnboardingComplete(familyId, childId) boolean
    }
    class interests {
        <<new, team-editable>>
        INTEREST_OPTIONS
    }
    class catalogBooks {
        <<new, minimal, Catalog>>
        +listPickerBooks() PickerBook[]
        +findActiveBookIds(ids) string[]
        +searchPickerBooks(query, excludeIds, limit) PickerBook[]
    }
    class childAccounts {
        <<reused, Accounts and Family>>
        +getChildForFamily()
        +isConsentConfirmed()
    }
    class sessions {
        <<reused, Identity and Access>>
        +requireParent()
    }
    ReadingProfilePage --> sessions
    ReadingProfilePage --> childAccounts
    ReadingProfilePage --> readingProfiles
    ReadingProfilePage --> interests
    readingProfileActions --> sessions
    readingProfileActions --> childAccounts
    readingProfileActions --> readingProfileSchema
    readingProfileActions --> readingProfiles
    readingProfiles --> catalogBooks
    readingProfiles --> childAccounts
    class FavoriteBookPicker {
        <<new, client component>>
        search, details pop-up, favorite books
    }
    class favoritePickerState {
        <<new, pure>>
        add, remove, latest response
    }
    ReadingProfilePage --> FavoriteBookPicker
    FavoriteBookPicker --> favoritePickerState
    FavoriteBookPicker --> readingProfileActions
    readingProfileActions --> catalogBooks
    readingProfileActions --> bookReports
    readingProfiles --> bookReports
    readingProfileSchema --> interests
    class ParentHomePage {
        <<reused, gains a section>>
        /parent
    }
    class BatchReviewPage {
        <<new, UC-REC-parent-review>>
        /parent/children/[childId]/recommendations/[batchId]
    }
    class BatchReview {
        <<new, client component>>
        remove, report link, confirm
    }
    class batchActions {
        <<new>>
        +removeBookFromBatch(input) ActionResult
        +confirmBatch(input) ActionResult
    }
    class batches {
        <<Recommendation, file from UC-REC-recommend-quiz-rules>>
        +listPendingBatchesForFamily(familyId) PendingBatch[]
        +getBatchForReview(familyId, childId, batchId) BatchReviewView
        +removeBookFromBatch(session, input)
        +removeFromPendingBatchInTx(tx, childId, bookId) boolean
        +isInPendingBatch(childId, batchId, bookId) boolean
        +confirmBatch(session, input)
        +listReleasedBatchesForChild(childId, tx?) ReleasedBatch[]
    }
    class batchState {
        <<new, pure>>
        +batchState(batch, now) pending or released or empty
    }
    class bookReports {
        <<Accounts and Family, design/par.md>>
        +listExcludedBookIds(childId) string[]
        +reportBook(session, input)
    }
    ParentHomePage --> batches
    BatchReviewPage --> sessions
    BatchReviewPage --> batches
    BatchReviewPage --> BatchReview
    BatchReview --> batchActions
    batchActions --> sessions
    batchActions --> batches
    batches --> childAccounts
    batches --> catalogBooks
    batches --> bookReports
    batches --> batchState
    bookReports --> batches
    class RecommendationsPage {
        <<new, UC-REC-kid-review>>
        /child/recommendations
    }
    class RecommendationList {
        <<new, client component>>
        three reactions, reason step
    }
    class reactionActions {
        <<new>>
        +reactToRecommendation(input) ActionResult
    }
    class reactions {
        <<new, Recommendation>>
        +getRecommendationListForChild(childSession) ListItem[]
        +recordReaction(childSession, input)
        +listReactionsForSignals(childId, tx)
        +listReactionsForExport(familyId, childId, tx)
        +deleteChildRecords(tx, childId)
    }
    class suggestions {
        <<Accounts and Family, design/par.md>>
        +listSuggestionsForChild(childSession)
        +removeSuggestionInTx(tx, childId, bookId) boolean
    }
    class shelfEntries {
        <<Shelf, reused, one new write>>
        +addShelfEntryInTx(tx, childId, bookId, category)
    }
    RecommendationsPage --> sessions
    RecommendationsPage --> reactions
    RecommendationsPage --> RecommendationList
    RecommendationList --> reactionActions
    reactionActions --> sessions
    reactionActions --> reactions
    reactions --> batches
    reactions --> suggestions
    reactions --> shelfEntries
    reactions --> bookReports
    reactions --> childAccounts
    reactions --> catalogBooks
```

- `src/app/(parent)/parent/children/[childId]/reading-profile/page.tsx` (**reused route, replaces the placeholder**): the form for steps 1 to 4. It calls `requireParent()`, then `getChildForFamily`; a child outside the session's family, or unknown, is not found with no hint which. If onboarding is already complete it shows the parent an error and no form (1a, PRE-3). The error has a link back to the parent's home page, `/parent`, through the `PARENT_HOME_PATH` constant in `reading-profile/paths.ts`. *As built (#176 part 2):* the link is the shared `BackLink` ("Back to home") above the heading, as the recap page links home (§8.2.12). It shows the child's nickname and avatar only, the interest options, the favorite-book search (`FavoriteBookPicker`, below) and a privacy notice block (`FR-DATA-notice`, `BR-coppa-notice`). *Revised for #176:* it no longer calls `listPickerBooks` and passes the form no books, so the catalog is never sent to the browser on this page. **Placeholder, to be replaced by the client:** the block is a short plain paragraph saying what is collected (interests and favorite books), that it is used only to recommend books, and that the parent can review and delete it, shown in full above the Save button, with an unticked checkbox, "I have read this notice and agree to share this information about my child". Save stays disabled until the parent ticks it themselves; it is never pre-ticked or ticked by default. The tick is held in the form only and is not stored, because `BR-coppa-parental-consent` is already recorded in PAR, so whether to store it is for the client. The client, with a lawyer, supplies the real notice text; the block is one small component so swapping in the text changes nothing else. As built (the developer's decision, 2026-11-18), the block also carries a link to the privacy notice from `getPrivacyNoticeUrl()` in `src/server/lib/config.ts`, the same location `UC-PAR-create-kid-account` links to (`COPPA-online-notice`). It opens in a new tab, so the parent's selections stay on the form and closing the tab brings them back; the development placeholder page says so. Like the PAR forms, it takes the link from `getPrivacyNoticeUrl()` ([`par.md`](par.md), `UC-PAR-create-kid-account` and `UC-PAR-onboarding` components). With `PRIVACY_NOTICE_URL` unset in production that function throws, so the page shows the route's error page (`children/error.tsx`, "Something went wrong") instead of the form, and nothing can be entered; par.md names the function but not this behaviour, which is `config.ts`'s. In development and tests it falls back to `/privacy-notice`. There is no skip control: the use case has no skip extension, and saving with nothing selected is step 3 with zero choices. The save button is disabled while pending, and every selection stays in the form after a failed save (5a). On `OUTCOME_UNKNOWN` the form shows "We couldn't tell whether the reading profile was saved. Save again: if it was saved, you'll be told so." and keeps every selection. *Review of #199:* when the save returns `ONBOARDING_ALREADY_COMPLETE`, whether a second tab or another parent saved first or a retry after `OUTCOME_UNKNOWN` finds the first save applied, the form shows "This reading profile has already been saved." in place of the action's message, with the link to `/parent`, and does not save again. *As built (#176 part 2):* Save then stays disabled, and the link is an inline "Back to home" in the sentence. *Changed in #215 (review of #223):* the form reloads the page instead, which shows the 1a view above (its error under the page's back link home, §8.2.12), so the form shows no sentence or link of its own. The `OUTCOME_UNKNOWN` sentence is the save's own message, which the form shows with the error ID as it does every other save error.
- `.../reading-profile/favorite-book-picker.tsx` (new with #176, client component): the "Favorite books already read" fieldset of the form, in this order:
  - **Search box:** `type="search"` with a visible label. When the trimmed text has at least `MIN_QUERY_LENGTH` characters, it calls `searchFavoriteBooks` 250 ms after typing stops. Shorter text clears the results and sends nothing. Each request carries a sequence number, and a response that is not the latest is dropped.
  - **Results box:** at most `SEARCH_RESULT_LIMIT` rows, each a button with the title and author, in a box of fixed maximum height that scrolls. "No books match" when the search finds none. On `SEARCH_FAILED` it shows a sentence with the error ID; the favorite books are kept. *Added in the review of #199:* on `CONSENT_NOT_CONFIRMED` (PRE-4, 5b) or `ONBOARDING_ALREADY_COMPLETE` (PRE-3, 1a) it shows the action's sentence in place of the results, in a `role="alert"` element, and no results; the favorite books and interests are kept, and Save is left to its own guards, which refuse the same cases.
  - **Book details pop-up** (*revised in the review of #199*): choosing a result opens the shelf's pop-up, `Popup` from `src/app/_components/popup.tsx` (a native modal `<dialog>`, [`shlf.md`](shlf.md)), with `wide` and the label "Selected book", as the parent shelf does. Inside it, `BookDetails` from `src/app/_shelf/book-details.tsx` shows the title, the author and the series name if the book has one, with the buttons in `popup.module.css`'s `buttons` row: "Add to favorite books" (`primary`) and "Close" (`secondary`). Add puts the book in the favorite books and closes the pop-up. Close, Escape and a tap outside close it with nothing added. Every close returns focus to the result that opened it, through the dialog's own focus return; result rows are keyed by book ID so that row survives a search response that lands while the pop-up is open (the page behind a modal is inert, so only a request already sent can land). If that response no longer holds the book, focus goes to the search box. For a book already chosen the pop-up says "Already in favorite books" in place of the add button. With `MAX_FAVORITE_BOOKS` chosen the button is disabled and the pop-up says the parent can choose up to that many.
  - **Favorite books list:** under the results box, always shown, in a box of fixed height (about 5 rows) that scrolls and never changes size. "No favorite books added" when empty. Each row shows the title and author and a red X `button` labelled "Remove *title* from favorite books", highlighted on hover and on keyboard focus; the label, not only the colour, says what it does. After a removal focus moves to the next X, or to the search box when the list is empty.
  - The chosen books (ID, title, author) live in the form's state with the interests, so they survive a failed save (5a). Save sends their IDs only.
  - *As built (#176, developer, 2026-12-06):* the pop-up's buttons are "Close" (`secondary`) on the left and "Add to favorite books" (`primary`) on the right, as §8.2.12 places a pop-up's secondary and main actions; the parent shelf's details pop-up lists its main actions first. The design gave no wording for four labels, which are: the search box's label, "Search by title or author"; the favorite books list's heading, "Favorite books", which also names the list's box; the pop-up's sentence at the cap, "You can choose up to 10 favorite books."; and the hint above the search, "Choose up to 10. *N* chosen.", kept from the form as built before #176. Removing the last X in a list that is not empty moves focus to the X above it, the next one being gone. The results box is hidden until a search returns, and the last results stay shown while the next search is on its way.
  - *As built (#176 parts 1 and 2):* the pop-up shows the title, the author and the series name only. Showing the shelf's fuller details (year, genres, format, subjects, moods and length, as the shelf pop-up in `shelf-browser.tsx` shows them) is #176 part 3.
- `.../reading-profile/favorite-picker-state.ts` (new with #176, pure): adding (a duplicate or a book past `MAX_FAVORITE_BOOKS` changes nothing), removing, and whether a search response is the latest. It is unit-tested apart from the component.
- `.../reading-profile/actions.ts` (new): `saveReadingProfile`. In order (§8.2.3): `requireParent()`, the `childId` check (a string of at most 100 characters; anything else is `CHILD_NOT_FOUND` without reaching a query, *review of #199*), `getChildForFamily` (not found before anything else is revealed), `isConsentConfirmed`, zod validation, then Recommendation. The family comes from the session, never from the request. *Review of #199:* `CONSENT_NOT_CONFIRMED` from the save, whether from `isConsentConfirmed` or from the lock inside the transaction, shows "Your family's consent is not confirmed or has been withdrawn, so the reading profile was not saved." *As built (#176 part 1):* `requireOwnChildWithConsent` in `access.ts` takes the refusal sentence from its caller, and the save passes `SAVE_CONSENT_MESSAGE` from `reading-profiles.ts`, the same sentence the transaction's lock returns. On success it returns `ok` with no data, and the form component calls `router.push` to `/parent/children/${childId}/onboarding-complete` (step 6), with `childId` taken from the route params, never from user input or a return parameter. The path template is fixed in code. `SAVE_FAILED` carries the error ID in the shared result helper's error ID field (§8.2.1), never in logs with profile data. *Added with #176, preconditions added in the review of #199:* `searchFavoriteBooks`, in order: `requireOwnChildWithConsent` from `access.ts` (session, parent role, the child in the session's family, then `isConsentConfirmed`, which is false for unconfirmed and for revoked consent: PRE-4, `UC-PAR-revoke-consent` POST-3). The `childId` check comes first in `requireOwnChild`, before any lookup: a value that is not a string, or is longer than 100 characters, returns `CHILD_NOT_FOUND` without reaching a query, and reveals nothing, then `favoriteBookSearchSchema`, then `isOnboardingComplete(familyId, childId)` (PRE-3, 1a), and only then `listExcludedBookIds(childId)` and `searchPickerBooks(query, excludedIds, SEARCH_RESULT_LIMIT)`. A refused precondition returns before either read: `CONSENT_NOT_CONFIRMED` with the search's own sentence, "Your family's consent must be confirmed before you can search for favorite books." (each action has its own, as `reportBook` and `createSuggestion` do), or `ONBOARDING_ALREADY_COMPLETE` with "This reading profile is already complete." It returns the books and nothing else. An unexpected error is `SEARCH_FAILED` with the error ID from `logUnexpectedError`; the query and the child ID are never logged (§8.2.7: the text may hold a name). *As built (#176, developer, 2026-12-06):* the design gave no wording for the search's other two errors; `INVALID_INPUT` says "Type 1 to 100 characters to search for a book." and `SEARCH_FAILED` says "We couldn't search the books. Please try again."
- `.../reading-profile/schema.ts` (new): the one zod schema (§8.2.5): child ID, interests (each from the fixed list, duplicates removed), favorite book IDs (duplicates removed, at most 10, proposed in `OI-38`; one constant in `schema.ts`). No free-text field exists. *Added with #176:* `favoriteBookSearchSchema` (child ID; query, a string trimmed to between `MIN_QUERY_LENGTH` and 100 characters; anything else `INVALID_INPUT`), and the constants `MIN_QUERY_LENGTH = 1` and `SEARCH_RESULT_LIMIT = 20`, side by side, which the form reads too. The query is search text, not a stored response, so `BR-child-structured-responses` is untouched.
- `src/server/recommendation/reading-profiles.ts` (new, server-only): the only code that touches `readingProfiles`. `saveOnboardingProfile` confirms the child belongs to the family through Accounts & Family, validates the book IDs through the Catalog, and writes with one conditional insert guarded by "no completed profile for this child". A duplicate-key error from the unique `childId` index is mapped to `ONBOARDING_ALREADY_COMPLETE`, not `SAVE_FAILED`. *Review of #199:* an error that leaves `withTransaction` carrying the `UnknownTransactionCommitResult` label is `OUTCOME_UNKNOWN` with an error ID from `logUnexpectedError`, because the profile may have been saved (Key decisions); every other error is `SAVE_FAILED`. `isOnboardingComplete(familyId, childId)` is the read the page and the search use for PRE-3 and that `UC-REC-recommend-quiz-rules` will use later. It filters by the family inside the function (§8.1): it calls `getChildForFamily(familyId, childId)` first and returns `false` for a child outside the family, before it queries `readingProfiles`, so it never answers for another family's child. Amended by the `UC-PAR-delete-kid-account` design (architecture §8.2.8): the child check and the insert become one transaction, so a save that races the child's deletion returns `CHILD_NOT_FOUND` instead of leaving a profile behind. `deleteChildRecords` here deletes the child's profile ([`design/par.md`](par.md)). *Order inside the transaction (#176, review of #199):* (1) Accounts & Family's `lockChildForWrite(tx, childId)`, `CHILD_NOT_FOUND` when it matches nothing; (2) `lockConsentForWrite(tx, familyId)`, `CONSENT_NOT_CONFIRMED` when it matches nothing (5b, `UC-PAR-revoke-consent`); (3) a read of the child's completed profile, `ONBOARDING_ALREADY_COMPLETE` when one exists (1a): it comes before the book reads so that a stale retry, whose chosen book has since been blocked or excluded for the child, meets 1a, not 4a (*review of #221*); (4) the Catalog's `findActiveBookIds(ids, tx)`, `INVALID_BOOK` for any chosen ID it does not return (4a); (5) `listExcludedBookIds(childId, tx)`, `INVALID_BOOK` for any chosen ID in it (4a); (6) the conditional insert, which the unique `childId` index refuses with `ONBOARDING_ALREADY_COMPLETE` (1a). Both locks come before the reads, so the book checks see the state the locks serialize against, as the quiz save does (Key decisions). *As built (#176 part 1):* both locks and both book reads run inside the one transaction in this order, with `tx` passed to `findActiveBookIds` and `listExcludedBookIds`.
- `src/shared/recommendation/reading-profile.ts` (new, pure, not `server-only`, §8.2.4): `SAVE_OUTCOME_UNKNOWN_MESSAGE`, the 5a sentence shared by the save's `OUTCOME_UNKNOWN` and the form's answer when the action call itself throws.
- `src/server/recommendation/interests.ts` (new, **team-editable**): the fixed interest options, filled from [rec-field-values.md](rec-field-values.md). As built it is not `server-only`, because the form and its schema read it too, like PAR's `grades.ts`. The route folder also holds `access.ts` (the session, family and consent checks the page and both actions share, kept out of the `"use server"` file; *review of #199:* `requireOwnChild` refuses a `childId` that is not a string of at most 100 characters with `CHILD_NOT_FOUND` before `getChildForFamily` runs, for the page and both actions; *as built (#176 part 1):* `MAX_CHILD_ID_LENGTH` (100) in `access.ts`. `requireOwnChildWithConsent` takes the refusal sentence from its caller, so the save and the search each have their own) and `paths.ts` (the fixed completion path and the home-page constant, which the form imports).
- `src/server/catalog/books.ts` (new, minimal, owned by the Catalog): `listPickerBooks` (active, non-blocked books, returned as `PickerBook = { id: string; title: string; author: string }`, sorted by title, then ID) and `findActiveBookIds`. "Active" and "blocked" are the Catalog's own status values from `DI-catalog-status`; this design invents none, and fixture books use whatever names that requirement fixes. Draft and blocked books are never returned. *Added with #176:* `searchPickerBooks(query, excludeIds, limit)` returns active books whose title or author contains the query, matched case-insensitively on the regex-escaped text, minus `excludeIds`, sorted by title, then ID, at most `limit`, each as a `PickerBook` with an optional `seriesName` (the field `getBooksForShelf` already reads). Both reads sort with `{ title: 1, _id: 1 }` and no collation, because none is configured, so the title comparison is binary (case-sensitive): every capital letter sorts before every lowercase one. `listPickerBooks` stays for `UC-PAR-suggest-book`'s book list. Nothing else is designed here; the Catalog's collection, import and admin functions belong to `UC-ADM-add-content`. Until then integration tests insert invented fixture books.
- Reused, not changed: `src/server/identity-access/sessions.ts` (`requireParent`), `src/server/accounts-family/child-accounts.ts` (`getChildForFamily`, `isConsentConfirmed`), `src/app/_components/popup.tsx`, `popup.module.css`, `src/app/_shelf/book-details.tsx` (the shelf's pop-up and its details list, imported in place; see Key decisions), `src/server/lib/` (`action-result.ts`, `clock.ts`, `db.ts`, `log.ts`, `collections.ts`), and `src/server/setup/ensure-indexes.ts`, which gains one call for the new index.
- `/parent/children/[childId]/onboarding-complete/page.tsx` is PAR's and is not changed.

### Rules quiz components

| Component | Reuse or change |
|---|---|
| `src/app/(child)/child/page.tsx`, `recommendations/quiz/page.tsx`, `quiz-form.tsx`, `actions.ts` | Add **Get recommendations** to the child home and add the quiz page, shared validation and two child-session actions. Both the child home and quiz render the existing online-privacy-notice link from `getPrivacyNoticeUrl()` with the same production fail-closed behavior as onboarding and no additional consent checkbox. A page load may show readiness but only the start action records a failed request. |
| `src/shared/recommendation/quiz.ts` | The option keys, labels and one shared schema for the form and server action. See [field values](rec-field-values.md#rules-quiz-proposal-oi-2). |
| `src/server/lib/config.ts` | Add `RECOMMENDER_MODE` as an optional string in the validated environment, defaulting to `rules` for V1. Startup parsing preserves unknown strings; the server-only `getRecommenderMode()` whitelist accepts exactly `rules` and treats every other value as unavailable. |
| `src/server/identity-access/sessions.ts` and Child Identity Store | Reuse the designed `requireChild()` from [Shelf](shlf.md). The narrow recommendation reader in `child-identity.ts` returns age, grade and the optional parent-entered scale and value for the session's child. |
| `src/server/accounts-family/families.ts`, `book-reports.ts`, and `parent-notes.ts` | Reuse the child/family and consent guards and `listExcludedBookIds` from [parent reporting](par.md#uc-par-report-book-report-a-book-for-a-child). That read accepts the same transaction for batch generation. Accounts & Family reads notes for that child and projects only recognized preference keys to Recommendation. |
| `src/server/catalog/books.ts` | Add `listRuleCandidates(age, quiz, excludedBookIds, tx)` and a batched feature read for eligible history book IDs. It returns `RuleCandidate = { id, genres, subjects, length, ageMin, ageMax, comparableLevels: { lexile?: number; arAtos?: number } }`. Catalog owns the status/age/quiz filters, seed tag normalization and level parsing. The raw `readingLevel` annotation is read only inside this server-only Recommendation path and is never returned; `customTags` stays private. Recommendation compares the normalized numbers with the child’s optional level. |
| `src/server/recommendation/reading-profiles.ts`, Shelf and reaction readers | Read the existing onboarding profile, retained shelf activity, ratings and the child's recorded reactions in bounded, child-scoped queries. Use the owning component's API and the same transaction. |
| `src/server/recommendation/quiz-recommendations.ts`, `rules.ts` and `batches.ts` | Coordinate the reads and save, rank candidates in a pure function, and store the pending batch. Before the insert, the save transaction calls `releaseExpiredBatchInTx(tx, childId)` (`UC-REC-parent-review`), so an expired pending batch never blocks the new one. Do not depend on the parent review UI to complete the save. |

Added for `UC-REC-parent-review` (all new unless marked reused or contract):

- `src/app/(parent)/parent/page.tsx` (reused): the parent home, a placeholder until `UC-PAR-view-growth-report` designs the dashboard, gains a "Recommendations to review" section after its onboarding gate (step 1). It lists `listPendingBatchesForFamily(familyId)`: one line per pending batch with the child's nickname, the number of books and when the batch goes to the child, each linking to the batch page. With nothing pending the section is absent. Read on every load (dynamic).
- `src/app/(parent)/parent/children/[childId]/recommendations/[batchId]/page.tsx`: steps 2–3. A server component, dynamic. `requireParent()` (no session: redirect to `/sign-in`; not a parent: `notFound()`), then `getBatchForReview(familyId, childId, batchId)`; `null` is `notFound()`, the same `404` for another family's child, an unknown or malformed child or batch ID, and a batch of another child. A batch that is no longer pending (confirmed, or past `handoffDeadline`) shows "Already released to {nickname}" and its remaining books, with no controls. Otherwise it renders `BatchReview`.
- `.../[batchId]/batch-review.tsx` (client component): the books, each with title, author and tags (genres, subjects, moods, length), and two controls: "Remove", which calls `removeBookFromBatch` and drops the book from the list on success, and "Report", a link to the batch entry point below, disabled like the buttons while an action runs or the batch reloads (built 2026-11-28; until then the control was absent, so no link led to a `404`). A line under the heading says the batch goes to the child unchanged at `handoffDeadline` if not confirmed (2a). "Confirm" calls `confirmBatch` (step 5). Every button is disabled while an action is pending. On `SAVE_FAILED` the page stays as it was and shows the error (5a); on `BATCH_ALREADY_RELEASED`, on `OUTCOME_UNKNOWN` and when the request or its response is lost, it reloads the batch, with every control disabled until the reloaded batch arrives, and for an unknown outcome says it could not confirm whether the change was saved (review of #137). The books shown are always the reloaded batch's, so a released view lists what was sent. The deadline shows the date and time in the parent's own time zone once the page has loaded (review of #137). Removing the last book leaves "No books left. Confirm to let {nickname} know there are no new picks right now" (4a). It shows the source as "Picked by the rules recommender" (the source is parent-visible, `UC-REC-recommend-quiz-rules` Associated Information).
- `.../[batchId]/actions.ts` and `schema.ts`: `removeBookFromBatch` (`childId`, `batchId`, `bookId`) and `confirmBatch` (`childId`, `batchId`), with one zod schema each (§8.2.5). Order (§8.2.3): `requireParent()`, validate, then Recommendation. The family comes from the session, never the request. Both revalidate the batch page and `/parent` on success. The schemas check shape only: each ID is a non-empty string of at most 100 characters, so a malformed ID passes zod and is answered by the data layer like an unknown one (`CHILD_NOT_FOUND`, then `BATCH_NOT_FOUND`), never by a validation error that would tell a caller which IDs exist. Any other shape failure (a missing field, a non-string) is `INVALID_INPUT`, as in PAR's actions. In Recommendation a `batchId` that is not a 24-character hex string is `BATCH_NOT_FOUND` without a query (`ObjectId.isValid` is not used, since it accepts any 12-character string); child IDs are plain strings, so `getChildForFamily` returns `null` for a malformed one and needs no guard.
- `src/server/recommendation/batches.ts` (server-only; the file and the batch insert are `UC-REC-recommend-quiz-rules`'s, #115): this design adds the reads and conditional updates below, which are the only code that changes a batch after it is stored.
  - `listPendingBatchesForFamily(familyId)`: the family's children from `listChildrenForFamily` (Accounts & Family; added by #111, or by this build with the same signature if #111 has not merged), then their batches that are pending and before `handoffDeadline`, oldest first.
  - `getBatchForReview(familyId, childId, batchId)`: `getChildForFamily` first, then the batch by `_id` **and** `childId`, then its remaining books through `getBooksForReview`, minus `listExcludedBookIds(childId)`. Returns the nickname, the state from `batchState`, `handoffDeadline`, the source and the books; never `removedBookIds`. The books keep `bookIds` order (#115 stores them ranked). **Remaining books** are always the same set: `bookIds` minus `listExcludedBookIds(childId)`, minus any book `getBooksForReview` does not return (blocked or draft). The 4a wording on the page, the count on `/parent` and the child's `empty` (below) all use that set, never the raw `bookIds`.
  - `removeBookFromBatch(session, input)`: `getChildForFamily`, then one `withTransaction` that takes `lockConsentForWrite(tx, familyId)` (no match: `CONSENT_NOT_CONFIRMED`, nothing written) and, on the same transaction, one `updateOne` on `{ _id, childId, status: "pending", handoffDeadline: { $gt: now() }, bookIds: bookId }` that pulls the book from `bookIds` and adds it to `removedBookIds`. When nothing matched it reads the batch once to give the right code: no batch is `BATCH_NOT_FOUND`, not pending or past its deadline is `BATCH_ALREADY_RELEASED`, a book already in `removedBookIds` is `ok` (a double tap), any other book is `BOOK_NOT_IN_BATCH`.
  - `removeFromPendingBatchInTx(tx, childId, bookId)`: **the contract [`par.md`](par.md) names**, now designed. The same update as `removeBookFromBatch` with `updateMany` over every batch of the child that is pending and before `handoffDeadline` and holds the book, on the report's transaction; returns whether any batch changed. This is 7d of `UC-PAR-report-book`: the batch stays pending.
  - `isInPendingBatch(childId, batchId, bookId)`: the PRE-3 check of the batch entry page.
  - `confirmBatch(session, input)`: `getChildForFamily`, then one `withTransaction` that takes `lockConsentForWrite(tx, familyId)` (no match: `CONSENT_NOT_CONFIRMED`, nothing written) and, on the same transaction, one `updateOne` on `{ _id, childId, status: "pending", handoffDeadline: { $gt: now() } }` with an update pipeline that sets `status` to `empty` when `bookIds` is empty and to `released` otherwise, and `releasedAt` to `now()`. `releasedAt` stays `now()` with the lock added; the child dashboard ([`shlf.md`](shlf.md), #190) relies on it. A stored `empty` therefore only means `bookIds` was empty; a batch whose `bookIds` still holds only blocked or excluded books is stored `released` and is empty to the child by the rule in `listReleasedBatchesForChild`. When nothing matched it reads once: `BATCH_NOT_FOUND` or `BATCH_ALREADY_RELEASED`. An error before the write is `SAVE_FAILED` with an error ID from `logUnexpectedError`; a write error is answered from a read-back ("Changed in review of #135" below).
  - `releaseExpiredBatchInTx(tx, childId)` and `releaseExpiredBatches()`: **the timeout release (2a) in stored state.** One `updateMany` on `{ status: "pending", handoffDeadline: { $lte: now() } }` (the first also on `childId`, on the caller's transaction) with the same update pipeline as `confirmBatch`: `status` becomes `empty` when `bookIds` is empty and `released` otherwise, and `releasedAt` becomes the batch's own `handoffDeadline`, the moment the reads already treated it as released. Both return the number of batches changed. The match on `status: "pending"` makes each idempotent, and its deadline condition is the opposite of `confirmBatch`'s and `removeBookFromBatch`'s (`$gt: now()`), so a parent's write and a timeout release can never both apply to one batch. `releaseExpiredBatchInTx` is called by the quiz's save transaction before its insert (Rules quiz decisions, "Retry the same request"). `releaseExpiredBatches` is called by the Scheduled Cleanup route (`src/app/api/cron/cleanup/route.ts`, daily in `vercel.json`), beside the sign-in attempt purge, and logs only the count. It releases per family, behind the consent lock ([`par.md`](par.md), key decision "A revoked family's pending batches are not changed"): it finds the children with a pending batch past `handoffDeadline`, resolves each child's family through Accounts & Family's `getFamilyIdForChild` (§8.2.4: Recommendation does not read the account collections), and for each family runs one `withTransaction` that takes `lockConsentForWrite(tx, familyId)` and then calls `releaseExpiredBatchInTx(tx, childId)` for each of its children. A family whose lock matches nothing is skipped and its batches stay stored as `pending`. The lock changes neither timestamp: a timeout release still stores exactly `handoffDeadline` as `releasedAt`, which the child dashboard (#190) relies on. Neither changes what any read returns; they make the stored status match it.
  - `listReleasedBatchesForChild(childId, tx?)`: the hand-off to `UC-REC-kid-review` (POST-2), built here and unused until that use case is. Released batches by the one rule in `batchState` (stored `released` or `empty`, or `pending` past `handoffDeadline` and not yet recorded), newest first, each as `{ batchId, releasedAt, bookIds, empty }`. `releasedAt` is the effective release time (`releasedAt`, or `handoffDeadline` for a 2a release not yet recorded, which is the value the release then stores), so the order and the result are the same before and after the timeout release is recorded. It is for ordering only and and is never sent to a child's screen (the release deadline is never shown to the child, Associated Information). `bookIds` is the remaining books as defined under `getBatchForReview`, read through the Catalog's active-only read with the child's current age (`getBooksForReview(ids, { age })`), so a book whose age band no longer contains that age is left out, for a confirmed batch and a 2a release alike. The age comes from the quiz's narrow recommendation reader in `child-identity.ts`, read once per call; if that read fails or returns no age, the call throws and returns no books. `empty` is true when that list is empty, whatever the stored status, so a batch the parent emptied and never confirmed (2a), or one left holding only blocked or excluded books, also gives the child 4a's message. Showing that message from `empty`, with no status shown, is `UC-REC-kid-review`'s. It never returns `removedBookIds`. Which books still await a reaction is that use case's.
  - `listApprovedPicksForChild(childId, tx?)` (added for `UC-SHLF-kid-dashboard`, [`shlf.md`](shlf.md); built in `reactions.ts`, which owns the "already reacted" rule and the reactions collection (§8.2.4), over `listConfirmedBatchesForChild` in `batches.ts`): the books of batches a parent confirmed, newest batch first and in ranked order, once each, as `{ bookId, title, author }`. A batch counts as confirmed when it is stored `released` with `releasedAt` earlier than `handoffDeadline` (`confirmBatch` runs only before the deadline and stores `now()`; the timeout release stores the deadline itself), so no new field is needed. It leaves out books the child already reacted to (the rule of `getRecommendationListForChild`) and applies `remainingBooks`. Parent suggestions are not included (`OI-81`). A failed read throws.
  - `getInterestProfileForChild(childId, tx?)` in `interest-signals.ts` (added for `UC-SHLF-kid-dashboard`; beside `deriveInterestWeights`, the signal sums the quiz also uses, since `reading-profiles.ts` would make an import cycle): the child's current interests as `{ key, label, strength }`, one per catalog genre or subject key (developer decision 2026-12-01), strongest first, at most 6, using the on-demand rules in [`rec-field-values.md`](rec-field-values.md#rules-quiz-proposal-oi-2). `strength` is a relative weight that stays on the server; the dashboard draws it as a shape and sends the browser no number. Like the other child reads, it returns no stored list. A failed read throws.
- `src/server/recommendation/batch-state.ts` (pure, not `server-only`): `batchState(batch, now)` and the matching query filters for "pending" and "released", so the deadline rule is written once (§8.2.2). Unit-tested with a fixed clock (§8.2.10).
- `src/server/catalog/books.ts` (reused): gains `getBooksForReview(ids)`, the title, author and tags (genres, subjects, moods, length) of the active books among `ids`, one query. Draft and blocked books are absent. Given `{ age }` (the child-facing call only), the same query also requires the book's current `ageMin` and `ageMax` to contain that age, inclusive, the rule the quiz's `listRuleCandidates` applies; a book without a valid age band is absent. The parent's review read passes no age, so the parent still sees every remaining book.
- `src/server/accounts-family/book-reports.ts` (from [`par.md`](par.md), not built yet): `listExcludedBookIds(childId): Promise<string[]>` is read here, and the transaction handle `tx` is `Tx` from `src/server/lib/db.ts`. If this use case is built first, it builds `listExcludedBookIds` as `par.md` specifies (a read of `childBookExclusions` by `childId`), never a stub: no exclusion can exist before `reportBook` does, but a stub left in place would let a reported book reach the child (`KD-book-exclusion`). `reportBook` gains the one call to `removeFromPendingBatchInTx` inside its transaction, as `par.md` says. Whichever of this use case and `UC-PAR-report-book` is built second wires that call.
- Batch entry point for `UC-PAR-report-book`: `.../recommendations/[batchId]/[bookId]/report/page.tsx`, the path [`par.md`](par.md) left to this use case. It checks in the same order as `par.md`'s shelf entry point: `requireParent()` (no session: redirect to `/sign-in`; not a parent: `notFound()`), `getChildForFamily(familyId, childId)` (another family's or an unknown child: `404`), `isExcluded` (7c: "already reported", no form), `isInPendingBatch(childId, batchId, bookId)` (PRE-3: a book not in this pending batch, or a batch past `handoffDeadline`, is the `404`), then `getBooksForReview([bookId])` for the title. It renders `par.md`'s `ReportForm`, calls its `reportBook`, and links back to the batch page. Built with whichever of the two use cases is built second, since it needs both. _Built (2026-11-28): the reads are in `view.ts` beside the page, `batchReportPageView(childId, batchId, bookId)`, as the shelf entry point does; the form gets `entry="batch"`, so its wording names the batch and step 8 says the book was taken out of it._
- `src/server/lib/config.ts` (reused): gains `BATCH_REVIEW_WINDOW_HOURS`, an integer from 1 to 168, default 24, provisional (`OI-69`, [`rec-field-values.md`](rec-field-values.md)) (§8.2.6). It is the "downstream parent-review handoff duration" that the batch insert of `UC-REC-recommend-quiz-rules` adds to `createdAt` to store `handoffDeadline` (Rules quiz data). There is no other deadline and no second setting.
- Reused as they are: `requireParent`, `getChildForFamily`, `isConsentConfirmed`, `action-result.ts`, `clock.ts` (`now()`), `log.ts`, `db.ts`.

Added for `UC-REC-kid-review` (all new unless marked reused or contract):

- `src/app/(child)/child/page.tsx` (the child home from [`shlf.md`](shlf.md), not built yet): gains a large "My recommendations" link, as the quiz adds "Get recommendations".
- `src/app/(child)/child/recommendations/page.tsx`: steps 1–2. A server component, dynamic, no caching. `requireChild()` (`NOT_SIGNED_IN`: redirect to `/child/sign-in`; `NOT_A_CHILD`, a parent or admin session: `notFound()`), then `getRecommendationListForChild` with the `requireChild()` result. The child ID comes only from the session; no ID is in the URL. An empty list shows one message, "No new picks right now. You can ask again."; it is the same for every empty case, including a batch the parent emptied (`UC-REC-parent-review` 4a). The empty list's quiz entry follows the child home's gate: `StartRecommendationQuizButton`, shown only when `isRulesQuizAvailable()` is true, read by the page on the server and passed to the list. `error.tsx` beside it is the calm retry screen for a failed read (§8.2.1); no partial list is shown.
- `.../recommendations/recommendation-list.tsx` (client component): one card per book with title, author, and for a suggestion the note and "From your grown-up"; three large buttons, "Yes", "Maybe later", "Not for me". "Not for me" opens the five reasons and "Skip" on the same card, with a way back; nothing is sent until the child picks a reason or Skip (6, 6a). Every button is disabled while an action is pending. On `ok` the card leaves the list (step 7); when `shelf` is `alreadyOnShelf` the child sees "This book is already on your shelf" (4a). On `SAVE_FAILED` the card stays with a calm error (7a). On `OUTCOME_UNKNOWN`, and when the action's promise rejects (a network failure or a crash, after which the transaction may still have committed, so it is an unconfirmed outcome, not `SAVE_FAILED`), the client calls `router.refresh()` so `/child/recommendations` and `/child/shelf` are read again, and the refreshed list decides (7a). If the book is gone from it, it was answered: the card leaves with no error, as on the committed-retry path below. If it is still there, the card stays with a calm message that the answer may have been saved, to check the shelf or try again, the buttons are enabled again, and a retry works. On `BOOK_NOT_IN_LIST` the card leaves with no error and the page refreshes: the book is already answered, which is also what a retry after an unknown commit that did apply gets. No count, "left", progress bar or position is shown (this design's choice).
- `.../recommendations/actions.ts` and `schema.ts`: `reactToRecommendation({ bookId, reaction, declineReason? })`. Order (§8.2.3): `requireChild()`, the zod schema, then `recordReaction`. The schema: `bookId` a non-empty string of at most 100 characters (a malformed ID passes and is answered `BOOK_NOT_IN_LIST`, like an unknown one); `reaction` one of `yes`, `maybeLater`, `notForMe`; `declineReason` optional, one of the five keys, and allowed only with `notForMe` (§8.2.5, `BR-child-structured-responses`). Any other shape failure is `INVALID_INPUT`. On `ok`, `OUTCOME_UNKNOWN` and `BOOK_NOT_IN_LIST` it revalidates `/child/recommendations` and `/child/shelf`, since a first attempt whose outcome was unconfirmed may have created the shelf entry.
- `src/shared/recommendation/reactions.ts` (pure, not `server-only`, §8.2.4): the reaction keys and the decline-reason keys `notInterested`, `tooEasy`, `tooHard`, `notMyStyle`, `other`, with the child-facing labels from the glossary's Decline Reason, shared by the form and the schema.
- `src/server/recommendation/reactions.ts` (server-only; the only code that touches `recommendationReactions`):
  - `getRecommendationListForChild(childSession)`: takes the `requireChild()` result, never a bare ID. Reads `listSuggestionsForChild(childSession)` and `listReleasedBatchesForChild(childId)`, drops from each batch the books that have a reaction naming that batch in `batchIds`, drops a batch book that is also suggested, and joins the remaining batch books to `getBooksForShelf` for title and author (the suggestions already carry theirs). Suggestions are filtered by `listSuggestionsForChild` as [`par.md`](par.md) fixes it, excluded books and books no longer active (blocked or back to draft) left out, and get **no** age-band filter: the parent chose the book (`BR-parent-rec-not-forced`; developer decision 2026-11-25, questions test item 1). A book in more than one released batch appears once, at its newest batch's place. Each item is `{ bookId, title, author }`, plus `note` and `fromGrownUp: true` for a suggestion, and nothing else: no batch ID, source, date or status. Throws on any failed read.
  - `recordReaction(childSession, input)`: one `withTransaction`, in this order: (1) `lockChildForWrite(tx, childId)` (`CHILD_NOT_FOUND` when it matches nothing); (2) `getFamilyIdForChild(childId, tx)`, after (1) and on the same `tx`, so the family is read inside the transaction that holds the child lock; `null` stops with `CHILD_NOT_FOUND` and writes nothing, as a failed (1) does (§8.2.8); a new narrow read in Accounts & Family's `child-accounts.ts` that returns the child account's `familyId` as a string (`requireChild()` returns only `{ userId, childId, sessionId }`, [`shlf.md`](shlf.md), #134); the family never comes from the request; (3) `lockConsentForWrite(tx, familyId)` (`CONSENT_NOT_CONFIRMED`); (4) the book is active: the Catalog's same-book conditional write, `lockActiveBookForWrite(tx, bookId)` (`OI-58`, Key decisions); not active is `BOOK_NOT_IN_LIST`; (5) `isExcluded(childId, bookId, tx)` (excluded is `BOOK_NOT_IN_LIST`); (6) `removeSuggestionInTx(tx, childId, bookId)`, whose answer says whether a pending suggestion existed (step 7); as built, it is called only while `areParentSuggestionsEnabled()` is on, since with the release gate off the list shows no suggestion and `BOOK_NOT_IN_LIST` means "not in the child's list now" (developer decision 2026-11-27); (7) the released batches holding the book unreacted (`listReleasedBatchesForChild(childId, tx)` minus reactions naming each batch). If (6) found no suggestion and (7) no batch, `BOOK_NOT_IN_LIST` and the transaction aborts, which undoes nothing since (6) deleted nothing. Otherwise (8) for `yes` or `maybeLater`, `addShelfEntryInTx(tx, childId, bookId, "readingNow" | "maybeLater")`, and (9) insert the reaction with `batchIds` and `reactedAt` from `now()`. `BOOK_NOT_IN_LIST` is thrown as a sentinel inside the callback and mapped after it. Returns `ok` with `shelf`: `added`, `alreadyOnShelf` (4a) or `none` (a decline). Any other error is logged through `logUnexpectedError`, and its error ID is returned. If the error that leaves `withTransaction` carries MongoDB's `UnknownTransactionCommitResult` label, the commit may have applied, and the result is `OUTCOME_UNKNOWN` (7a, save not confirmed). Every other error means the transaction did not commit, and the result is `SAVE_FAILED` (7a); the transaction leaves nothing behind.
  - `listReactionsForSignals(childId, tx)`: the quiz's reaction reader (Rules quiz components): the latest reaction per book for the 20 most recent distinct books, as [`rec-field-values.md`](rec-field-values.md) fixes, on the quiz's transaction.
  - `deleteChildRecords(tx, childId)`: this file's part of the §8.2.8 deletion contract (`UC-PAR-delete-kid-account`, `UC-PAR-delete-child-data`, the inactivity purge). `/implement` lists it directly in `DELETE_CHILD_RECORDS` in `child-deletion.ts` (#125). #125's completeness test must seed a `recommendationReactions` document for the child.
  - `listReactionsForExport(familyId, childId, tx)`: the reactions part of the "Recommendations/reactions" row of `UC-PAR-review-child-data` ([`par.md`](par.md)): checks the child against the family, returns book ID, reaction, decline reason and `reactedAt`.
- `src/server/recommendation/batches.ts` (reused, `UC-REC-parent-review`): `listReleasedBatchesForChild(childId, tx?)`, as built by #137, the handle [`par.md`](par.md) asks for; with `tx` its read of the child's age runs in the same transaction, through `getChildAgeForRecommendation(childId, tx?)` in `child-identity.ts` (Child Identity Store), as built by #137. Nothing else changes.
- `src/server/shelf/shelf-entries.ts` (reused, one new write, owned by Shelf): `addShelfEntryInTx(tx, childId, bookId, category)`: one `updateOne` on `{ childId, bookId }` with `$setOnInsert` of the category and `movedAt: now()`, `upsert: true`, on the caller's transaction. `category` is a `ShelfCategory` from `SHELF_CATEGORIES` in `shelf-collections.ts`; the upsert fills every field that collection's validator requires (`_id`, `childId`, `bookId`, `category`, `movedAt`). Returns `added` when it inserted and `alreadyOnShelf` otherwise; it never moves an existing entry. No duplicate-key error can abort the caller's transaction.
- `src/server/accounts-family/suggestions.ts` (contract, [`par.md`](par.md)): `listSuggestionsForChild` and `removeSuggestionInTx`, used exactly as designed there.
- `src/server/accounts-family/book-reports.ts` (reused): `isExcluded(childId, bookId, tx)`, with the optional handle `par.md` adds.
- `src/server/accounts-family/child-accounts.ts` (one new read, owned by Accounts & Family): `getFamilyIdForChild(childId, tx): Promise<string | null>`, the child account's `familyId` on the caller's transaction, `null` for no account. Its only caller is `recordReaction`, after `lockChildForWrite`.
- Reused as they are: `requireChild()` ([`shlf.md`](shlf.md)), `lockChildForWrite`, `lockConsentForWrite`, `getBooksForShelf`, `withTransaction`, `action-result.ts`, `clock.ts`, `log.ts`, `ensureCollection`; `ensure-indexes.ts` gains the reactions setup.

## Sequence

### UC-REC-kid-onboarding: capture a child's reading interests and favorite books

```mermaid
sequenceDiagram
    actor P as Parent
    participant UI as reading-profile page
    participant S as searchFavoriteBooks
    participant ACT as saveReadingProfile
    participant IA as Identity & Access
    participant AF as Accounts & Family
    participant CAT as Catalog
    participant REC as Recommendation
    participant DB as Database
    P->>UI: Arrive from UC-PAR-create-kid-account step 9 (step 1)
    UI->>IA: requireParent()
    UI->>AF: getChildForFamily(familyId, childId) (PRE-2)
    UI->>REC: isOnboardingComplete(familyId, childId) (PRE-3)
    alt not in the family, or unknown
        UI-->>P: Not found
    else already complete (1a)
        UI-->>P: Error shown to the parent, no form
    end
    UI-->>P: Interest options, an empty search box, "No favorite books added" and the privacy notice block; no books (step 2)
    P->>UI: Select zero or more interests (step 3)
    loop each search (step 4)
        P->>UI: Type at least MIN_QUERY_LENGTH characters
        UI->>S: searchFavoriteBooks(childId, query)
        S->>IA: requireParent()
        S->>AF: getChildForFamily(familyId, childId) (PRE-2)
        S->>AF: isConsentConfirmed(familyId) (PRE-4)
        alt consent unconfirmed or revoked (PRE-4, 5b)
            S-->>UI: CONSENT_NOT_CONFIRMED; no exclusion or Catalog read
            UI-->>P: The consent sentence in place of the results; selections kept
        end
        S->>S: Validate with the zod schema (query trimmed, MIN_QUERY_LENGTH to 100)
        S->>REC: isOnboardingComplete(familyId, childId) (PRE-3)
        alt already complete (1a)
            S-->>UI: ONBOARDING_ALREADY_COMPLETE; no exclusion or Catalog read
            UI-->>P: The already-complete sentence in place of the results; selections kept
        end
        S->>AF: listExcludedBookIds(childId) (4a)
        S->>CAT: searchPickerBooks(query, excludedIds, SEARCH_RESULT_LIMIT) (4a)
        S-->>UI: At most 20 books
        P->>UI: Choose a result (step 4)
        UI-->>P: The shelf's pop-up (Popup, a modal dialog) with title, author and series
        alt Add to favorite books (step 4)
            UI-->>P: Book listed under the results; pop-up closes, focus back on the result
        else Close, Escape or a tap outside
            UI-->>P: Pop-up closes, nothing added, focus back on the result
        end
        P->>UI: Remove a favorite book with its X (step 4)
    end
    P->>UI: Save
    UI->>ACT: saveReadingProfile(childId, interests, bookIds)
    ACT->>IA: requireParent()
    ACT->>AF: getChildForFamily(familyId, childId) (PRE-2)
    ACT->>AF: isConsentConfirmed(familyId)
    ACT->>ACT: Validate with the zod schema (steps 3, 4)
    ACT->>REC: saveOnboardingProfile(session, childId, input) (step 5)
    REC->>AF: getChildForFamily(familyId, childId) (PRE-2)
    REC->>DB: withTransaction (§8.2.8)
    REC->>AF: (1) lockChildForWrite(tx, childId)
    alt the child is gone
        REC-->>ACT: CHILD_NOT_FOUND
    end
    REC->>AF: (2) lockConsentForWrite(tx, familyId) (PRE-4)
    alt consent revoked (5b)
        REC-->>ACT: CONSENT_NOT_CONFIRMED
    end
    REC->>DB: (3) Read the child's completed profile, if any (PRE-3)
    alt a profile is already complete (1a)
        REC-->>ACT: ONBOARDING_ALREADY_COMPLETE
    end
    REC->>CAT: (4) findActiveBookIds(bookIds, tx) (4a)
    REC->>AF: (5) listExcludedBookIds(childId, tx) (4a)
    alt a book is not an active catalog book, or is excluded for this child (4a)
        REC-->>ACT: INVALID_BOOK
    end
    REC->>DB: (6) Insert profile, complete, only if none is complete (step 5, PRE-3)
    alt write fails (5a)
        DB-->>REC: error
        REC-->>ACT: SAVE_FAILED
    else commit result unknown (5a)
        DB-->>REC: UnknownTransactionCommitResult
        REC-->>ACT: OUTCOME_UNKNOWN, error ID logged; may have been saved
    else already complete (1a)
        REC-->>ACT: ONBOARDING_ALREADY_COMPLETE
    end
    REC-->>ACT: ok
    ACT-->>UI: ok
    UI-->>P: Redirect to onboarding-complete (step 6, PAR step 10)
```

The family check runs first, so a child outside the family gets `CHILD_NOT_FOUND` whatever else is wrong with the request. The family check comes from §8.1. Consent is PRE-4 and completion is PRE-3 (1a); the search checks both before it reads the child's exclusions or the Catalog (review of #199), and the save keeps its own guards: its consent lock and its conditional insert.

### UC-REC-recommend-quiz-rules

```mermaid
sequenceDiagram
    actor Child
    participant UI as Child home and quiz
    participant REC as Recommendation
    participant Data as Owning components
    Child->>UI: Get recommendations (1)
    UI->>REC: Start quiz (1)
    REC->>Data: Check session and profile readiness (1)
    REC-->>UI: Open fixed quiz options (2)
    Child->>UI: Pick one answer per question (3)
    UI->>REC: Submit selections and request ID (3)
    REC->>Data: Check consent and read eligible books and child signals (4)
    REC->>REC: Step 5. Rank matches and select up to the OI-2 maximum
    REC->>REC: Commit one pending rules batch (6)
    REC-->>UI: Recommendations sent for parent review (6)
```


### UC-REC-parent-review: parent reviews a child's recommendation batch

```mermaid
sequenceDiagram
    actor P as Parent (Main or Sub)
    participant HOME as Parent home
    participant UI as Batch page
    participant ACT as Batch actions
    participant IA as Identity & Access
    participant AF as Accounts & Family
    participant REC as Recommendation
    participant CAT as Catalog
    participant DB as Database
    Note over DB: UC-REC-recommend-quiz-rules stored the batch as pending, with handoffDeadline
    P->>HOME: Open /parent
    HOME->>REC: listPendingBatchesForFamily(familyId)
    REC->>AF: listChildrenForFamily(familyId)
    REC->>DB: Batches of those children, pending and before handoffDeadline
    HOME-->>P: "Recommendations to review" with the child's nickname (step 1)
    P->>UI: Open the batch (step 2)
    UI->>IA: requireParent()
    UI->>REC: getBatchForReview(familyId, childId, batchId)
    REC->>AF: getChildForFamily (PRE-2)
    REC->>DB: The batch by _id and childId
    alt another family, unknown child or batch
        UI-->>P: 404
    else no longer pending (confirmed, or past handoffDeadline: 2a)
        UI-->>P: Already released, no controls
    end
    REC->>AF: listExcludedBookIds(childId)
    REC->>CAT: getBooksForReview(bookIds)
    UI-->>P: Each book with title and tags, and when the batch goes to the child (step 3)
    loop for each book the parent objects to, or none (step 4)
        P->>UI: Remove
        UI->>ACT: removeBookFromBatch(childId, batchId, bookId)
        ACT->>IA: requireParent()
        ACT->>REC: removeBookFromBatch(session, input)
        REC->>AF: getChildForFamily
        REC->>AF: tx: lockConsentForWrite(tx, familyId)
        REC->>DB: tx: if pending and before handoffDeadline: move the book to removedBookIds (step 4)
        alt consent lock matched nothing (4b)
            REC-->>ACT: CONSENT_NOT_CONFIRMED, nothing written
        else nothing matched
            REC-->>ACT: BATCH_ALREADY_RELEASED, BATCH_NOT_FOUND or BOOK_NOT_IN_BATCH
        end
        ACT-->>UI: ok, the book leaves the list
    end
    opt the parent reports a book instead (UC-PAR-report-book 7d)
        P->>UI: Report, then the report page
        Note over REC: reportBook calls removeFromPendingBatchInTx in its transaction
    end
    P->>UI: Confirm (step 5)
    UI->>ACT: confirmBatch(childId, batchId)
    ACT->>IA: requireParent()
    ACT->>REC: confirmBatch(session, input)
    REC->>AF: getChildForFamily
    REC->>AF: tx: lockConsentForWrite(tx, familyId)
    REC->>DB: tx: if pending and before handoffDeadline: status released, or empty if no book left, releasedAt now (steps 5, 6, 4a)
    alt consent lock matched nothing (5b)
        REC-->>ACT: CONSENT_NOT_CONFIRMED, nothing written
    else a check before the write fails (5a)
        REC-->>ACT: SAVE_FAILED, nothing written
    else the write fails (5a, review of #135)
        DB-->>REC: error
        REC->>DB: read the batch back, majority read concern
        REC-->>ACT: ok if this release is stored, BATCH_ALREADY_RELEASED if another is, else OUTCOME_UNKNOWN
    else already released, by the other parent or the deadline
        REC-->>ACT: BATCH_ALREADY_RELEASED
    end
    ACT-->>UI: ok
    UI-->>P: Released to the child (step 6)
    Note over REC,DB: UC-REC-kid-review reads listReleasedBatchesForChild: released, empty, or pending past handoffDeadline (step 6, 2a)
```

Every interaction names a use case step or a precondition. The family and consent checks implement no step; they come from §8.1 and `BR-kid-data-stored` and match the other REC and PAR actions. The deadline rule (2a) is a condition on every read and every write, so the child sees the batch at `handoffDeadline` whether or not anything runs then. Recording it in stored state has two callers and no user step, so it is drawn separately below.

```mermaid
sequenceDiagram
    participant Q as Quiz save (UC-REC-recommend-quiz-rules)
    participant CRON as Scheduled Cleanup (daily)
    participant REC as Recommendation
    participant AF as Accounts & Family
    participant DB as Database
    Note over DB: A pending batch's handoffDeadline has passed; reads already treat it as released (2a)
    alt the child asks again
        Q->>REC: releaseExpiredBatchInTx(tx, childId), in the save transaction
        REC->>DB: pending and handoffDeadline <= now: released or empty, releasedAt = handoffDeadline
        Q->>DB: Insert the new pending batch (the partial unique index is free)
    else nobody opens anything
        CRON->>REC: releaseExpiredBatches()
        REC->>AF: getFamilyIdForChild(childId) for each child with an expired pending batch
        loop each family, one transaction
            REC->>AF: tx: lockConsentForWrite(tx, familyId); no match: skip the family (UC-PAR-revoke-consent POST-3)
            REC->>DB: tx: releaseExpiredBatchInTx(tx, childId) for each of its children
        end
    end
```

### UC-REC-kid-review: child reacts to recommended books

```mermaid
sequenceDiagram
    actor C as Child
    participant UI as /child/recommendations
    participant ACT as reactToRecommendation
    participant IA as Identity & Access
    participant REC as Recommendation
    participant AF as Accounts & Family
    participant SH as Shelf
    participant CAT as Catalog
    participant DB as Database
    C->>UI: Open my recommendations (step 1)
    UI->>IA: requireChild()
    UI->>REC: getRecommendationListForChild(childSession)
    REC->>AF: listSuggestionsForChild(childSession)
    REC->>REC: listReleasedBatchesForChild(childId), minus books with a reaction naming that batch
    REC->>CAT: getBooksForShelf(batch bookIds), title and author
    REC-->>UI: One list; a suggested book appears once, as the suggestion
    UI-->>C: Each book with title and author; a suggestion with its note and label (step 2)
    C->>UI: Yes, Maybe later or Not for me (step 3)
    opt Not for me (step 6)
        UI-->>C: The five reasons and Skip
        C->>UI: A reason, or Skip (6a)
    end
    UI->>ACT: reactToRecommendation(bookId, reaction, declineReason?)
    ACT->>IA: requireChild()
    ACT->>ACT: Validate with the zod schema (steps 3, 6)
    ACT->>REC: recordReaction(childSession, input)
    REC->>DB: withTransaction
    REC->>AF: lockChildForWrite, getFamilyIdForChild, lockConsentForWrite (PRE-1)
    REC->>CAT: lockActiveBookForWrite: same-book conditional write while active (OI-58)
    REC->>AF: isExcluded(childId, bookId, tx)
    REC->>AF: removeSuggestionInTx(tx, childId, bookId) (step 7)
    REC->>REC: Released batches holding the book unreacted (PRE-2)
    alt in no batch and no suggestion
        REC-->>ACT: BOOK_NOT_IN_LIST, transaction aborted
    end
    opt Yes (step 4) or Maybe later (step 5)
        REC->>SH: addShelfEntryInTx(tx, childId, bookId, readingNow or maybeLater)
        SH-->>REC: added, or alreadyOnShelf (4a)
    end
    REC->>DB: Insert reaction with batchIds and reactedAt (steps 4–6, POST-1)
    alt the transaction did not commit (7a)
        DB-->>REC: error, transaction aborted
        REC-->>ACT: SAVE_FAILED, error ID logged
    else commit result unknown after the driver's retries (7a)
        DB-->>REC: error labelled UnknownTransactionCommitResult
        REC-->>ACT: OUTCOME_UNKNOWN, error ID logged; may have been saved
    end
    REC-->>ACT: ok, shelf added, alreadyOnShelf or none
    ACT-->>UI: ok
    UI-->>C: The book leaves the list (step 7); 4a: "already on your shelf"
    Note over C,UI: The child repeats or leaves (step 8); a book not reacted to stays (3a)
```

Every interaction names a use case step or a precondition. The locks, the consent check, the exclusion check and the `OI-58` write implement no step; they come from §8.1, §8.2.8, `BR-coppa-parental-consent` and `KD-book-exclusion`, and are the same set the quiz save, `reportBook` and `createSuggestion` use.

## API contract

| Endpoint or job | Caller (who may) | Request | Success | Errors, by extension |
|---|---|---|---|---|
| Page `/parent/children/[childId]/reading-profile` (UC-REC-kid-onboarding) | A signed-in parent, Main or Sub, of the child's family | Child ID in the path | The form, the interest options, the empty favorite-book search and list, the privacy notice block, and the child's nickname and avatar. No book list (#176) | A child outside the session's family, or unknown: not found, with no hint which. Already complete (1a): the page shows an error to the parent and no form; the child's own access is untouched. No session: redirect to sign-in |
| Server action `saveReadingProfile` (UC-REC-kid-onboarding) | Same; the family comes from the session | Child ID, interests (zero or more, from the fixed list), favorite book IDs (zero or more) | `ok`; the form then navigates to `/parent/children/[childId]/onboarding-complete` (step 6). The result carries no profile data | Not signed in or not a parent: `NOT_SIGNED_IN`, `NOT_A_PARENT`. Child not in the family or unknown, or a `childId` that is not a string of at most 100 characters: `CHILD_NOT_FOUND`. Consent unconfirmed or revoked (PRE-4, 5b): `CONSENT_NOT_CONFIRMED`, with "Your family's consent is not confirmed or has been withdrawn, so the reading profile was not saved." A malformed request (a field missing or of the wrong type): `INVALID_INPUT`. 3: `INVALID_INTEREST`. 4a: `INVALID_BOOK` (not in the catalog, draft, blocked, or excluded for this child), `TOO_MANY_BOOKS`. 1a: `ONBOARDING_ALREADY_COMPLETE`. 5a: `SAVE_FAILED` with an error ID, nothing saved; `OUTCOME_UNKNOWN` with an error ID when the commit's result is unknown, so the profile may have been saved. Selecting no interests or no books is not an error |
| Server action `searchFavoriteBooks` (UC-REC-kid-onboarding step 4, #176) | Same; the family comes from the session | Child ID, query | `{ books }`: at most 20 `{ id, title, author, seriesName? }`, active and not excluded for this child, sorted by title, then ID; `[]` when none match. Writes nothing | `NOT_SIGNED_IN`, `NOT_A_PARENT`. Another family's or an unknown child, or a `childId` that is not a string of at most 100 characters: `CHILD_NOT_FOUND`. PRE-4 (consent unconfirmed or revoked, 5b): `CONSENT_NOT_CONFIRMED`. Query empty after trimming, shorter than `MIN_QUERY_LENGTH`, over 100 characters or not a string: `INVALID_INPUT`. PRE-3 (1a, already complete): `ONBOARDING_ALREADY_COMPLETE`. Neither precondition error reads the child's exclusions or the Catalog; the form shows its sentence in place of the results and keeps every selection. Unexpected error: `SEARCH_FAILED` with an error ID |
| Page `/parent` (UC-REC-parent-review step 1; the existing parent home) | A signed-in Main or Sub Parent | None | The existing home, plus one line per pending batch of the family: the child's nickname, the number of books, when it goes to the child, and a link to the batch page. No line once a batch is confirmed or past `handoffDeadline` | As today: no session, redirect to `/sign-in`; a Main Parent still onboarding is sent on by the gate |
| Page `/parent/children/[childId]/recommendations/[batchId]` (UC-REC-parent-review steps 2–3) | A signed-in Main or Sub Parent of the child's family (`OI-25`) | Child and batch IDs in the path | A pending batch: each remaining book's title, author and tags, the source, when it goes to the child, and the Remove, Report and Confirm controls. A batch no longer pending: "Already released", its remaining books, no controls. Never the removed books | No session: redirect to `/sign-in`. Another family's child, an unknown or malformed child or batch ID, a batch of another child, a child or admin session: the same `404` |
| Server action `removeBookFromBatch` (UC-REC-parent-review step 4) | As above; the family comes from the session | `childId`, `batchId`, `bookId` | `ok` with no data; the book is in `removedBookIds` and no longer in the batch. Removing a book already removed is `ok` | `NOT_SIGNED_IN`, `NOT_A_PARENT`. `INVALID_INPUT` for a request of the wrong shape (a malformed ID is not one; it gets the not-found code). `CHILD_NOT_FOUND` for another family's or an unknown child. `CONSENT_NOT_CONFIRMED`. `BATCH_NOT_FOUND` for an unknown or malformed batch ID or a batch of another child. `BATCH_ALREADY_RELEASED` when confirmed or past `handoffDeadline` (2a). `BOOK_NOT_IN_BATCH`. `SAVE_FAILED` with an error ID when a check before the write failed, nothing changed. `OUTCOME_UNKNOWN` with an error ID when the write failed and its read-back failed or still shows the book in the batch: the removal may have been saved, or may still apply, so the page asks the parent to reload (review of #135) |
| Server action `confirmBatch` (UC-REC-parent-review steps 5–6, 4a) | As above | `childId`, `batchId` | `ok` with `state`, either `released` or `empty` (4a: every book was removed); the batch is released to the child by this write | As above for session, child, consent and batch. `BATCH_ALREADY_RELEASED` when the other parent confirmed first or `handoffDeadline` has passed. 5a: `SAVE_FAILED` with an error ID when a check before the write failed; the batch stays pending and nothing reaches the child. When the write itself failed, a release that applied with its response lost is `ok`, found by reading the batch back; `OUTCOME_UNKNOWN` with an error ID when that read-back fails or still shows the batch pending, and the page asks the parent to reload rather than say nothing was sent (review of #135). 6a cannot occur apart from 5a (see Key decisions) |
| Page `/parent/children/[childId]/recommendations/[batchId]/[bookId]/report` (UC-PAR-report-book from step 4) | As above | Child, batch and book IDs in the path | `par.md`'s report screen and action, returning to the batch page | As `par.md`'s shelf entry point, with `isInPendingBatch` as the PRE-3 check: a book not in this pending batch, or a batch past `handoffDeadline`, is the same `404` |
| Function `listReleasedBatchesForChild(childId, tx?)` (UC-REC-parent-review step 6, POST-2; for `UC-REC-kid-review`) | Recommendation only, called by the child's recommendation list once a child session has been checked | Child ID | Released batches newest first, each as `{ batchId, releasedAt, bookIds, empty }`: the remaining books (minus exclusions, blocked and draft books, and books whose current age band no longer contains the child's age), and `empty` when none remain, whatever the stored status. `releasedAt` is for ordering and is never shown to the child | None of its own; a failed read throws to the caller's error handling |
| Function `listApprovedPicksForChild(childId, tx?)` (for `UC-SHLF-kid-dashboard` step 4) | Recommendation only, called by the child dashboard once a child session has been checked | Child ID | The books of parent-confirmed batches, each `{ bookId, title, author }`, newest batch first, once each, minus books already reacted to, exclusions, blocked and draft books and books outside the child's age band | None of its own; a failed read throws to the caller's error handling |
| Function `getInterestProfileForChild(childId, tx?)` (for `UC-SHLF-kid-dashboard` step 5) | Recommendation only, called by the child dashboard once a child session has been checked | Child ID | At most 6 interests as `{ key, label, strength }`, strongest first; `strength` never reaches the browser | None of its own; a failed read throws to the caller's error handling |
| Job: Scheduled Cleanup route `/api/cron/cleanup` calls `releaseExpiredBatches()` (UC-REC-parent-review 2a, stored state) | Vercel cron only, `Authorization: Bearer <CRON_SECRET>` (§8.1), as the route already checks | None | The route's existing `ok` result, with the number of batches released among its counts; every pending batch past `handoffDeadline` is now `released` or `empty` | The route's existing `CLEANUP_FAILED` with an error ID; nothing is lost, since reads already treat the batches as released and the next run or quiz save records them |

Nothing in `UC-REC-kid-onboarding` is sent to a child's screen (`BR-parent-creates-kid-account`, §8.2.11).

Nothing in `UC-REC-parent-review` is sent to a child's screen. The removed books are never returned by any function a child session can reach (POST-2).

| Endpoint or job | Caller (who may) | Request | Success | Errors, by extension |
|---|---|---|---|---|
| Page `/child/recommendations` (UC-REC-kid-review steps 1–2, 3a) | A signed-in child; the child comes from the session | None | The recommendation list: each item's book ID, title and author, and for a suggestion its note and `fromGrownUp`; no count, date, batch ID, source or status. An empty list: "No new picks right now. You can ask again.", with `StartRecommendationQuizButton` only when `isRulesQuizAvailable()` is true, as on the child home | No session: redirect to `/child/sign-in`. A parent or admin session: `404`. A failed read: the `error.tsx` retry screen, no partial list |
| Server action `reactToRecommendation` (UC-REC-kid-review steps 3–7, 4a, 6a, 7a) | A signed-in child; the child comes from the session, never the request | `bookId`, `reaction` (`yes`, `maybeLater`, `notForMe`), `declineReason` (optional, one of five, only with `notForMe`) | `ok` with `shelf`: `added` (steps 4, 5), `alreadyOnShelf` (4a: no second entry, the reaction is recorded) or `none` (step 6; 6a with no reason) | `NOT_SIGNED_IN`, `NOT_A_CHILD`. `INVALID_INPUT` for a wrong shape, an unknown reaction or reason, or a reason with `yes` or `maybeLater`. `CHILD_NOT_FOUND` when the child was deleted while the write ran. `CONSENT_NOT_CONFIRMED`. `BOOK_NOT_IN_LIST` when the book is not in the child's list now: already reacted to, reported, blocked or back to draft, or unknown or malformed. 7a: `SAVE_FAILED` with an error ID; no reaction, no shelf entry, the suggestion kept. 7a: `OUTCOME_UNKNOWN` with an error ID when the commit's result is unknown: the reaction may have been saved, and the child is told calmly to check the shelf or try again; a retry after a commit that did apply gets `BOOK_NOT_IN_LIST`, which the page treats as already answered |
| Function `listReactionsForSignals(childId, tx)` (for `UC-REC-recommend-quiz-rules`) | Recommendation only, inside the quiz's save transaction | Child ID | The latest reaction per book for the 20 most recent distinct books | None of its own; a failed read throws, which the quiz treats as `LOAD_FAILED` |
| Functions `deleteChildRecords(tx, childId)` and `listReactionsForExport(familyId, childId, tx)` | The §8.2.8 deletion contract; `UC-PAR-review-child-data` | Child (and family) ID, the caller's transaction | Every reaction of the child deleted; or each reaction's book ID, reaction, decline reason and `reactedAt` | Throw to the caller |

Nothing in `UC-REC-kid-review` sends a pending batch, `removedBookIds`, `releasedAt`, a reaction or a decline reason to a child's screen.

### Rules quiz API contract

| Entry | Request | Success | Refusal or failure |
|---|---|---|---|
| `startRecommendationQuiz` (1, 1a) | Signed-in child. No child ID in the request. | Opens `/child/recommendations/quiz` when no pending batch before its `handoffDeadline` exists. If one exists, returns its acknowledgment without opening another quiz. | Signed out or wrong role, consent unavailable, `RULES_UNAVAILABLE` if `RECOMMENDER_MODE` is not `rules` or dependencies prevent the flow, or `PROFILE_INCOMPLETE` after recording the failed request. Show “Ask a parent to finish your profile.” |
| `/child/recommendations/quiz` (2, 2a) | Child session. No parameters. | Fixed options, the existing online-privacy-notice URL and a random submission ID for this form when no pending batch exists; otherwise the existing-batch acknowledgment with the notice link. Leaving discards the selections. | Same read guards and production notice failure behavior as onboarding. A direct visit or prefetch never writes a failed-request event. |
| `submitRecommendationQuiz` (3–6) | Child session, one approved option per question and the form's UUID. | `ok` with the acknowledgment “Your recommendations were sent for parent review.” The same UUID returns the acknowledgment for its existing batch. If another pending batch exists, return its acknowledgment without storing the new answers or creating a batch. | Start refusals, including configured mode, are checked again for a new submission. `INVALID_QUIZ` gets a field highlight (3a). `NO_MATCHES` offers restart (4a). `LOAD_FAILED` offers retry (4b). `SAVE_FAILED` offers a retry with the same UUID (6a). |

## Key decisions

**The reading profile lives in Recommendation, keyed by the child ID, not in the Child Identity Store.** Interests and favorite books are not identifying, and the architecture puts them under the opaque ID (§5.2). Rejected: the Child Identity Store, which would widen the one collection `KD-pii-segregation` keeps small. Also rejected: Accounts & Family, whose §5.2 row said it owned the "onboarding answers"; that wording contradicted Recommendation's row and is corrected here.

**The child sees no raw interests or favorites.** The use case's table and `BR-kid-data-stored` said "visible to parent and child"; both are edited in this pull request to "parent only; the child sees only the derived interest profile", which is the dashboard's radar chart with no numbers (`UC-SHLF-kid-dashboard`). `BR-kid-data-stored` lets the child see only the derived profile, and no child function returns the stored lists. Rejected: a child-callable read.

**Interests are stored as a plain list of fixed values with no strengths.** The Interest Profile's relative strengths are built by the recommender from later choices and ratings, which `UC-REC-recommend-quiz-rules` owns. Rejected: inventing a strength model here.

**A missing profile means onboarding is incomplete.** Nothing is written until step 5, and the use case has no skip extension. Rejected: an `incomplete` record, which is a status field no use case reads.

**"Already complete" (1a) is enforced by the write, not only by a read before it.** One conditional insert fails if a completed profile exists, so two simultaneous saves leave one and the second gets the error (§8.2.8). Rejected: read then write, which lets both through. The error concerns the parent's screen only; nothing here changes the child's login or access.

**An unknown commit result is `OUTCOME_UNKNOWN`, not `SAVE_FAILED`** (review of #199). This is the shared pattern of the `reportBook` key decision on errors ([`par.md`](par.md)), which `UC-REC-kid-review` and the shelf writes ([`shlf.md`](shlf.md)) follow: `withTransaction` retries a commit whose result is unknown until the driver's time limit, and an error that still carries `UnknownTransactionCommitResult` may have committed, so `SAVE_FAILED`'s "nothing was saved" could be false. No read-back is needed: saving again either saves the profile or meets the unique `childId` index and returns `ONBOARDING_ALREADY_COMPLETE`, for which the form says "This reading profile has already been saved." Rejected: `SAVE_FAILED` for it, which can say nothing was saved when it was.

**Step 6 always redirects to the completion page, with no return parameter.** The use case's "if started from" has one other entry, the re-fill after `UC-PAR-delete-child-data`, whose design may add its own landing. Rejected: a caller-supplied return URL, an open redirect.

**The picker is a server search that returns at most 20 books** (issue #176, 2026-12-03). It replaces "the picker loads every active book on the server": the page sends no books, and each search returns at most `SEARCH_RESULT_LIMIT` (20). Rejected: sending the catalog and filtering in the browser, which the issue forbids; a MongoDB text index, which matches whole words, so "har" would not find "Harry".

**The search applies no age-band filter** (review of #199). Use case step 4a reads: "The Parent tries to add a favorite book that is not in the seed catalog, or one the Parent has reported for this child (`BR-parent-report-book`). The system does not accept it; the search only offers active catalog books that are not reported for this child, so the recommender can use the entry." The search leaves out blocked and draft books (the Catalog's active-only read) and the child's Per-Child Exclusions, and nothing more. Favorite books are never shown to the child (`BR-kid-data-stored`; Key decisions, "The child sees no raw interests or favorites"), and every recommendation read checks the book's age band against the child's age (Key decisions, "Filter before ranking" and "Exclusions, blocks and age eligibility are applied when books are read"), so a favorite outside the child's band never reaches the child. A favorite is a book the child has already read, which may sit outside the band, and an age filter would need the child's age from the Child Identity Store on every keystroke (`KD-pii-segregation`). Rejected: filtering by age band, which hides real favorites and protects nothing.

**A search matches the escaped text anywhere in the title or the author, ignoring case.** Rejected: matching only the start of the title, which misses a word in the middle of a title and every author; passing the text to `$regex` unescaped, which lets input such as `.*` or `(` change the query or throw. No index: the seed catalog is 134 books (`AS-seed-catalog-size`). Results are sorted by title, then ID, with no ranking.

**A search is a server action, not a route handler.** §8.2.3 keeps `/api/` for Auth.js, the cron cleanup and the health check, and `reviewChildData` ([`par.md`](par.md)) is already a read through an action. It checks the session and the child's family (§8.1) before it validates the input, as every action does. Rejected: a `?q=` search parameter that re-renders the page, which can reset the form's selections.

**The search enforces PRE-4 and PRE-3 before it reads anything about the child** (review of #199, 2026-12-04; replaces "it checks neither consent nor 1a"). The child's exclusions are data about the child, and after a revocation the child's data is not used for any purpose (`UC-PAR-revoke-consent` POST-3), so consent is checked with the session and family, before validation, as the save does. Completion is checked after validation and before the reads, because once onboarding is complete this flow has ended (1a). Both are plain reads, not locks: a search writes nothing, so a revocation or a completion that lands during a search returns at most one page of book titles, and the save still refuses through its consent lock and its conditional insert. Rejected: no check in the search (the first version of this design), which used the child's exclusions after a revocation; taking `lockConsentForWrite` in the search, a write lock for a read.

**The search returns books already chosen, and the pop-up marks them.** The pop-up shows "Already in favorite books" and no add button for a chosen book. Rejected: sending the chosen IDs with each search to leave them out, which adds input no rule needs.

**Book details open in the shelf's pop-up, imported where it is** (review of #199, 2026-12-04; replaces the inline panel). #176 asks for a pop-up like the shelf's, and since #194 both shelf views open a book in `Popup` (`src/app/_shelf/popup.tsx`), a native modal `<dialog>` that returns focus to the book on close ([`shlf.md`](shlf.md)). The form uses that component and `BookDetails` unchanged. It does not have to move out of `_shelf`: the underscore only keeps the folder out of routing, and the parent's shelf already imports it from the `(parent)` route group through `@/app/_shelf/popup`, so the reading-profile page imports it the same way. Rejected: the inline `aside` panel of the first version, which the shelf no longer uses; moving `_shelf/popup.tsx` to a shared folder in this change, which edits every shelf import and is the shelf owners' refactor to propose if a third area needs it; a pop-up of the form's own, a second modal pattern. *Since #214 (issue #171):* the pop-up and its styles moved to `src/app/_components/`, so the form imports them from `@/app/_components/popup`; `BookDetails` stays in `_shelf`.

**The favorite books chosen so far are saved only at step 5.** The form holds each chosen book's ID, title and author, so the list needs no read and survives a failed save (5a). Rejected: saving each addition, which needs a draft profile, a status field no use case reads (a missing profile still means onboarding is incomplete).

**Blocked books are left out by the Catalog, and the child's Per-Child Exclusions by the search and the save** (developer, 2026-12-03; replaces "per-child report exclusions are not applied"). The old premise, that a child being onboarded has no reports, does not hold: nothing requires onboarding before the child takes the quiz, so a parent can report a book from a batch first, and `OI-39` leaves the way back to the form open. The search passes `listExcludedBookIds(childId)` to the Catalog as `excludeIds`, after the family check that function's callers must make ([`par.md`](par.md)). `saveOnboardingProfile` reads the same list inside its transaction, after its locks, and refuses any chosen excluded ID with `INVALID_BOOK` (4a, use cases v0.43). Rejected: filtering the search only, which a request made outside the form gets past. This refines `KD-book-exclusion` (Changes to the architecture-of-record).

**The admin sees one child's interests and favorite books only through the audited usage lookup.** `UC-ADM-view-usage-stats` lets the admin check which interests and favorite books are common overall, with small counts hidden, but its child lookup never returns one child's interests or favorites. The totals are built later in that use case as aggregate functions in Recommendation that return counts keyed by interest or book and never a child ID. Rejected: any per-child read of the profile for the admin (`BR-admin-limited-view`, `KD-pii-segregation`).

**The profile keeps a save time, so the admin can count onboardings in a period.** `UC-ADM-view-usage-stats` lists "Onboardings completed" as a total for the chosen date range, and a count over a period needs the time each onboarding finished. Account creation dates cannot serve, because a parent may leave a child's onboarding unsaved (`OI-39`), so sign-ups and completions differ. The admin sees a count only, never which child or when (`BR-admin-limited-view`). The count is built later with `UC-ADM-view-usage-stats` as aggregate functions in Recommendation that return numbers; they are not built here, and no admin-callable function returns a profile or its time. Rejected: no time field, which makes the figure impossible; a separate event log, a second collection for one number. No index on `savedAt` now, as the seed catalog and family numbers are small. The figure is a team proposal and still needs confirming (`UC-ADM-view-usage-stats` Open Issues).

### Rules quiz decisions

**Keep the quiz short.** Ask about mood and length. Each question has an explicit **Any** answer, so a blank answer remains distinguishable from no preference. Requests use exact approved catalog tags from [the field table](rec-field-values.md#rules-quiz-proposal-oi-2). The proposal leaves these choices, batch size and ranking under `OI-2`. Rejected: a longer interest questionnaire or free text, which repeats onboarding and weakens structured responses; and treating an unanswered question as **Any**, which hides 3a.

**Filter before ranking.** Catalog returns active, tagged books whose inclusive age band contains the child's recorded age. It excludes book IDs supplied by Accounts & Family and enforces the chosen mood and length. Catalog skips rows missing required tags or a valid age interval. When the query finishes with zero matches, show 4a. When a read fails, show 4b and keep the answers. Never broaden the query after seeing the results. Rejected: ranking before exclusion, which wastes reads and risks an excluded book entering the candidate set; and broadening after zero matches, which 4a forbids.

**Age and grade come first, without drowning out interests.** Put each eligible book in one of three age-fit groups: **2** when both the child's age and grade-reference age fall inside its age band; **1** when the child's age is inside and the grade-reference age is at most one year outside; **0** when the child's age is inside but the grade-reference age is farther away. The Catalog filter already guarantees that the child's age is inside. Rank a higher group first. Within a group, rank by interest score, then by distance from the child's age to the band midpoint, then by opaque book ID in ascending ordinal order. A comparable parent-entered level adds one interest point; an absent or incomparable level adds zero. The grade reference uses preschool = 4, kindergarten = 5, and grades 1–12 = grade + 5. This compares a grade to catalog age bands; it does not produce a reading level. A missing onboarding profile or absent history is neutral. Rejected: continuous midpoint distance before interests, which makes ratings, reactions, notes and shelf history almost tie-break-only; and treating a missing level as a poor score, which penalizes a child for not supplying optional data.

**Use each account's existing signals.** Calculate interest strengths on demand using the rules in [the field table](rec-field-values.md#rules-quiz-proposal-oi-2). The child sees no inputs, scores or note text. Accounts & Family supplies recognized preference keys from the latest retained `parentNotes` record with no `bookId`, by `savedAt`: the note from `UC-PAR-create-kid-account`. A finish note (`UC-SHLF-par-finish-book`) is a `parentNotes` record with a `bookId`, and it contributes zero until a typed read is designed (`OI-76`, `design/shlf.md`); the `bookId` is the type that read can use. Ratings, reactions and shelf history use bounded reads from their owners; a source that does not exist yet is neutral. All processing stays on the server. No note text or raw quiz answers are copied into a batch or logs. Rejected: inferring note types from free text, reading another component's collections directly, or generating interests at quiz time, which would require a backend the use case does not ask for.

**Fail closed on reads.** Consent, exclusion and candidate-catalog reads are mandatory. An absent onboarding profile contributes no onboarding/favorite signals; only absent age or grade follows 1a. A read error after the guard produces `LOAD_FAILED`, not a neutral profile. An error from any already-available notes, reactions, shelf-history, ratings or history-feature read also produces `LOAD_FAILED` with no batch. Neutral means that the owner has no matching records or that its source/API is explicitly not yet designed, never that a read failed. Rejected: treating exclusions or failed existing signals as empty, which could return a reported book or silently discard required inputs.

**Save once and hand off by state.** Use one transaction for the final consent guard, exclusion read, catalog reads and batch write. Take `lockChildForWrite(tx, childId)` from #119 ahead of the consent lock, then use `lockConsentForWrite` before reading exclusions, as in the report design. Report and quiz writes then serialize on the Consent Record. The quiz only saves `pending`. The parent-review flow owns notification, release and the final age/status/exclusion checks. Its handoff contract supplies the configured duration (`BATCH_REVIEW_WINDOW_HOURS`) used to store `handoffDeadline` at creation, and releases every pending batch at that deadline (`UC-REC-parent-review` 2a, below): every read treats it as released from that instant, and its stored status leaves `pending` at the child's next quiz save or the next daily cleanup run, whichever comes first, within the bounded timeframe stated in the published privacy notice. REC starts no second retry queue or timer. For a global block racing a list write, use the Catalog write contract once it is agreed in #109 (`OI-58` on that branch). Keep the quiz entry unavailable for real use until that bounded parent handoff is built (`UC-REC-parent-review`, designed below) and the child-deletion guard and concurrent block contract are available. Fixture data can exercise the flow before those dependencies land. Rejected: a read-only child check, whose snapshot would not conflict with deletion; and enabling the entry before the parent handoff, which would strand pending batches. _As built (2026-11-26, after the team's `OI-58` decision of the same day): `getQuizCatalogGuard()` in [`rule-candidates.ts`](../src/server/catalog/rule-candidates.ts) returns `lockActiveBooksForQuiz`, which calls the Catalog's `lockActiveBookForWrite` for each ranked book inside the save transaction, after the ranking and before the batch insert. A block or a return to draft that commits after the ranking's snapshot makes that write conflict, so the driver reruns the transaction and the rerun's ranking leaves the book out (`NO_MATCHES` when it was the only one). With the parent handoff (#135, #137), the child-deletion guard (#125) and this guard on `main`, the entry opens wherever `RECOMMENDER_MODE` is `rules` (developer decision, 2026-11-26). The inactivity purge that deletes a pending batch with the child's other data is not built yet (`BR-coppa-retention`, `OI-22`), as for every other child record._

**Retry the same request, with one pending batch per child.** Authentication and consent checks precede every acknowledgment. An existing same-request UUID is acknowledged before new-request mode/profile gates; a genuinely new request passes every gate. Uniqueness on child ID and request UUID handles double-clicks, connection loss and concurrent retries. On insert collision, abort the failed transaction and classify the index by its key pattern: `{ childId, requestId }` means read and acknowledge that request's batch for the session's child; the partial pending index means read and acknowledge the child's current pending batch. Keep the answers and UUID together on retry. If the child edits an answer, issue a fresh UUID for the changed request. Restart creates a new UUID and resets the quiz. On an uncertain write result, the retry uses the same UUID. A partial unique index on `childId` for `status: pending` permits only one open batch, even across different request IDs. Start and Submit return an existing unexpired pending batch's acknowledgment without storing another set of answers; after parent review resolves it, a new request may create one. A batch is live only before its stored `handoffDeadline`. At or after that instant it is released to the child (`UC-REC-parent-review` 2a), so Start and the quiz page treat the child as having no pending batch, and Submit's transaction calls `releaseExpiredBatchInTx(tx, childId)` before its insert. That records the release and frees the partial unique index in the same transaction, so the new batch is saved; if the insert then fails, the release rolls back with it and is recorded later by the same call or by the daily cleanup. At review time `removeFromPendingBatchInTx` removes a reported book from every matching pending batch for that child. Rejected: unlimited pending batches, which grows an unreviewed parent queue without bound; and an IP/time rate limit, which neither bounds stored batches nor fits shared households.

### UC-REC-parent-review

_**Changed at /implement (2026-11-25, developer decision): build order.** `UC-REC-parent-review` is built before `UC-REC-recommend-quiz-rules`, reversing this document's assumption that #115's batch code exists first. This build therefore creates `recommendationBatches` exactly as "Rules quiz data" specifies (the fields, the validator with `handoffDeadline` required, the partial unique index on `childId` for `status: pending`, the unique `{ childId, requestId }` index and the `{ childId, status, createdAt }` lookup index) plus this use case's fields and statuses, in `src/server/recommendation/batch-schema.ts`, apart from `batches.ts` so the index setup script loads no session code. It builds none of the quiz's insert, ranking or pages; tests use fixture batches (`tests/fixtures/batches.ts`), and the two 2a rows that go through the quiz's save use a test transaction in its place until the quiz exists. As built: the child-facing age read is `getChildAgeForRecommendation(childId)` in `child-identity.ts` (age only); the cleanup route returns `{ purged, released }`; `deleteChildRecords(tx, childId)` in `batches.ts` deletes the child's batches and joins `DELETE_CHILD_RECORDS` once #125 merges. Delivered in two pull requests: the server side (#135), then `listReleasedBatchesForChild`, the actions and the pages. As built in the second: the review page passes `handoffDeadline` to its client component as an ISO string, shown in the parent's time zone by `local-time.tsx`; the `/parent` section is `pending-batches.tsx`; the Report control is left out until the batch report page exists, as Components says; `releasedFilter` returns a mutable `$or`, which the driver's filter type needs._

_**Changed in review of #135 (2026-11-26): a lost write response is read back, not reported as nothing changed.** MongoDB can apply `confirmBatch`'s `findOneAndUpdate` or `removeBookFromBatch`'s `updateOne` and then lose the response, so "Nothing changed, and nothing was sent to your child" could be false, and a retry would then contradict it with `BATCH_ALREADY_RELEASED`. When the write itself throws, each action reads the batch back at majority read concern and answers from what is stored. Confirm: a release whose `releasedAt` is this attempt's `now()` is this confirmation, `ok` with its state; any other release (the other parent, or the deadline, whose `releasedAt` is `handoffDeadline`) is `BATCH_ALREADY_RELEASED`; a batch still pending is `OUTCOME_UNKNOWN`. Remove: the book in `removedBookIds` and not in `bookIds` is `ok`, as for a double tap; a batch no longer pending is `BATCH_ALREADY_RELEASED`; the book still in the batch is `OUTCOME_UNKNOWN`. The old state is not proof that nothing changed: the read-back can run before a write still in flight applies (Pradeep's second review). Known limit: the other parent's confirmation in the same millisecond carries the same `releasedAt` and is taken for this one; the `ok` is still true for this parent, since the batch is released as they asked (Abdifatah's review). If the read-back fails too, the result is `OUTCOME_UNKNOWN` with an error ID, the name `design/shlf.md` (#121) and `UC-PAR-report-book` give the same case (review of #135), which says the outcome could not be confirmed and asks the parent to reload before trying again. An error before the write (the child, consent or ID checks) is still `SAVE_FAILED`, since nothing was written. Rejected: leaving every driver error as `SAVE_FAILED` (Pradeep's review), and a transaction around the single-document write, which would add nothing: a commit can lose its response the same way._

_**Changed in review of #137 (2026-11-26): the released read takes the caller's transaction.** `listReleasedBatchesForChild(childId, tx?)` is the signature `design/par.md` already relies on for `UC-PAR-suggest-book` 4a (`getSuggestionConflict(..., tx)`). With `tx`, the child's age, the batches, the exclusions and the Catalog read all run in it, one after another, since a transaction's session takes one operation at a time. Without `tx` it reads as before._

**Release is the confirmation's write, not a step after it.** `confirmBatch` sets the batch `released` (or `empty`) in one conditional update, and `UC-REC-kid-review` reads released batches. A batch is one document, so the child sees all of its remaining books or none, and there is no hand-off that can fail on its own; 6a is folded into 5a in the use case (developer decision 2026-11-23). Rejected: copying the books into a separate child-facing list on release, which is a second write that can fail between the two and would need the retry 6a described, a retry queue no other requirement asks for.

**Each removal is saved when the parent taps Remove.** A parent who removes books and then leaves without confirming keeps those removals, and the batch is released at the deadline without them (2a), which is what `BR-parent-ultimate-say` needs. It is also how `UC-PAR-report-book` 7d reads: the book leaves the batch "as if the Parent had removed it" and the batch stays in review. Rejected: holding removals in the page until Confirm (developer decision 2026-11-23), where a parent who runs out the window or closes the tab loses them and the child sees the books.

**An unconfirmed batch is released by a stored deadline checked on read (2a).** The batch stores `handoffDeadline` when it is created (creation time plus `BATCH_REVIEW_WINDOW_HOURS`, 24 hours provisional, `OI-69`), and every read and write compares it with `now()` (`KD-time-rules-on-read`, §8.2.2). The deadline is the quiz's `handoffDeadline`, one stored value; this use case adds no second deadline field (changed in review of #118, 2026-11-24). `batchState` is the one place that turns "pending and past `handoffDeadline`" into released, so the child sees the batch at the deadline whether or not anything has run.

**The timeout release is then recorded in stored state, by the next quiz save or the daily cleanup.** A batch left `pending` past its deadline would hold #115's one-pending-batch index, so the child could not ask again, and a stored `pending` would outlive the review window that the privacy notice states. `releaseExpiredBatchInTx` runs inside the quiz's save transaction, so a child who asks again never waits for the cron; `releaseExpiredBatches` runs in the daily Scheduled Cleanup, so a batch nobody touches leaves `pending` within a day of its deadline. Each sets `released` or `empty` exactly as a confirmation would, with `releasedAt` equal to `handoffDeadline`, so what every read returns is the same before and after; correctness never depends on either running, which is what `KD-time-rules-on-read` asks of a scheduled job. This refines architecture §5.2's Scheduled Cleanup row, which listed only deletions (see "Changes to the architecture-of-record"). Rejected: leaving the status `pending` for ever, which blocks the next quiz (review of #118); deleting the batch at the deadline, which would take the released books away from the child; writing the status from the child's or parent's reads, which would make a GET change data (§8.2.3) and still leave untouched batches `pending`; and computing the deadline from `createdAt` and the current setting, which would move every waiting batch's deadline when the setting changes (§8.2.2 says each time-limited state stores its own deadline).

**The deadline applies whether or not the parent opened the batch.** The use case's 2a says "does not open"; a parent who opens the batch and stops before confirming is not covered. This design releases at the deadline in both cases, with the removals already made. Rejected: stopping the clock once the parent opens the batch, which could hold the child's books for ever with no rule to release them.

**Two parents, or a parent and the deadline, are settled by conditional updates.** Every removal and the confirmation match only a batch that is `pending` with `handoffDeadline` still ahead, and the timeout release matches only one whose `handoffDeadline` has passed (§8.2.8: a release is a single-actor state change). The first change wins; the other gets `BATCH_ALREADY_RELEASED` and the page shows the released batch. `confirmBatch` decides `released` or `empty` inside the same update with a pipeline, so a removal by the other parent cannot slip between reading the books and writing the status. Rejected: a transaction around a read and a write, which adds nothing a single-document update does not already give. The transaction the consent lock now adds (next decision) wraps this conditional update and does not replace it: the update still decides which change wins.

**The batch writes take the consent lock and skip the child lock, on purpose.** `removeBookFromBatch` and `confirmBatch` take `lockConsentForWrite(tx, familyId)` in one transaction with their conditional batch update and refuse with `CONSENT_NOT_CONFIRMED` when it matches nothing (`UC-REC-parent-review` 4b and 5b). `releaseExpiredBatches` takes the same lock per family and skips a family whose lock matches nothing (2a). This is the contract [`par.md`](par.md) fixes for `UC-PAR-revoke-consent` (key decisions "What the revocation writes" and "A revoked family's pending batches are not changed", 2026-12-01): the revocation writes the same Consent Record, so a batch write racing it either commits first or refuses, and nothing about a revoked family's child is changed or released afterwards (`UC-PAR-revoke-consent` POST-3). The lock changes neither release timestamp: `confirmBatch` stores `now()` and the timeout release stores `handoffDeadline`. The batch writes do not call `lockChildForWrite`, unlike the quiz save and `reportBook`, because that lock exists for writes that insert a record for a child (§8.2.8), and these only shrink or release a batch that already exists: if the child's deletion wins a race, the update matches no batch and nothing is left behind. Rejected: reading consent with `isConsentConfirmed` outside the update, which these writes did until the revoke-consent design, because a confirmation racing a revocation could then release a batch after consent was withdrawn (reviews of #118, 2026-11-24 and 2026-11-25, accepted that race before revocation kept the child's data); and taking the child lock as well, which adds a write to the child's document on every tap of Remove for no requirement it protects.

**The "batch ready" notice is the pending batch itself (step 1).** The parent home lists the family's pending batches, read from Recommendation. The notice persists until the batch is confirmed or its deadline passes, which is exactly as long as it is true, and it is in-app as `CI-in-app-alerts` asks (developer decision 2026-11-23). Rejected: a stored parent notice in Notification, which every confirmation, report and deadline would have to clear, a second record of the batch's state. This is a refinement of architecture §5.2's Notification row; see "Changes to the architecture-of-record".

**Exclusions, blocks and age eligibility are applied when books are read, not only when the batch was made.** A book reported for the child while the batch is pending leaves the batch through `removeFromPendingBatchInTx`; a book reported or blocked after release is filtered by `listReleasedBatchesForChild` (exclusions) and by the Catalog's active-only reads (blocks), as `KD-book-exclusion` and `par.md`'s risk on build order ask. The quiz design leaves the final age, status and exclusion checks to this hand-off, and a book can stay active while an admin changes its suggested age range (`UC-ADM-edit-content` POST-2), so the child-facing read also checks the book's current age band against the child's current age (changed in review of #118, 2026-11-24). Rejected: re-checking only at confirm, which a 2a release never passes through.

**The batch entry point for reports is a page under the batch.** `par.md` left its path to this use case. Rejected: reporting inline on the batch page, which would duplicate `par.md`'s form and its warning step.

**Removed books are kept on the batch for the parent only.** `removedBookIds` is the use case's "Removed books" (Associated Information), and POST-1 needs every book to be either removed or released. No child-callable function returns it. Whether the recommender learns from a parent's removal is `OI-2`'s; nothing here reads it for that.

### UC-REC-kid-review

**A batch book leaves the list because a reaction names its batch; the batch is never written.** Each reaction stores `batchIds`, the released batches the book was waiting in, and the list drops a batch's book once a reaction names that batch. Rejected: pulling the book from the batch's `bookIds`, which would make `bookIds` mean both "the parent kept it" and "the child has not answered", and would add a writer that races the block's `removeFromCurrentLists` ([`adm.md`](adm.md)).

**The server works out where the book is; the client sends only the book ID.** Rejected: a batch or suggestion ID in the request, which a child could change to answer an entry that is not in their list, and which the server would have to check anyway.

**One reaction answers every place the book is in the list.** It deletes the suggestion and names every released batch holding the book, which completes [`par.md`](par.md)'s rule that a book both suggested and released appears once, as the suggestion. Rejected: one reaction per source, which would show the child the book again right after they answered it.

**Each reaction is one transaction that starts with the child lock and the consent lock** (§8.2.8: it inserts a reaction and may insert a shelf entry for a child; `BR-coppa-parental-consent`: nothing is collected without confirmed consent). The child lock also serializes a double tap and a report of the same book: the second reaction finds the book gone from the list and gets `BOOK_NOT_IN_LIST`, and a report that commits first makes `isExcluded` true. So reactions need no unique index. Rejected: a read-only consent check, whose snapshot would not conflict with a revocation (the same reason the quiz save and `reportBook` take the lock).

**An unknown commit result is `OUTCOME_UNKNOWN`, not `SAVE_FAILED`** (review of #138). `withTransaction` retries a commit whose result is unknown until the driver's time limit ([`par.md`](par.md), the `reportBook` key decision on errors). If the error that finally leaves it carries the `UnknownTransactionCommitResult` label, the reaction may have committed. That error is `OUTCOME_UNKNOWN`, the code `UC-SHLF-parent-remove-book` ([`shlf.md`](shlf.md)) and `UC-PAR-report-book` (#136) use, logged with an error ID, and the child sees a calm message to check the shelf or try again (7a). Every other error means the transaction did not commit and stays `SAVE_FAILED`. A retry after a commit that did apply finds the book gone from the list and gets `BOOK_NOT_IN_LIST`, writing nothing; the page treats that as already answered, so the card leaves with no error. Rejected: `SAVE_FAILED` for it, which can say nothing was recorded when it was.

**The shelf add is an upsert that only inserts**, so 4a is found without a duplicate-key error, which would abort the whole transaction. An existing entry keeps its category, including "Want to Read" and "Finished": the reaction does not move a book the child already shelved, which is `UC-SHLF-kid-move-book`'s job. Rejected: reading `isOnShelf` then inserting, which is correct under the child lock but is two round trips for the same answer.

**4a still records the reaction and removes the book from the list, for "Yes" and "Maybe later" alike.** The child answered, and the answer is a signal for the recommender (`rec-field-values.md`). The use case's 4a is edited in this pull request to say so and to cover "Maybe later". Rejected: leaving the book in the list, which would ask the child again about a book already on their shelf.

**Reactions are kept as a dated history, one document per reaction.** The quiz reads the latest reaction per book (`rec-field-values.md`), and the admin's lookup lists recommendation responses with their dates (`FR-ADM-child-lookup`); a declined book can come back in a later batch (`OI-2`'s proposal gives it −2, it does not exclude it), so one book can have several reactions over time. Rejected: one document per child and book, overwritten, which loses the dates the lookup shows.

**"Not for me" is saved when the child picks a reason or taps Skip, in one write.** Rejected: saving the decline on the first tap and adding the reason in a second write, which edits a recorded response and leaves a decline with no reason when the child picks one and the second write fails. Leaving at the reason step saves nothing (3a).

**Suggestions come first, then released batches, newest first.** The parent's pick carries a note for the child and is the smaller list. Rejected: ordering by time across both, which needs dates the child never sees (§8.2.11) and would bury a suggestion under a fresh batch.

**One message for every empty list.** "No new picks right now. You can ask again." covers a batch the parent emptied (`UC-REC-parent-review` 4a), a list the child has finished, and no requests yet. Rejected: a separate message for a parent-emptied batch, which would tell the child that a parent removed books.

**A block racing a reaction is settled by the Catalog's same-book conditional write (`OI-58`).** A snapshot read of the book's status cannot see a block that commits while the reaction is open, so the block's `removeShelfEntriesForBookInTx` could miss the new shelf entry. The reaction joins the callers of `OI-58`'s write, as `createSuggestion` and the quiz save do. As built, `recordReaction` calls `lockActiveBookForWrite` (the guard the team agreed on 2026-11-26, now on `main`), so it has no fixture-only path and real shelf writes need no separate gate. The race test covers a block that commits first and a reaction that meets an uncommitted block; the ordering where the reaction commits first and the block's `removeShelfEntriesForBookInTx` then removes its entry is `it.todo` until `UC-ADM-block-content` builds that function. (Review of #138 had kept real shelf writes back until the guard existed.) Rejected: an active-status read on the transaction until `OI-58` is agreed. It reads a snapshot, so it can create a shelf entry during a block, and filtering reads only hides that entry: the entry would come back if the book is unblocked and published again.

## Data model

New collection `readingProfiles` (Recommendation), one document per child with a completed onboarding:

```mermaid
erDiagram
    CHILD ||--o| READING_PROFILE : "starting profile"
    READING_PROFILE {
        string childId "unique, the internal child ID"
        list interests "values from the fixed list"
        list favoriteBookIds "catalog book IDs"
        boolean onboardingComplete "true"
        date savedAt "UTC, from the clock module; when onboarding was completed"
    }
```

- Unique index on `childId`, created by `ensure-indexes.ts`; schema validation as backstop (§8.2.5).
- No name, age, grade or reading level (`KD-pii-segregation`). The purpose of each field is already in `BR-kid-data-stored` ("reading interests, favorite books already read").
- Favorite book IDs reference the Catalog by its internal book ID; the profile copies no book data.
- `savedAt` is set once, at the insert, from `now()`, and never changed. Its only reader is the "onboardings completed" figure of `UC-ADM-view-usage-stats` (see Key decisions). The profile never returns it to a page or a child.
- Deleting a child's data or account removes this document (`UC-PAR-delete-child-data`, `UC-PAR-delete-kid-account`). After a data deletion and a new fill-in, `savedAt` is the later save.

### Rules quiz data

Recommendation adds `recommendationBatches` with the fields below. It uses a unique index on `{ childId, requestId }`, a partial unique index on `{ childId }` where `status` is `pending`, and a lookup index on `{ childId, status, createdAt }`.

| Field | Generation contract |
|---|---|
| `_id`, `requestId`, `childId` | Batch ID, form submission UUID, and opaque child ID from the session. |
| `source`, `status`, `createdAt`, `handoffDeadline` | `rules`, `pending`, and UTC times from the shared clock. Compute `handoffDeadline` once at creation as `createdAt` plus `BATCH_REVIEW_WINDOW_HOURS` (the parent-review handoff duration), and store it on the batch; do not recompute it after configuration changes. It is the batch's only deadline. Parent review owns the duration and every later status change, including the timeout release (`UC-REC-parent-review` data, below). |
| `bookIds` | Ordered IDs of unique candidates. At generation the list is nonempty and contains at most six books under the `OI-2` proposal. Parent decisions or a block may later remove entries. |

A batch is included in the existing review, export and deletion inventory. It contains no age, grade, reading level, raw answers, note, history, or rank scores. The derived interest strengths are recomputed from retained source records. A batch stays pending until a parent confirms it or its stored `handoffDeadline` (whose bounded duration is documented in the privacy notice) is reached, whichever comes first. At the deadline the child can already read it (`batchState`); its stored status changes to `released` or `empty` on the child's next quiz save or the next cleanup run, whichever comes first, and from then on it is the child's released recommendations. Either way it is removed by child data/account deletion or the existing inactivity purge. Parent review owns that deadline and its release behavior (`UC-REC-parent-review` 2a); V1 adds no separate REC timer and never silently expires a parent's queue on its own. Rejected: indefinite retention for an active account, and an independent fixed REC expiry that would conflict with the parent-review contract.

The only new logging case is a fixed `recommendation-request-failed` event with `PROFILE_INCOMPLETE` and an event ID for 1a. It records the occurrence of the refusal, not a per-child history: it contains no child ID or inputs, no later step reads such a history, and the server does not retry that refusal. Rejected: a child-linked audit record, which adds retained correlation without a reader.

`UC-REC-parent-review` adds two fields and two status values to `recommendationBatches`, the collection `UC-REC-recommend-quiz-rules` creates (Rules quiz data, above), and no collection. It uses the quiz's `handoffDeadline` as its only deadline:

```mermaid
erDiagram
    CHILD ||--o{ RECOMMENDATION_BATCH : "recommended to"
    RECOMMENDATION_BATCH {
        id _id
        string requestId "from UC-REC-recommend-quiz-rules"
        string childId
        string source "rules"
        string status "pending; new: released or empty"
        list bookIds "remaining books; removals take books out"
        date createdAt "UTC"
        date handoffDeadline "from the quiz: createdAt plus BATCH_REVIEW_WINDOW_HOURS, set once at insert"
        list removedBookIds "new: books the parent removed, parent only"
        date releasedAt "new: UTC, now() at confirmBatch, or handoffDeadline when the timeout release is recorded"
    }
```

- `handoffDeadline` is written by the batch insert of `UC-REC-recommend-quiz-rules` and never changed. The validator requires it, so no batch can exist without a deadline.
- The other fields are the quiz's (Rules quiz data): `requestId` the form's UUID, `childId` the opaque string child ID, `bookIds` ordered string book IDs (one to six at insert), `createdAt` from `now()`. This design fixes `_id` as an `ObjectId` set by the insert, which the batch ID check above relies on. The insert sets `handoffDeadline` from the same `now()` value as `createdAt`, plus `BATCH_REVIEW_WINDOW_HOURS`.
- `status` leaves `pending` when `confirmBatch` sets `released` or `empty`, or, for a batch nobody confirmed, when the timeout release is recorded (by the child's next quiz save, or at the latest the first daily cleanup run after `handoffDeadline`). Between the deadline and that record, `batchState` already treats the batch as released, so the readers go by the filters in `batch-state.ts`, never by the stored value alone. Leaving `pending` frees the quiz's partial unique index on `{ childId }` for `status: pending`, so the child keeps at most one pending batch and can always ask again once it is released.
- `removedBookIds` holds book IDs only, each one that was in `bookIds`. It is the parent's; no child-callable function returns it (POST-2).
- #115's index `{ childId, status, createdAt }` serves the family list, the review read and the released read; no new index.
- The validator (`ensureCollection`, §8.2.5) gains `removedBookIds` and `releasedAt`; `status` is the enum above, and `handoffDeadline` stays required.
- Deleting a child's data or account removes the child's batches with the rest (`UC-PAR-delete-child-data`, `UC-PAR-delete-kid-account`), as #115 already lists them. The batch holds no new kind of child data: it is the recommendations `BR-kid-data-stored` already names.

`UC-REC-kid-review` adds one collection, `recommendationReactions` (Recommendation), and changes no other collection's shape (`recommendationBatches`, `shelfEntries` and `parentSuggestions` are untouched):

```mermaid
erDiagram
    CHILD ||--o{ RECOMMENDATION_REACTION : "responds"
    RECOMMENDATION_BATCH ||--o{ RECOMMENDATION_REACTION : "named in batchIds"
    RECOMMENDATION_REACTION {
        id _id
        string childId "the internal child ID"
        string bookId "catalog book ID"
        string reaction "yes, maybeLater or notForMe"
        string declineReason "optional, only with notForMe: notInterested, tooEasy, tooHard, notMyStyle or other"
        list batchIds "ObjectId, as batch _id: released batches the book was waiting in; empty for a suggestion alone"
        date reactedAt "UTC, now()"
    }
```

- Indexes: `{ childId, reactedAt }` for the quiz's reader and the export, and `{ childId, batchIds }` for the list. No unique index: the child lock serializes reactions (Key decisions).
- The validator (`ensureCollection`, §8.2.5) requires every field but `declineReason`, holds `reaction` and `declineReason` to their enums, holds `batchIds` to an array of `objectId`, and allows no other field. That `declineReason` appears only with `notForMe` is the zod schema's check, the one that counts.
- No name, age, grade or reading level (`KD-pii-segregation`); no copied book data. Reactions and decline reasons are already in `BR-kid-data-stored`'s inventory and `DI-child-stored`, so the consent notice gains no item.
- Retention: kept while the child's account is active, as the recommender's input; deleted with the child's data or account and by the inactivity purge (`BR-coppa-retention`, `OI-22`), through `deleteChildRecords`.

## Reuse & cross-cutting

For `UC-ADM-block-content`, Recommendation provides `removeFromCurrentLists(bookId, tx)` to remove a book from pending and released lists in the admin's transaction. See [the block design](adm.md#blocking-and-report-decisions).

- **Authentication and authorization:** `requireParent()` and the family check on page and action (`KD-auth-sessions`, §8.1).
- **Error handling:** the shared result helper (§8.2.1).
- **Time:** `savedAt` from the clock module, stored in UTC, set once at the insert (§8.2.2). The date range of the admin's figure is applied on read; nothing is purged by age.
- **API conventions:** a verb-first server action; session, validation, then the owning component (§8.2.3).
- **Code conventions:** `server-only` on every module under `src/server/`; only Recommendation touches `readingProfiles`; only the Catalog touches books (§8.2.4).
- **Validation:** one zod schema for form and action; choices come from fixed lists, never free text (§8.2.5, `BR-child-structured-responses`).
- **Privacy notice:** a placeholder paragraph and a "read and agree" checkbox on the form for now, to be replaced by the client's notice, with the link from `getPrivacyNoticeUrl()` already shown (`FR-DATA-notice`, `BR-coppa-notice`). The notice text, which covers this data's purpose and retention, is the client's and a lawyer's to supply.
- **Parent rights:** `UC-PAR-review-child-data` shows the profile (interests, favorite books) and includes it in the downloadable copy; `UC-PAR-delete-child-data`, `UC-PAR-delete-kid-account` and `UC-PAR-revoke-consent` remove it or stop its use (`BR-coppa-parent-rights`, `FR-DATA-review`, `FR-DATA-removal`). The parent-facing read is designed in [`par.md`](par.md) (Child-data review components): `reading-profiles.ts` is extended with a family-scoped reader of the stored interests and favorite books, listed as the Reading profile row of its Review/export schema delta and source inventory; par.md names no function for it and it is not built yet. Deletion is built: `deleteChildRecords` in `reading-profiles.ts` is in `DELETE_CHILD_RECORDS` of `child-deletion.ts` ([`par.md`](par.md), `UC-PAR-delete-kid-account`).
- **Retention:** the inactivity purge of Scheduled Cleanup deletes the profile and any pending batch with the child's other data once the configurable limit passes (`BR-coppa-retention`, `OI-22`, §8.2.6). For an active account, an unreviewed batch is released to the child at its stored `handoffDeadline` (the review window, `BATCH_REVIEW_WINDOW_HOURS`, which the published notice states) and is no longer stored as `pending` after the next daily cleanup run at the latest; from then on it is the child's released recommendations and follows the inactivity purge. Child-data/account deletion still applies immediately.
- **Logging:** never the interests, favorite books, or the child ID tied to them (§8.2.7).
- **Persistence:** one transaction (§8.2.8): `lockChildForWrite`, then `lockConsentForWrite`, then a read for a completed profile (1a), then `findActiveBookIds(ids, tx)` and `listExcludedBookIds(childId, tx)`, then the conditional insert, whose unique `childId` index settles two simultaneous saves (1a). The order is under Components (`reading-profiles.ts`).

Not used: Notification (no alert is asked for), the audit log (not in the §8.2.9 list), and the Child Identity Store.

`UC-REC-parent-review` reuses `requireParent()` and the family check inside data access (`getChildForFamily`, §8.1), `lockConsentForWrite` in the same transaction as each batch write and `getFamilyIdForChild` for the cleanup ([`par.md`](par.md), `UC-PAR-revoke-consent`; §8.2.8), `withTransaction`, the result helper (§8.2.1), `now()` and the deadline-on-read rule (§8.2.2, `KD-time-rules-on-read`), the action shape (§8.2.3), the Catalog's active-only reads (§8.2.4), `listExcludedBookIds` from [`par.md`](par.md) (`KD-book-exclusion`), and conditional updates for a single-actor state change (§8.2.8). Configuration: `BATCH_REVIEW_WINDOW_HOURS` (§8.2.6). Logging: never the child ID with book IDs, the nickname or a removal (§8.2.7); a failed save logs an error ID only. Scheduled Cleanup: `releaseExpiredBatches` joins the daily route, logging a count only. Not used: Notification (the batch-ready notice is read from the batches; see Key decisions), the audit log (batch review is not in the §8.2.9 list), the Child Identity Store, Shelf, and email.

`UC-REC-kid-review` reuses `requireChild()` ([`shlf.md`](shlf.md), §8.1), the result helper (§8.2.1), `now()` (§8.2.2), the action shape (§8.2.3), Shelf's and Accounts & Family's own functions rather than their collections (§8.2.4), one zod schema over fixed lists (§8.2.5, `BR-child-structured-responses`), one transaction with the child and consent locks (§8.2.8), and the child-facing rule (§8.2.11: book data, and the suggestion note and label under its exception). Exclusions and blocks are applied on every read of the list (`KD-book-exclusion`). Logging: never a decline reason (§8.2.7) and never the child ID with a book ID or reaction; a failed save logs an error ID only. The Child Identity Store is read only for the age band: `listReleasedBatchesForChild` reads the child's age through `getChildAgeForRecommendation` (#135), and nothing else (`KD-pii-segregation`). Not used: Notification (the use case asks for no notice), the audit log (a reaction is not in the §8.2.9 list; it is usage data the admin reaches only through the audited lookup), and email.

## Tests

| Use case, flow | Level | Asserts |
|---|---|---|
| UC-REC-kid-onboarding main | integration | A parent of the family saves interests and favorite books: one profile keyed to the child, complete, with the chosen values and a `savedAt` equal to the clock module's `now()` (POST-1 to POST-3) |
| UC-REC-kid-onboarding main | end-to-end | From the PAR credentials screen the parent reaches the form and types one character: at most 20 results show, in a box that scrolls. Choosing one opens the book details pop-up; "Add to favorite books" lists it under the results and closes the pop-up; its X removes it and "No favorite books added" shows; the parent adds it again, saves and lands on "onboarding complete" with that book saved (steps 1 to 6) |
| UC-REC-kid-onboarding 2, no catalog sent | integration | The page passes the form no book list, and the rendered page holds no fixture book's title |
| UC-REC-kid-onboarding 4, search | integration | `searchPickerBooks` matches the text in the title or the author, any case, anywhere in it; returns active books only (draft and blocked left out), sorted by title, then ID; 25 matches give 20 |
| UC-REC-kid-onboarding 4, literal text | integration | A query holding `.*`, `(` or `\` matches only books whose title or author contains it as typed, and throws nothing |
| UC-REC-kid-onboarding 4, minimum length | unit | A query of exactly `MIN_QUERY_LENGTH` characters after trimming passes the schema, and a shorter one is `INVALID_INPUT`; the form sends no request below it |
| UC-REC-kid-onboarding 4, search input | unit | An empty or whitespace-only query, one over 100 characters, or a non-string is `INVALID_INPUT`; spaces around the text are trimmed |
| UC-REC-kid-onboarding 4, search authorization | integration | `searchFavoriteBooks` with no session is `NOT_SIGNED_IN`, with a child or admin session `NOT_A_PARENT`, and for another family's or an unknown child `CHILD_NOT_FOUND`, before the Catalog is called; a Sub Parent of the family gets results |
| UC-REC-kid-onboarding 4, search without consent (PRE-4, 5b) | integration | For a family whose consent was never confirmed, and for one whose consent is revoked, `searchFavoriteBooks` gives `CONSENT_NOT_CONFIRMED` with the search's sentence, and spies on `listExcludedBookIds`, `isOnboardingComplete` and `searchPickerBooks` show none was called; another family's child with revoked consent still gets `CHILD_NOT_FOUND` |
| UC-REC-kid-onboarding 4, search after completion (PRE-3, 1a) | integration | For a child whose profile is saved, `searchFavoriteBooks` gives `ONBOARDING_ALREADY_COMPLETE`, and spies on `listExcludedBookIds` and `searchPickerBooks` show neither was called |
| UC-REC-kid-onboarding 4, refused search on screen | end-to-end | With the form open, revoking consent and then typing shows the consent sentence in place of the results; saving the profile in a second tab and then typing in the first shows "This reading profile is already complete."; in both, the chosen interests and favorite books stay in the form |
| UC-REC-kid-onboarding 4, search failure | integration | A Catalog error gives `SEARCH_FAILED` with an error ID; the logs hold neither the query nor the child ID |
| UC-REC-kid-onboarding 4, picker state | unit | Adding a book lists it; adding it again changes nothing; nothing is added past the cap; removing takes it out; a search response that is not the latest is ignored |
| UC-REC-kid-onboarding 4, open details | end-to-end | Choosing a result with Enter opens a modal dialog named "Selected book" showing the title, the author and the series name when the book has one; the page behind it cannot be focused |
| UC-REC-kid-onboarding 4, add the favorite | end-to-end | "Add to favorite books" lists the book under the results, closes the pop-up and returns focus to the result; opening it again shows "Already in favorite books" and no add button |
| UC-REC-kid-onboarding 4, dismiss with the keyboard | end-to-end | Escape closes the pop-up with nothing added and focus back on the result that opened it; Close does the same; each X is reachable by keyboard and named "Remove *title* from favorite books" |
| UC-REC-kid-onboarding 4a, excluded in search | integration | A book reported for this child is not returned; another child of the family still gets it |
| UC-REC-kid-onboarding 4a, excluded at save | integration | Saving with a book reported for this child gives `INVALID_BOOK` and no profile is saved |
| UC-REC-kid-onboarding 3, none selected | integration | An empty interest list is accepted and onboarding is complete |
| UC-REC-kid-onboarding 4, no favorites | integration | An empty book list is accepted and saved (POST-2) |
| UC-REC-kid-onboarding abandoned | end-to-end | Leaving the form without saving writes nothing: no profile exists and the child account is unchanged |
| UC-REC-kid-onboarding 3, invalid | unit | A value not on the interest list is refused with `INVALID_INTEREST`; duplicate interests and books are collapsed |
| UC-REC-kid-onboarding 4a | integration | An unknown, draft or blocked book ID is refused with `INVALID_BOOK` and nothing is saved |
| UC-REC-kid-onboarding 4a, cap | unit | More than 10 books are refused with `TOO_MANY_BOOKS` |
| UC-REC-kid-onboarding 4a, cap in the form | end-to-end | With 10 favorite books chosen, the pop-up's add button is disabled and the pop-up says the parent can choose up to 10 |
| UC-REC-kid-onboarding 5a | integration | When the write fails the result is `SAVE_FAILED` with an error ID and no profile exists |
| UC-REC-kid-onboarding 5a | end-to-end | After a failed save every selection is still in the form |
| UC-REC-kid-onboarding 5a, unknown commit | integration | Only the commit boundary is mocked, as in the `UC-REC-kid-review` 7a test: the transaction commits and the commit call then throws an error labelled `UnknownTransactionCommitResult`. The result is `OUTCOME_UNKNOWN` with an error ID, not `SAVE_FAILED`, and its message does not say nothing was saved; saving again returns `ONBOARDING_ALREADY_COMPLETE` and one profile exists |
| UC-REC-kid-onboarding 1a, saved elsewhere | end-to-end | With the form open in two tabs, saving in one and then in the other shows "This reading profile has already been saved." and the link to `/parent` in the second, and one profile exists; the same sentence shows when a save is retried after the first had applied. *Changed in #215:* both show the page's 1a view and its back link to `/parent` instead. *As built (#176 part 2):* a browser cannot make the server return `OUTCOME_UNKNOWN`, so the retry half stands in for it with a save that reaches the server and commits while its response is dropped; the `OUTCOME_UNKNOWN` code and its retry are covered by the 5a integration row |
| UC-REC-kid-onboarding PRE-2, malformed child ID | integration | On both actions, a `childId` that is a number, an object, or a string of 101 characters gives `CHILD_NOT_FOUND`, and a spy on `getChildForFamily` shows it was not called |
| UC-REC-kid-onboarding 1a | integration | A second save returns `ONBOARDING_ALREADY_COMPLETE` and changes nothing, and two simultaneous saves leave exactly one profile. *Review of #221:* the same save repeated after a chosen book was blocked, and in a separate case after it was excluded for the child, returns `ONBOARDING_ALREADY_COMPLETE`, not `INVALID_BOOK`, and one profile exists |
| UC-REC-kid-onboarding 1a | end-to-end | Opening the form for a completed child shows the parent an error and no form; the child can still sign in |
| UC-REC-kid-onboarding PRE-2 | integration | A child ID from another family, or an unknown one, gets the same not-found result on page and action (`CHILD_NOT_FOUND`) and nothing is saved |
| UC-REC-kid-onboarding consent | integration | A family without confirmed or with revoked consent gets `CONSENT_NOT_CONFIRMED` from the save, with "Your family's consent is not confirmed or has been withdrawn, so the reading profile was not saved.", and nothing is saved; a revocation that commits between the action's check and the transaction's lock gives the same code and sentence (5b) |
| Authorization | integration | A Sub Parent of the family may save; a Sub Parent of another family gets `CHILD_NOT_FOUND`; a child session and an admin session are refused |
| Check order | integration | A foreign child ID with an invalid interest returns `CHILD_NOT_FOUND`, not `INVALID_INTEREST`, and a duplicate-key error from a simultaneous save returns `ONBOARDING_ALREADY_COMPLETE` |
| Step 6, redirect | integration | The redirect target is always the child's completion page, whatever the request carries |
| Admin boundary | integration | No admin-callable function returns the profile outside the audited usage lookup, and that lookup returns no identifying field. |
| Privacy notice | end-to-end | The form shows the notice block, Save stays disabled until the parent ticks the unticked-by-default checkbox, and the notice link opens the same location as the Add a child form in a new tab and the selections are still there after closing it |
| Child-facing read | integration | No function a child session can call returns the interests or favorite books (§8.2.11) |
| Logging | integration | After a success and a failure the logs contain no interests, favorite books or child ID |
| UC-REC-parent-review main | integration | Under a fixed clock, with a pending batch of three books: the review read returns the three with title, author and tags; removing one moves it to `removedBookIds`; `confirmBatch` sets `released` and `releasedAt` to `now()`; `listReleasedBatchesForChild` returns the batch with the two remaining books (POST-1, POST-2) |
| UC-REC-parent-review main | end-to-end | A parent sees "Recommendations to review" on `/parent`, opens the batch, removes a book, confirms, and sees "Released"; the line is gone from `/parent` (steps 1–6) |
| UC-REC-parent-review 1, list | integration | `listPendingBatchesForFamily` returns pending batches before `handoffDeadline` for every child of the family, and none that are released, empty, past `handoffDeadline`, or of another family |
| UC-REC-parent-review 2, access | integration | Another family's child, an unknown or malformed child or batch ID, and a batch of a different child of the same family all give the same `404` on the page and `CHILD_NOT_FOUND` or `BATCH_NOT_FOUND` on both actions, and change nothing; a child or admin session is refused; a Sub Parent of the family may remove and confirm |
| UC-REC-parent-review 3, books | integration | A book blocked or turned back to draft while the batch is pending, and a book reported for this child, are not shown; the removed books are never in the page's data |
| UC-REC-parent-review 4, none removed | integration | Confirming with no removals releases every book |
| UC-REC-parent-review 4, repeat | integration | Removing the same book twice is `ok` and leaves it once in `removedBookIds`; a book not in the batch is `BOOK_NOT_IN_BATCH` |
| UC-REC-parent-review 4, saved at once | integration | After a removal and no confirmation, the batch released at `handoffDeadline` (2a) does not contain the removed book |
| UC-REC-parent-review 4a | integration and end-to-end | Removing every book and confirming sets `empty`; `listReleasedBatchesForChild` returns the batch with no books; the page shows the 4a wording before Confirm |
| UC-REC-parent-review 4a, empty to the child | integration | `listReleasedBatchesForChild` returns `empty: true` for a batch the parent emptied and never confirmed, once past `handoffDeadline`, and for a confirmed batch whose only remaining books were blocked or reported after confirmation; no child-facing page renders `releasedAt` |
| UC-REC-parent-review input | integration | A malformed child ID gives `CHILD_NOT_FOUND` and a malformed batch ID `BATCH_NOT_FOUND` on both actions, the same as unknown ones; a missing or non-string field gives `INVALID_INPUT` |
| UC-REC-parent-review report entry page | integration (built with `UC-PAR-report-book`) | Another family's child gives the `404` before `isInPendingBatch` is called; a book already reported for the child shows 7c with no form |
| UC-REC-parent-review 2a | unit | `batchState` and its query filters, with a fixed clock: pending one millisecond before `handoffDeadline`, released at `handoffDeadline` and after; stored `released` and `empty` are unaffected by the clock |
| UC-REC-parent-review 2a, read | integration | With the clock past `handoffDeadline`, no parent activity and nothing run, the batch is in `listReleasedBatchesForChild` with every book and its release time is `handoffDeadline`, and it is gone from `/parent` |
| UC-REC-parent-review 2a, no page opened | integration | A quiz batch stored through the quiz's save path; the clock moves past `handoffDeadline` with no parent activity and no page opened; the cleanup route runs (with the cron secret). The stored batch is `released` with `releasedAt` equal to `handoffDeadline`; `listReleasedBatchesForChild` returns the same books as before the run; the child's next quiz submission saves a new pending batch. A second run changes nothing. A batch the parent emptied without confirming is stored `empty` |
| UC-REC-parent-review 2a, next quiz first | integration | Past `handoffDeadline` with no parent activity and no cleanup run, the child's next quiz submission records the expired batch as `released` and saves the new pending batch in one transaction; exactly one batch is `pending`; when the insert is made to fail, the expired batch is still `pending` and still released on read |
| UC-REC-parent-review 2a, unit | unit | `releaseExpiredBatches`'s filter matches a pending batch at and after `handoffDeadline` and none before it, the opposite of `confirmBatch`'s, under a fixed clock |
| UC-REC-parent-review 2a, late parent | integration | Past `handoffDeadline`, `removeBookFromBatch` and `confirmBatch` both return `BATCH_ALREADY_RELEASED` and change nothing; the page shows "Already released" with no controls |
| UC-REC-parent-review 5a | integration | When a check before the confirmation's write fails, the result is `SAVE_FAILED` with an error ID, the batch is still pending, and `listReleasedBatchesForChild` does not return it; a retry succeeds. When the write fails and the read-back still sees the batch pending (the write applied after it), the result is `OUTCOME_UNKNOWN`, for confirm and remove (review of #135) |
| UC-REC-parent-review 5a | end-to-end | After a failed confirmation the page still shows the batch and its controls, with the error |
| UC-REC-parent-review 6a | integration | The child-facing read returns either the whole remaining batch or nothing: there is no state in which part of a confirmed batch is returned |
| UC-REC-parent-review concurrency | integration | Two simultaneous confirmations leave one release, and the second gets `BATCH_ALREADY_RELEASED`; a removal racing a confirmation either lands before it (and the book is absent from the release) or is refused, and `empty` is set only when no book remains at the moment of the write |
| UC-REC-parent-review report, 7d | integration | `removeFromPendingBatchInTx` on a transaction removes the book from every pending batch of the child that holds it, leaves each batch pending, returns true, and returns false when no pending batch holds it; it does not touch a released batch or another child's |
| UC-REC-parent-review report, entry page | integration (built with `UC-PAR-report-book`) | The batch entry page shows the report screen for a book in this pending batch and the `404` for a book not in it or a batch past `handoffDeadline` |
| UC-REC-parent-review released read | integration | `listReleasedBatchesForChild` leaves out a book reported for the child after release and returns no `removedBookIds` |
| UC-REC-parent-review released read, age band | integration | A pending batch holds an active book whose age band contains the child's age; an admin then narrows the band so it no longer does, and the book stays active. After the parent confirms, `listReleasedBatchesForChild` leaves the book out; in a separate run with no parent activity and the clock past `handoffDeadline`, it is left out too. The parent's review read still shows it while pending. A failed child age read returns no books |
| UC-REC-parent-review consent | integration | A family whose consent is unconfirmed or revoked gets `CONSENT_NOT_CONFIRMED` from both actions and nothing changes |
| UC-REC-parent-review child-facing | integration | No function a child session can reach returns a pending batch, a batch's `removedBookIds`, or a batch before its release (POST-2, §8.2.11) |
| UC-REC-parent-review validator | integration | The `recommendationBatches` validator refuses a batch without `handoffDeadline` and a `status` outside pending, released and empty |
| UC-REC-parent-review logging | integration | After a removal, a confirmation and a failed save, the logs hold no child ID with a book ID and no nickname |
| UC-REC-kid-review main, Yes | integration | Under a fixed clock, a released batch book and "Yes": one `readingNow` shelf entry with `movedAt` equal to `now()`, one reaction `yes` whose `batchIds` holds that batch, and the book is gone from `getRecommendationListForChild` (steps 4, 7, POST-1, POST-2) |
| UC-REC-kid-review main, Maybe later | integration | "Maybe later": one `maybeLater` shelf entry, one reaction `maybeLater`, the book gone from the list (step 5, POST-2) |
| UC-REC-kid-review main, Not for me | integration | "Not for me" with a reason: one reaction `notForMe` with that reason, no shelf entry, the book gone from the list (step 6, POST-3) |
| UC-REC-kid-review main | end-to-end | A child signs in, opens "My recommendations", answers three books with each reaction, and sees the empty-list message; the child's shelf shows two books, in Reading Now and Maybe Later (steps 1–8) |
| UC-REC-kid-review 2, merged list | integration | Suggestions come first, newest first, then released batch books, newest batch first in ranked order; a book both suggested and released appears once, as the suggestion with its note and label; a book in two released batches appears once; each item holds only book ID, title, author and, for a suggestion, note and `fromGrownUp` |
| UC-REC-kid-review 2, what is left out | integration | A pending batch's books, a parent-removed book, a book reported for the child, a blocked or draft book, and a book whose age band no longer holds the child's age are not in the list; a suggestion whose book is reported, blocked or back to draft is not in it, and a suggestion whose age band no longer holds the child's age still is |
| UC-REC-kid-review 2, empty | end-to-end and integration | With no suggestion and no unanswered released book, including a batch the parent emptied, the page shows "No new picks right now. You can ask again." and no count. With `isRulesQuizAvailable()` true it shows the "Get recommendations" quiz button; with it false (integration) the message stays and no quiz entry is shown, as on the child home |
| UC-REC-kid-review 7, suggestion | integration | A reaction to a suggested book deletes the suggestion in the same transaction; a reaction to a book both suggested and in a released batch deletes the suggestion and names the batch, and the book does not reappear |
| UC-REC-kid-review 3a | end-to-end | Leaving the page without answering, or after tapping "Not for me" and before choosing a reason or Skip, saves nothing; the book is in the list on the next visit |
| UC-REC-kid-review 4a | integration and end-to-end | "Yes", and separately "Maybe later", on a book already on the shelf in Finished: still one entry, still in Finished, the reaction recorded, the book gone from the list, `shelf` is `alreadyOnShelf`, and the child sees "already on your shelf" |
| UC-REC-kid-review 6a | integration | Skip records `notForMe` with no `declineReason` |
| UC-REC-kid-review input | unit | The schema refuses an unknown reaction, an unknown reason, a reason with `yes` or `maybeLater`, a missing field and a non-string as `INVALID_INPUT`; a malformed book ID passes the schema |
| UC-REC-kid-review input, book | integration | An unknown or malformed book ID, and a book already answered, return `BOOK_NOT_IN_LIST` and write nothing |
| UC-REC-kid-review 7a | integration | Each write made to fail in turn (shelf entry, reaction, suggestion deletion): `SAVE_FAILED` with an error ID, no reaction, no shelf entry, the suggestion still there, and the book still in the list |
| UC-REC-kid-review 7a, response lost | integration | Only the commit boundary is mocked: the transaction runs against the real database and commits, and then the commit call throws an error labelled `UnknownTransactionCommitResult`. The result is `OUTCOME_UNKNOWN` with an error ID and no exception text, and one error is logged with that ID; the reaction is saved: one reaction exists and, for `yes` or `maybeLater`, one shelf entry; the action revalidates `/child/recommendations` and `/child/shelf`; a retry then gets `BOOK_NOT_IN_LIST`, writes nothing, and revalidates both paths again |
| UC-REC-kid-review 7a | end-to-end | After a failed save the card is still shown with the error, and a retry succeeds; when the action's promise rejects (network failure), run twice. Committed (the response is dropped after the server answers): after the refresh the card has left with no error, the shelf shows the book, and one reaction exists. Not committed (the call fails before it reaches the server): the card shows the may-have-saved message, its buttons are enabled again and the page is refreshed, and a retry succeeds |
| UC-REC-kid-review concurrency | integration | Two simultaneous reactions to one book leave one reaction and at most one shelf entry; the other gets `BOOK_NOT_IN_LIST` |
| UC-REC-kid-review report race | integration | A report and a reaction of the same book run together: either the reaction commits first and `reportBook` then removes its shelf entry, or the reaction gets `BOOK_NOT_IN_LIST`; no shelf entry for the excluded book is left |
| UC-REC-kid-review block race (`OI-58`, team decision 2026-11-26) | integration | A block and a reaction of the same book run together; every interleaving ends with no shelf entry for the blocked book; unblocking and republishing the book afterwards leaves no shelf entry for it from the reaction |
| UC-REC-kid-review deletion race, reaction first | integration | A reaction and the child's deletion run together and the reaction commits first: the deletion then removes its reaction and shelf entry, and no record of the child remains |
| UC-REC-kid-review deletion race, deletion first | integration | A reaction and the child's deletion run together and the deletion commits first: the reaction returns `CHILD_NOT_FOUND` and writes nothing |
| UC-REC-kid-review consent | integration | With consent revoked the reaction returns `CONSENT_NOT_CONFIRMED` and writes nothing |
| UC-REC-kid-review authorization | integration | The action takes no child ID; a parent or admin session gets `NOT_A_CHILD` on the action and the `404` on the page; a book only in another child's list is `BOOK_NOT_IN_LIST` |
| UC-REC-kid-review again later | integration | A book declined from one batch and released again in a later batch is in the list again; answering it adds a second reaction |
| UC-REC-kid-review signals | integration | `listReactionsForSignals` returns the latest reaction per book for at most 20 distinct books, newest first, and only the given child's |
| UC-REC-kid-review deletion and export | integration | `deleteChildRecords` deletes every reaction of the child and no other child's; `listReactionsForExport` returns them for the child's family and nothing for another family |
| UC-REC-kid-review child-facing | integration | No data the page or action returns holds a count, date, batch ID, status, reaction history or decline reason (§8.2.11, `BR-kid-no-metrics`) |
| UC-REC-kid-review validator | integration | The `recommendationReactions` validator refuses an unknown reaction or reason and an extra field |
| UC-REC-kid-review logging | integration | After a reaction with a reason, a refused one and a failed save, the logs hold no decline reason and no child ID with a book ID |

### Rules quiz acceptance cases

| Flow | Level | Expected result |
|---|---|---|
| Main 1–6, 5a | Integration + browser | A child completes both questions. A fixture with three eligible matches saves all three in deterministic order with `source: rules` and `status: pending`. The child gets an acknowledgment and sees none of the pending books. |
| 1a | Integration + browser | Missing age or grade refuses Start and re-submission with the parent-help message and one failed-request event per refused action. No batch. |
| Neutral optional signals | Integration | Age and grade with no onboarding profile proceed with zero onboarding/favorite signals. A profile read error is 4b, not neutral. |
| 2a | Browser | Leave before answering. No write, including a prefetched quiz page. The child home and quiz render the existing privacy-notice link, production notice configuration fails closed, and no extra consent checkbox appears. |
| 3a | Unit + browser | Missing and unknown choices are refused. Show the first unanswered question. A direct action call cannot skip the server checks. |
| 4a | Integration + browser | Use a valid mood/length pair with zero eligible books. No batch and no fallback query. Show “We couldn’t find books for those choices. Try the quiz again.” Restart offers a fresh quiz. |
| 4b | Integration + browser | Fail consent, exclusions, Catalog and each already-available signal owner in turn. Show retry, retain choices and save no batch. Only absent records or explicitly undesigned sources are neutral. |
| 6a | Integration | A failed write has no pending handoff. An uncertain commit followed by retry of the same ID yields at most one saved batch. Two simultaneous submissions with the same ID do the same. |
| Pending capacity | Integration | Concurrent requests with different UUIDs leave exactly one pending batch. Start, a direct quiz visit and Submit acknowledge that batch without storing new answers. After parent review resolves it, a new request can create one. |
| Handoff deadline | Integration with fixed clock | Store `createdAt + BATCH_REVIEW_WINDOW_HOURS` once. Immediately before `handoffDeadline`, acknowledge the existing pending batch. At the deadline, Start opens the quiz and Submit records the old batch as released and saves exactly one new pending batch (`UC-REC-parent-review` 2a tests). |
| Ranking | Unit | Verify the three age-fit groups, interest ordering within each group, comparable and missing levels, low rating weight, every available signal type, absent finish notes as neutral, and stable ties. Verify optional signals never override age-fit groups or exclusions. |
| Authorization and mode | Integration | Refuse missing/expired and non-child sessions and revoked consent. Caller cannot select a child. With `RECOMMENDER_MODE` unset, V1 defaults to `rules`; `ai`, `off` and unknown values return `RULES_UNAVAILABLE` with no batch. Missing handoff dependencies keep the normal entry unavailable. |
| Safety and handoff | Integration + browser | Blocked, draft and reported books are absent. A report racing creation is either seen during generation or removes the committed pending item under the parent-review contract. Test the global-block race once the Catalog write contract is agreed. Parent sees only their linked child's batch. |
| Child data | Integration | Assert absence of raw quiz answers, age, grade, level, note and scores from the batch, response and logs. Check the batch in review/export and deletion integration once those use cases land. |
| Seed catalog | Integration | Benchmark all eligible combinations over the 134 source rows after import. Record elapsed time and result count internally. The target and traffic assumptions remain `OI-11` and `OI-12`. |

## Changes to the architecture-of-record

The rules quiz uses existing boundaries in §5.2 and the report-exclusion decision. `design/adm.md` receives one narrow Recommendation-only exception to the reading-level read rule; the raw annotation still never leaves Catalog. No architecture rule changes are proposed.

- §5.2 Accounts & Family: the words "and their onboarding answers" are removed; Recommendation owns the reading profile, as its own row and the paragraph after the table already say. Edited in `architectural-design.md` in this pull request.
- `BR-kid-data-stored`, `BR-admin-limited-view`, `FR-ADM-child-lookup`, `KD-admin-usage-lookup` and the use case's Associated Information are edited in this pull request (child sees no raw interests; admin lookup lists no interests).
- §5.2 Catalog: names the two narrow reads this use case needs (`listPickerBooks`, `findActiveBookIds`). Edited in this pull request.
- Favorite-book search (#176), architecture v0.36: §5.2 Catalog names `searchPickerBooks` as the onboarding search, where `listPickerBooks` was; `listPickerBooks` stays for `UC-PAR-suggest-book`'s book list. `KD-book-exclusion` gains a dated refinement: the onboarding favorite-book search and its save also apply the child's exclusions.
- Catalog reading-level boundary: `design/adm.md` now permits only `listRuleCandidates` to read the raw annotation for Recommendation, returning normalized numeric difficulty and never the raw label or `customTags`; every other non-admin read still omits both.
- Revision history: a v0.11 row records `design/rec.md`.

For `UC-REC-parent-review`, edited in `architectural-design.md` in this pull request:

- §5.2 Notification: the parent's "batch ready" notice is not a stored notice; Recommendation lists the family's pending batches on the parent home (developer decision 2026-11-23).
- §8.2.6: the batch review window joins the configuration list.
- §5.2 Scheduled Cleanup: also records the timeout release of a batch past its `handoffDeadline` (`releaseExpiredBatches`). It changes no read's result, so it is still never the only thing enforcing the rule (`KD-time-rules-on-read`).
- Revision history: a v0.21 row.

For `UC-REC-kid-review`, edited in `architectural-design.md` in this pull request:

- §5.2 Shelf: names `addShelfEntryInTx`, the write Recommendation calls when a child's reaction puts a book on the shelf. §5.2 Recommendation already owns "the child's reactions".
- §8.2.8: a child's reaction with its shelf entry and the deletion of the book's pending parent suggestion joins the list of single transactions.
- Revision history: a v0.23 row.

## Open questions & risks

What this design had to assume. The developer accepted each on 2026-11-16 on the condition that none breaches a rule or COPPA.

- **The interest options (client and team).** The interest options (client): taken from the client’s Book domains slide (Genre and Subjects). Whether Mood and Themes are also options is to confirm (OI-37).
- **Favorite-book cap (team).** Proposed 10, since the glossary says "a few". Filed as `OI-38`. With 10, the favorite books box (about 5 rows tall, fixed) scrolls once more than about 5 are chosen.
- **Minimum query length (for the pull request's Areas to Look At).** The issue says results come "once you start typing", so `MIN_QUERY_LENGTH` is 1 (developer, 2026-12-03). With one character most books match and only the first 20 by title show. It is one constant in `schema.ts`, beside `SEARCH_RESULT_LIMIT`, so raising it changes nothing else.
- **Search details (team).** Matching on title and author only, the 100-character limit and the pop-up's fields (title, author, series name) are proposals in [rec-field-values.md](rec-field-values.md). Accents are not folded, so "Eloise" does not find "Éloise". The form waits 250 ms after typing stops and ignores any response that is not the latest, because Next.js runs a client's actions one at a time.
- **Catalog import not built (team).** The Catalog's reads are built in `src/server/catalog/books.ts` (`listPickerBooks`, `findActiveBookIds`, `getBooksForShelf`, `lockActiveBookForWrite`), and the demo loads the client's spreadsheet as active books with `scripts/seed-catalog.mjs`, which needs no new dependency. The production import (`KD-catalog-import-offline`) is not built yet, so integration tests insert invented fixture books.
- **No skip, and no way back after leaving (specification).** The use case no longer has the skip extension (old 3b) or the next-login reminder. A parent who leaves the form unsaved leaves the child incomplete, with no reminder and no designed way to return to the form. Filed as `OI-39`.
- **Consent check (specification).** Interests and favorite books are a child's personal information (`BR-kid-data-stored`), and the use case requires confirmed, non-revoked consent (PRE-4) and refuses a save after a revocation (5b), use cases v0.33. The save checks `isConsentConfirmed` and then takes `lockConsentForWrite` in its transaction, refusing with `CONSENT_NOT_CONFIRMED` once consent is revoked ([`design/par.md`](par.md), `UC-PAR-revoke-consent`). The search checks `isConsentConfirmed` before it reads the child's exclusions or the Catalog (review of #199; Key decisions). The page does not check consent (see below).
- **Sub Parent may onboard (team).** PRE-1 says "Parent"; architecture §8.1 gives a Sub Parent the same access to linked children.
- **Use case edited by the developer (2026-11-16).** Step 3 is now "zero or more", extension 1a (already complete: raise an error to the parent; the child keeps normal access) is added, and 3a and 3b are removed. This design follows that text.
- **Save time for the admin's count (team).** `savedAt` exists only for the "onboardings completed" figure added to `UC-ADM-view-usage-stats` on 2026-11-16 as a team proposal. If the client does not want that figure, `savedAt` can be removed with no other change.
- **Privacy notice not written yet (client and a lawyer).** The client has to supply the real notice. Until then the form shows the placeholder paragraph and the "read and agree" checkbox described under Components, which is easy to replace. Whether the agreement should be stored is the client's to decide. `BR-coppa-notice` is met only once the client's text is in place, so the real notice must be in before launch.
- **Smaller assumptions, each breaking no rule, security measure or COPPA duty (developer, 2026-11-16).** Book and child IDs are strings. A complete child gives the error page with a link to `/parent` (`PARENT_HOME_PATH`, still `null` as built), and an unknown or foreign child gives `notFound()`. A family with unconfirmed or revoked consent can still open the form, because the page checks only the session, the family and 1a; the form collects nothing until Save, its first search is refused with `CONSENT_NOT_CONFIRMED` and the consent sentence, and the save is refused too. `onboardingComplete` is stored as `true` and not read. The `savedAt` field stays as a team proposal. The Sub Parent from another family is the same not-found case as any foreign child.
- **No same-book lock on a favorite (team).** The save does not call `lockActiveBookForWrite` (`OI-58`), so a book blocked while a save is in flight can be stored as a favorite. This is harmless: favorites are never shown to a child, and every recommendation read filters blocked books (`KD-book-exclusion`).
- **`interests.ts` is not `server-only` (accepted exception to §8.2.4).** `src/server/recommendation/interests.ts` is read by the form and its schema, so it is not marked `server-only`. §8.2.4 puts shared pure code under `src/shared/<component>/`; the file stays where it is for now.
- **Accepted risk:** parents could pick a long list of favorites that skews the first recommendations; the cap limits it. How favorites weigh in is `UC-REC-recommend-quiz-rules`'s to decide.

`UC-REC-parent-review`, what this design had to assume. The developer settled the first four on 2026-11-23.

- **Review window (developer; client, `OI-69`).** 24 hours from the batch's creation, provisional and configurable (`BATCH_REVIEW_WINDOW_HOURS`, [`rec-field-values.md`](rec-field-values.md)). The use case gives no length for 2a.
- **Removals saved at once (developer).** See Key decisions.
- **The notice is the pending batch (developer).** See Key decisions; an architecture §5.2 refinement.
- **6a folded into 5a (developer).** Use cases v0.21 rewords 6a, since release is the confirmation's own write.
- **No `FEAT-*` covers this use case (client).** Its own Open Issues ask to confirm with the client before it is built; `/implement` should not start until someone has. Nothing here depends on the answer.
- **The deadline runs even if the parent opened the batch (team).** See Key decisions. If the client wants an opened batch to wait for the parent, 2a changes and a batch can wait with no limit.
- **After release, a parent cannot remove or report a book the child has not reacted to (client, `OI-66`).** `UC-PAR-report-book` PRE-3 covers a pending batch or the shelf only, and this use case allows removals only while pending. A parent who opens a batch late can act only once the child puts the book on the shelf. Accepted until the client answers.
- **One deadline, from the quiz (team, review of #118).** #115 merged with `handoffDeadline`; this design uses it and adds no deadline of its own.
- **One pending batch per child (#115).** The quiz's partial unique index allows one, and a request while it is pending is acknowledged without a new batch. `removeFromPendingBatchInTx` still updates every matching pending batch, which is at most one; it needs no change if the limit is lifted.
- **The stored release can lag the deadline by up to a day (team).** If the child does not ask again, the stored status leaves `pending` at the next daily cleanup run. Every read already treats the batch as released, and it holds no data the released batch does not, so nothing is shown or kept that the rules forbid. A shorter lag needs a more frequent cron, which the Vercel plan may not allow.
- **Tags shown (team).** Genres, subjects, moods and length from the Catalog's book; not reading challenge or reading level. Step 3 says "tags" with no list.
- **Consent is checked on both actions (team).** As `UC-REC-kid-onboarding` does. A revocation racing a confirmation can release one batch; revocation's own handling stops the child's use of it.
- **Parent-suggested books and the follow-up books after a rating are not batches here.** `BR-parent-rec-not-forced` sends suggestions straight to the child; whether the follow-up books skip review is `OI-32`.
- **Accepted risk: the batch waits for the parent.** For up to the review window the child sees only #115's acknowledgment. If that is too long for children, the window is one setting.

`UC-REC-kid-review`, what this design had to assume. The developer accepted each on 2026-11-25.

- **4a covers "Maybe later" too, and still records the reaction (specification).** The use case's 4a named only "Yes" and did not say whether the reaction is kept. Edited in use cases in this pull request.
- **Who sees decline reasons (client, `OI-73`).** `BR-kid-data-stored` lists the parent among those who see reactions and decline reasons; the use case leaves it undecided. This design shows them to the parent only through `UC-PAR-review-child-data` (review and export), which the COPPA review right needs anyway. Filed as `OI-73`.
- **A declined book can come back (team, `OI-2`).** The ranking proposal lowers a declined book; it does not exclude it. The use case's open issue now cites that.
- **Consent is locked on every reaction (team).** As the quiz save, `reportBook` and `createSuggestion` do; a session alone is not the consent check for a write that collects child data.
- **"Not for me" waits for a reason or Skip (team).** See Key decisions.
- **One reaction answers every place the book is (team).** See Key decisions.
- **List order and the one empty message (team).** See Key decisions.
- **No cover (client, `OI-65`).** Title and author, as on the shelf. The use case's step 2 is edited to say so.
- **The shelf add never moves a book (team).** "Yes" on a book in Want to Read leaves it there.
- **No notice tells the child new picks are ready (team).** The use case asks for none; the child finds them from the home screen.
- **After release, a parent cannot take a book back (client, `OI-66`).** Unchanged by this design; if the client wants it, the list read gains one more filter.
- **A suggestion never expires (client, `OI-67`).** It stays in the list until the child answers it.
- **Build order (team).** `/implement` needs child sign-in and `requireChild()` ([`shlf.md`](shlf.md)), the batch code (`UC-REC-recommend-quiz-rules`, `UC-REC-parent-review`) and the suggestion code (`UC-PAR-suggest-book`) on `main` first. Integration tests can run on fixtures before then, but the page cannot reach real data. Real shelf writes needed `OI-58`'s catalog write guard, which is now on `main` and which `recordReaction` calls (Key decisions, block race).
- **Block race (`OI-58`, team decision 2026-11-26).** The team agreed the same-book write (`lockActiveBookForWrite`), with this reaction among its callers. As built, `recordReaction` calls it at step (4). The race test covers block first, a reaction that meets an uncommitted block, and reaction first, where the block's transaction (`decideReportedBook`) removes the new shelf entry through `removeShelfEntriesForBookInTx` and keeps the reaction (Key decisions).
- **`getFamilyIdForChild` (team).** A child session carries no family, and no existing Accounts & Family read maps a child ID to its family, so this design adds one narrow read; it returns only the family ID. `recordReaction` calls it after `lockChildForWrite` and inside the same transaction (write order step 2).

---

### Rules quiz open decisions

- **Client and team (`OI-2`).** Confirm the two questions and their choices, the six-book maximum, one-pending-batch limit, three age-fit groups and provisional signal weights. The SRS still lists these as TBD.
- **Parent review (#72).** Designed below as `UC-REC-parent-review`: the batch-ready notice, the non-blocking release at `handoffDeadline` and how it reaches stored state, reporting from a pending batch, and the 4a behavior when no books are left. The review window is `BATCH_REVIEW_WINDOW_HOURS`, provisional; its length still has to appear in the published privacy notice.
- **Catalog and consent.** Import the seed through Catalog, with only approved active rows eligible. The families contract must support the consent lock, and the child-deletion design must provide its guard. Catalog/Shelf/REC must settle the concurrent block contract in #109 before enabling the normal flow.
- **Seed coverage (client and team, under `OI-2`).** The source workbook has 134 rows. Across ages 6–11 and the proposed mood/length choices, 17 of 144 combinations have no raw age/mood/length matches and 59 have one to five, before import, status or report exclusions. For 4a, explicitly choose whether the UI recommends **Any**, offers a deliberately narrowed option set for V1, or waits for an expanded seed. The quiz never widens an answered query automatically.

## Working this document with your agent

_Delegate: drafting diagrams from the use case, listing the existing files a class should extend, proposing a test row per extension, checking that every cited identifier exists. Keep human: which details a wrong guess would break, every key decision, and the approval, which is a teammate's review of the pull request. Watch for scope nobody asked for: an admin override, a retry queue, a status field, a notification. Every interaction in the sequence names a use case step._

---

## The questions test (before you open the pull request)

Start a fresh agent session in plan mode with only the use case, the business rules it cites, architecture section 8 and this document, and ask: _List every point you would still have to guess to implement `<UC-ID>` (`UC-REC-kid-onboarding`, `UC-REC-parent-review` or `UC-REC-kid-review`). For each, say what you would guess and whether a wrong guess could violate a requirement. Do not write code._ For each item, fix this document or keep the guess with one line saying why a wrong guess breaks no requirement. Paste the list under How it was verified in the pull request, inside a collapsed `<details><summary>Questions test</summary> … </details>` block.
