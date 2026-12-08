# Administration (ADM) Design

**Project:** BookBuddies
**Team:** Team 05
**Area:** `UC-ADM`

> **Realizes:** `UC-ADM-add-content`, `UC-ADM-block-content`, `UC-ADM-edit-content`, `UC-ADM-reinstate-account`, `UC-ADM-suspend-parent-account`, `FR-ADM-report-review`, `FR-ADM-catalog`, `FEAT-book-tagging`, `FEAT-admin-catalog`, `FEAT-flag-review`
> **Depends on:** `DI-book-id`, `DI-book-tags`, `DI-catalog-status`, `DI-field-tables`, `SAF-child-content`, `SEC-role-authorization`, `SEC-pii-boundary`, `AS-seed-catalog-size`, `KD-catalog-import-offline`, `KD-auth-sessions`, `BR-admin-limited-view`, `BR-reading-level-proxy`, `BR-kid-no-metrics`, `BR-parent-report-book`, `UC-PAR-report-book`, Notification (architecture §5.2), `SEC-session-revocation`, `DI-child-credentials`, `UC-ADM-suspend-account`, `UC-ADM-suspend-parent-account`, `UC-ADM-flag-review`, `UC-PAR-revoke-consent`, `UC-ADM-view-usage-stats`, `BR-kid-data-stored`, `OI-47` (resolved 2026-12-02), `BR-parent-account-structure`, `UC-PAR-create-kid-account`, `UC-PAR-create-sub-parent-account`
> **See:** [use cases, ADM area](../docs/requirements/use-cases.md#uc-adm-add-content-add-a-book-to-the-seed-catalog), [specification](../docs/requirements/software-requirements-specification.md), [business rules](../docs/requirements/business-rules.md), [glossary](../docs/requirements/project-glossary.md), [architecture-of-record](architectural-design.md), [PAR design](par.md), [field values](adm-field-values.md)
> **Designed against:** `d8beec6` for add-content and `f9b6fa2` for block-content and `8b885bf` for reinstate-account, revised against `097fb7c` (resolved `OI-47`) for the review of #188, and aligned with #191 in its second round; suspend-parent-account designed against `332c84f`, through #188's `6ff342b`. Edit-content was revised against `97d17d7` on `main`, including the page-layout rules in §8.2.12 (#197 and #202).

---

## Overview

The Administration area owns the admin's work on the catalog and the system ([containers](architectural-design.md#51-containers), [use case areas and components](architectural-design.md#52-use-case-areas-and-components)). `UC-ADM-add-content`, the first use case designed here, lets an admin add one book with its tags. The book lives in the Catalog, a cross-cutting component that owns books, tags, catalog status and custom tags (architecture §5.2), so this design also defines the Catalog's `books` collection, its indexes and its first write path. The admin supplies the book's details; the server validates them, saves the book as `draft`, and records the add in the audit log in the same transaction. A book is never active at save: it becomes active only when an admin publishes it through `UC-ADM-edit-content` (`OI-43`). The system makes no outside call and no child record is read or written, so the Child Identity Store is not involved and the admin's boundary (`BR-admin-limited-view`) is untouched. A book added here is bulk-import-compatible: the same fields, keys and checks are the ones the catalog import will use (`KD-catalog-import-offline`), and the validation and normalization code is a shared module the import can call.

`UC-ADM-block-content` adds the reported-books queue and the catalog block control. Administration coordinates the decision. Catalog owns the book status, Accounts & Family owns reports and per-child exclusions, Shelf owns shelf entries, Recommendation owns list entries, and Notification delivers the false-report warning. The design builds on the Catalog contract in this file, Catalog's existing `findActiveBookIds` read, the report contract in #110, and the separate shelf, rating and finish records in [shlf.md](shlf.md).

`UC-ADM-edit-content` adds the admin editor and explicit publishing on the existing Catalog book. One transaction records the revision and its audit without replacing existing book references. Draft and blocked books can be saved with missing required tags as long as the base fields and supplied tags are valid (`OI-94`). Publishing and ordinary active Saves require complete tags. Saving does not unblock a book.

`UC-ADM-reinstate-account` ends the suspension of a child or parent account. Nothing can suspend an account yet: `UC-ADM-suspend-account`, `UC-ADM-suspend-parent-account` and `UC-ADM-flag-review` are not designed, and the data model has no suspended state. Reinstatement cannot be designed without one, so this pass also defines the **suspension record** those three designs write and this one closes: Administration's `accountSuspensions` collection, shaped to the resolved `OI-47` ([Team_Decisions.md](../docs/Team_Decisions.md), 2026-12-02). An account has one record for each suspension it carries: its **own** (`UC-ADM-suspend-account`, `UC-ADM-flag-review`, or `UC-ADM-suspend-parent-account` for that parent), and, while its Main Parent is suspended, one **with its Main Parent** (`UC-ADM-suspend-parent-account` POST-3). Access is decided by `isSuspended`, which is derived: the account's own open record or, for a child or Sub Parent, its Main Parent's open own record. The records are the history POST-3 and POST-5 require and what the admin's page shows. This pass designs no suspend action, no session deletion and no change to sign-in; the suspend designs own those, and write these records rather than a store of their own. It also designs the account lookup of step 1. A child account is shown to the admin by its internal child ID only, and never beside its parents (`BR-admin-limited-view`, `UC-ADM-view-usage-stats` 8b), and reinstatement reads nothing from the Child Identity Store.

`UC-ADM-suspend-parent-account` suspends a Main or Sub Parent. It writes into the reinstate design's `accountSuspensions` and calls its `isSuspended` and account lookup; it defines no second record or lookup. One transaction takes the family's suspension lock, writes an **own** suspension for the parent and, for a Main Parent, writes a **with-main-parent** suspension for each child account and the Sub Parent (`OI-47`, POST-3), ends every affected session, saves the parents' notices and appends the audit entry. Access is decided only by `isSuspended`, which is derived: the account's own open suspension, or, for a child or Sub Parent, the Main Parent's. The with-main-parent documents are the record of who was suspended with whom. The admin sees a child-account count, never a child ID, nickname, age or grade (`BR-admin-limited-view`).

## Components & classes

Paths follow §8.2.3 and §8.2.4. The original add-content section marks files that were new when it was written. The shared files named below are created by whichever use case (PAR, REC or ADM) is built first.

```mermaid
classDiagram
    direction LR
    class CatalogListPage {
        <<new>>
        /admin/catalog
    }
    class NewBookPage {
        <<new>>
        /admin/catalog/new
    }
    class CatalogEditPage {
        <<new>>
        /admin/catalog/:bookId
    }
    class catalogActions {
        <<new>>
        +addCatalogBook(input) ActionResult
        +editCatalogBook(input) ActionResult
    }
    class sharedCatalog {
        <<new, src/shared/catalog, pure>>
        normalize.ts
        tags.ts, team-editable
        new-book-schema.ts
    }
    class books {
        <<new, Catalog, server-only>>
        +addBook(session, input) AddedBook
        +readBookForAdmin(session, bookId) AdminBookRow
        +editBook(session, input) CatalogEditOutcome
        +listBooksForAdmin(session) AdminBookRow[]
        +listCustomTags(session) string[]
    }
    class sessions {
        <<extends PAR design, Identity and Access>>
        +requireAdmin() AdminSession
    }
    class auditLog {
        <<reused from PAR design>>
        +appendAudit(tx, entry)
    }
    class sharedLib {
        <<reused from PAR design>>
        db, clock, action-result
    }
    CatalogListPage --> sessions
    CatalogListPage --> CatalogEditPage
    CatalogEditPage --> sessions
    CatalogEditPage --> books
    CatalogEditPage --> catalogActions
    CatalogListPage --> books
    NewBookPage --> sessions
    NewBookPage --> books
    class BookDecisions {
        +block(bookId, entryPoint, decision)
        +discard(bookId)
        +warn(bookId, reportId)
    }
    class ReportDecisions {
        +closeOpenReports(bookId, decision)
    }
    class Shelf {
        +removeShelfEntriesForBookInTx(tx, bookId)
    }
    class Recommendation {
        +removeFromCurrentLists(bookId)
    }
    class Notification {
        +saveFalseReportWarning(recipientId)
    }
    BookDecisions --> books
    BookDecisions --> ReportDecisions
    BookDecisions --> Shelf
    BookDecisions --> Recommendation
    BookDecisions --> Notification
    BookDecisions --> auditLog
    NewBookPage --> sharedCatalog
    catalogActions --> sessions
    catalogActions --> sharedCatalog
    catalogActions --> books
    catalogActions --> sharedLib
    books --> sharedCatalog
    books --> auditLog
    books --> sharedLib
```

- `src/app/(admin)/admin/catalog/page.tsx` (new): the catalog list of step 7. It calls `requireAdmin()` and shows every stored field of every book (the demo decision: the admin sees the whole record), blocked books included, newest first (`createdAt` descending, then ID, so the order is stable). No filter or pagination, because the seed is 134 books (`AS-seed-catalog-size`). The "Add Book" button of step 1 is here.
- `src/app/(admin)/admin/catalog/new/page.tsx` (new): the form of steps 1 to 3. It calls `requireAdmin()`, shows the standard tag fields from `tags.ts`, and offers the existing custom tags from `listCustomTags(session)`. The ISBN field has a "This book has no ISBN" checkbox beside it. It shows an inline error for each failed field and, for a suggested age outside 0 to 21, a warning that does not block the save. Cancel (3a) is a link back to the list and calls nothing. On a typed `duplicate` result (5a), show the matching book and an "Open it" link to `/admin/catalog/[bookId]`. If the action returns `BOOK_ALREADY_EXISTS`, show the duplicate message without a link. The submit button is disabled while pending, and every entry stays in the form after a failed save.
- `src/app/(admin)/admin/access.ts` (new): `requireAdminPage()`, which redirects to sign-in with no session and calls `forbidden()` otherwise; `src/app/forbidden.tsx` is the fixed "Not authorized" page (`experimental.authInterrupts` in `next.config.ts`). `src/app/(admin)/admin/catalog/new/actions.ts` (new): `addCatalogBook`. In order (§8.2.3): `requireAdmin()`, zod validation with `buildNewBookSchema({ tags, now: now() })`, then `addBook`. The admin comes from the session, never from the request. Unknown request fields, including any `status`, are stripped by the schema. When a new book is committed, revalidate the list and redirect the form to `/admin/catalog` (step 7). The typed duplicate result keeps the form open without revalidation or redirect.
- `src/shared/catalog/normalize.ts` (new, **pure**): `normalizeCustomTag`, `normalizeIsbn`, `buildMatchKey` and `normalizeText`, with the exact steps in Key decisions. The catalog import calls the same functions.
- `src/shared/catalog/tags.ts` (new, **team-editable**, pure): the approved value lists for genre, subjects, mood, format, length and reading challenge, the accepted reading-level formats and the limits, filled from [adm-field-values.md](adm-field-values.md). One value per line, so adding a value later is a one-line change.
- `src/shared/catalog/new-book-schema.ts` (new, **pure**): `buildNewBookSchema({ tags, now })` returns the one zod schema for form and action (§8.2.5), and `ageWarning(ageMin, ageMax)` returns the 0 to 21 warning. The module has no database, clock, session, `server-only` or Node-only import: the action passes the server's `now()`, and the browser passes its own date for an early check only. The server check is the one that counts. The schema trims text, normalizes each custom tag, removes duplicates among them, then checks length and count; it normalizes the ISBN; and it returns the first failing field in form order: title, author, year, ISBN, genres, subjects, moods, format, length, age min, age max, reading challenge, reading level, custom tags (the code identifies the field, since §8.2.1 has no field slot). Within one field, "required" is checked before "format". A title or author that is empty after normalization counts as empty.
- `src/server/catalog/books.ts` (new, server-only): the only code that touches `books`. `addBook` gets its collection from one function, `booksCollection(db)` (in `books-collection.ts`, so tests can replace it), which is the test seam (see Tests). It builds the `matchKey`, sets status `draft` and `createdAt` from `now()`, generates the book ID, and runs the insert and the audit entry through the driver's `withTransaction`, which retries transient write conflicts, with `timeoutMS: 5000` on the call (the driver's client-side operation timeout; if the installed driver version lacks it, use `maxCommitTimeMS: 5000` and accept the driver's default retry window). Any error that escapes `withTransaction` goes to `classifyInsertError` (see Key decisions). `listBooksForAdmin` returns every book including blocked ones with every stored field, and is the only Catalog read that does. `listCustomTags` returns the distinct custom tags across all books, sorted. Every other Catalog read, which other designs add, excludes blocked books and omits `customTags` and `readingLevel` by projection, except `listRuleCandidates`: that Recommendation-only read may load `readingLevel` internally but returns only normalized `comparableLevels`, omitting the raw annotation and `customTags` as fixed below.
- `src/server/identity-access/sessions.ts` (PAR's file, extended): adds `requireAdmin()`, which returns `{ userId, role: "admin" }` from the Auth.js database session and refuses any other role, including a Main Parent, a Sub Parent and a child (`KD-auth-sessions`). With no session, a page redirects to sign-in and the action returns `NOT_SIGNED_IN`. With the wrong role, a page ends with HTTP 403 and a fixed "Not authorized" page that names nothing else, and the action returns `NOT_AN_ADMIN`; the pages use Next.js `forbidden()` if the installed version supports it, otherwise ask before choosing another way.
- `src/server/audit/audit-log.ts`, `src/server/lib/db.ts`, `clock.ts`, `action-result.ts` and `src/server/setup/ensure-indexes.ts` (new if not yet built, otherwise reused): the append-only audit function, the one Mongo client, the settable clock, the result helper and the idempotent index setup, which gains the two `books` indexes. [par.md](par.md) fixes only `appendAudit(tx, entry)`; this design defines the entry: `{ event, actorId, actorRole, recordId }`, with the time (`occurredAt`) set inside `appendAudit` from `now()`. As built, `event` and `occurredAt` keep the names the note-flag audit already uses.

- `src/app/(admin)/admin/reports/page.tsx` and `reports/[bookId]/page.tsx` (new): queue and report detail. Admin checks run server-side. The queue groups open reports before joining Catalog, sorts by the most recent open report (book ID breaks ties), and shows title, count and reasons. Detail shows reasons and opaque references from the report projection. Missing references are shown as unavailable. Step 3's comment display is deferred pending `OI-57`; it should render approved comment text as text once that decision is made.
- `src/app/(admin)/admin/catalog/page.tsx` (catalog list from #83): add a **Block book** button on eligible rows. It opens the shared confirmation dialog with the book and current shelf count. After a Catalog block, return to the catalog list and show the updated status.
- `src/server/administration/book-decisions.ts` (new): coordinates block, discard and warning. Each write passes one MongoDB session to the owning components. Reuse `requireAdmin`, the shared result helper, `now()`, and the Catalog and Audit interfaces from the add-content design (#108 is the pending implementation). The coordinator does not query another component's collections.
- Owners provide narrow operations: Catalog reads block metadata and conditionally blocks the book, Accounts & Family groups and closes reports, Shelf counts and deletes entries by book ID, Recommendation removes the book from stored current lists, and Notification creates the in-app warning for the report's recorded recipient. Audit appends the decision with IDs only.

- `src/app/(admin)/admin/catalog/[bookId]/page.tsx` and `actions.ts` (new): the page passes its `AdminSession` to `readBookForAdmin(session, bookId)`. The action checks its own admin session and accepts the ID, revision, fields and intent. Each catalog row has an **Edit** link to this page. Readable duplicate outcomes also link here. Reuse the Add Book field controls. The editor and catalog list present missing tags as unset, including a missing endpoint of an age band. Offer **Publish** only for a draft.
- `src/shared/catalog/new-book-schema.ts` (extended): share field parsers and normalization rules. Add Book keeps its fail-fast wrapper. The Edit wrapper collects the names of every missing required tag while continuing all checks on supplied values and required base fields. Check order of the age range only if both endpoints are present. Catalog selects policy from the stored status and submitted intent in its transaction.
- `src/server/catalog/books.ts` and `insert-error.ts` (extended): own the admin read, revision-checked edit, block revision update and audit transaction. After a duplicate-key abort, read the other Book's ID, title, author, year and status. Exclude the edited Book's own ID.
- `src/server/catalog/books-collection.ts` (extended): give the active projection complete tags. The admin reader accepts optional tag fields for draft and blocked books and handles absent values explicitly.

**Reinstate-account components.**

```mermaid
classDiagram
    direction LR
    class AccountPages {
        <<new>>
        /admin/accounts
        /admin/accounts/[kind]/[accountId]
    }
    class accountActions {
        <<new>>
        +reinstateAccount(input) ActionResult
    }
    class accountSuspensions {
        <<new, Administration, server-only>>
        +findAccountsForAdmin(query) AccountMatch[]
        +getAccountStatusForAdmin(kind, accountId) AccountStatus
        +reinstateAccount(session, input) Reinstated
        +isSuspended(kind, accountId, tx?) boolean
        +deleteChildRecords(tx, childId)
    }
    class parentAccounts {
        <<extended, Identity and Access>>
        +findParentsForAdmin(query)
        +listParentIdsForFamily(familyId, tx?)
    }
    class childAccounts {
        <<reused and extended, Accounts and Family>>
        +lockChildForWrite(tx, childId)
        +getFamilyIdForChild(childId)
        +countChildrenForFamily(familyId)
        +listChildIdsForFamily(familyId, tx)
    }
    class families {
        <<reused and extended, Accounts and Family>>
        +lockFamilyForSuspension(tx, familyId)
        +lockConsentForWrite(tx, familyId) boolean
    }
    class parentNotices {
        <<extends parent-warnings.ts, Notification>>
        +createParentNoticeInTx(tx, recipientId, notice)
        +deleteChildRecords(tx, childId)
    }
    AccountPages --> sessions
    AccountPages --> accountSuspensions
    accountActions --> sessions
    accountActions --> accountSuspensions
    accountSuspensions --> parentAccounts
    accountSuspensions --> childAccounts
    accountSuspensions --> families
    accountSuspensions --> parentNotices
    accountSuspensions --> auditLog
```

- `src/server/administration/account-suspensions.ts` (new, server-only): the only code that touches `accountSuspensions` (§8.2.4). `isSuspended(kind, accountId, tx?)` is true while the account has an open `own` record or, for a child or Sub Parent, the family's Main Parent has one (found by `parentRole: "main"`); it is the one read every sign-in check calls, for a child, a Main Parent and a Sub Parent alike (the suspend designs add it to `childMaySignIn` and the parent sign-ins). A caller inside its own transaction passes its `tx`, so the read sees the same snapshot as the family suspension lock it conflicts with. Its reads, in order, each given the caller's `tx` when it has one: (1) for every account, its open `own` record in `accountSuspensions`; if there is one, the answer is true and nothing else is read. (2) For a parent without one, `getParentForAdmin(userId, tx?)` (Identity & Access; built with reinstatement), for its parent role and family; a Main Parent stops here, false. (3) For a child without one, `getFamilyIdForChild(childId, tx?)` (Accounts & Family; built, `src/server/accounts-family/child-accounts.ts:313`, already with an optional `tx`). (4) For a Sub Parent or a child, the family's Main Parent is found in `accountSuspensions` itself: an open `own` record with that `familyId` and `parentRole: "main"` (the `{ familyId: 1, parentRole: 1, state: 1 }` index, Data model). It reads no Main Parent `users` document, so a family with no such record, whatever the state of its Main Parent's account, gives false. An account that step 2 or 3 does not find is not suspended (Open questions & risks). `getAccountStatusForAdmin` returns each open record separately (API contract). `reinstateAccount` runs steps 6 and 7, with the 2c guard, in one `withTransaction` (Key decisions). `deleteChildRecords(tx, childId)` deletes the child's records in `UC-PAR-delete-kid-account`'s transaction (§8.2.8).
- As built for the pages: `getAccountStatusForAdmin` also returns `mainParentSuspended` for a child or Sub Parent, so the page tells 2c from the other reasons it offers no button; the consent check for PRE-2 reuses `isConsentConfirmed` (Accounts & Family); `getParentNameForFamily(familyId, userId)` (Identity & Access, family-scoped) gives the notification page a parent's name and role; the suspension reason is shown through `suspensionReasonLabel` (suspend-parent-account's labels, otherwise as stored); each page returns one view component (`account-lookup.tsx`, `account-detail.tsx`, `notice-list.tsx`), as the parent book pages do.
- As built for the pages, after the review of #206: the confirmation never says nothing changed when it cannot know. A call that fails in the browser says the outcome is unknown, and after `OUTCOME_UNKNOWN`, `SUSPENSION_CHANGED` or `NOT_SUSPENDED` Confirm becomes **Reload page** (`needsReloadAfter` in `src/shared/administration/reinstatement.ts`). The account page and the lookup check a child ID with `z.uuid()`, as the action does. A failed status read on the account page shows a message with an error ID under the back link, as the lookup's failed search does, and logs no account ID. `listParentWarnings` is now `listParentNotices` and returns every kind, which the notifications page words; the false-report-only filter added in the review of #206 is gone.
- As built for the pages, after the review of #218: the lookup posts to a server action, `findAccounts` (session and role, then zod, then Administration, §8.2.3), through `useActionState`, so the query travels in a POST body, before hydration too, and never in the URL, browser history or request logs (§8.2.7); the page reads no `searchParams`. A failed search is `LOOKUP_FAILED` with an error ID. Every admin page renders `AdminHeader`, which shows Sign out (§8.2.12) through the parent's `SignOutButton` with `signOutAdmin`; it ends only the admin's own session, as `signOutParent` does. The account paths move to `accounts/paths.ts` so the client form can link to them; `access.ts` re-exports them.
- `src/app/(admin)/admin/accounts/page.tsx` (new): the lookup of step 1. One search box and no list of all accounts. A query matches exactly, ignoring case and surrounding spaces: an account reference, or a parent's email, username or full name. A parent match shows the parent's name, email, username, Main or Sub, status and the number of child accounts in the family (`BR-admin-limited-view`), never the children's IDs. A child's account reference shows that account's status only, never its parents (`UC-ADM-view-usage-stats` 8b, `OI-89`). No match: "No account matches" (1a).
- `src/app/(admin)/admin/accounts/[kind]/[accountId]/page.tsx` (new): step 2. `kind` is `child` or `parent`; any other value, or an unknown account, is `notFound()` (1a). Layout (§8.2.12): the admin shell; one back link, "← Back to" the account lookup `/admin/accounts` (step 1), its one fixed page, however the admin arrived, including from a Sub Parent's link to its Main Parent's page (the lookup's name in the glossary's terms is open, Open questions & risks); the page's one action button in the main slot of its action row. It shows the status and each open suspension on its own line: **Suspended on its own**, with the reason and date, and **Suspended with the Main Parent**, with the reason and date copied into that record. For a child that line names no parent and links nowhere, so the child's ID is never shown with a way to its parents (`UC-ADM-view-usage-stats` 8b, `OI-89`); for a Sub Parent it links to the Main Parent's page. For a Main Parent it also shows how many family accounts are suspended with it and how many of those also carry their own suspension, as counts only. The **Reinstate account** button appears only when the account has its own open suspension, for a child or Sub Parent the Main Parent has none, and for a child the family's consent is confirmed and not revoked. Otherwise an active account shows its status (2a), and a child or Sub Parent whose Main Parent is suspended shows that it can be reinstated only after the Main Parent is (2c). The confirmation (steps 4 and 5) is a pop-up over this page (§8.2.12), a client component with no back link, whose title is its heading and whose action row is at its bottom, Confirm on the right and Cancel on the left; Escape and a tap outside count as Cancel. It has no outcome screen: on `ok` it closes and the page shows the new status (step 8). Its content: the three reasons as radio buttons with none chosen, Confirm disabled until one is (5b), and Cancel, which closes it and calls nothing (5a). With `escalationOpen`, it also shows the warning and a checkbox, and Confirm stays disabled until it is ticked (2b). For a Main Parent it states that the accounts suspended with it are reinstated too, and that any of them with a suspension of its own stays suspended (POST-5). For a child whose family's consent is revoked, the page says the account cannot be reinstated while consent is revoked and offers no button (PRE-2, `OI-91`).
- `src/app/(admin)/admin/accounts/actions.ts` (new): `reinstateAccount`. In order (§8.2.3): `requireAdmin()`, zod validation, then Administration. The admin comes from the session, never the request. Success revalidates the detail page, which then shows the new status (step 8).
- `src/server/notification/parent-warnings.ts` (extended): `createParentNoticeInTx(tx, recipientId, notice)` saves a notice of a given `kind`, and the existing `createParentWarningInTx` becomes the `false-report-warning` kind. `listParentWarnings` returns `kind`, `childId`, `subjectParentId` and `reason`. `deleteChildRecords(tx, childId)` (new) deletes the notices that carry the child's ID, and joins `UC-PAR-delete-kid-account`'s transaction beside the other components' (§8.2.8). `src/app/(parent)/parent/notifications/page.tsx` (extended) shows each kind's text (Key decisions).
- `src/server/identity-access/parent-accounts.ts` (extended): `findParentsForAdmin(query)`, an exact match that projects only the user ID, name, email, username, parent role and family ID; `listParentIdsForFamily(familyId, tx?)`, returning each parent's ID and role; `getParentForAdmin(userId, tx?)` (built with reinstatement; the suspend-parent-account design below names it), one parent's family and role, which `isSuspended`, the account page and the action need first. `src/server/accounts-family/child-accounts.ts`: `lockChildForWrite` and `getFamilyIdForChild` (reused), `countChildrenForFamily(familyId)` (new, a count only, for the admin page) and `listChildIdsForFamily(familyId, tx)` (new, internal child IDs only, for `UC-ADM-suspend-parent-account`; never shown to the admin). `src/server/accounts-family/families.ts`: `lockConsentForWrite(tx, familyId)` (reused, #178) and `lockFamilyForSuspension(tx, familyId)` (new), an unconditional `$inc` of `suspensionWriteVersion` on the family's Consent Record, whatever its consent state, so every parent's suspension and every child's or Sub Parent's reinstatement in a family writes one shared document (Key decisions). `src/server/audit/audit-log.ts` (extended): the `account.reinstated` event and its validator branch.
- Not changed here: `childMaySignIn`, the parent sign-in, `requireParent` and `requireChild`. Reinstatement needs nothing from them, since closing an account's last open record makes `isSuspended` false at the next sign-in, and it creates no session.

**Suspend-parent-account components.** The reinstate components above are reused; only what this use case adds is shown.

```mermaid
classDiagram
    direction LR
    class accountActions {
        <<extended>>
        +suspendParentAccount(input) ActionResult
    }
    class accountSuspensions {
        <<extended, Administration, server-only>>
        +suspendParentAccount(session, input) Suspended
        +getAccountStatusForAdmin(kind, accountId) AccountStatus
        +isSuspended(kind, accountId, tx?) boolean
    }
    class families {
        <<reused, Accounts and Family>>
        +lockFamilyForSuspension(tx, familyId)
    }
    class childAccounts {
        <<extended, Accounts and Family>>
        +createChild() FAMILY_SUSPENDED
        +childMaySignIn(childId) boolean
        +lockChildForWrite(tx, childId) boolean
    }
    class signIn {
        <<extended, Identity and Access>>
        +signInMainParent() ACCOUNT_SUSPENDED
        +signInChildAccount()
    }
    class sessionsAndCredentials {
        <<extended, Identity and Access>>
        +deleteSessionsOfUser(userId, tx)
        +endChildSessions(childId, tx?)
    }
    class parentNotices {
        <<extended, Notification>>
        +createParentNoticeInTx(tx, recipientId, notice)
        +latestSuspensionNotice(recipientId)
        +listFalseReportWarningDates(parentId)
    }
    accountActions --> accountSuspensions
    accountSuspensions --> families
    accountSuspensions --> childAccounts
    accountSuspensions --> sessionsAndCredentials
    accountSuspensions --> parentNotices
    accountSuspensions --> auditLog
    signIn --> accountSuspensions
    childAccounts --> accountSuspensions
```

- `src/server/administration/account-suspensions.ts` (extended): `suspendParentAccount(session, input)` runs steps 6 and 7 in one `withTransaction`, then the after-commit session sweep (Key decisions). For a parent, `getAccountStatusForAdmin` also returns Main or Sub, the family's child-account count, the false-report warning dates, and which suspensions are open (own, with the Main Parent, or both). `isSuspended(kind, accountId, tx?)` is true for an open own suspension, or, for a child or a Sub Parent, while the family's Main Parent has an open own suspension.
- `src/app/(admin)/admin/accounts/[kind]/[accountId]/page.tsx` (extended): for a parent, the step 2 facts and **Suspend parent account**, offered unless the parent has an open own suspension (2a), in the action row's main slot, where **Reinstate account** never shows at the same time, since it needs that open own suspension. The page keeps the reinstate design's back link, and the confirmation is the same pop-up (§8.2.12): the three reasons as radio buttons with none chosen and Confirm disabled until one is (5b); for a Main Parent the 4a warning, stating "N child accounts and the Sub Parent" as counts, and a second checkbox. The page reads the family's parents through `listParentIdsForFamily`, so the warning names a Sub Parent only when the family has one; the counts are those at page load; Cancel closes it and calls nothing (5a).
- `src/app/(admin)/admin/accounts/actions.ts` (extended): `suspendParentAccount`. In order (§8.2.3): `requireAdmin()`, zod validation, then Administration. The admin comes from the session.
- `src/server/accounts-family/families.ts` (reused): `lockFamilyForSuspension(tx, familyId)`, the reinstate design's family suspension lock, which the suspension of a Main or a Sub Parent takes as its first write. It is an update, never an upsert, so it never creates a Consent Record; when it matches nothing the suspension returns `SUSPEND_FAILED` and writes nothing. The suspension does not call `lockConsentForWrite` (Key decisions).
- `src/server/accounts-family/child-accounts.ts` (extended): `createChild` reads `isSuspended("parent", parent.userId, tx)` inside its transaction, after its Consent Record write, and refuses with `FAMILY_SUSPENDED`, storing nothing ([PAR design](par.md)). `childMaySignIn` adds `!isSuspended("child", childId)`. `lockChildForWrite` and the reinstate design's `listChildIdsForFamily` are reused.
- `src/server/identity-access/sign-in.ts` (extended): after a correct password, `signInMainParent` refuses a suspended parent with `ACCOUNT_SUSPENDED`, whose message is `latestSuspensionNotice`'s notice or, when it returns none (a Main Parent suspended another way), the fixed "Your account has been suspended."; after creating the session it checks again and, if the parent is now suspended, deletes the session it created and returns `ACCOUNT_SUSPENDED` with the same message as the first check. `src/server/identity-access/child-sign-in.ts` (extended): the same check again after the child's session transaction commits.
- `src/server/identity-access/sessions.ts` (reused): `deleteSessionsOfUser` for parents, in the transaction and in the sweep. `src/server/identity-access/child-credentials.ts` (extended): `endChildSessions(childId, tx?)` (new; not in `src/`), split out of the built `deleteChildSignIn(tx, childId)` (`child-credentials.ts:86`), whose middle part finds the child's `users` document, deletes that user's sessions and, through `deleteChildSessionEndsInTx` (`child-sessions.ts:172`), their `childSessionEnds` records. `deleteChildSignIn` calls it before deleting the `users` document, which it needs to find the sessions, so its behaviour is unchanged.
- `src/server/identity-access/parent-accounts.ts` (extended): the reinstate design's `listParentIdsForFamily(familyId, tx?)`, returning each parent's role, and `getParentForAdmin(userId, tx?)` (role, parent role, family), which `isSuspended` reads for every parent with no open own suspension. It returns a user only when `role` is `"parent"` and `parentRole` is `"main"` or `"sub"`; anything else (an admin, a child's user, no document) is none, which `suspendParentAccount` returns as `ACCOUNT_NOT_FOUND`, so this path cannot suspend a child or an admin.
- `src/server/notification/parent-warnings.ts` (extended): the `account-suspended` kind, `latestSuspensionNotice(recipientId)` for the sign-in refusal, which returns the recipient's newest `account-suspended` notice whose `subjectParentId` is the recipient and which was created at or after the `suspendedAt` of the recipient's open own suspension, or none, and `listFalseReportWarningDates(parentId)` for step 2. `src/server/audit/audit-log.ts` (extended): the `account.suspended` event.

## Sequence

### UC-ADM-add-content: add a book to the catalog

```mermaid
sequenceDiagram
    actor A as Admin
    participant UI as Add Book page
    participant ACT as addCatalogBook
    participant IA as Identity & Access
    participant CAT as Catalog
    participant DB as Database
    A->>UI: Tap "Add Book" (step 1)
    UI->>IA: requireAdmin()
    alt not an admin (1a)
        UI-->>A: 403 Not authorized, nothing else shown
    end
    UI->>CAT: listCustomTags(session)
    UI-->>A: Form with standard tag fields and existing custom tags (step 2)
    alt Admin cancels (3a)
        Note over UI: No server call, nothing saved
    end
    A->>UI: Enter details, choose tags, add custom tags, submit (step 3)
    UI->>ACT: addCatalogBook(fields)
    ACT->>IA: requireAdmin()
    alt not an admin (1a)
        ACT-->>UI: NOT_AN_ADMIN
    end
    ACT->>ACT: Validate with buildNewBookSchema({ tags, now() }), normalize custom tags and ISBN (step 4)
    alt a field fails (4a, 4b, 4c, 4e, 4f, 4g, 4h)
        ACT-->>UI: The field's error code
    end
    ACT->>CAT: addBook(session, input)
    CAT->>DB: withTransaction (retries transient conflicts, 5 s limit)
    CAT->>DB: Insert book as draft; the unique indexes are the check (steps 5, 6)
    CAT->>DB: Append audit entry catalog.book_added, IDs only (step 6, POST-3)
    alt duplicate key, error 11000 (5a)
        DB-->>CAT: abort
        CAT->>DB: Read the matching book by the error's keyPattern, outside the transaction
        CAT-->>ACT: Typed duplicate with matching Book, or BOOK_ALREADY_EXISTS without a link
    else any other failure (6a)
        DB-->>CAT: abort
        CAT-->>ACT: SAVE_FAILED
    end
    CAT->>DB: Commit
    CAT-->>ACT: book ID
    ACT-->>UI: ok
    UI->>CAT: listBooksForAdmin(session)
    UI-->>A: Catalog list showing the new book as draft (step 7)
```

Step 4a's required fields and step 4d are in the schema: 4d is not an error, because a custom tag that matches an existing one after normalization is simply stored as that one tag, and the form's existing-tag list is what "offers the existing tag". Step 4i is a warning in the form only; the server never rejects an age for being outside 0 to 21.

### UC-ADM-block-content: block a catalog book

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Admin pages
    participant ADM as Administration
    participant Owners as Data owners
    Admin->>UI: Open reported books (1)
    UI->>ADM: Load grouped open reports (2)
    ADM->>Owners: Read report groups and catalog titles (2)
    ADM-->>UI: Newest first, or empty (2, 2a)
    Admin->>UI: Open a reported book (3)
    UI->>ADM: Load report detail (3)
    ADM-->>UI: Reasons and opaque references (3, comments pending OI-57)
    Admin->>UI: Choose Block book (4)
    UI->>ADM: Request block preview (5)
    ADM-->>UI: Current shelf count, impact and reason choices (5)
    Admin->>UI: Choose reason and confirm (6)
    UI->>ADM: Request confirmed block (7)
    ADM->>Owners: Block, remove current list and shelf entries, close open reports, append audit (7)
    Owners-->>ADM: Transaction commits (7)
    ADM-->>UI: Show blocked and return to reported books (8)
```

The catalog entry point joins at step 5 (1a). Cancellation calls no write. Warn and discard use their own confirmations and return to report detail and the queue respectively (3a, 4a).

### UC-ADM-edit-content: Edit a catalog book

```mermaid
sequenceDiagram
    actor Admin
    participant Page as Catalog editor
    participant Action as Server action
    participant CAT as Catalog
    participant Audit
    Admin->>Page: 1–2 Open Edit
    Page->>CAT: 2 Read admin-authorized fields, status and revision
    CAT-->>Page: 2 Return stored Book view
    Admin->>Page: 3 Edit, then Save or Publish
    Page->>Action: 4 Submit ID, revision, fields and intent
    Action->>CAT: 4–5 Authorize, validate and compare revision
    CAT->>CAT: 5 Conditionally update the Book and status
    CAT->>Audit: 5 Append edit audit in the same transaction
    CAT-->>Action: 5 Return committed Book view
    Action-->>Page: 6 Show updated values and status
```

```mermaid
stateDiagram-v2
    Draft --> Active: 5 Publish complete book
    Active --> Draft: 4c Confirm removal of required tags
    Draft --> Blocked: UC-ADM-block-content 7
    Active --> Blocked: UC-ADM-block-content 7
    Blocked --> Draft: UC-ADM-unblock-content
```

### UC-ADM-reinstate-account: reinstate a suspended account

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Admin pages
    participant ADM as Administration
    participant Owners as Identity and Access, Accounts and Family
    participant N as Notification
    Admin->>UI: Search by account reference, or a parent's name, username or email (1)
    UI->>ADM: findAccountsForAdmin(query) (1)
    ADM-->>UI: Matches with status, or none (1, 1a)
    Admin->>UI: Open an account (2)
    UI->>ADM: getAccountStatusForAdmin(kind, accountId) (2)
    ADM-->>UI: Each open suspension, own or with the Main Parent (2, 2a, 2b, 2c)
    Admin->>UI: Reinstate account (3)
    UI-->>Admin: Reason choices and Confirm (4)
    Admin->>UI: Choose a reason and confirm (5)
    UI->>ADM: reinstateAccount (5)
    opt A child or Sub Parent account
        ADM->>Owners: lockFamilyForSuspension, the first write (6)
    end
    opt A child account
        ADM->>Owners: lockChildForWrite, then lockConsentForWrite: refuse if consent is revoked (6, PRE-2)
    end
    opt A child or Sub Parent account
        ADM->>ADM: Refuse while the Main Parent is suspended (2c)
    end
    ADM->>ADM: Close the account's own suspension, conditional on the one shown (6)
    opt A Main Parent
        ADM->>ADM: Close every open suspension with this Main Parent (6, POST-5)
    end
    ADM->>Owners: The family's parent IDs (7)
    ADM->>N: One notice per parent, in the same transaction (7)
    ADM->>ADM: Append an audit entry per closed suspension, commit (6)
    ADM-->>UI: The new status (8)
```

```mermaid
stateDiagram-v2
    state "Suspended on its own" as Own
    state "Suspended with the Main Parent" as WithMain
    state "Suspended both ways" as Both
    [*] --> Active
    Active --> Own: own suspension
    Active --> WithMain: Main Parent suspended
    Own --> Both: Main Parent suspended
    WithMain --> Both: own suspension
    Own --> Active: reinstate-account, only while the Main Parent is not suspended
    WithMain --> Active: Main Parent reinstated (POST-5)
    Both --> Own: Main Parent reinstated (POST-5)
```

A child or Sub Parent account moves through all four states. A Main Parent has only Active and Suspended on its own. Cancelling (5a) calls nothing. 1a, 2a, 2b and 2c stop at the pages, and the action checks each again (API contract). Revoked consent is a separate state this use case does not change, and a child in it cannot be reinstated (PRE-2, `OI-91`).

### UC-ADM-suspend-parent-account: suspend a parent account

```mermaid
sequenceDiagram
    actor Admin
    participant UI as Admin pages
    participant ADM as Administration
    participant IA as Identity and Access
    participant AF as Accounts and Family
    participant N as Notification
    Admin->>UI: Search by account reference, parent name, username or email (1)
    UI->>ADM: findAccountsForAdmin(query) (1, 1a)
    Admin->>UI: Open a parent account (2)
    UI->>ADM: getAccountStatusForAdmin("parent", id) (2)
    ADM->>AF: The family's child-account count (2)
    ADM->>N: False-report warning dates (2)
    ADM-->>UI: Status, Main or Sub, child count, warnings (2, 2a)
    Admin->>UI: Suspend parent account (3)
    UI-->>Admin: Reasons and the accounts affected; Main: second confirmation (4, 4a)
    Admin->>UI: Choose a reason and confirm (5)
    UI->>ADM: suspendParentAccount (5)
    ADM->>IA: The parent's role and family, in the transaction (6)
    ADM->>AF: lockFamilyForSuspension, the first write (6)
    ADM->>AF: Main only: the child IDs, lockChildForWrite for each; skip a child it does not match (6)
    ADM->>IA: Main only: the Sub Parent's ID (6)
    ADM->>ADM: Insert the own suspension, then the with-main-parent ones (6)
    ADM->>IA: Delete every affected session (6)
    ADM->>N: Notices to the suspended parent and the other parent (7)
    ADM->>ADM: Append account.suspended, commit (6, 7)
    ADM->>IA: After the commit: delete the affected users' sessions again (6)
    ADM-->>UI: Suspended (8)
```

Each suspension document goes from `open` to `closed`; an account is suspended while `isSuspended` is true. Cancelling (5a) calls nothing. 1a, 2a, 4a and 5b stop at the page, and the action checks each again (API contract).

## Screens

### Admin page navigation (as built, #216)

Every admin page renders `AdminHeader` after its admin check (§8.1, §8.2.12). There is no admin home yet, so the Catalog `/admin/catalog` is the admin's start page.

| Page | Back link |
|---|---|
| Catalog `/admin/catalog` | None (start page) |
| Account lookup `/admin/accounts` | None (start page) |
| Add a book `/admin/catalog/new` | ← Back to Catalog |
| Reported books `/admin/reports` | ← Back to Catalog |
| An account's page `/admin/accounts/[kind]/[accountId]` | ← Back to account lookup |
| A reported book `/admin/reports/[bookId]` | By entry screen, below |

**Named exceptions to §8.2.12 on the reported-book page.** These hold only for `/admin/reports/[bookId]`:

- **Two entry screens, each with its own fixed back target.** Blocking from the Catalog (block-content 1a) and reviewing a reported book (steps 1 to 3) are two screens of `UC-ADM-block-content` on one route. The existing `entry` value picks the screen: `?from=catalog` is the Catalog screen, and anything else is the reported-books screen. The Catalog screen goes back to the Catalog and the reported-books screen to Reported books. Its back link and every form's **Cancel** go to the same target. `entry` names one of two screens and is not a general `from` parameter: no other page reads it, and it never carries a path.
- **More than one action row.** The reported-books screen has one decision form, with its own action row, for each open report (**Warn parent**) and for the book (**Block book**, and **Discard reports** or **Close as blocked**).

**Button styles.** **Block book** is styled danger, since it removes the book from every shelf and list (§8.2.12). **Discard reports** stays primary, because the reports are kept with status `discarded` and nothing is deleted. **Warn parent** and **Close as blocked** are primary.

### Edit a Catalog Book (UC-ADM-edit-content)

`/admin/catalog/[bookId]` uses the admin `Shell` and `AppHeader` with **Sign out**. Its
`BackLink` always says **← Back to Catalog** and opens `/admin/catalog`, including
when the admin arrived from a duplicate result. The heading is **Edit a catalog book**.
Show the book's current status above the existing Add Book fields. Load the existing custom tags with
`listCustomTags(session)`, prefill the book's tags, and start **This book has no ISBN**
checked only when the stored book has no ISBN. Only admins see this editor. The child-facing display rules and child-data privacy notice placement
do not apply to this screen (§8.2.11 and §8.2.12).

The form ends with one shared `ActionRow`. **Cancel** is on the left and returns to
the Catalog without saving. For a draft, **Save** and **Publish** are grouped in the
right slot, with Publish styled as the primary action. Pressing Enter in a form field
uses Save. Publishing requires activating **Publish**. For active and blocked books,
**Save** is the sole right-hand action. The row follows §8.2.12 at widths below
360 px, with Cancel above the main slot to match the Tab order and the main buttons wrapping when needed. A
`PUBLISH_INCOMPLETE` result names all missing tags and leaves the form open.

For a stale edit (5a), show a **This book changed** notice above the form. Show the
current status and values separately from the admin's attempted values. Preserve the
attempted fields, but do not resubmit them against the newer revision until the admin
explicitly reviews the current values and chooses **Continue editing**. That choice
uses the returned revision and status and applies the corresponding button rules. It
does not save anything or carry over an earlier return-to-draft confirmation.

For a duplicate (4b), show a **This book already exists** message above the form and
keep the attempted values. If the existing book summary is available, show its title
and author with **Open it** linking to its editor. For `BOOK_ALREADY_EXISTS` without
a summary, show the same message without a link.

```text
+------------------------------------------------------+
| BookBuddies                               [Sign out] |
+------------------------------------------------------+
| ← Back to Catalog                                    |
| Edit a catalog book                                  |
| Status: Draft                                        |
| Title, author, year, ISBN and tags                     |
| [Cancel]                              [Save] [Publish]|
+------------------------------------------------------+
```

An active Save that returns `confirm-draft` opens the shared `Popup` over the editor
(4c). Its heading is **Return to draft?**. It lists the missing tags and explains
that the book disappears from recommendations and search until published again. In
the pop-up's `ActionRow`, **Cancel** is on the left and **Return to draft** on the
right submits the explicit Confirm intent. Before submission, Escape, tapping outside
and Cancel close only the pop-up, preserve the form and return focus to Save without a write.
Activating **Return to draft** closes the pop-up and submits once. While pending,
the editor shows and announces **Returning to draft…** near Save and disables Save
and Publish to prevent duplicate submissions. A confirmed save shows the updated
Draft status. A stale result moves focus to the comparison notice (5a). Invalid input
moves focus to the first invalid field, or to the error message for a form-level error.
A duplicate moves focus to the duplicate message (4b). Preserve attempted values on
these refusals and clear the old warning. A new confirmation requires a new Save.
If the commit outcome is unknown, follow the reload instruction instead of retrying.
The editor's BackLink stays on the page. The pop-up has none.

```text
+------------------------------------------------------+
| Return to draft?                                     |
| Missing required tags                                |
| This book will disappear from recommendations and    |
| search until it is published again.                   |
| [Cancel]                           [Return to draft] |
+------------------------------------------------------+
```

## API contract

| Endpoint or job | Caller (who may) | Request | Success | Errors, by extension |
|---|---|---|---|---|
| Page `/admin/catalog` (UC-ADM-add-content step 7) | A signed-in admin | None | Every book with every stored field | Not an admin: HTTP 403, "Not authorized" (1a). No session: redirect to sign-in |
| Page `/admin/catalog/new` (UC-ADM-add-content steps 1 to 3) | A signed-in admin | None | The form, the approved tag lists, the existing custom tags | Same |
| Server action `addCatalogBook` (UC-ADM-add-content) | A signed-in admin; the admin comes from the session | Title, author, year, ISBN (or the "no ISBN" box ticked), genres, subjects (or none), moods, format, length, age min, age max, reading challenge, reading level (or none), custom tags (or none) | `ok` with the new book's ID, or the typed duplicate outcome (5a). The status is not in the request and is always `draft` | 1a: `NOT_SIGNED_IN`, `NOT_AN_ADMIN`. 4a: `TITLE_REQUIRED`, `AUTHOR_REQUIRED`, `YEAR_REQUIRED`, `TAG_REQUIRED` (the message names the field). 4b: `INVALID_TAG` (the message names the list). 4c: `INVALID_YEAR`, `INVALID_AGE_RANGE` (min above max only), `INVALID_READING_LEVEL`. 4e: `INVALID_CUSTOM_TAG`. 4f: `INVALID_ISBN`. 4g: `TOO_MANY_CUSTOM_TAGS`. 4h: `ISBN_CHOICE_REQUIRED`. 5a: `BOOK_ALREADY_EXISTS` if a Catalog uniqueness collision is known but the matching summary cannot be fetched. 6a: `SAVE_FAILED`, whose `errorId` field (the shared helper's, §8.2.1) carries an error ID, nothing stored. Also `TITLE_TOO_LONG`, `AUTHOR_TOO_LONG` and `INVALID_AGE` (a negative or non-whole age), added during the build. 3a, 4d and 4i are not errors |
| Reported books pages `/admin/reports` and `/admin/reports/[bookId]` (block-content 1–3) | Admin | Book ID for detail | Grouped queue or report detail. Detail includes the book's current status and existing block reason when blocked. | Signed out or non-admin refused (§8.1). Unknown book: not found. Empty queue: empty state (2a). Read failure: retry message. |
| Block preview (4–5, 1a) | Admin | Book ID and entry point | Title, status, current shelf entry count and reason choices. An already blocked book returns its recorded reason and, on the reports path, offers **Close as blocked**. Read only. | Unknown book or read failure: no confirmation. A blocked catalog book shows its recorded status and reason. |
| `blockCatalogBook` (7, 1a, 4b) | Admin | Book ID, entry point and confirmation. Decision is either **Block book** with a reason or **Close as blocked** without a reason (reports path only). | `BLOCKED` or `ALREADY_BLOCKED` with the stored status and reason. Only the reports path closes open reports. | `BOOK_NOT_FOUND`, `NO_OPEN_REPORTS` if the reports path lost its last report before a new block, `INVALID_REASON`, `CONFIRMATION_REQUIRED`, or `BLOCK_FAILED`. If the book is no longer blocked when **Close as blocked** is submitted, return `BOOK_STATUS_CHANGED` and refresh the preview. |
| `discardBookReports` (4a) | Admin | Book ID and confirmation | Closes still-open reports as discarded and returns to the queue. An empty repeat is a no-op. | `BOOK_NOT_FOUND`, `CONFIRMATION_REQUIRED`, `REPORT_DECISION_FAILED`. |
| `warnReportingParent` (3a) | Admin | Book ID, report ID and confirmation | Discards that open report and saves one in-app warning for its reporter. | `REPORT_NOT_OPEN` for stale or mismatched report, `REPORTER_UNAVAILABLE` if the recipient is gone, `CONFIRMATION_REQUIRED`, or `REPORT_DECISION_FAILED`. |
| Page `/admin/catalog/[bookId]` (edit 1–2) | Admin | Book ID | Current admin Book view and revision | Existing admin access guard or 404. |
| `editCatalogBook` (edit 3–6) | Admin; actor comes from session | Book ID, revision, editable fields, Save, Publish or Confirm return to draft | Typed outcomes in Key decisions | `NOT_SIGNED_IN`, `NOT_AN_ADMIN`, `INVALID_INPUT`, existing field codes, `PUBLISH_INCOMPLETE` naming all missing tags, `INVALID_INTENT`, `BOOK_NOT_FOUND`, `BOOK_ALREADY_EXISTS` when the duplicate summary is unavailable, `SAVE_FAILED` or `SAVE_OUTCOME_UNKNOWN`; §8.2.1 code/message shape. |
| Page `/admin/accounts` (reinstate-account 1) | Admin | `q`, trimmed, 1 to 254 characters | Parent matches with name, email, username, Main or Sub, status and the number of child accounts; an account reference match with that account's kind and status only, never its parents | Signed out or non-admin refused (§8.1). No match: "No account matches" (1a). Read failure: retry message with an error ID |
| Page `/admin/accounts/[kind]/[accountId]` (2) | Admin | `kind` (`child` or `parent`) and the account ID | Status and each open suspension: its own (ID, reason, `suspendedAt`, `escalationOpen`) and with the Main Parent (reason, `suspendedAt`; for a Sub Parent also the Main Parent's account reference, for a child no parent field). For a Main Parent, the counts of accounts suspended with it and of those also suspended on their own. Never a nickname, age or grade | Unknown kind or account: not found (1a). Active: no **Reinstate account** (2a). Main Parent suspended: the 2c message and no button |
| `reinstateAccount` (4 to 8) | Admin; the admin comes from the session | `accountKind`, `accountId`, `suspensionId` (the own suspension the page showed), `reason` (`suspension-in-error`, `resolved-with-parent` or `other`), `confirmed`, `escalationAcknowledged` | `ok` with the account's new status: `active`, or for a Main Parent `active` with the number of accounts that stay suspended on their own | `NOT_SIGNED_IN`, `NOT_AN_ADMIN`. `ACCOUNT_NOT_FOUND` (1a, including a child deleted meanwhile). `MAIN_PARENT_SUSPENDED` (2c, checked inside the transaction). `CONSENT_NOT_CONFIRMED` (PRE-2: a child whose family's consent is revoked, checked inside the transaction). `NOT_SUSPENDED` with the current status (2a, including another admin reinstating first). `SUSPENSION_CHANGED` when the open own suspension is not `suspensionId`. `ESCALATION_CONFIRMATION_REQUIRED` (2b). `REASON_REQUIRED` (5b). `CONFIRMATION_REQUIRED`. `REINSTATE_FAILED` with an error ID in the message (6a, and any unexpected error in the action, which never throws). `OUTCOME_UNKNOWN` with an error ID when the commit's outcome is unknown: the reinstatement may have applied, so the message asks the admin to reload the page and does not say nothing was changed. A failed page revalidation after a commit is logged and the result stays `ok`. As built, the zod check maps each malformed field to one of these: an unknown kind or an ID that does not fit it is `ACCOUNT_NOT_FOUND`, a reason off the list is `REASON_REQUIRED`, and a malformed `suspensionId` is `SUSPENSION_CHANGED` |
| Page `/admin/accounts/parent/[accountId]` (suspend-parent-account 2) | Admin | The parent's user ID | Status, with the own and with-main-parent suspensions shown separately; Main or Sub; the family's child-account count; the false-report warning count and dates. Never a child ID, nickname, age or grade | Unknown account: not found (1a). Own suspension open: no **Suspend parent account** (2a) |
| `suspendParentAccount` (4 to 8) | Admin; the admin comes from the session | `parentId`, `reason` (`repeated-false-reports`, `misuse` or `other`), `confirmed`, `familyConfirmed` (required for a Main Parent) | `ok` with `{ status: "suspended", accountsSuspended }` | `NOT_SIGNED_IN`, `NOT_AN_ADMIN`. `ACCOUNT_NOT_FOUND` (1a). `ALREADY_SUSPENDED` (2a, including a second admin acting at the same time). `FAMILY_CONFIRMATION_REQUIRED` (4a). `REASON_REQUIRED` (5b). `CONFIRMATION_REQUIRED`. `SUSPEND_FAILED` with an error ID (6a) |
| Parent sign-in (existing, `signInMainParent`) | Anyone | Unchanged | Unchanged | New: `ACCOUNT_SUSPENDED`, only after a correct password; the message is the parent's newest `account-suspended` notice about its own suspension created at or after the open suspension's `suspendedAt` (`latestSuspensionNotice`), or the fixed "Your account has been suspended." when there is none (POST-2, POST-4) |
| Child sign-in (existing, `signInChildAccount`) | Anyone | Unchanged | Unchanged | The existing `ACCOUNT_UNAVAILABLE` also covers a suspended child |
| `createChildAccount` (existing, [PAR](par.md)) | Main Parent | Unchanged | Unchanged | New: `FAMILY_SUSPENDED`, nothing stored, when the parent's suspension commits during the request |

Adding a book reaches no parent or child screen. A block changes what they see on the next load. After warning a parent, the admin returns to the book's report detail. If that was the last report, the detail shows no open reports and a link back to the queue.

## Key decisions

**The duplicate check is the unique indexes, not a read before the insert.** Steps 5 and 6 are one insert against a unique `matchKey` and a unique ISBN-13. Rejected: "check, then insert", which lets two admins add one book at the same moment and leaves two copies (`DI-book-id`, `FR-ADM-catalog`).

**A duplicate-key error is told apart from every other failure by one classifier.** `addBook` runs inside `withTransaction`, so a transient write conflict is retried by the driver and never reaches the classifier. `classifyInsertError` then classifies MongoDB error 11000 as a duplicate-key collision and returns `SAVE_FAILED` for other errors, with no further retry. For 11000 it reads the matching book outside the transaction: by the field in the error's `keyPattern`, and if `keyPattern` names both fields or neither, ISBN first (when the new book has one), then `matchKey`. A readable match produces the typed `duplicate` result below, including for the loser of a concurrent add. If the matching summary is unavailable, return `BOOK_ALREADY_EXISTS`. Rejected: treating a write conflict as a failure, which would report a duplicate as a save error.

**A known duplicate has a typed no-write outcome.** Add and Edit return a found duplicate in the typed no-write `duplicate` outcome with the other Book's ID and safe summary. Show the matching Book and its `/admin/catalog/[bookId]` link, without reporting a save. If its summary is unavailable, return `BOOK_ALREADY_EXISTS` through the ordinary §8.2.1 error shape and show the duplicate message without a link. Unexpected failures retain the standard error ID.

**A blocked or draft book counts as a duplicate.** The indexes cover every status. Rejected: ignoring blocked books, which would let an admin re-add a blocked book as a new one and bypass the block (`SAF-child-content`).

**`seriesName` is an optional field that the catalog import fills from the seed spreadsheet's "Series name (optional)" column.** It is absent, never an empty string, when the cell is empty. The child's shelf reads it (`design/shlf.md`, `getBooksForShelf`). The add form does not offer it, because `UC-ADM-add-content`'s data table does not list it; the Edit form preserves its imported value without making it editable. It takes no part in `matchKey` or the ISBN check, so it cannot cause a duplicate.


**The ISBN is optional, stored as ISBN-13 digits only, and omitted when there is none.** `normalizeIsbn` strips hyphens and spaces, validates the check digit (an `X` counts as 10 in an ISBN-10), and converts an ISBN-10 by adding the 978 prefix and recomputing the check digit. To save without an ISBN the admin must tick "This book has no ISBN"; leaving the field empty with the box unticked, or filling it and ticking the box, is `ISBN_CHOICE_REQUIRED`. The box is a request field only, not stored; a book with no ISBN has no `isbn` field at all, never `null` or an empty string, so the partial unique index ignores it. Rejected: storing what was typed, because one book entered once as ISBN-10 and once as ISBN-13 would pass the duplicate check.

**`buildMatchKey` folds case, spacing, accents and punctuation, with these exact steps.** `normalizeText` applies, to the title and to the author separately: Unicode NFKC; `toLowerCase()`; NFD, then remove combining marks (`\p{M}`); remove punctuation (`\p{P}`, which includes straight and curly apostrophes and quotes); collapse each run of whitespace to one space; trim. `buildMatchKey` joins the two results with the unit separator U+001F, which no entered text contains, so ("a b", "c") and ("a", "b c") cannot collide. The import calls this same function. Expected results are in the Tests table. Accepted: "Spider-Man" and "Spiderman" are one book, and "Spider Man" is not. Rejected: fuzzy or phonetic matching, which would reject real different books and which no requirement asks for.

**A new book is always saved as `draft`, and the form never sets the status.** `DI-catalog-status` and the use case say a new entry starts as draft, and only an active book can be recommended. The team decided on 2026-11-17 that a draft becomes active only when an admin explicitly publishes it through `UC-ADM-edit-content` (POST-2), so no added book is recommendable until then, and the use case's old 6b is gone. Add never produces `active` or `blocked`. The client's confirmation is `OI-43`. Rejected: an admin-chosen status, and deriving active at save.

**Custom tags are stored on the book, lowercased, with no plural merging, and the existing list is derived from the books.** `listCustomTags` takes the distinct values. The schema normalizes each tag, removes duplicates, checks each length (1 to 30), then counts (at most 10), so one tag typed twice is one tag and never a wrongful `TOO_MANY_CUSTOM_TAGS`; this is safe because the stored value is the normalized one. Rejected: a separate custom-tag collection, which is a second source of truth and would need a paired write to stay in step.

**No read for a child, a parent or a search returns custom tags or the reading level; Recommendation has one server-only exception.** Every non-admin Catalog read omits `customTags` and `readingLevel` by projection, except `listRuleCandidates` for `UC-REC-recommend-quiz-rules`. That Catalog-owned function may read the raw `readingLevel` annotation internally, but returns only normalized numeric `comparableLevels` (`lexile` and/or `arAtos`) to Recommendation, never the raw string and never `customTags`. It is not a page, child or parent API, and no returned difficulty value is displayed or stored in the batch. `BR-kid-no-metrics` says a book's reading level is never shown to children, and §8.2.11 makes leaking an admin's private label the costly guess; whether children see custom tags is open in the use case. The reading level remains an admin-set difficulty input (`BR-reading-level-proxy`) stored as typed. Rejected: returning the raw annotation, which would expose the admin label and make Recommendation parse Catalog's storage format; and returning every field.

**Validation lives in a pure shared module under `src/shared/catalog/`.** The browser, the server action and the import script all need the same checks. The module takes the date and the value lists as arguments and imports no server code, so it can ship to the browser and nothing can be bundled the wrong way; §8.2.4 now allows pure `src/shared/` modules. The browser's date gives an early year check only. Rejected: `server-only` validation code, which the browser cannot run, and a second copy for the browser, which would drift.

**Age is a warning, never a rejection.** A suggested age outside 0 to 21 is a warning in the form (`ageWarning`); the server accepts any whole number that is not negative. The one hard check is min above max, because that range cannot describe a book. Rejected: refusing old classics or adult books on age alone.

**The book and its audit entry are one transaction.** The use case's POST-3 and §8.2.9 ("admin catalog changes") require the audit entry, and §8.2.8 requires paired writes to be atomic. The entry is `catalog.book_added`, with the admin's user ID and role and the book ID, nothing else. Rejected: logging the add, which §8.2.9 says is not an audit.

**The book ID is a random UUID string.** Rejected: an ObjectId, which embeds its creation time and is sequential within a process, so it is not opaque (`DI-book-id`).

**Data access uses the native MongoDB driver, with no Mongoose.** The team decided this on 2026-11-18 (`docs/Team_Decisions.md`, §8.2.4), and it binds PAR and REC too. The design needs `withTransaction`, partial unique indexes and a `$jsonSchema` validator, all of which the driver gives directly, and the driver is needed either way, so the native choice adds no second dependency. Mongoose would add a layer whose own schema would duplicate the validator and the zod schema. A person still confirms the `mongodb` package before it is added (`CLAUDE.md`). Rejected: Mongoose.

**Tests reach failures through one seam, `booksCollection(db)`.** Integration tests wrap the real collection in a `Proxy` whose `insertOne` throws a chosen error: a plain `Error` for a non-duplicate failure, and a `MongoServerError` with code 11000 and a `keyPattern` for a duplicate. The audit failure is a `vi.mock` of `appendAudit` that throws. The tests run against the in-memory replica set (§8.2.10), so the transaction is real. Rejected: forcing failures with server fail points, which the in-memory server may not allow.

**The tag value lists are one team-editable file.** `tags.ts` is filled from `adm-field-values.md` (agreed 2026-11-17), following the `par-field-values.md` pattern, one value per line so a value is easy to add. An in-app screen for admins to edit the lists is not built; it would be its own use case. Rejected: inventing the lists in the design, which `DI-field-tables` forbids for TBD values.

**A non-admin gets HTTP 403, not 500.** A 500 reads as a server fault and would raise an error ID and a log line for an expected refusal; 403 says "not allowed" and the page shows nothing else.

**The catalog list shows every stored field.** The admin sees the whole record, including custom tags and reading level; parents see only title and author (`listPickerBooks`, `design/rec.md`). Each row links to the editor in `UC-ADM-edit-content`, which owns Publish. Block controls follow `UC-ADM-block-content`. Rejected: adding filters or building a separate detail page for Add Book 5a.

### Blocking and report decisions

**Block or close as blocked.** A new block can start from `draft` or `active`. The server accepts the reasons `age-inappropriate`, `content concern`, `data error` and `other` (step 6, `OI-56`). On the reports path, a confirmed decision closes open reports for that book at commit. If the book is already blocked (4b), keep its stored reason, actor and time and close only those reports. The UI shows the stored status and reason from the successful `ALREADY_BLOCKED` response. The catalog path leaves reports open. Opening a preview makes no changes.

**Save a block in one transaction.** Change the status, record the block and increment its Catalog revision on the Book. Remove every Shelf entry by book ID and every occurrence in current Recommendation lists, including batches under parent review or already released, and every pending parent suggestion of the book, through Accounts & Family's `deleteSuggestionsForBookInTx(tx, bookId)` ([`par.md`](par.md), `UC-PAR-suggest-book`). Preserve ratings, finish confirmations, finish notes, historical signals and per-child exclusions. Search, recommendation reads and shelf delivery filter by current Catalog status. An open page updates on the next load (7b). A global block sends no removal notices.

**Check races with the owning use cases.** Catalog's active-book read in #110 refuses a book already blocked at confirmation with `BOOK_NOT_FOUND`. If a block removes the last eligible shelf or batch row before the report can save, #110 returns `NOT_ON_SHELF_OR_BATCH`. Extension 4b handles reports already open on a blocked book, for example after a catalog block. A MongoDB snapshot read can see an earlier status. The team settled the write contract in `OI-58` on 2026-11-26 ([`Team_Decisions.md`](../docs/Team_Decisions.md)). The contract is a conditional write on the Catalog book while its status is active, in the same transaction as each shelf or current-list insertion, including a parent suggestion's insert or update (`createSuggestion`, [`par.md`](par.md)). It conflicts with the block's status write. The callers are parent suggestions, the rules quiz's batch write and `UC-REC-kid-review`'s shelf add, and the write cost is accepted at MVP scale. `lockActiveBookForWrite` in [`books.ts`](../src/server/catalog/books.ts) is the write. See [MongoDB's transaction considerations](https://www.mongodb.com/docs/manual/core/transactions-production-consideration/#in-progress-transactions-and-stale-reads). Block increments the same Catalog revision that Edit and Publish check (Catalog editing decisions). If Block commits first, the editor receives current values and the blocked status under 5a. If Edit or Publish commits first, Block acts on the newer revision and the book ends blocked.

**Send one warning for an open report.** Use the recipient stored on the report. Update that report from open to discarded, save the warning and append its audit entry in one transaction. Proposed text: “False reports are not allowed and may lead to your account being suspended.” The parent sees it in the authenticated in-app Notification view (architecture §5.2). That view is a dependency for 3a. The warning goes to the recorded reporter only while `OI-56` is open. If the account is unavailable, return `REPORTER_UNAVAILABLE` and leave the report open. The admin can still discard the book's reports or close them by blocking. Suspension is its own use case.

**Audit confirmed decisions.** Use `catalog.book_blocked` and `report.discarded` with the book ID as `recordId`, and `report.parent_warned` with the report ID as `recordId`. Each record includes the admin's `actorId`, `actorRole` and UTC `occurredAt`, following #108's proposed audit shape. When 4b closes at least one open report, append `report.closed_as_blocked` with the book ID in the same transaction as the report update (§8.2.9). If there are no open reports, the repeat writes no audit entry. Keep comments out of audits, warnings and logs. Apply these event entries to the shared validator once #107 and #108 settle its shape. If commit cannot be confirmed, ask the admin to refresh before retrying and reload the current state.

### Catalog editing decisions

- **Use shared validation by intent.** The server action validates the request shape with Zod before accessing Catalog (§8.2.5). After admin authorization and the Book revision check (5a), Catalog applies the rules for the stored status and submitted intent inside the transaction. Validate base fields and every supplied tag. The Edit wrapper can name all missing Publish tags and can validate fields after encountering a missing tag. The Add wrapper still stops at the first failure. Rejected: applying the fail-fast Add wrapper to every edit, which would hide other missing Publish tags and could skip validating supplied fields after a missing tag.

  | Stored status | Save | Publish | Confirm return to draft |
  |---|---|---|---|
  | `draft` | Save as `draft` if the base fields and any supplied tags are valid. Required tags may be missing (`OI-94`). | Activate if complete. Otherwise return `PUBLISH_INCOMPLETE` with all missing tags (4d). | `INVALID_INTENT` |
  | `active` | Save as `active` if complete. If only required tags are missing, return the no-write `confirm-draft` warning (4c). | `INVALID_INTENT` | Demote to `draft` under the 4c confirmation rules below. |
  | `blocked` | Save as `blocked` if the base fields and any supplied tags are valid. Required tags may be missing (`OI-94`). Keep the block reason, actor and time. | `INVALID_INTENT` | `INVALID_INTENT` |

  For 4c, the editor keeps the fields and revision that produced the warning. Changing a field clears the warning and requires another Save. The Confirm button submits the edit once with the explicit Confirm intent. The server checks the admin session and current revision, validates the submitted fields again, and permits demotion only for a still-active book with missing required tags. An otherwise valid Confirm with complete tags returns `INVALID_INTENT` without a write. A changed revision returns the current Book under 5a. Rejected: comparing a second copy of the warning fields supplied by the browser, which establishes neither authority nor freshness.
- **Use typed save and no-write outcomes.** Return `{kind: "saved", book}` only after commit. Return `{kind: "duplicate", existing}` (4b), `{kind: "confirm-draft", missingTags, revision}` (4c), or `{kind: "stale", current}` (5a) under `ok: true`; this keeps the §8.2.1 failure shape fixed. Show current fields and attempted values separately after a stale edit. Require explicit review before resubmitting against a newer revision. A wider shared error type was rejected because it would change the §8.2.1 error shape for other actions.
- **Use a separate Catalog revision.** Compare and conditionally update by Book ID and revision in one MongoDB transaction (§8.2.8). A missing revision reads as zero and zero matches either a missing field or explicit zero. Edit and status transitions increment this revision. Using `writeVersion` would make ordinary child actions stale the form. Status changes still write the same Catalog document as active-only locks and conflict as required by OI-58. The existing block and future unblock operations increment the Catalog revision in their own transaction.
- **Preserve references and imported fields.** Set edited fields and unset cleared fields (including ISBN, which frees its partial unique key). Preserve ID, creation time, block metadata and fields outside the editor such as `seriesName`. Shelf and batch records remain on demotion. Existing active-only readers hide the draft and can show still-current records again after Publish without recomputing batches. Rejected: replacing the Book or deleting historical references on demotion, which would lose the prior shelf and batch relationships.
- **Keep unique indexes and audit in the write transaction.** The unique ISBN and normalized title/author indexes settle duplicates, including concurrent add. Look up the other ID after a known collision abort. Append `catalog.book_edited` with the authenticated actor and Book ID. Read `lastEditedAt` and the audit append's `occurredAt` from the clock at their respective writes in one transaction. A confirmed failure aborts both. An uncertain commit returns `SAVE_OUTCOME_UNKNOWN` and asks the admin to reload and check. An old revision cannot repeat an applied edit or audit. Import updates wait on OI-93. Rejected: checking uniqueness only before the write, which cannot settle concurrent writes; and appending the audit after commit, which could leave a saved edit without the required audit.

### Suspension and reinstatement

**A suspension is a record, one for each way an account is suspended, and reinstatement closes it.** Each record has a `scope`: `own`, or `with-main-parent` for the record `UC-ADM-suspend-parent-account` writes for each child account and the Sub Parent when it suspends a Main Parent (POST-3), linked to the Main Parent's own record by `mainParentSuspensionId`. Reinstatement sets `state: "closed"` and adds who, when and why, and never deletes a record, so each suspension's record is kept (POST-1). A unique partial index allows one open record of each scope per account, so an account can carry both (`OI-47`), and a second own suspension of the same account fails at the database (2a of the suspend use cases). Access is derived (`isSuspended`), and nothing reads the `with-main-parent` records to decide it, so a child created or missed while its Main Parent is suspended is still blocked. Rejected: a `status` field on `users` and `children`, which either overwrites the history POST-1 keeps or needs a history collection that every write must keep in step. Rejected (this design's first draft): deriving access with no record for the accounts suspended with the Main Parent. It covered children only, so a Sub Parent could sign in while the family was suspended, and it showed an account blocked only through its Main Parent as active with no reason or date, and gave the accounts no record of their own, which POST-3 of `UC-ADM-suspend-parent-account` and POST-5 here require.

**Reinstatement closes the own suspension the admin saw, through a conditional update.** The filter is the `suspensionId` from the page, the account, `scope: "own"` and `state: "open"`. When it matches nothing, a read of the account's open records decides the answer: no own record is `NOT_SUSPENDED`, another own record is `SUSPENSION_CHANGED`. Two admins reinstating at once therefore change the account once, and an admin who loaded the page before the account was suspended again cannot end the new suspension by accident. Rejected: reading the status and then writing (§8.2.8). Only an own record is reinstated directly; a `with-main-parent` record closes only with its Main Parent (POST-5).

**No child or Sub Parent account is reinstated while its Main Parent is suspended (2c), checked in the action and again inside the transaction.** The page offers no button and the action refuses, and inside the transaction, after the lock writes and before any suspension, notice or audit write, Administration reads the Main Parent's open own record and stops with `MAIN_PARENT_SUSPENDED` if there is one. Every refusal inside the transaction (`MAIN_PARENT_SUSPENDED`, `CONSENT_NOT_CONFIRMED`, `NOT_SUSPENDED`, `SUSPENSION_CHANGED`) aborts it, so the lock counters roll back with it and nothing is left written. This holds whether the account is suspended only with its Main Parent or both ways. Against a Main Parent suspended at the same moment, the check alone is not enough: a transaction reads a snapshot from its start, so a reinstatement could miss a suspension that commits after it starts and still close the account's own record, return `active` and send its notice. **Both sides therefore write one shared document first.** A child's or Sub Parent's reinstatement starts with `lockFamilyForSuspension(tx, familyId)`, and `UC-ADM-suspend-parent-account` takes the same lock as the first write of every parent's suspension, so before it writes the Main Parent's record (#191). The two transactions conflict, MongoDB aborts one, and `withTransaction` reruns it with a fresh snapshot. If the suspension commits first, the rerun reinstatement sees the Main Parent's open record and returns `MAIN_PARENT_SUSPENDED`: the account's own record stays open, and no notice or audit entry is written. If the reinstatement commits first, the rerun suspension writes the account's `with-main-parent` record, so the account is suspended again. The lock writes whatever the consent state, unlike `lockConsentForWrite`, which matches nothing once consent is revoked, so the guard also holds for a revoked family. A child's reinstatement also takes `lockChildForWrite` (below), which the suspension takes too. Rejected: no lock, which allowed the Sub Parent case above; `lockConsentForWrite` as the guard, which writes nothing for a revoked family; a new lock document, when the family's Consent Record is already the one document per family.

**Reinstating a Main Parent closes every open `with-main-parent` record linked to its suspension, in the same transaction (POST-5).** Each gets the same reinstatement fields as the Main Parent's own record. An account that also carries its own record stays suspended (POST-5), and the result counts those accounts for the page. These are updates by filter, so they need no `lockChildForWrite` (§8.2.8).

**Reinstating a child starts with `lockChildForWrite(tx, childId)`.** The transaction inserts notices that carry the child's ID, so §8.2.8 requires the lock: a reinstatement racing `UC-PAR-delete-kid-account` then fails with `ACCOUNT_NOT_FOUND` instead of leaving a notice for a child that no longer exists. A parent's reinstatement inserts no record keyed by a child.

**The reinstatement, its notices and its audit entries are one transaction, so the use case's 7a is folded into 6a.** 7a said the reinstatement stands and the system retries a failed notice. That needs a retry mechanism the project does not have and the charter rules out, and the false-report warning in `UC-ADM-block-content` already saves its notice in the decision's transaction. A failed notice now rolls the whole change back, and the admin sees 6a and may retry. The use case was edited in this branch; the team's approval is asked in `OI-92`. Rejected: committing the reinstatement and retrying the notice later.

**Every parent of the family gets the notice, including a reinstated parent.** POST-3 says "the family's parents"; step 7 was edited to match. A Sub Parent is included once `UC-PAR-create-sub-parent-account` exists. A reinstated child gets no notice of its own, since the use case asks for none. The texts, provisional until the team agrees them (`OI-92`): for a child, "_&lt;nickname&gt;_'s account is active again."; for a Sub Parent, "Your account is active again." to that parent and "_&lt;name&gt;_'s account is active again." to the Main Parent; for a Main Parent, "Your account is active again, and so are the family accounts suspended with it." to that parent and "_&lt;name&gt;_'s account is active again, and so are the family accounts suspended with it." to the Sub Parent. Each adds "Any account with a suspension of its own stays suspended." when one does, and the reason's label, since the reason is parent-visible (`UC-ADM-reinstate-account`, Associated Information). The nickname and name are read when the notification page loads, through the parent's own family reads, and never stored. A notice about a child carries its `childId` and is deleted with the child (Notification's `deleteChildRecords`).

**Escalation (2b) is a flag on the suspension, not a lookup.** `escalationOpen` is set only by `UC-ADM-flag-review`, when the content is marked as breaking the law. Reinstatement reads it from the open own record, so 2b reads nothing from the dangerous content list and the list is not touched (POST-4). Until flag-review is built no record carries the flag, and 2b cannot occur. Rejected: reading the dangerous content list, which would bring the most sensitive store into a path that does not need it (§8.1).

**The reinstatement reason is one of three fixed values, with no free text.** `other` included. The reason is shown to parents, and free text written by an admin could identify a child in a notice or be logged. Rejected: a free-text explanation. A suspension's own reason is checked against the list of the use case that wrote it (`source`), because `UC-ADM-suspend-account` and `UC-ADM-suspend-parent-account` give different lists, both team proposals (`OI-92`); a `with-main-parent` record copies the Main Parent's `source`, reason, `suspendedAt` and `suspendedBy` when it is written, so the account's page reads only the account's own records and never the Main Parent's.

**Reinstatement writes nothing in Identity & Access.** The suspension deleted the sessions; the user signs in again with the existing username and password (POST-2, `OI-26`), and sign-in throttle counts are left as they are. Rejected: issuing a new password, which the use case does not ask for.

**The lookup matches whole identifiers, and never puts a child's ID beside its parents.** Step 1 names an account reference and a parent's name, username or email; each matches exactly, ignoring case and surrounding spaces. A parent result shows the number of child accounts, which `BR-admin-limited-view` allows, and no child IDs; a child is reached by its account reference and shown without its parents. Rejected (this design's first draft): listing a family's internal child IDs under the parent's name and email, which would let the admin tie the ID used by the usage lookup to a named family (`UC-ADM-view-usage-stats` 8b). Rejected: name fragments and a result cap, which step 1 does not ask for. How the admin finds a child account "by the parent's name" without that link is `OI-89`.

**A child whose family's consent is revoked is not reinstated (PRE-2).** After `lockChildForWrite`, a child's reinstatement calls `lockConsentForWrite(tx, familyId)`, as §8.2.8 requires of a write that adds a child-keyed record (the parent notice carries the child's ID). If it matches nothing, the result is `CONSENT_NOT_CONFIRMED` and nothing is written, and the page offers no button. A revocation writes the same Consent Record, so a revocation and a reinstatement that race conflict and one reruns: if the revocation commits first, the reinstatement refuses with `CONSENT_NOT_CONFIRMED`; if the reinstatement commits first, it stands with its notices, and the revocation then ends the child's access. A parent's reinstatement takes no consent lock, since PRE-2 names only child accounts and a parent notice about a parent adds no child data. Whether the admin should be able to reinstate such a child is `OI-91`; until it is answered, this follows PRE-2. Rejected (this design's previous round): allowing it, which contradicted PRE-2 and POST-2 and wrote a child-keyed notice after revocation.

**Audit.** One `account.reinstated` entry for each record closed, own and `with-main-parent`, with the admin's `actorId` and `actorRole` and the record's ID as `recordId`, in the reinstatement's transaction (§8.2.9). No reason, name or child detail.


### Suspending a parent

**Access is derived, and every affected account also gets a record.** `isSuspended` is the only access decision. A Main Parent's suspension also writes a `with-main-parent` document for each child account and the Sub Parent, copying the reason, `suspendedAt` and `suspendedBy`; that is the record POST-3 and `UC-ADM-reinstate-account` POST-5 require, and it gives the account page a reason and date for each account. Nothing reads those documents to decide access. Rejected: records alone, which would make access depend on every record being written; derivation alone, which leaves POST-3 and reinstate POST-5 unmet and shows a blocked child as active with no reason.

**The records are complete because every suspension takes the family's suspension lock.** As its first write, the suspension of a Main or a Sub Parent calls `lockFamilyForSuspension(tx, familyId)`, the reinstate design's unconditional `$inc` of `suspensionWriteVersion` on the family's Consent Record. So every suspension that commits increments `suspensionWriteVersion` by one, whatever the consent state: confirmed, unconfirmed or revoked. A refusal inside the transaction aborts it and the increment rolls back, as in reinstatement. Consent confirmation and `createChild` write the same Consent Record, so either one conflicts with the suspension and MongoDB reruns one: if `createChild` commits first, the rerun suspension records the new child; if the suspension commits first, the rerun `createChild` sees its parent suspended and refuses with `FAMILY_SUSPENDED`. This also holds while consent is unconfirmed, so a parent who confirms consent and creates a child during the suspension cannot leave that child without a record (review of #191). Rejected: `lockConsentForWrite`, which matches nothing and writes nothing when consent is unconfirmed or revoked, so the suspension then made no conflicting write; adding an unconditional Consent Record write only when that lock misses, which writes the document twice when `lockFamilyForSuspension` already conflicts in every state; and accepting a child without a record, which leaves POST-3 false for it.

**A revoked family's children still get their with-main-parent records.** The reinstate design's `isSuspended` does not read consent, and its PRE-2 handling refuses only to reinstate a revoked child, so such a child counts as suspended while its Main Parent is. Writing its record keeps POST-3 and the "Records match `isSuspended`" test true. A suspension blocks access, so §8.2.8 lists it among the writes that keep children safe, which take no consent lock and still run after a revocation; its notices go to parents and carry no child ID. Rejected: writing no records for a revoked family's children, which leaves accounts that `isSuspended` blocks with no record that explains it.

**An account may carry one open suspension of its own and one with its Main Parent.** The unique partial index is per scope (Data model), so PRE-2 and POST-3's "carries both" hold and a second suspension of the same scope fails at the database. Two admins suspending one parent at once: one succeeds, the other gets `ALREADY_SUSPENDED`. The parent's own suspension record is the transaction's first suspension insert, before any with-main-parent record, so a duplicate key on it is `ALREADY_SUSPENDED`. Only a duplicate-key error (11000) from inserting the parent's own suspension is `ALREADY_SUSPENDED`; any other 11000 is `SUSPEND_FAILED`.

**Steps 6 and 7 are one transaction, so the use case's 6a and 7a are folded into one 6a.** §8.2.8 already pairs a suspension with its session deletion; the notices and the audit entry join it, as in the reinstatement and the block decision's warning. The transaction callback reads `now()` once (again on each rerun), and that one value is the `suspendedAt` of every suspension record and the `createdAt` of every notice it writes, so `latestSuspensionNotice`'s check against `suspendedAt` holds for the notices of the same suspension. Rejected: committing first and retrying the sessions or a notice, which needs a retry mechanism the project does not have. The use case is edited in this branch (v0.41). The team's approval of this fold is asked in `OI-92`, with the same fold in reinstatement.

**Each child's record insert takes `lockChildForWrite` first** (§8.2.8), so a suspension racing the child's deletion leaves no orphan record. The suspension uses it as built (`src/server/accounts-family/child-accounts.ts:298`): it returns whether the child's account matched, and each caller turns a no-match into its own result, so `CHILD_NOT_FOUND` is the other callers' and nothing in the function changes for them. A child whose lock matches nothing has been deleted, and the suspension skips it: no record, not counted in `accountsSuspended`, and no `CHILD_NOT_FOUND`. §8.2.8's `CHILD_NOT_FOUND` stops a write about one child; here it would stop the suspension of the parent and the family's other accounts for an account that no longer needs one.

**A reinstatement racing the Main Parent's suspension is serialized by the family lock.** The suspension takes `lockFamilyForSuspension` before it writes the Main Parent's record, and a child's or Sub Parent's reinstatement takes it first (the reinstate design's 2c decision), so the two conflict and one reruns, with that decision's outcomes: if the suspension commits first, the reinstatement returns `MAIN_PARENT_SUSPENDED` and writes nothing; if the reinstatement commits first, the rerun suspension writes the account's `with-main-parent` record. For a child both also take `lockChildForWrite`. Rejected (this design's first round): no extra lock, which the reinstate design showed lets a Sub Parent's reinstatement miss a suspension that commits after it starts.

**A sign-in racing the suspension is closed by a re-check plus an after-commit sweep.** A re-check alone has a hole: the suspension's transaction reads a snapshot from its start, so its session delete cannot see a session inserted after that. So every sign-in checks `isSuspended` again after creating its session and, if the account is now suspended, deletes the session it created and refuses as the first check does (`ACCOUNT_SUSPENDED` with the notice for a parent), and the suspension deletes the affected users' sessions again after it commits. If the suspension commits at time C, a re-check after C sees it; a re-check before C means the session was inserted before C, so the sweep, which runs after C, deletes it. Both read and write on the primary. A failed sweep is logged with an error ID and no personal data and the action still returns `ok`: only a session from the race is at risk, and nothing is queued. Rejected: accepting the gap (#178 closes the same gap for consent revocation); a counter on `users`, a new field. Sign-up, password reset and reauthentication need no check: sign-up's account is new, and the other two create no session.

**Administration and the account owners call each other.** Accounts & Family (`createChild`, `childMaySignIn`) and Identity & Access (the sign-ins) call Administration's `isSuspended`, and Administration's suspension and reinstatement call Accounts & Family (`lockFamilyForSuspension`, `lockChildForWrite`, `listChildIdsForFamily`) and Identity & Access (`listParentIdsForFamily`, `deleteSessionsOfUser`, `endChildSessions`). They are modules of one application in one deployable (`KD-deployment-shape`), so every call is an in-process function call and there is no service boundary or deploy order to break. Whether the modules form an import cycle, and how to avoid one if they do, is for `/implement` to settle.

**The suspended Main Parent sees the notice when sign-in is refused (POST-4).** They have no session and cannot open the notifications page, so `ACCOUNT_SUSPENDED` shows their newest `account-suspended` notice about their own suspension, created at or after the open suspension's `suspendedAt` so a notice from an earlier, reinstated suspension is never shown, or the fixed "Your account has been suspended." if they have none (suspended another way), and only after a correct password, as `ACCOUNT_UNAVAILABLE` does for children ([shlf.md](shlf.md)). Sub Parent sign-in is not built (questions below).

**Notices.** One for the suspended parent and one for the family's other parent, if there is one; children get none, since the use case names only parents. Provisional texts, until the team agrees them: for the suspended parent, "Your account has been suspended."; for a Sub Parent suspended with the Main Parent, "Your account has been suspended along with your family's main account."; for the Main Parent when the Sub Parent is suspended, "_&lt;name&gt;_'s account has been suspended." Each notice stores `subjectParentId`, the parent whose own suspension caused it (Data model), and the page chooses the text from the recipient and the subject: the first when the subject is the recipient; otherwise the second for a Sub Parent recipient, whose subject is the Main Parent, and the third, with the subject's name, for a Main Parent recipient. Each adds the reason's label (Repeated false reports, Misuse, Other), since the reason is shown to the suspended parent (Associated Information). The name is read when the page loads, as for reinstatement notices; a notice stores IDs and the reason only.

**Step 2's warnings are the parent's false-report warnings.** The count and dates of that parent's `parentWarnings` of kind `false-report-warning`, admin-only. The admin reaches the parent through the lookup, by the parent's user ID or name; no new link from the reported books is built.

**Audit.** One `account.suspended` entry, with the admin's `actorId` and `actorRole` and the parent's own suspension ID as `recordId`, in the suspension's transaction (§8.2.9). The with-main-parent documents point to that suspension. Rejected: one entry per account, which §8.2.9 does not ask for.

## Data model

New collection `books` (Catalog). One document per book, written by one transaction together with its audit entry.

```mermaid
erDiagram
    BOOK {
        string _id "random UUID, the internal book ID"
        string title
        string author
        string matchKey "normalized title and author, unique"
        int year
        string isbn "ISBN-13, absent when none, unique where set"
        list genres "nonempty if present; required when active"
        list subjects "optional"
        list moods "nonempty if present; required when active"
        string format "required when active"
        string length "required when active"
        int ageMin "required when active"
        int ageMax "required when active"
        string readingChallenge "required when active"
        string readingLevel "optional"
        string seriesName "optional, absent when the book is in no series"
        list customTags "lowercased, optional"
        string status "draft, active or blocked; draft on add"
        date createdAt "UTC, from the clock module"
        int catalogRevision "nonnegative; absent means zero"
        string lastEditedBy "admin ID, present with lastEditedAt"
        date lastEditedAt "UTC, present with lastEditedBy"
    }
```

- `ensure-indexes.ts` retains the unique match-key and partial ISBN indexes. The strict validator requires ID, title, author, match key, year, status and creation time. Active books also require genres, moods, format, length, both ages and reading challenge. Draft and blocked records can omit those tags, including a blocked record still missing tags from its draft state. Enforce the types of every present field and nonempty present genres or moods. `catalogRevision` is an optional nonnegative BSON integer. `lastEditedBy` (BSON string, matching `blockedBy`) and `lastEditedAt` (BSON date) both exist after edit or are both absent. Existing books need no backfill.
- No child data, no name and no age of any child: a book's `ageMin` and `ageMax` describe the book (the glossary's Age Band), not a child (`KD-pii-segregation`).
- `status` takes the three values of `DI-catalog-status`. Add writes only `draft`.
- Audit: one entry per add in the existing append-only collection, IDs only (§8.2.9).

**Block-content data.** Catalog writes `blockReason`, `blockedBy` (the opaque admin ID) and `blockedAt` (UTC) on the book with the change to `blocked` and increments its Catalog revision. Existing draft and active books need no backfill. Field cleanup and history on reversal belong to `UC-ADM-unblock-content`.

Accounts & Family owns `bookReports` and its indexes in #110. The queue reads open reports by `{ status, reportedAt }`; detail and decision writes use `{ bookId, status }`. An admin detail read projects report ID, book ID, reason, time and available opaque account references. Comment text joins that projection after `OI-57` is resolved. Shelf owns entries by child and book, with a book ID index for global counts and deletes. Recommendation owns removal from its current lists. Notification stores the warning for the recorded recipient.

**Reinstate-account data.** New collection `accountSuspensions` (Administration). The suspend designs insert records into it; this design closes records and reads them.

```mermaid
erDiagram
    ACCOUNT_SUSPENSION {
        ObjectId _id
        string accountKind "child or parent"
        string accountId "internal child ID, or the parent's user ID as hex"
        ObjectId familyId "as on users, children and consentRecords"
        string parentRole "main or sub, parent records only"
        string scope "own or with-main-parent"
        ObjectId mainParentSuspensionId "with-main-parent only: the Main Parent's own record"
        string state "open or closed"
        string source "suspend-account, suspend-parent-account or flag-review; with-main-parent records copy the Main Parent's"
        string suspensionReason "from the source use case's list; with-main-parent records copy the Main Parent's"
        date suspendedAt "UTC"
        string suspendedBy "admin user ID"
        bool escalationOpen "flag-review only, absent otherwise"
        date reinstatedAt "UTC, closed only"
        string reinstatedBy "admin user ID, closed only"
        string reinstatementReason "suspension-in-error, resolved-with-parent or other; closed only"
    }
```

- Indexes, created by `ensure-indexes.ts`: unique `{ accountKind: 1, accountId: 1, scope: 1 }` with the partial filter `{ state: "open" }`, so an account has at most one open record of each scope (MongoDB's partial filters cannot express "field absent", which is why `state` exists); `{ familyId: 1, parentRole: 1, state: 1 }` for the Main Parent check in `isSuspended` and 2c; `{ mainParentSuspensionId: 1 }`, partial to the records that have one, for closing them with the Main Parent. The `$jsonSchema` validator requires `source`, `suspensionReason`, `suspendedAt` and `suspendedBy` on every record, `parentRole` exactly when `accountKind` is `parent`, `mainParentSuspensionId` exactly when `scope` is `with-main-parent`, and the three reinstatement fields exactly when `state` is `closed`, and limits each enum. `suspensionReason` is a non-empty string; its values are checked by the writing use case's zod schema, since the suspend use cases give different lists (`OI-92`).
- No child detail: a child is the internal child ID (`KD-pii-segregation`). Records are keyed by it, so `deleteChildRecords` removes them with the child account (§8.2.8). Whether `UC-PAR-delete-child-data` keeps them, and their place in `BR-kid-data-stored`, is `OI-90`; designed as kept.
- The family's Consent Record (Accounts & Family) gains `suspensionWriteVersion`, an integer that only `lockFamilyForSuspension` increments; absent means 0, so there is no backfill, and its validator, which refuses unknown fields, is updated by `ensureCollection` (as `consentWriteVersion` was in #178). `users`, `children` and the sessions collection gain no field.
- `parentWarnings` (Notification) gains `kind` (`false-report-warning`, `account-reinstated`, or `account-suspended` for `UC-ADM-suspend-parent-account`, which that design adds to the validator), and, for a reinstatement, `reason`, either `childId` or `subjectParentId` (the recipient's own ID when the notice is about the recipient), and `othersStaySuspended: true` when an account suspended with the Main Parent stays suspended on its own (added in the build: the notice's extra sentence needs it). Existing documents have no `kind` and are read as `false-report-warning`, so there is no backfill; the validator is updated by `ensureCollection`. The collection keeps its name to avoid a migration. A `{ childId: 1 }` index, partial to the notices that have one, serves `deleteChildRecords`.
- `auditLog` gains the `account.reinstated` branch in its validator.

**Suspend-parent-account data.** `accountSuspensions` is used as the reinstate design's data model above defines it: its `scope`, `mainParentSuspensionId` and `parentRole` fields, its three indexes, the with-main-parent document's copied `source`, reason, `suspendedAt` and `suspendedBy`, and the Consent Record's `suspensionWriteVersion`. This design's reasons (`repeated-false-reports`, `misuse`, `other`) are checked by its zod schema (API contract), as that model says. It adds only:

- `parentWarnings`: the kind `account-suspended`, with `reason` and `subjectParentId`, the parent whose own suspension caused the notice: the recipient for the suspended parent's notice, the Main Parent for a Sub Parent suspended with it, and the Sub Parent for the Main Parent's notice of the Sub Parent's suspension.
- `auditLog`: the `account.suspended` branch in its validator.

## Reuse & cross-cutting

- **Authentication and authorization:** `requireAdmin()` on both pages and the action; the role is checked on the server, never by hiding the button (`KD-auth-sessions`, §8.1, `SEC-role-authorization`).
- **Error handling:** use the shared result helper (§8.2.1). A readable duplicate is a typed `duplicate` outcome under `ok: true`; error messages can carry an error ID, not an existing Book.
- **Time:** `createdAt` from the clock module, UTC. The year's "not in the future" check compares against the `now` the caller injects: the server's `now()` in the action (the check that counts) and the browser's date in the form (§8.2.2).
- **API conventions:** a verb-first server action; session, validation, then the owning component (§8.2.3).
- **Code conventions:** `server-only` on every module under `src/server/`; pure validation under `src/shared/catalog/` with no server import; only the Catalog touches `books` (§8.2.4).
- **Validation:** one zod schema for form and action (§8.2.5).
- **Logging:** never a book's title, tags or custom tags in a log line; only the error ID on failure (§8.2.7).
- **Transactions and concurrency:** the insert and the audit entry are one `withTransaction`, and the unique indexes settle two admins adding one book (§8.2.8).
- **Auditing:** `catalog.book_added`, admin user ID and role, the book ID (§8.2.9).

Add-content does not use Notification, the Child Identity Store, Accounts & Family, and the catalog import (the script is its own design and reuses `src/shared/catalog/`).

Suspend-parent-account follows the same rules: `requireAdmin()` on the page and action (§8.1); the shared result helper (§8.2.1); `now()` for `suspendedAt` (§8.2.2); a verb-first server action (§8.2.3); only Administration touches `accountSuspensions` (§8.2.4); one zod schema (§8.2.5); no email, username, name or reason in a log line (§8.2.7); one transaction that takes the family suspension lock and, for each child's record, the child lock (`lockFamilyForSuspension`, `lockChildForWrite`; no consent lock, Key decisions) (§8.2.8); IDs-only audit (§8.2.9). It reads no Child Identity Store record.

## Tests

| Use case, flow | Level | Asserts |
|---|---|---|
| UC-ADM-add-content main | integration | An admin adds a book with every required field: one `books` document with a UUID ID, the entered values, status `draft` and `createdAt` equal to the clock's `now()`, and one `catalog.book_added` audit entry; the result carries the book ID |
| UC-ADM-add-content main, draft only | integration | A book with every required tag is still saved `draft`, never `active` |
| Catalog field, series | integration | A book with no `seriesName` is saved with the field absent; an empty-string `seriesName` is rejected by the validator; the catalog import sets it only when its spreadsheet cell is not empty |
| UC-ADM-add-content main, optional fields | integration | With no ISBN (box ticked), subjects, reading level or custom tags the book is saved and those fields are absent, including `isbn` itself; two books with no ISBN can both be saved |
| UC-ADM-add-content main | end-to-end | The admin taps Add Book, fills the form, saves, and sees the book in the catalog list with status draft (steps 1 to 7) |
| UC-ADM-add-content status | integration | A request that carries a status value is stripped: the stored status is `draft` |
| UC-ADM-add-content 1a, action | integration | A Main Parent, a Sub Parent, a child and a request with no session are each refused (`NOT_AN_ADMIN`, `NOT_SIGNED_IN`), and nothing is stored |
| UC-ADM-add-content 1a, pages | end-to-end | A non-admin opening either page gets HTTP 403 and the "Not authorized" page with no form and no book data; no session redirects to sign-in |
| UC-ADM-add-content 3a | end-to-end | Leaving the form without submitting writes nothing |
| UC-ADM-add-content 4a | unit | An empty title, author or year, no genre, no mood, no format, no length, no age min, no age max and no reading challenge each return their `*_REQUIRED` or `TAG_REQUIRED` code, and several failures return the first in form order; a title that is only punctuation counts as empty |
| UC-ADM-add-content 4b | unit | A genre, subject, mood, format, length or reading challenge value not on its list is refused with `INVALID_TAG` naming the list; a custom tag is not checked against any list |
| UC-ADM-add-content 4b, new value | unit | A value added to a list in `tags.ts` is accepted with no other change |
| UC-ADM-add-content 4c | unit | A year that is not four digits or is in the future is `INVALID_YEAR`; an age min above the age max is `INVALID_AGE_RANGE`; a reading level not on an accepted scale is `INVALID_READING_LEVEL` |
| UC-ADM-add-content 4c, injected date | unit | The future-year check uses the `now` passed to `buildNewBookSchema`: the same year is accepted with one date and refused with another |
| UC-ADM-add-content 4d | integration | "Friend", " friend " and "FRIEND" on one or on two books leave one stored custom tag "friend", and `listCustomTags` returns it once |
| UC-ADM-add-content 4e | unit | An empty custom tag, and a custom tag of 31 characters, are refused with `INVALID_CUSTOM_TAG`; 30 characters is accepted |
| UC-ADM-add-content 4f | unit | An ISBN with a wrong check digit or length is `INVALID_ISBN`; a hyphenated ISBN-13, an ISBN-10 and an ISBN-10 ending in X are accepted and all stored as ISBN-13 |
| UC-ADM-add-content 4g | unit | Ten distinct custom tags are accepted; eleven are refused with `TOO_MANY_CUSTOM_TAGS`; twelve entries that normalize to ten distinct tags are accepted |
| UC-ADM-add-content 4h | unit | An empty ISBN with the box unticked, and a filled ISBN with the box ticked, are `ISBN_CHOICE_REQUIRED`; an empty ISBN with the box ticked is accepted |
| UC-ADM-add-content 4i | unit | An age of 25 returns an `ageWarning` and no error (a min of 0 is inside 0 to 21 and does not warn); the action still saves the book; an age min above the max is still `INVALID_AGE_RANGE` |
| UC-ADM-add-content 5a, ISBN | integration | A second book with the same ISBN, including the same book given as ISBN-10 then ISBN-13, returns the typed `duplicate` result with the existing Book ID and summary, with no new book or audit entry |
| UC-ADM-add-content 5a, title and author | integration | The same title and author with different case, accents, punctuation or extra spaces returns the typed `duplicate` result with the matching Book ID and summary |
| UC-ADM-add-content 5a, blocked | integration | A book matching a **blocked** book returns the typed `duplicate` result with the matching Book ID, summary and `blocked` status; the existing book is unchanged |
| UC-ADM-add-content 5a, both keys | integration | A book whose ISBN matches one book and whose title and author match another is reported against the one the error's `keyPattern` names; with both named, the ISBN's book |
| UC-ADM-add-content 5a, concurrent | integration | Two simultaneous adds of one book leave exactly one book and one audit entry, and the loser gets the typed `duplicate` result with the winner's Book ID and summary |
| Schema validator | integration | A direct insert missing a required field, with a status outside the three values, or with a 12-digit `isbn` is rejected by MongoDB. An active book with an empty or missing required tag is rejected. Draft and blocked books may lack required tags and must keep their base fields. A book with no `isbn` field is accepted; the database validator does not check membership in `tags.ts` |
| UC-ADM-add-content 5a and 6a, classifier | unit | `classifyInsertError` classifies code 11000 as a duplicate-key collision and other errors as `SAVE_FAILED`. |
| UC-ADM-add-content 5a, unavailable summary | integration and browser | When the matching summary cannot be read, return `BOOK_ALREADY_EXISTS`. Show its message without a link and preserve the entered fields. A readable summary instead shows the matching book and its editor link without redirecting. |
| UC-ADM-add-content 6a, book | integration | When `insertOne`, wrapped by the `booksCollection` test seam, throws a non-duplicate error the result is `SAVE_FAILED` with an error ID in the message and no book and no audit entry remain |
| UC-ADM-add-content 6a, audit | integration | When the audit append fails (the test mocks `appendAudit` to throw), no book remains and the result is `SAVE_FAILED` |
| UC-ADM-add-content POST-3 | integration | The audit entry holds the admin's user ID and role, the action, the book ID and the time, and no title, author or tag |
| Custom tags and reading level boundary | integration | No Catalog read other than the admin's returns `customTags` or `readingLevel`, except `listRuleCandidates`: assert its `RuleCandidate` contains normalized `comparableLevels` only, with no raw `readingLevel`, `customTags` or other admin-only field; child/parent/search responses remain unchanged |
| Admin boundary | integration | The add reads and writes no child record: no function it calls touches Child Identity Store, child accounts, notes or shelves |
| Catalog list | integration | `listBooksForAdmin` returns every status, newest first, with ties in a stable order |
| Shared module purity | unit | Every file under `src/shared/catalog/` imports nothing from `src/server/`, `server-only`, `mongodb`, `next/*` or the clock module (checked by walking the imports) |
| Pure functions, `buildMatchKey` | unit | Each row below gives the expected key (`␟` is U+001F) |
| Pure functions, other | unit | `normalizeCustomTag` and `normalizeIsbn` give the results above on a table of inputs |
| Logging | integration | After a successful and a failed add the logs contain no title, author, tag or custom tag |

`buildMatchKey` table:

| Title | Author | Key |
|---|---|---|
| Charlotte's Web | E. B. White | `charlottes web␟e b white` |
| Charlotte’s Web (curly apostrophe) | E.B. White | `charlottes web␟eb white` |
| `  The  Cat in the Hat ` | Dr. Seuss | `the cat in the hat␟dr seuss` |
| Pokémon (accent as one character, or as e plus a combining mark) | Satoshi Tajiri | `pokemon␟satoshi tajiri` |
| ﬁsh (ligature) | A. Author | `fish␟a author` |
| Spider-Man | S. Lee | `spiderman␟s lee` |
| Spider Man | S. Lee | `spider man␟s lee` |
| a b | c | `a b␟c` |
| a | b c | `a␟b c` (not equal to the row above) |
| É | é | `e␟e` |

### Block-content acceptance cases

| Flow | Level | Expected result |
|---|---|---|
| `UC-ADM-block-content` main (1–8) | Integration + UI | Given multiple children, multiple reports and several shelf categories, verify grouping and sort, preview count, and one committed block removes all active-list and shelf occurrences, closes only this book's open reports and saves block metadata and audit. Ratings, confirmations, notes, other books and exclusions remain. |
| 1a, direct Catalog | Integration | Block an active or draft book with open reports. Verify the catalog, recommendation and shelf effects and leave the queue's reports open. |
| 2a, empty queue | UI | Render an empty state with no decision controls. |
| 3a, false-report warning | Integration + UI | Cancel changes nothing. Confirm shows one in-app warning to the recorded reporter and discards only that report. Concurrent repeats cannot duplicate it. A missing reporter leaves the report open and the separate discard action is still available. |
| 4a, discard | Integration + UI | Cancel changes nothing. Confirm discards this book's open reports and preserves book status, shelves and exclusions. Repeating after the reports close makes no new audit. |
| 4b, already blocked | Integration | Return the stored status and reason, preserve the admin and timestamp, and close open reports only on the reports path. Append one `report.closed_as_blocked` audit only when at least one report closes. On audit failure, roll back the report updates. A stale **Close as blocked** request cannot block the book again. |
| 5a and 6a | UI + integration | Cancel makes no write. The action refuses a missing or unknown reason for a new block and missing confirmation for either decision. |
| 7a, failed write | Integration | Force a downstream owner or audit write to fail. Assert status, block fields, reports, lists, shelf entries and audit roll back together. A failed warning leaves both report and notification unchanged. |
| 7b, loaded screen | E2E | Open a child's shelf or recommendations. Block in a separate admin session. Reload the child view and check that the book disappears without ending the session or delivering a block notice. |
| Writer races and later unblock (`OI-58`, team decision 2026-11-26) | Integration | Race block with a shelf insert and recommendation-list write. No shelf or list entry from before or during the block reappears after unblock and publish. Only future picks can add the book again. Existing exclusions, closed reports and deleted shelf entries stay as they were. |
| Authorization and privacy | Integration | Reject signed-out, child and parent callers for every read and action. Check that the admin projection contains opaque references and that comment text is withheld while OI-57 is open. Verify URLs, audit records and errors carry no report comments or names. |

### Edit-content acceptance cases

| Use case step | Level | Asserts |
|---|---|---|
| 1–3, 6 and 3a | End-to-end | Admin opens a draft, cancels without a write, then edits and publishes. The resulting values and status are visible. Unauthorized page and action callers are refused. |
| 4a and POST-2 | Unit and integration | Missing base fields and invalid supplied tags are refused. Save an incomplete draft and an incomplete blocked book with valid base fields and supplied tags. Keep their statuses and the blocked book's metadata. Active books remain complete unless explicitly demoted. |
| 4b and Add Book 5a | Integration and browser | Unchanged identifiers on the same Book do not collide. Another Book's ISBN or match key returns its linked duplicate view with no save or audit. Known duplicate with no readable summary returns a message without a link. |
| 4c | Integration and browser | Missing tags prompt a no-write warning for active Save. A later invalid field still refuses. Cancel, Escape and tapping outside close the pop-up, preserve the form and return focus to Save without a write. Changing a field clears the warning. Confirm revalidates the submitted values and conditionally demotes the same active revision only if it still lacks required tags. Save without confirmation does not demote. |
| Editor and 4c response states | Browser | The editor loads existing custom tags and checks No ISBN only for a book without a stored ISBN. Confirm closes the pop-up, announces progress in the editor and cannot be submitted twice. Saved shows Draft. Stale, invalid and duplicate leave the pop-up closed, preserve attempted values, and focus the comparison notice, invalid field or form error, and duplicate message respectively. A known duplicate without a summary has no link. |
| 4d | Unit and integration | Incomplete Publish lists all missing tags and leaves the record and audit unchanged. |
| Intent and POST-2 | Integration and browser | Only drafts offer Publish. A direct Publish on a blocked or active book returns `INVALID_INTENT` with no revision or audit change. Save on a complete blocked book updates the edited fields and leaves its status and block metadata intact. Confirm on a draft or blocked book returns `INVALID_INTENT`. Confirm with complete tags on an active book returns `INVALID_INTENT`. A non-Confirm Save with missing tags returns the 4c warning for an active book. A Confirm with a stale revision returns current values under 5a. No denied or stale intent adds an audit entry. |
| 5–6, POST-1, POST-3 and POST-4 | Integration | A committed action produces one Catalog revision and one audit. The edit and audit use their respective clock reads and the same admin ID. ID, creation time, imported fields and child references survive. Clearing ISBN frees the unique key. Demoted works disappear from active-only views and eligible surviving entries can reappear after Publish. |
| 5a | Integration and browser | A competing Save or block stales the form and returns current values. Compare them with the attempted values and require Continue editing before resubmission. The latest status controls the available actions. An ordinary child book lock does not stale the form. A legacy book with no revision can Save. |
| Block an incomplete draft | Integration | Blocking a demoted incomplete book preserves its missing tags, increments revision, and commits its audit. Admin reads display absent tags without undefined values. |
| 5b | Integration | A forced audit failure rolls back the edit. A demotion racing an active-only write has one serial outcome. |
| 5, unconfirmed commit | Integration | Commit before surfacing the driver's final unknown result. Reload shows current values. Reusing the old revision cannot duplicate the edit or audit. |

### Reinstate-account acceptance cases

Integration tests insert suspension records directly, since no suspend action exists yet. The end-to-end row waits until a suspend use case is built.

| Flow | Level | Asserts |
|---|---|---|
| Main, child (1 to 8) | Integration | A child's open own record becomes `closed` with the reason, the admin and `now()`, and keeps its suspension fields (POST-1); each of the family's parents has one `account-reinstated` notice with the child ID; one `account.reinstated` audit entry; `isSuspended("child", id)` is false |
| Main, Sub Parent | Integration | The same for a Sub Parent's own record; the Sub Parent's notice says "Your account is active again."; `isSuspended("parent", id)` is false |
| Main, Main Parent (POST-5) | Integration | The Main Parent's own record and every open `with-main-parent` record linked to it close in one transaction, each with the reinstatement fields; one audit entry per closed record; `isSuspended` is false for the Main Parent, the Sub Parent and each child with no own record |
| POST-5, both ways | Integration | A child carrying its own record and one with the Main Parent stays suspended after the Main Parent is reinstated: its own record is still open, `isSuspended` is true, and the result counts it |
| Main | End-to-end | An admin finds the account, reinstates it and sees Active; the parent sees the notice; the child signs in with the old password (POST-2). Written when a suspend use case is built |
| 1a | Integration + UI | A query that matches nothing shows "No account matches"; an unknown account or kind is not found; the action returns `ACCOUNT_NOT_FOUND` and writes nothing |
| 2a | Integration + UI | An active account shows its status and no button; the action returns `NOT_SUSPENDED` with the status and writes nothing |
| 2b | Integration + UI | With `escalationOpen`, Confirm stays disabled until the box is ticked; the action without `escalationAcknowledged` returns `ESCALATION_CONFIRMATION_REQUIRED` and writes nothing |
| 2c, suspended only with the Main Parent | Integration + UI | A child and a Sub Parent with only a `with-main-parent` record show **Suspended with the Main Parent** with the copied reason and date, not Active, and no button; the child's status read has no parent field and its page no link to a parent, and the Sub Parent's links to the Main Parent; `isSuspended` is true for both; the action returns `MAIN_PARENT_SUSPENDED` and writes nothing |
| 2c, suspended both ways | Integration + UI | An account with its own and a `with-main-parent` record shows both lines and no button; the action with the own record's ID returns `MAIN_PARENT_SUSPENDED` and leaves both open |
| 2c, after the Main Parent | Integration | Once the Main Parent is reinstated, the same account's own suspension can be reinstated |
| 2c, concurrent suspension, suspension first | Integration | For a child and for a Sub Parent: the reinstatement starts, then a Main Parent suspension (a test double that takes `lockFamilyForSuspension` and, for a child, `lockChildForWrite`, then inserts the Main Parent's own and the account's `with-main-parent` record) commits before the reinstatement writes. The reinstatement returns `MAIN_PARENT_SUSPENDED`; the account's own record stays open; no `account-reinstated` notice or `account.reinstated` entry exists |
| 2c, concurrent suspension, reinstatement first | Integration | For a child and for a Sub Parent, the reinstatement commits first: it returns `ok`, its notices and audit entry exist, the suspension's transaction is rerun, the account's `with-main-parent` record is open, and `isSuspended` is true |
| 2c, revoked family | Integration | The two orders above, with the family's consent revoked, for a Sub Parent: the same outcomes, since `lockFamilyForSuspension` writes regardless of consent |
| 5a | UI | Cancel closes the confirmation and sends no request |
| 5b and validation | Unit | No reason is `REASON_REQUIRED`; a reason off the list, a bad kind or a missing confirmation is refused |
| 6a | Integration | When the notice insert, the audit append or an update fails (through a collection seam or `vi.mock`), every record stays open, no notice and no audit entry remain, and the result is `REINSTATE_FAILED` with an error ID |
| 6a, outcome unknown | Integration | The transaction commits, then the driver reports `UnknownTransactionCommitResult` or, as it does once `timeoutMS` runs out, `MongoOperationTimeoutError` (review of #206): the result is `OUTCOME_UNKNOWN` with an error ID and a message that does not say nothing was changed; the record is closed with its notices and audit entry; a retry is `NOT_SUSPENDED` |
| Action boundary | Integration | The action never throws: a session lookup that throws is `REINSTATE_FAILED` with an error ID; a revalidation that throws after the commit is logged and the result is `ok` |
| Concurrency, two admins | Integration | Two simultaneous reinstatements: one `ok`, one `NOT_SUSPENDED`, one notice per parent and one audit entry per record. A request with an old `suspensionId` while a newer own record is open returns `SUSPENSION_CHANGED` and leaves it open |
| Child deletion race | Integration | A child's reinstatement racing `UC-PAR-delete-kid-account`: either the reinstatement returns `ACCOUNT_NOT_FOUND`, or the deletion removes its notices; no notice or suspension record with that child ID remains |
| Child deletion | Integration | `UC-PAR-delete-kid-account` removes the child's suspension records and every notice carrying its ID in its transaction |
| One open record per scope | Integration | A second open own record for one account fails on the unique partial index; an open own and an open `with-main-parent` record together are accepted, as is a closed record beside an open one |
| Derived access | Unit + Integration | A child or Sub Parent with no record of its own is suspended while its Main Parent has an open own record; a Sub Parent's own record does not suspend the children |
| Revoked consent (PRE-2, `OI-91`) | Integration + UI | For a child whose family's consent is revoked, the page shows no button and says why; the action returns `CONSENT_NOT_CONFIRMED`, the own record stays open, and no notice or audit entry is written. A Sub Parent of a revoked family can be reinstated |
| Revocation race | Integration | A child's reinstatement and `UC-PAR-revoke-consent` at once. Revocation first: `CONSENT_NOT_CONFIRMED`, nothing written. Reinstatement first: `ok`, then the revocation's rerun commits and `childMaySignIn` is false |
| Family lock | Integration | `lockFamilyForSuspension` increments `suspensionWriteVersion` on a confirmed, an unconfirmed and a revoked family's Consent Record, and leaves `consentWriteVersion`, `confirmedAt` and `revokedAt` unchanged |
| POST-4 | Integration | The dangerous content list is unchanged by a reinstatement |
| Authorization and privacy | Integration | Signed-out, parent and child callers are refused on both pages and the action. A child's account reference result has no parent field; a parent result has the child count and no child ID; no read returns a nickname, age or grade. The audit entries and notices hold IDs and the reason only |
| Notification page | Integration | A parent sees a stored warning without `kind` as the false-report warning, and each reinstatement notice with its text; another family's notices are never returned |
| Validator | Integration | A closed record without reinstatement fields, an open one with them, a record without `source` or reason, a parent record without `parentRole`, and a `with-main-parent` record without `mainParentSuspensionId` are rejected by MongoDB; a `with-main-parent` record with the copied reason is accepted |
| Logging | Integration | No email, username, name or reason in log lines from the lookup or a reinstatement (§8.2.7) |

### Suspend-parent-account acceptance cases

Sub Parent sign-in is not built, so sign-in and end-to-end assertions cover the Main Parent and the child only.

| Flow | Level | Asserts |
|---|---|---|
| Main, Sub Parent (1 to 8) | Integration | One own suspension for the Sub Parent with the reason, the admin and `now()`; the Main Parent and the children are unchanged; any Sub Parent session is gone; notices are stored for both parents; one `account.suspended` entry. No Sub Parent sign-in assertion |
| Main, Main Parent (POST-3) | Integration | An own suspension for the Main Parent and a with-main-parent document for each child and the Sub Parent, with the copied reason, date and admin; every session is gone, with its `childSessionEnds` record; `childMaySignIn` is false; Main Parent sign-in returns `ACCOUNT_SUSPENDED` with the notice |
| Main | End-to-end | Main Parent only: an admin finds the Main Parent, suspends them and sees Suspended; that parent's sign-in shows the notice; their child cannot sign in |
| 1a | Integration + UI | A query that matches nothing shows the not-found message; an unknown parent is not found; the action returns `ACCOUNT_NOT_FOUND` and writes nothing |
| 2a | Integration + UI | A parent with an own suspension shows its status and no button; the action returns `ALREADY_SUSPENDED` and writes nothing |
| PRE-2, both suspensions | Integration | A Sub Parent with only a with-main-parent suspension can be suspended on their own, and then has two open documents |
| Already suspended on their own | Integration | Suspending the Main Parent adds a with-main-parent document beside a child's or Sub Parent's own one |
| 4a | Integration + UI | For a Main Parent, Confirm stays disabled until the second box is ticked; the action without `familyConfirmed` returns `FAMILY_CONFIRMATION_REQUIRED` and writes nothing |
| 5a | UI | Cancel closes the confirmation and sends no request |
| 5b and validation | Unit | No reason is `REASON_REQUIRED`; a reason off the list, a missing confirmation or a malformed ID is refused |
| 6a | Integration | When the session deletion, a notice insert or the audit append fails (through a collection seam or `vi.mock`), no suspension, notice or audit entry remains, the sessions are intact, and the result is `SUSPEND_FAILED` with an error ID |
| Concurrency: two admins | Integration | Two simultaneous suspensions of one parent: one `ok`, one `ALREADY_SUSPENDED`; one set of documents and notices |
| Concurrency: `createChild` | Integration | With either transaction's commit held through a seam, both orders, and again in a family whose consent is confirmed during the suspension: either the new child has a with-main-parent document, or `createChild` returns `FAMILY_SUSPENDED` and stores no child, identity record or credential |
| `createChild` after the suspension | Integration | A request that passed `requireParent` before the suspension committed returns `FAMILY_SUSPENDED` and stores nothing |
| Revoked consent | Integration | Suspending the Main Parent of a family whose consent is revoked succeeds and writes a with-main-parent document for each child and the Sub Parent; `suspensionWriteVersion` goes up by one, and `consentWriteVersion`, `confirmedAt` and `revokedAt` are unchanged |
| Family lock | Integration | A Main Parent's and a Sub Parent's suspension each increment `suspensionWriteVersion` by one in a confirmed, an unconfirmed and a revoked family; a refused suspension (`ALREADY_SUSPENDED`, `SUSPEND_FAILED`) leaves it unchanged |
| Concurrency: sign-in | Integration | With the commit held through a seam, a Main Parent or child sign-in that passed the first check ends with no session, removed by its re-check or by the sweep, in both orders |
| Sweep failure | Integration | When the after-commit sweep throws, the action still returns `ok` and logs an error ID with no personal data |
| Records match `isSuspended` | Integration | After every flow (Main, Sub, both, concurrent `createChild`), in a confirmed, an unconfirmed and a revoked family, each account `isSuspended` reports has an open document that explains it, and no other account has one. No exceptions |
| Concurrency: reinstatement | Integration | For a child and for a Sub Parent, the reinstatement of its own suspension and the Main Parent's suspension, with the real `lockFamilyForSuspension` in both, in both commit orders. Suspension first: `MAIN_PARENT_SUSPENDED`, the own record stays open, no notice or audit entry. Reinstatement first: the rerun suspension writes the account's `with-main-parent` record and `isSuspended` is true. The same for a Sub Parent with the family's consent revoked |
| Child deletion | Integration | `deleteChildRecords` removes the child's own and with-main-parent documents, open and closed |
| Authorization and privacy | Integration | Signed-out, parent and child callers are refused on the page and the action; the page shows a child-account count and no child ID, nickname, age or grade; the audit entry and notices hold IDs and the reason only |
| Logging | Integration | No email, username, name or reason in log lines from the suspension or the sign-in refusal (§8.2.7) |

### Implementation changes in existing use cases

- Add-content: update `addCatalogBook` and its duplicate classifier and tests for both a readable matching book and the fallback when the summary cannot be read.
- Block-content: increment the Catalog revision in the existing block transaction and cover the increment and the stale edit in its integration tests.
- Catalog: update the existing database validator and direct-write tests for the status-specific completeness rule. A confirmed 4c demotion may create an incomplete draft, which can later be blocked.
- Audit: add `catalog.book_edited` to `AuditEntry` and the audit collection validator in `src/server/audit/audit-log.ts`. Validate the admin actor, Book ID and timestamp using the same IDs-only shape as `catalog.book_added`. Exercise the real validator in the POST-4 integration case.

## Changes to the architecture-of-record

The block and edit designs add no architecture rule. Its Shelf, Recommendation and Notification contracts are linked from their owning designs below.

For `UC-ADM-add-content`:

- Revision history: a v0.12 row records that `design/adm.md` has had its pass for `UC-ADM-add-content`: the Catalog's `books` collection, its indexes and add path, and `requireAdmin()`. It assumes the v0.11 row from the REC design is already merged; if this is merged first, renumber it v0.11. It cites `OI-42` and `OI-43`.
- §8.2.4: allows pure modules under `src/shared/<component>/` that the browser, the server and the import script share, with no `server-only`, database, clock or session import. Done in this change.
- §5.2 Catalog row: now says a book is draft until an admin publishes it. The REC design also edits this row to name its two picker reads, so expect a merge conflict to resolve by keeping both edits.

For `UC-ADM-reinstate-account`, made in this change:

- Revision history: a row for the reinstate-account pass.
- §8.2.8: the list of paired writes gains the reinstatement (closing the account's own record and, for a Main Parent, the records suspended with it, with the family's parent notices and the audit entries), and the rule that an account has at most one open suspension record of each scope, its own and with its Main Parent, enforced by a unique partial index. It also adds `lockFamilyForSuspension`, which a child's or Sub Parent's reinstatement takes on the family's Consent Record and every parent's suspension writes too, so the two always conflict (2c).
- §8.2.9: "suspensions" becomes "suspensions and reinstatements".
- §5.2 Notification row: the notices it stores include account reinstatement notices.

For `UC-ADM-suspend-parent-account`, made in this change (architecture v0.31):

- §8.1 Authentication: a suspended parent is refused after a correct password and shown their notice; every sign-in of an existing account checks suspension again after creating its session, and a suspension deletes the affected sessions again after it commits.
- §8.2.8: the paired writes gain the parent's suspension (with-main-parent records, every affected session's deletion, the parents' notices and the audit entry); the one-open-suspension rule becomes one of its own and one with its Main Parent; a parent's suspension takes the family suspension lock (`lockFamilyForSuspension`), the Consent Record write that consent confirmation and every account-creating write also make, and is listed among the writes that keep children safe after a revocation.
- §5.2 Notification row: suspension notices.
- Outside the architecture: [design/par.md](par.md) gains `createChildAccount`'s `FAMILY_SUSPENDED`, a test row and an open question for the PAR owner.

## Open questions & risks

What this design had to assume, and where each answer belongs.

- **Client confirmation of the draft-then-publish rule (client; `OI-43`).** The team decided that every added book is draft until an admin publishes it. The use cases (`UC-ADM-add-content`, `UC-ADM-edit-content`, `UC-ADM-unblock-content`), `DI-catalog-status` and architecture §5.2 are written that way. An unblocked book now returns to draft and needs a publish, which the team may want to soften.
- **Client confirmation of the value lists (client; `OI-42`).** The lists and limits in [`adm-field-values.md`](adm-field-values.md) are agreed by the team, from the seed spreadsheet. `/implement` builds `tags.ts` from them.
- **Custom tag normalization (client).** Case and spacing only, no plural merging, as `UC-ADM-add-content` Open Issues leave it. Filed together with the other custom-tag questions already open in the use case.
- **TEMPORARY, remove with `OI-61`: admin sign-in rig.** To demo this use case, an admin signs in on the Main Parent sign-in page, only when `ALLOW_ADMIN_PARENT_SIGNIN=1` (set by `npm run demo` and the e2e server, never in production), and `/parent` redirects them to `/admin/catalog` (`signInMainParent`, `findAdminByEmail`, `src/app/(parent)/parent/page.tsx`). This departs from `design/par.md` (see its sign-in row). When `OI-61` is answered, design the real admin sign-in, remove the rig and restore the test that refuses an admin on the parent sign-in page.
- **Admin accounts (team).** The design assumes an admin is a hand-created user with role `admin` (architecture §8.1, "Admin accounts are created by hand"); `UC-ADM-add-admin` is post-MVP. Tests use fixtures of that shape.
- **Build order of shared files (team).** `lib/`, the audit function, `sessions.ts` and `ensure-indexes.ts` are shared with PAR and REC. Whoever builds first creates them; the others extend them.
- **The `mongodb` dependency (person).** The design decides on the native driver (Key decisions); a person confirms the package and its version before `/implement` adds it, and that the version supports `timeoutMS` on `withTransaction` (otherwise the fallback in the Components section applies).
- **The `forbidden()` page (team).** Next.js `forbidden()` may need a version or setting the project lacks; if so, `/implement` asks before choosing another way to return 403.
- **Offline catalog import (`OI-93`).** Decide how upserts handle admin-edited fields before building import updates.
- **Year, ISBN and the importer.** The catalog import must call the same `src/shared/catalog/` functions and use the same unique keys, or an import and an admin add could create two copies of one book. That is the import design's to keep.
- **Accepted risk: two unique keys can disagree.** One book's ISBN may match one existing book and its title and author another. Only the first is reported (the ISBN's, when both are named); the admin may need a second attempt to see the other. Accepted, because it needs a duplicate in the catalog already.
- **Accepted risk: punctuation folding merges some real titles.** "Spider-Man" and "Spiderman" match. Accepted, because a false duplicate is caught by the admin and a missed one puts two copies in front of a child.

### Block-content questions

- **Block reasons and warning (`OI-56`).** Confirm the reason labels, warning text, and whether a Main Parent also gets a warning about a Sub Parent's report. Discuss with the PAR owner alongside #110's proposed `OI-53` on reporter visibility.
- **Report comments (`OI-57`).** Step 3 is partly deferred. The queue and detail can show reasons and opaque references. The client and team need to decide what comment text can be shown under `BR-admin-limited-view`, since a parent may identify a child in free text. Discuss with the PAR owner alongside #110's proposed `OI-55` on comment length.
- **Integration order.** Check the shared audit validator and update the baseline again after #108 and its add-content design write-back land. #107's parent sign-in changes are already on the baseline. The Catalog list UI from #83 and the parent Notification view are needed for their corresponding entry points.
- **Transaction size.** Before enabling global block, the ADM implementer runs the full block transaction against a production-like fixture with the projected maximum number of shelves, current recommendation lists and open reports for one book. It must complete within the implementation's configured transaction deadline and leave zero current entries. A forced timeout must leave all the affected records unchanged. The ADM owner records the fixture counts and deadline with the test results.
- **Concurrent writes (`OI-58`, team decision 2026-11-26).** The team agreed the same-book write and its callers (parent suggestions, the rules quiz's batch write, `UC-REC-kid-review`'s shelf add). The race test is written with the block's transaction when `UC-ADM-block-content` is built.
- **Visibility after unblock.** An unblocked book returns to draft and needs to be published. The shelf design covers whether a retained rating appears if the book is added again (`OI-41`).

### Reinstate-account questions

- **Build order (team).** The suspension record is defined here, before any suspend design. `UC-ADM-suspend-account` and `UC-ADM-flag-review` insert an `own` record; `UC-ADM-suspend-parent-account` inserts the parent's `own` record and, for a Main Parent, a `with-main-parent` record for each child account and the Sub Parent (POST-3), copying the Main Parent's `source`, reason, date and admin, taking `lockFamilyForSuspension` as the first write of a Main or a Sub Parent's suspension and `lockChildForWrite` before each child's insert, and each design adds `isSuspended` to the sign-in it owns: the child's, the Main Parent's and the Sub Parent's (no Sub Parent sign-in exists yet, `UC-PAR-create-sub-parent-account`). If one of them needs a different record, it revises this section rather than adding a second store. The shape here (`scope`, the copied reason, `parentRole`, derived `isSuspended`) was agreed with #191's `UC-ADM-suspend-parent-account` design in the review of #188. `/implement` can build and test reinstatement against inserted records; the end-to-end row waits for a suspend use case.
- **Finding a child account by its parent (`OI-89`, team then client).** Step 1 lets the admin find a child "by the parent's name, username or email", but showing a child's ID beside its parent ties the usage lookup's ID to a named family (`UC-ADM-view-usage-stats` 8b). Designed with no link until answered.
- **Suspension records as child data (`OI-90`, team).** `BR-kid-data-stored` does not list them, and `UC-PAR-delete-child-data` does not say whether they are kept. Designed as kept by data deletion and deleted with the account.
- **A suspended child with revoked consent (`OI-91`, team).** Designed to the current PRE-2: refused with `CONSENT_NOT_CONFIRMED`. If the team allows it, the use case, the consent rule in §8.2.8, the notice and these tests change together.
- **Team approvals (`OI-92`).** Folding 7a into 6a (and, for `UC-ADM-suspend-parent-account`, 6a and 7a into one 6a), the notice texts, the lookup's matching rules, and the two suspension reason lists.
- **Escalation (2b) under `OI-18` (client).** V1 reports nothing outside the system, so "escalation still open" only means the content's classification stands. Kept as a check on a flag that only flag-review sets. If the client drops escalation, 2b goes with it.
- **No functional requirement covers suspension or reinstatement (`OI-87`).** `SEC-session-revocation` covers only ending sessions.
- **A suspended family's COPPA rights (`OI-86`).** While the Main Parent is suspended no parent can sign in, so no one can review, export or delete the children's data. Reinstatement is the way back; nothing here changes it.
- **Accepted risk: a Main Parent's notice can miss a concurrent own suspension.** A Main Parent's reinstatement takes no family lock, so a child's or Sub Parent's own suspension that commits while it runs is not in its snapshot. The result's count of accounts that stay suspended, and the notice's "Any account with a suspension of its own stays suspended.", can then be missing or too low. Access is unaffected: the new own record is open and `isSuspended` reads it, and the admin page shows it on reload. Accepted, because it needs two admins acting on one family at the same moment and only a count and a sentence are stale (review of #206).
- **Asking for reinstatement (client).** Whether a parent can ask in the app, and whether the admin must speak with the parent first, is still open in the use case. Nothing is built for either.
- **TEMPORARY: admin sign-in (`OI-61`).** These pages rely on the same rig as `UC-ADM-add-content`.
- **Accepted risk: name search scans `users`.** The exact name match uses no index. Accepted for the family counts of V1; revisit if the user count grows large.

### Suspend-parent-account questions

- **Dependency on #178 (`UC-PAR-revoke-consent`): met.** #178 is merged (`55000e6`), so `lockConsentForWrite`, the per-family revocation and §8.2.8's consent rule are on `main`. This design no longer takes `lockConsentForWrite` (Key decisions), and nothing here waits on #178 before `/implement`.
- **`createChild` contract change (team, PAR owner's review).** `createChildAccount` gains `FAMILY_SUSPENDED` and `createChild` reads `isSuspended` in its transaction ([PAR design](par.md)). It touches PAR code from an ADM design.
- **POST-4 for a Sub Parent cannot be met yet.** POST-4 shows the Sub Parent's notice "on their next sign-in attempt", on their own or with the Main Parent, but Sub Parent sign-in is not built (`signInMainParent` refuses any parent whose role is not Main). The notice is stored. `latestSuspensionNotice` returns only notices whose subject is the recipient, so a Sub Parent suspended with the Main Parent, whose notice's subject is the Main Parent, gets none from it; that sign-in must also read the notice whose subject is the family's Main Parent. `UC-PAR-create-sub-parent-account`'s design must call `isSuspended`, re-check after creating the session (§8.1), and have Sub Parent creation write the family's Consent Record and refuse while the family is suspended (§8.2.8).
- **6a and 7a folded into one 6a (team; `OI-92`).** Edited in the use case in this branch (v0.41), as the reinstate design did for its 7a.
- **Accepted risk: `requireParent` and `requireChild` do not check suspension.** They read only the session's role and family. Checking on every request is what #178 rejected for consent ([design/par.md](par.md), "The child's sessions end in the revocation's transaction, not on their next request"). The suspension ends the affected sessions in its transaction and sweeps them again after it commits, so a session survives only if that sweep fails, which is logged with an error ID (Key decisions). `createChild` reads `isSuspended` in its own transaction, so a surviving or racing session cannot add an account.
- **The Main Parent's notice when the Sub Parent is suspended (team).** POST-4 says only that the other parent has a notice; the wording above is provisional, with the other notice texts.
- **POST-3's record (team).** The with-main-parent document copies the Main Parent's reason and date. If the team agrees, POST-3 says so in a later use-case edit.
- **Suspension records for a child are not in `BR-kid-data-stored`'s table (team, then client).** Raised on the reinstate design; it applies more here, since this design writes one per child. Proposed: add a row, or file an open issue.
- **Can `UC-ADM-flag-review` suspend a Main Parent?** If so, its design writes the with-main-parent records and takes the family suspension lock too.
- **Threshold and warn-first (client).** How many false reports justify a suspension, and whether a warning must come first, is open in the use case. Nothing is built for either.
- **No functional requirement covers suspension (`OI-87`, filed by the reinstate design).**
- **The reporter's reference and the lookup's account reference (team).** The report detail shows the reporter as `accountRef`, the reporter's user ID as hex (`src/server/accounts-family/admin-book-reports.ts:37`; `reportedByUserId` in [par.md](par.md)). Step 1 takes "an account reference", which this design does not define for a parent; only the parent page's `accountId` (the user ID, API contract) and step 2's decision ("by the parent's user ID or name") point to the same value. Guess: the same hex user ID, matched exactly. A wrong guess breaks the use case's trigger: the admin copies the reporter's reference from a reported book and the lookup answers "No account matches" (1a).
- **The family's parents and the account status (team).** Associated Information makes the status "visible to the family's parents"; this design gives the other parent only a notice and no status display. Guess: the notice is enough here, and a status on the Main Parent's view of the Sub Parent belongs to `UC-PAR-create-sub-parent-account`'s design; when the Main Parent is suspended no parent can sign in to see one. A wrong guess leaves the Main Parent no place to check whether the Sub Parent is still suspended after the notice, and a later page change.
- **A Sub Parent's shape (PAR owner, `UC-PAR-create-sub-parent-account`).** This design assumes a Sub Parent is a `users` document with `role: "parent"`, `parentRole: "sub"` and the family's `familyId`, as `src/` already reads one (`requireParent`, `src/server/identity-access/sessions.ts:110`; `getSubParentReauthCredential`, `src/server/identity-access/parent-accounts.ts:208`). Guess: that design keeps the shape. A wrong guess breaks every Sub Parent rule here: `getParentForAdmin` would not report the role, so `isSuspended` checks only the Sub Parent's own record and lets it sign in while the Main Parent is suspended, and `listParentIdsForFamily` misses it, so it gets no with-main-parent record, no session deletion and no notice.
- **The back link's wording (team; glossary).** §8.2.12 words it "← Back to <page>" in the glossary's terms, and the glossary has no name for the account lookup `/admin/accounts`. Guess: "← Back to account lookup", with the term added to the glossary. A wrong guess only relabels the link, but a name used without a glossary entry is a synonym the glossary forbids. As built: "← Back to account lookup", and the glossary gains **Account Lookup** (v0.15), for the team to confirm in the pull request.
- **No Sign out on the admin pages yet (as built).** §8.2.12 puts Sign out on every admin page, but no admin sign-out exists: `signOutParent` refuses an admin session, and the existing admin pages have none either. The reinstate pages use the admin `Shell` and `AppHeader` without it; an admin sign-out belongs with issue #171 Stage C, which moves the admin pages onto the shell.
- **Separate routes for the reported-book page's two entry screens (team, with #208).** As built, one route serves both screens and `entry` picks the back target (Screens, Admin page navigation). Separate routes would remove the named exception, but the Catalog screen's route depends on where #208 puts the book editor (`/admin/catalog/[bookId]`). To settle with #208's owner once that route is decided.
- **Is Confirm styled as destructive (team; §8.2.12)?** §8.2.12 styles only removing or deleting as destructive; a suspension removes nothing. Guess: Suspend's Confirm is destructive, because it ends sessions and, for a Main Parent, locks out the whole family; Reinstate's is not. A wrong guess either way makes the admin pages differ from the team's rule when §8.2.12 is approved, and a non-destructive style makes a family-wide suspension look like a routine save.
- **Does a suspension pause the Scheduled Cleanup's purges (team, then client)?** POST-3 says "No account's data is deleted", and every purge deletes by elapsed time: the inactivity purge deletes a child's data after 12 months of inactivity (`BR-coppa-retention`, `DI-retention`), and a suspended family cannot sign in, so it becomes inactive; the unconfirmed-family purge (`removeExpiredUnconfirmedFamily`, `src/server/accounts-family/families.ts:74`) deletes a family whose consent deadline passes, Main Parent account included, and a suspension can be made in an unconfirmed family (Key decisions). Guess: no pause, since POST-3 describes the suspension's own writes and `BR-coppa-retention` forbids keeping data indefinitely. A wrong guess either way: with no pause, POST-3's "no account's data is deleted" no longer holds for the suspension's whole length, a family reinstated after 12 months finds its children's data gone, and an unconfirmed family's suspended Main Parent is deleted while its open suspension record stays, with no account to reinstate; with a pause, a family suspended for good keeps its children's data indefinitely, against `BR-coppa-retention`.
- **`isSuspended` for an account its lookup does not find.** Neither design nor `src/` says what `isSuspended` returns when the account has no open own record and `getFamilyIdForChild` returns null or `getParentForAdmin` finds no parent (an unknown ID, or an account deleted during the request). Guess: false, since each caller has already read the account (`childMaySignIn` reads the child, `signInMainParent` the parent by email, `createChild` the session's parent). A wrong guess: true would refuse a deleted or mistyped account as suspended rather than not found, and an exception would turn a race with a deletion into a sign-in error or `SAVE_FAILED` instead of the caller's own refusal.

---

## Working this document with your agent

_Delegate: drafting diagrams from the use case, listing the existing files a class should extend, proposing a test row per extension, checking that every cited identifier exists. Keep human: which details a wrong guess would break, every key decision, and the approval, which is a teammate's review of the pull request. Watch for scope nobody asked for: an admin override, a retry queue, a status field, a notification. Every interaction in the sequence names a use case step._

---

## The questions test (before you open the pull request)

Start a fresh agent session in plan mode with only the use case, the business rules it cites, architecture section 8 and this document, and ask: _List every point you would still have to guess to implement the use case under review. For each, say what you would guess and whether a wrong guess could violate a requirement. Do not write code._ For each item, fix this document or keep the guess with one line saying why a wrong guess breaks no requirement. Paste the list under How it was verified in the pull request, inside a collapsed `<details><summary>Questions test</summary> … </details>` block.
