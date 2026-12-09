# Architectural Design

**Project:** BookBuddies
**Team:** Team 05
**Client:** Dr. Yang Yang, Research Scientist, IBR/Knight D Research
**Version:** 0.41

---

_**How to use this template.** Instructions appear in italic square brackets. Fill in underneath them and leave them in place until the document is stable. Every section says which checkpoint it is due at. A section that is not due yet stays as it is; do not fill it with guesses to make the document look finished._

_**What this document is.** Your system's **architecture-of-record**: the one map of the whole system, every use case area, every component, every external system, and the few decisions that are expensive to change later. It is **breadth-complete and depth-shallow**. Every part of the system is named, and nothing is designed further than its responsibility. How one use case works inside its component is a design-of-record, which comes in week 7, one per use case area, and it is written against real code._

_**What it is not.** A second copy of your requirements. The specification says what the system must do and how well; this document says how the system is shaped to do it. It **cites** `UC-*`, `CO-*`, `SEC-*`, `PER-*` and the rest by identifier and never restates them. A threshold that appears here and nowhere in the specification is a requirement hiding in the wrong document._

_**The test for what belongs here.** Decide now what is hard to reverse, affects the whole system, and is forced by a quality attribute or a constraint: how many deployables, where the data lives, how users sign in, which external systems you depend on. Leave to per-area design what is local and cheap to change: class names, endpoint shapes, table columns._

_**Structure.** The sections follow **arc42** (Starke and Hruschka), with **C4** diagrams (Simon Brown) for context and containers, written as mermaid so they diff in git. All twelve arc42 sections are here in arc42's order, numbering, and titles. The three subsections whose content another document already owns (the requirements overview, the stakeholders, and the quality requirements overview) are kept as one-line links to that document, so the numbering matches arc42's and nothing is written twice. arc42 orders sections by topic, not by when you write them, so Checkpoint 1 covers sections 1–5, 8, and 9, and sections 6 and 7 come later. The full worked example is Project Pulse's [architecture-of-record](https://github.com/Washingtonwei/project-pulse/blob/main/docs/design/architectural-design.md); read it for the shape, then write your own, because your client's quality attributes are not Project Pulse's.]_

## Identifiers

_[The new identifiers this document creates. Everything else it cites keeps the identifier of the document that owns it.]_

| Space | For | Example |
|---|---|---|
| `KD-<slug>` | Key architectural decisions | `KD-single-deployable` |
| `QS-<slug>` | Quality scenarios | `QS-cross-employee-order-denied` |
| `RISK-<slug>` | Technical risks | `RISK-payroll-api-unavailable` |
| `TD-<slug>` | Technical debt the architecture knowingly carries | `TD-no-rate-limiting` |

_[These are slugs, like every other identifier in your project, so an inserted decision renumbers nothing and a citation says what it points at. Project Pulse uses the same form: `KD-modular-monolith`, `QS-cross-team-denial`.]_

## Revision History

| Version | Date | Author | Change |
|---|---|---|---|
| 0.1 | | | Initial draft for Checkpoint 1 |
| 0.2 | 2026-10-02 | Team 05 | Filled in sections 1–4 for Checkpoint 1 from SRS v0.2, use cases v0.5, vision and scope v0.4 and the 2026-09-25 flowchart; fixed relative links to `docs/` |
| 0.3 | 2026-10-05 | Team 05 | Recorded the tech stack, auth and child-credential decisions; filled in sections 5, 8 and 9 and the links in 10.1 and 12; updated sections 2–4 against use cases v0.8 |
| 0.4 | 2026-10-15 | Team 05 (draft with Claude) | Brought the document up to use cases v0.10 and business rules v0.3: the 2026-09-24 scope cut, parent-chosen child usernames, sub-parent setup, `UC-PAR-report-book`, `UC-ADM-flag-review`, and the block and reflection rules. Added `KD-admin-flag-review` and `KD-book-exclusion`, risks, and open questions `OI-19` to `OI-23` (proposed, not yet filed). Items that are proposals are marked as such |
| 0.5 | 2026-10-25 | Team 05 (cleanup with Claude) | Renumbered this document's open questions `OI-20`–`OI-23` to `OI-24`–`OI-27`, since `OPEN-ISSUES.md` uses `OI-20`–`OI-23` for COPPA questions, and filed them there. Cited `UC-ADM-flag-review`, not `UC-ADM-suspend-account`, as the source of dangerous content list entries. Removed notes about specification gaps that SRS v0.4 has closed, and pruned "Changes needed in other documents" to what is still outstanding |
| 0.6 | 2026-10-26 | Team 05 (cleanup with Claude) | Recorded the team's confirmation of `KD-admin-flag-review` (client still to confirm, `OI-15`); removed the nickname, block and flag-review-exception items from "Changes needed" now that those documents are updated |
| 0.7 | 2026-10-26 | Team 05 (cleanup with Claude) | Cited `SEC-signin-throttling`; marked outside content moderation as waiting on the client (`OI-19`); added the parent's data rights, account deletion and shelf-request approval to Accounts & Family, and unblocking and reinstatement to Administration; admin authority to suspend is settled |
| 0.8 | 2026-10-26 | Team 05 (cleanup with Claude) | Administration now owns editing books, parent-account suspension and the audit log view (`UC-ADM-edit-content`, `UC-ADM-suspend-parent-account`, `UC-ADM-view-audit-log`) |
| 0.9 | 2026-10-29 | Team 05 (with Claude) | Aligned with the client's 2026-10-28 answers (`docs/external/client-answers-10-28-2026.md`), use cases v0.14, business rules v0.8, SRS v0.9 and vision and scope v0.9: no child real name and an internal child ID; children write no free text, so reflections, their pending deletion and the 24-hour review are gone and flagging applies to the parent note (word list, human review, no outside party); parent-confirmed finishes, the child and parent dashboards and the weekly check-in; the curated seed catalog replaces the Kaggle or GitHub dataset; added `KD-admin-usage-lookup` (proposed), the lookup of one child's usage data by internal child ID, and the risks `RISK-usage-lookup-leaks-identity` and `RISK-weekly-checkin-delivery`; retired `RISK-block-deletes-safety-evidence` and `RISK-24h-rule-revived`; retention and consent settings are configuration. `design/par.md` is not touched here and still needs its own pass for the dropped real name |
| 0.10 | 2026-11-05 | Team 05 (with Claude) | `design/par.md` rewritten for `UC-PAR-create-kid-account` against this version: no child real name, the parent note owned by Accounts & Family, a flag written in the same transaction as the note and listed for flag review. `OI-29` resolved (age and grade stay, required); `OI-33` filed (note edit or delete) |
| 0.11 | 2026-11-16 | Team 05 (with Claude) | `design/rec.md` written for `UC-REC-kid-onboarding`: Recommendation owns the reading profile (the Accounts & Family row no longer claims the onboarding answers), and the Catalog names the two reads the book picker needs. `OI-37` to `OI-39` filed |
| 0.12 | 2026-11-18 | Team 05 (with Claude) | `design/shlf.md` written for `UC-SHLF-parent-view-shelf`: the Catalog names the shelf read (`getBooksForShelf`), added to `src/server/catalog/books.ts` beside the two reads from `design/rec.md`. |
| 0.13 | 2026-11-17 | Team 05 (with Claude) | `design/adm.md` written for `UC-ADM-add-content`: the Catalog's `books` collection, its indexes and add path, and `requireAdmin()` in Identity & Access. Assumes the v0.12 row from `design/shlf.md` is merged first; renumber if not. `OI-42` and `OI-43` filed. §8.2.4 records the native MongoDB driver as a team decision for every component |
| 0.14 | 2026-11-17 | Team 05 (with Claude) | From the `UC-PAR-onboarding` design in `design/par.md`: sessions are written by Identity & Access in the Auth.js adapter's shape rather than through the Credentials provider (refines `KD-auth-sessions`, §8.1); the Email Service is Resend in production, reached over SMTP, with Mailpit outside production (§5.1, developer decision); consent confirmation and password reset tokens are never logged (§8.2.7); a Main Parent can sign out and reset a forgotten password through an emailed link (§8.1, `OI-44`) |
| 0.15 | 2026-11-21 | Team 05 (with Claude) | From the `UC-PAR-report-book` design in `design/par.md`: a dated refinement of `KD-book-exclusion` (Accounts & Family returns a child's excluded book IDs for other components to filter on), and nothing else; the child removal notice uses `childNotices` as `design/shlf.md` (#106) fixes it. |
| 0.16 | 2026-11-19 | Team 05 (with Claude) | `design/shlf.md` extended for `UC-SHLF-kid-view-shelf` and child sign-in (a supporting flow with no use case, `OI-46`): a Child sign-in paragraph in section 8.1 (the parent's throttle with the child's numbers and no lockout; session until the next midnight, `OI-48`; a suspended parent's children, `OI-47`); the Catalog's shelf read also returns author and series name; Notification and Identity & Access rows name the child's reads and records. |
| 0.19 | 2026-11-24 | Team 05 (with Claude) | From the `UC-PAR-delete-kid-account` design in `design/par.md`: §8.2.8 lists the child-account deletion as one transaction with one `deleteChildRecords` per component, and adds the rule that every child write first calls `lockChildForWrite` (rebased onto `main` after #106 and #110; the rule covers inserting writes only, and same-child writes contend on the child account); `RISK-dangerous-content-unbounded` notes that a child's entries go with the child's account (`OI-59`) Numbering as of 2026-11-24: v0.17 is claimed by open #118 and v0.18 by open #112, so this row takes v0.19; if either merges after this one with the same number, it takes the next free number on rebase. |
| 0.20 | 2026-11-24 | Team 05 (with Claude) | From `UC-PAR-review-child-data`: the Child Identity Store is queried by the caller's family ID and child ID (`OI-25`); §8.2.9 logs child-data views and exports without file contents; the review reuses Main Parent sign-in throttling for both re-auth actions (`OI-63`); export format and requester confirmation are `OI-64`. Numbered after the child-deletion design in v0.19. |
| 0.21 | 2026-11-24 | Team 05 (with Claude) | From the `UC-REC-parent-review` design in `design/rec.md`: the parent's "batch ready" notice is read from the pending batches by Recommendation, not stored by Notification (§5.2); the batch review window joins the configuration in §8.2.6 (`OI-69`); Scheduled Cleanup also records the release of a recommendation batch whose stored handoff deadline has passed, which every read already treats as released (§5.2, review of #118). |
| 0.22 | 2026-11-24 | Team 05 (with Claude) | `design/par.md` extended for `UC-PAR-suggest-book`: section 8.2.11 lets a child's screen show a parent suggestion's note under a generic label that names no parent; sections 8.2.5 and 8.2.7 add the suggestion note (at most 250 characters, never logged); section 8.2.8 adds the deletion of pending suggestions to the report and block transactions (review of #120). `OI-67`, `OI-68` and `OI-70` filed. Renumbered from v0.17 on merging `main`: v0.21 is claimed by open #118 and #126 |
| 0.23 | 2026-11-25 | Team 05 (with Claude) | From the `UC-REC-kid-review` design in `design/rec.md`: §5.2 Shelf names `addShelfEntryInTx`, the shelf write a child's reaction makes; §8.2.8 lists a child's reaction, its shelf entry and the deletion of the book's pending parent suggestion as one transaction |
| 0.24 | 2026-11-26 | Team 05 (with Claude) | Checkpoint 3 pipeline: §8.2.10 names the pull request checks and the `main_protect` ruleset that requires them; §11 records the lint scope as debt (`TD-lint-src-only`). Renumbered from v0.21 on rebasing onto `main`, where v0.21 to v0.23 are taken (review of #126) |
| 0.25 | 2026-11-26 | Team 05 (with Claude) | Checkpoint 3 observability: a public health check joins §8.1 and §8.2.3; §7 filled in; §8.2.7 says where logs go, which error fields are logged and where metrics come from; §11 records `TD-no-alerting`. 0.24 is taken by #126 |
| 0.26 | 2026-11-27 | Team 05 (with Claude) | From the `UC-SHLF-par-finish-book` design (review of #155): the team decision that the flag record is the admin's alert (`docs/Team_Decisions.md`) is applied to §1.2's quality goal 2, §4, §5.2's Safety Flagging and Notification rows, §8.2.8, §8.2.9 ("safety flags", no longer "and their delivery") and risk 3. 0.25 is #145's |
| 0.27 | 2026-12-01 | Team 05 (with Claude) | Section 8.2.11 follows the changed `BR-kid-no-metrics` (business rules v0.10): a child may be shown what the rule allows about their own reading. `OI-31` is resolved. |
| 0.28 | 2026-12-02 | Team 05 (with Claude) | Section 8.1, Child sign-in: a child is suspended by the suspension of their Main Parent, not of any parent (`OI-47` resolved, use cases v0.31). |
| 0.29 | 2026-12-01 | Team 05 (with Claude) | From the `UC-PAR-revoke-consent` design in `design/par.md`: §8.1 Child sign-in says a revocation ends the family's children's sessions in its own transaction and sign-in takes the consent lock; §8.2.8 lists the revocation as one transaction and adds the rule that every write that collects or adds a child's data for the service, child sign-in included, writes the family's Consent Record through `lockConsentForWrite`, and names the writes that take no lock (a child's deletion, safety removals, cleanup purges, `markNoticeSeen`). Revocation is per family (`OI-45`, team proposal). |
| 0.30 | 2026-12-01 | Team 05 (with Claude) | `design/adm.md` extended for `UC-ADM-reinstate-account`: §8.2.8 adds the reinstatement transaction, the rule of one open suspension record of each scope, own and with the Main Parent (the `accountSuspensions` record the suspend designs will write; revised for the resolved `OI-47` in the review of #188), and `lockFamilyForSuspension`, the family lock that orders a reinstatement against a Main Parent suspension; §8.2.9 audits reinstatements; the Notification row stores reinstatement notices. Numbered v0.30; v0.29 is #178's. |
| 0.34 | 2026-12-04 | Jayapradeep Jayaraman Srinivas (with Codex) | From `UC-PAR-review-child-data`: §5.2 assigns the short-lived `childDataExportConfirmations` store to Identity & Access, §8.2.8 says creating and consuming a confirmation take the child write lock but no consent lock, and §8.2.7 bars logging its confirmation tokens. |
| 0.35 | 2026-12-03 | Team 05 (with Claude) | Issue #171 (v0.31 and v0.32 are claimed by open #200 and #199, and #183 took v0.34): §8.1 Child sign-in moves to the Kid side of one shared sign-in page, which replaces the separate child sign-in, parent sign-in and sign-up pages (`design/shlf.md`, `design/par.md`). `OI-95` filed; until it is answered the Kid side has no link to any parent page, and `as=child` overrides `mode` (PR #197 review). New §8.2.12 Page layout: one shell per audience, the back link, the action row, pop-ups and sign out in fixed places, shared layout components and design tokens. Both are team proposals until the Stage A pull request is approved. |
| 0.36 | 2026-12-03 | Team 05 (with Claude) | From the `UC-REC-kid-onboarding` favorite-book search in `design/rec.md` (issue #176): §5.2 Catalog names `searchPickerBooks` as the onboarding read in place of `listPickerBooks`, and `KD-book-exclusion` gains a dated refinement for that search and its save. Numbered 0.36 on `main` at 0.35 (#197); `main` has since moved to 0.38 (#200 took 0.37, #202 0.38), so this row is listed in number order and the version line stays 0.38 |
| 0.37 | 2026-12-02 | Team 05 (with Claude) | `design/adm.md` extended for `UC-ADM-suspend-parent-account`: §8.1 Authentication adds the suspended parent's refusal and the sign-in re-check with the suspension's after-commit session sweep; §8.2.8 adds the parent-suspension transaction, makes every parent suspension take the family suspension lock (`lockFamilyForSuspension`, from v0.30; the reinstatement's entry now says every parent's suspension writes it, not only the Main Parent's) and requires every write that creates an account in the family to write the same Consent Record (child creation does; the Sub Parent creation design must), lists that lock among the writes that keep children safe after a revocation, exempts the suspension from `CHILD_NOT_FOUND` so it skips a deleted child, and allows one open suspension of an account's own and one with its Main Parent (`OI-47`); the Notification row stores suspension notices. Numbered 0.37 because `main` is at 0.35 (#197) and open #199 claims 0.36; whichever merges later renumbers. |
| 0.38 | 2026-12-05 | Team 05 (with Claude) | Issue #171 Stage B (v0.36 is claimed by open #199, and #200 took v0.37), from the PR #202 review: §8.2.12 stacks the action row below about 360 px with the secondary action above the main one, so the order on screen matches the Tab order at every width, and the pop-up moves to `src/app/_components/` after #198 instead of in Stage B. A team proposal until PR #202 is approved. |
| 0.39 | 2026-12-05 | Team 05 (with Claude) | `design/par.md` extended for `UC-PAR-view-growth-report`: §5.2's Accounts & Family row says the Parent Dashboard reads the child's data through existing Shelf and Recommendation reads, stores nothing, and shares the radar chart with the child dashboard. Numbered v0.39 on `main` at v0.38 (#202) |
| 0.40 | 2026-12-06 | Team 05 (with Claude) | Issue #171 Stage C, child pages (#214): §8.2.12 records the pop-up in `src/app/_components/` (moved now that #198 has merged), says a layout reads no session and each page renders its own header after its session check, and leaves the nickname and avatar out of the child home's header, because the home's heading already shows them once (`UC-SHLF-kid-dashboard`). A team proposal until the pull request for #214 is approved. |
| 0.41 | 2026-12-08 | Team 05 (with Claude) | Issue #171 Stage C, parent, admin and public pages (#215, #216, #217): §8.2.12 says the shared sign-in page uses the public shell on every side, the Kid side included, and that a route's error page renders its audience's header itself, because it replaces the page and the page's header with it. It also names the shared sign-in page as the one exception to the shared styles and gives the words on its first toggle. A team proposal until the pull request for #217 is approved. |

---

## 1. Introduction and Goals

_Due: Checkpoint 1._

### 1.1 Requirements overview

_[Your [specification](../docs/requirements/software-requirements-specification.md) and your [use cases](../docs/requirements/use-cases.md) are the requirements overview. Link them here; do not summarize them.]_

The requirements overview is the [software requirements specification](../docs/requirements/software-requirements-specification.md) and the [use cases](../docs/requirements/use-cases.md).

### 1.2 Quality goals

_[The **three** quality attributes that most shape your system, in priority order. Pick them from section 9 of your [specification](../docs/requirements/software-requirements-specification.md) and cite their identifiers. If you cannot rank them, ask your client which one they would give up first; that answer is the ranking._

_These are usually the top rows of the table in section 9.1, and the two do different jobs. Here, say why each goal matters to your client. There, say which decision it forces._

_BookBuddies' ranking below was accepted by the team on 2026-10-02; it still needs the client's confirmation.]_

| Priority | Quality goal | Specification handles | Why it shapes the architecture |
|---|---|---|---|
| 1 | Children's personal data stays private | `SEC-pii-boundary`, `SEC-role-authorization`, `DI-pii-segregation`, `CO-coppa-adjacent`, `UC-ADM-flag-review` | The users are children aged 6–11. The system stores no real name for a child (`OI-23`), but it does hold age, grade, a username and a longitudinal record of what the child reads (`DI-child-stored`, `DI-child-id`). A child's details reaching the admin, another family, or a log is a COPPA-adjacent exposure, not a bug, and the separation has to exist in the first schema because it cannot be retrofitted (`RI-pii-boundary-leak`). The planned exceptions are the admin's flagged-content review, which reaches a flagged child's nickname, internal child ID, age, grade and username (`KD-admin-flag-review`, `OI-15`), and the admin's lookup of one child's usage data by internal child ID, which shows nothing identifying (`KD-admin-usage-lookup`). |
| 2 | A flagged parent note reaches an admin for human review | `SAF-flag-delivery`, `FR-NOTE-flagging`, `SAF-child-content`, `UC-PAR-create-kid-account`, `UC-SHLF-par-finish-book`, `UC-ADM-flag-review` | Children write no free text, so the only text that could hold sensitive or concerning content is the parent's optional note. A match on the internal word list must reach an authorized admin, so the flag has to be saved with the note and listed for the admin, not only logged; the flag record is the admin's alert. The system takes no automatic action and sends nothing to an outside party (`BR-note-safety-flagging`, `OI-18`). |
| 3 | Someone other than the team can run and change it | `MNT-handover`, `CO-single-application`, `OE-hosting` | The team graduates, and who will host and maintain BookBuddies is unknown (`OI-9`). Every extra moving part is one more thing a future maintainer may not be able to operate. |

### 1.3 Stakeholders

_[Your stakeholders are profiled in section 3.1 of [vision and scope](../docs/requirements/vision-and-scope.md). Link it here; do not copy it.]_

Stakeholders are profiled in section 3.1 of [vision and scope](../docs/requirements/vision-and-scope.md).

## 2. Architecture Constraints

_Due: Checkpoint 1._

_[The constraints the architecture has to honor. They are already written as `CO-*` in section 2.4 of your specification, and `OE-*` in section 2.3; **list the identifiers here, do not restate them.** Add one sentence only where a constraint narrows an architectural choice in a way that is not obvious from its text._

_Your technology stack is a constraint only if something external fixes it: the client's IT department, an existing system, or the person who maintains this after you graduate. A stack your team chose is a decision, and it goes in section 9 with the alternative you rejected.]_

Constraints from section 2.4 of the specification:

- `CO-single-application`: rules out separate services; it is why section 5.1 has one application container (`KD-deployment-shape`).
- `CO-no-ebook`
- `CO-no-social`: with no child-to-child data path, authorization only has to keep families apart, never mediate between children.
- `CO-rules-first-recommender`: the recommender is code inside the application over the stored catalog; no ML service, model store or vector database in the MVP. The client accepted this for V1 on 2026-10-28 and asked what adding AI later would need (`OI-2`).
- `CO-no-reading-level-assessment`
- `CO-coppa-adjacent`: read here as requiring PII separation and recorded parental consent from the first schema (quality goal 1).
- `CO-technology-stack`: nothing external fixes the stack, so it is not a constraint in this section's sense. The team chose it on 2026-10-05, and it is recorded as `KD-tech-stack` and `KD-auth-sessions` in section 9.2. The specification records it the same way (SRS v0.4, `CO-technology-stack`).

Operating environment from section 2.3 of the specification:

- `AS-limited-prototype` (vision and scope §2.7, an assumption and not a constraint): the current version is a limited prototype, built so that a larger catalog, longitudinal child data and parent notifications can grow without a rebuild (client answers 2026-10-28, overall comments and Q12).
- `OE-web-first`: one responsive web front end serves children and parents on desktop and mobile browsers; no native app in the MVP.
- `OE-hosting`: the application runs on Vercel and the database on MongoDB Atlas (`KD-tech-stack`). Who pays for and maintains them after the team graduates is still open (`OI-9`).

## 3. Context and Scope

_Due: Checkpoint 1._

_[One C4 context diagram: your system as a single box, every kind of user, and **every external system** it talks to (email, payment, an identity provider, a client database, an LLM, a file store). An external system discovered halfway through the build is a schedule risk you could have seen at the start._

_Your specification already lists the external systems. Every system named in a software interface (`SI-*`, section 8.3), a communications interface (`CI-*`, section 8.5), or a dependency (`DE-*`, section 2.5) is a box here. A box with none of those behind it is an interface your specification is missing, so add it there too._

_This is your project's one context diagram. Section 4.1 of [vision and scope](../docs/requirements/vision-and-scope.md) holds the first draft: redraw it here in C4, then replace the drawing there with a link to this section, so there is one diagram to keep current._

_arc42 divides context into a **business context** (who and what crosses the boundary) and a **technical context** (the channels and protocols). This diagram is the business context. The protocols go on the arrows of the container diagram in section 5.1._

_The **trust boundary** is not drawn here. You name it in writing in section 8.1, as Project Pulse does._

_BookBuddies' context:]_

```mermaid
C4Context
    title System Context: BookBuddies

    Person(child, "Child", "Ages 6-11; signs in with a parent-chosen username and a generated password")
    Person(parent, "Parent", "Primary or secondary parent; creates and oversees child accounts, suggests and reports books, confirms finished books")
    Person(admin, "System Admin", "Manages the catalog and reports, reviews flagged parent notes, looks up one child's usage data by internal ID, suspends accounts")

    System(bb, "BookBuddies", "Recommends books, keeps each child's shelf, and gives parents oversight")

    System_Ext(dataset, "Curated Seed Catalog", "BookBuddies_Seed_Catalog.xlsx, 134 tagged books from the client; a file, not a live service")
    System_Ext(email, "Email Service", "Delivers parent account emails; Resend in production, Mailpit in development")

    Rel(child, bb, "Gets recommendations, keeps a shelf, rates books (structured choices only)")
    Rel(parent, bb, "Creates accounts, suggests and reports books, confirms finished books, adds an optional note, reviews shelf and ratings")
    Rel(admin, bb, "Manages catalog and reports, reviews flagged parent notes, looks up usage data by internal child ID, suspends accounts")
    Rel(bb, dataset, "Imports the seed catalog (offline, not live)")
    Rel(bb, email, "Sends parent account and sub-parent invitation emails")
```

What stands behind each external system:

| External system | Specification handles | Note |
|---|---|---|
| Curated Seed Catalog | `SI-book-dataset`, `DE-book-dataset`, `AS-book-data-source` | The client's spreadsheet, imported by hand and never called while a user is waiting. It replaces the Kaggle and GitHub datasets (`OI-1` resolved). Open Library is a later source for growing the catalog, not a dependency now. |
| Email Service | `CI-email-parent`, `SI-email-provider`, `DE-email-provider`, `AS-email-linking` | The provider, its cost and its written security assurances are not chosen yet (`OI-9`, `BR-coppa-no-third-party-disclosure`). |

Deliberately not in the diagram:

- **Child sign-in has no external system.** A child has no email. When a parent creates the child account (`UC-PAR-create-kid-account`), the parent chooses the child's username, BookBuddies generates a password that the parent sees once, and the child signs in with both (team decision, 2026-10-02; username added in use cases v0.9, 2026-10-06; `FR-ACCT-credentials` in the specification).
- **No third-party authentication provider:** sign-in runs inside the application with Auth.js (`KD-auth-sessions`), so no credential leaves the system.
- **Vercel and MongoDB Atlas:** they are where the containers run, not systems BookBuddies talks to. They appear in section 5.1 and, from Checkpoint 3, in section 7.
- **Authorities and any outside moderation service:** for V1 nothing is reported outside the system and no outside service sees a parent note (client answers 2026-10-28, Q4, Q6; `OI-18`, `OI-19`). They become boxes only if the client later asks for them.
- **An outside AI service:** V1 recommends by rules inside the application (`CO-rules-first-recommender`). A later AI stage would add a box and the legal steps `BR-coppa-no-third-party-disclosure` describes (`OI-2`).
- **A push notification service:** the weekly check-in is in-app for now; a push channel would add a box and need the parent's contact details (`OI-30`).
- **Teachers, schools and LMSs:** the teacher role was removed (`BR-user-roles`), and there is no school-system integration (`SI-no-lms`).

## 4. Solution Strategy

_Due: Checkpoint 1._

_[Three to five bullets: the few moves that shape everything else. arc42 suggests four kinds: the technology you build on, how the system is divided at the top level, how the quality goals in section 1.2 are met, and any organizational choice that shapes the code (who maintains what, what you buy instead of build)._

_Each bullet is one sentence, and it cites what explains it: the key decision in section 9.2 where one exists, and otherwise the quality goal and the building block in section 5 it shapes. Keep it short; the reasoning lives in section 9. A bullet that cites nothing is either not load-bearing, or it is a decision you have not written down yet._

_BookBuddies' strategy:]_

- **One Next.js application on Vercel with one MongoDB Atlas database** (`KD-deployment-shape`, `KD-tech-stack`): the user interface and every server rule ship together, because `CO-single-application` requires it and an unknown future maintainer has to be able to run it (quality goal 3).
- **Child data sits behind two independent walls** (`KD-pii-segregation`, `KD-auth-sessions`): identifying details live only in the Child Identity Store, and every request is authorized on the server and scoped to one family through revocable database sessions (quality goal 1; section 8.1). Everything a child does is recorded under an internal child ID and never under a name (`DI-child-id`). The admin's one planned route to child details is flagged-content review (`KD-admin-flag-review`), and whether the client accepts it is open (`OI-15`); the admin's lookup of one child's usage data by that ID shows nothing identifying (`KD-admin-usage-lookup`).
- **Recommendations are rules running inside the application over a locally stored catalog**, loaded by an offline import (`CO-rules-first-recommender`, `KD-catalog-import-offline`). The recommender mode is one system-wide setting, so a later AI stage replaces the rules behind the same Recommendation component without touching the rest (quality goal 3). A parent's report is a permanent per-child exclusion that the recommender and manual search both honor (`KD-book-exclusion`).
- **A flag on a parent note is saved in the same transaction as the note, and the flag record is the admin's alert** (`SAF-flag-delivery`; Safety Flagging in section 5.2; section 8.2.8; team decision 2026-11-27), listed in `UC-ADM-flag-review`, so a note can never be stored without its flag (quality goal 2). Children write no free text (`BR-child-structured-responses`), so there is nothing else to screen.
- **Time-based rules are checked when data is read, not by a background job** (`KD-time-rules-on-read`), because Vercel runs no long-lived process; a scheduled cleanup only removes what has already expired (quality goals 2 and 3).

## 5. Building Block View

_Due: Checkpoint 1. This section is most of what your TA checks._

### 5.1 Containers

_[One C4 container diagram: the separately running or separately stored pieces inside your system box. For most projects that is a front end, a back end, and a database, and sometimes a file store. Name each container's technology. Every external system from section 3 appears again here, attached to the container that talks to it._

_Label every arrow with what it does and the protocol it uses ("Sends confirmations [SMTP]"). Those protocols are arc42's technical context._

_Under the diagram, one or two sentences on **why the system is divided this way**, citing `KD-deployment-shape`. A reader who sees three containers should not have to guess why there are not seven._

_Three containers is a normal answer. If you have more than five, check each one against section 9: which decision, driven by which quality attribute, requires it to run separately?_

_BookBuddies' containers:]_

```mermaid
C4Container
    title Container Diagram: BookBuddies

    Person(child, "Child", "Signs in with a parent-chosen username and a generated password")
    Person(parent, "Parent", "Primary or secondary parent")
    Person(admin, "System Admin", "Manages the catalog and reports, reviews flagged parent notes, looks up usage data by internal child ID, suspends accounts")

    System_Boundary(bb, "BookBuddies") {
        Container(ui, "Web UI", "Next.js / React, TypeScript", "Child, parent and admin screens, running in the browser")
        Container(app, "Application", "Next.js on the Node.js runtime, TypeScript, Vercel Functions", "Server components, server actions and route handlers; every business rule and every authorization check")
        ContainerDb(db, "Database", "MongoDB Atlas", "Accounts, sessions, child identities (own collection), catalog, shelves, finish confirmations and shelf requests, recommendation batches and reading and interest profiles, parent notes and their flags, reports and per-child exclusions, dangerous content list, notifications, usage records, audit log")
        Container(importer, "Catalog Import", "Node.js script, TypeScript", "Run by a developer to load or refresh the seed catalog from the curated spreadsheet")
    }

    System_Ext(dataset, "Curated Seed Catalog", "BookBuddies_Seed_Catalog.xlsx")
    System_Ext(email, "Email Service", "Resend in production, Mailpit in development; reached over SMTP")

    Rel(child, ui, "Uses", "HTTPS")
    Rel(parent, ui, "Uses", "HTTPS")
    Rel(admin, ui, "Uses", "HTTPS")
    Rel(ui, app, "Calls server actions and route handlers", "JSON/HTTPS")
    Rel(app, db, "Reads and writes", "MongoDB driver over TLS")
    Rel(app, email, "Sends account and invitation emails", "SMTP")
    Rel(importer, dataset, "Reads the spreadsheet file", "file")
    Rel(importer, db, "Upserts catalog books", "MongoDB driver over TLS")
```

The system is one application and one database (`KD-deployment-shape`). The Web UI is a separate container only because it runs in the browser; it is built and deployed with the Application as one Vercel project. The Catalog Import is the one other running piece, a script run by hand, because the catalog is loaded offline, never during a user request (`KD-catalog-import-offline`). A Vercel Cron job calls a protected route on the Application to purge expired records (`KD-time-rules-on-read`) and, once its schedule is settled, to create the weekly parent check-in notices (`OI-30`); it is a trigger, not a container, and is described in section 7.

### 5.2 Use case areas and components

_[One row per use case area in your [use cases](../docs/requirements/use-cases.md), taken from the area column of [traceability.md](../docs/traceability.md) section 1, plus one row per **cross-cutting component** that no single area owns (authentication, notifications, file handling, an integration with an external system). A use case area with no row is a part of your system with no home; a component with no area and no cross-cutting reason is one nobody asked for._

_**Responsibility** is one sentence, what the component owns, not how it works. **Depends on** names other components and external systems, never classes. **Status** is `provisional` until the component has been built through at least one use case, and `proven` after that. At Checkpoint 1 every row is `provisional`; Checkpoint 2 turns at least one to `proven`._

_Project Pulse's component tables also name each component's package. They can because its code exists; yours does not yet, so a row here is a name and a responsibility, and packages come with the design-of-record in week 7._

_BookBuddies' components:]_

| Use case area | Component | Responsibility | Depends on | Status |
|---|---|---|---|---|
| `PAR` | Accounts & Family | Owns parent accounts (primary and sub parents, including the sub-parent invitation and setup), child accounts (each with an internal child ID), the parent note and its text and state (`design/par.md`), with the flag record owned by Safety Flagging, consent records, parent book suggestions, the parent's weekly dashboard (`UC-PAR-view-growth-report`, which reads the child's data through Shelf's and Recommendation's existing reads and stores nothing; its radar chart is a component shared with the child dashboard, `design/par.md`), and parent book reports with the per-child exclusions they create, the parent's data rights (review and export, revoking consent, deleting a child's data or account), and, through Shelf, the parent's decisions on shelf requests | Identity & Access, Child Identity Store, Recommendation, Shelf, Notification | provisional |
| `REC` | Recommendation | Owns each child's reading profile (interests, favorite books, reading-level input) and derived interest profile, the system-wide recommender mode, rules-based batch generation that honors blocked books and per-child exclusions and learns from the child's choices and ratings, the parent note and shelf history, the 3 follow-up books after a rating, parent review and release of batches, and the child's reactions | Catalog, Child Identity Store, Shelf, Accounts & Family | provisional |
| `SHLF` | Shelf | Owns each child's shelf in four categories (Reading Now, Want to Read, Maybe Later, Finished), finish confirmations (a parent confirms a finish before the child can rate), ratings, shelf history, the child dashboard (`UC-SHLF-kid-dashboard`), keyword search that honors exclusions, shelf requests and their parent approval, and parent removal with its notice; it adds the shelf entry for a child's "Yes" or "Maybe later" through `addShelfEntryInTx`, which Recommendation calls in the reaction's transaction (`design/rec.md`, `UC-REC-kid-review`) | Catalog, Accounts & Family, Safety Flagging, Notification, Identity & Access | provisional |
| `ADM` | Administration | Owns catalog management (add, edit, tag, block, unblock), the reported-books list and its decisions (block, discard, warn), child and parent account suspension and reinstatement, the dangerous content list, the audit log view, aggregate statistics including the V1 engagement measures, the lookup of one child's usage data by internal child ID (`KD-admin-usage-lookup`), and flagged-content review, which is the only admin path to child details (`KD-admin-flag-review`) | Catalog, Accounts & Family, Shelf, Recommendation (usage lookup only), Safety Flagging, Child Identity Store (flagged-content review only), Identity & Access, Notification | provisional |
| (cross-cutting) | Identity & Access | Signs users in, owns the short-lived `childDataExportConfirmations` store (`UC-PAR-review-child-data`), issues and revokes database sessions (a suspension ends them at once), records sign-in times under the internal child ID for the retention measure and the usage lookup (a child sign-in record, `design/shlf.md`) (keeping no IP address or device identifier beyond what security needs, `DI-usage-records`), and decides what each role and family may reach; every server action and route handler goes through it | Notification | provisional |
| (cross-cutting) | Child Identity Store | The only component that reads or writes a child's age, grade and reading level (`DI-child-stored`; the system holds no real name, `OI-23`), with three named read paths: age, grade and reading level for the recommender, age and grade for flagged-content review, and age, grade and reading level for a parent confirmed under `UC-PAR-review-child-data`. Everything else holds the internal child ID, nickname and avatar. The username and password hash stay with Identity & Access | Identity & Access | provisional |
| (cross-cutting) | Catalog | Owns books, tags, catalog status (draft until an admin publishes it, then active, or blocked) and custom tags; every catalog read leaves out blocked books, including the onboarding favorite-book search (`searchPickerBooks`, at most 20 books per search, `design/rec.md`), the save's check (`findActiveBookIds`) and the parent's book list for suggestions (`listPickerBooks`, `design/par.md`) and the shelf read (`getBooksForShelf`, `design/shlf.md`, which also returns the author and series name for the child's book details); filled in bulk by the Catalog Import and one book at a time by the admin (`UC-ADM-add-content`) | Curated Seed Catalog (through the Catalog Import) | provisional |
| (cross-cutting) | Safety Flagging | Screens a parent note against the internal word list when it is saved and, on a match, records its flag, the detection method and version in the same transaction, and the flag record is the admin's alert, with no separate alert stored; takes no automatic action and sends nothing outside. The word list and flag categories are not yet written, and a stronger detector would replace the list behind this same component (`OI-19`) | Notification | provisional |
| (cross-cutting) | Notification | Stores every in-app notice and alert (removal notices, "not finished yet" notices, false-report warnings, shelf-request prompts, the weekly parent check-in, account suspension and reinstatement notices; the parent's "batch ready" notice is not stored here but read from the pending batches by Recommendation, `design/rec.md`), lets the child's shelf read and mark seen the notices addressed to that child until each is seen, and sends every email the system sends; push delivery is not decided (`OI-30`) | Email Service | provisional |
| (cross-cutting) | Scheduled Cleanup | Purges records whose time has passed, such as unconfirmed accounts past the consent-confirmation window and child data past the inactivity limit (configurable, placeholders 14 days and 12 months, `OI-22`); creates the weekly parent check-in notices once their schedule is settled (`OI-30`); purges a dangerous content list entry once its retention period has passed, which the client has yet to set (`OI-27`); records the release of a recommendation batch left pending past its stored handoff deadline, which reads already treat as released, so the child's one pending slot is freed (`design/rec.md`, `UC-REC-parent-review` 2a); never the only thing enforcing a time rule | Vercel Cron | provisional |

Recommendation reads only age, grade and reading level from the Child Identity Store, through a function that returns no name. Its reading profile (interests and favorite books, `UC-REC-kid-onboarding`) and the derived interest profile sit under the internal child ID, not in the Child Identity Store, because they are not identifying. The internal child ID is the opaque ID created with the child account (`DI-child-id`); every record about a child keys on it, so history builds up over time without a name. The one other read of the store is `UC-ADM-flag-review`, through a separate function that returns a flagged child's age and grade and nothing else; the nickname and internal child ID come from Accounts & Family and the username from Identity & Access, through equally narrow functions (`KD-admin-flag-review`).

_[Check before Checkpoint 1: every area in your use case file appears in the first column, and every external system in section 3 appears in some Depends on cell.]_

## 6. Runtime View

_Due: Checkpoint 2. [One sequence diagram, for the use case your proving slice builds, from the user's action through every container and external system it touches. Leave this section empty until the slice exists; a sequence diagram of code nobody has written describes a guess._

_Draw it as a mermaid `sequenceDiagram`, and name the participants exactly as the containers in section 5.1 name them. If the use case calls an external system, show what happens when that system fails or does not answer; arc42 counts error scenarios among the most useful runtime views. Under the diagram, a sentence or two on anything a reader would not guess from it. Cite the use case by its `UC-*` identifier; do not restate its steps.]_

## 7. Deployment View

| Container (5.1) | Development | Production |
|---|---|---|
| Web UI | The developer's browser | Users' browsers, served by Vercel |
| Application | Node.js on the developer's computer (`npm run demo`, `npm run dev`) | Vercel Functions |
| Database | A local MongoDB replica set; the demo starts a temporary one | MongoDB Atlas |
| Catalog Import | `scripts/seed-catalog.mjs`, run by hand | The same script, run by hand against Atlas |

**How a change gets there.** A pull request to `main` runs the checks in [`pull-request.yml`](../.github/workflows/pull-request.yml) and merges once they pass and it is approved. No pipeline step deploys, and the production deployment has not been set up or verified yet. When it is, Vercel Cron calls the cleanup route daily ([`vercel.json`](../vercel.json)), and who operates the system is as in section 4.4 of [vision and scope](../docs/requirements/vision-and-scope.md).

**What survives a restart.** Everything the system keeps is in MongoDB. What an application instance holds in memory (the database client, the email transport, the parsed configuration) is rebuilt on its next start. The demo's temporary database is discarded when the demo stops.

## 8. Crosscutting Concepts

_[arc42 leaves this section an open list of concepts. This template fixes its first entry, 8.1 Security, because Checkpoint 1 asks for the trust boundary; 8.2 holds every other concept.]_

### 8.1 Security

_Due: named at Checkpoint 1, detailed at Checkpoint 2._

_[Four short paragraphs. The last three each cite the `SEC-*` requirement they answer:_

- _**Trust boundary:** the line between what you control and what you do not. Name the container that is the boundary and what sits outside it (the browser, every external system). Every request that crosses it is authenticated and authorized, and it covers every path your deployable answers, framework endpoints included. Project Pulse's Security & Compliance section shows the shape in three sentences._
- _**Authentication:** how a user proves who they are, and who issues the credential (your system, the client's sign-on, a third party)._
- _**Authorization:** the roles, and the rule for what a user may see beyond their role (a patron sees only their own orders). The second part is where most real breaches happen._
- _**Sensitive data:** what personal or regulated data the system stores, in which container, and which external systems receive any of it. How long it is kept and how it is disposed of are already in section 7.4 of your specification; cite them._

_Secrets (passwords, API keys, connection strings) never appear in this document or in the repository. Say where they will live, not what they are.]_

**Trust boundary.** The Application container is the boundary. Everything outside it is untrusted: the browser, including every client component and anything it sends; the Catalog Import's input file; the Email Service; and calls from Vercel Cron. Every server action and route handler is a public endpoint, including actions no page shows, so each one checks the session and role itself through Identity & Access before doing anything. Next.js middleware may redirect for convenience but is never the check. The cleanup route accepts only requests carrying the cron secret (`SEC-role-authorization`). The one public exception is the health check (`GET /api/health`), which takes no input, reads no collection and returns nothing about any person (8.2.7).

**Authentication** (`SEC-auth`, `KD-auth-sessions`). Parents sign in with email and password. Sub parents sign in with the username and password they chose at setup (`UC-PAR-create-sub-parent-account`). Children sign in with a username the parent chooses and a password the system generates (`UC-PAR-create-kid-account`); the parent sees the password once. Team decision, 2026-10-15, to confirm with the client (`OI-26`): the parent can reset the password and sees the new one once, and the child cannot change it. Whether the parent can see the current password is still open. Auth.js handles sign-in and sessions: the Credentials provider checks passwords, which are stored only as salted hashes, and sessions use Auth.js's database strategy through its MongoDB adapter. The cookie (httpOnly, SameSite=Lax, and Secure with Auth.js's `__Secure-` name on https) carries only a random session token, and deleting the session document signs the user out everywhere, as suspension needs (`UC-ADM-suspend-account`). Failed sign-ins are counted per account and slowed down (`SEC-signin-throttling`). Admin accounts are created by hand, never through sign-up. Refinement, 2026-11-17 (`design/par.md`, `UC-PAR-onboarding`): sessions are created by Identity & Access, which checks the password itself and writes the session document in the Auth.js adapter's shape, so that sign-up can create the session inside the transaction that creates the account; Auth.js still reads, expires and deletes sessions. A Main Parent signs out by deleting their session document, and resets a forgotten password through a single-use emailed link that ends every session they have; no use case covers sign-in, sign-out or reset yet (`OI-44`). A suspended parent is refused after a correct password and shown their suspension notice. Every sign-in of an existing account checks suspension again after creating its session and deletes that session if the account is now suspended, and a suspension deletes the affected sessions again after it commits, so a sign-in racing a suspension keeps its session only if that sweep fails, which is logged and not retried (`UC-ADM-suspend-parent-account`, `design/adm.md`).

**Child sign-in** (`OI-46`, `OI-47`, `OI-48`; `design/shlf.md`). A child signs in on the Kid side of the shared sign-in page (`/sign-in?as=child`; `/child/sign-in` redirects there), which shows only the child's username and password form and the privacy notice link that every side of the page shows (§8.2.12). Until the client answers `OI-95`, the Kid side has no link to any parent page, as the separate child sign-in page it replaced had none: the Kid / Parent toggle is on the Parent side only, and Stage C of issue #171 builds no toggle on the Kid side. Only a recorded answer that accepts the toggle adds it to the Kid side, where the Parent side's Create account form would still keep the consent flow (`BR-coppa-parental-consent`) (team proposal for issue #171, 2026-12-03). Each side keeps its own server action, session and throttle, and its own rule for who sees it (`design/shlf.md`, `design/par.md`). A child who signs in on a device where a parent is signed in ends that parent's session there, so a parent can hand a device to a child (`design/shlf.md`). A child's failed attempts are counted per account (`SEC-signin-throttling`), with one exception: a device where that child has signed in, marked by a signed cookie, keeps its own count, so no one can lock a child out of their own device remotely (`OI-49`). Every other caller shares the account's count, and an account is never locked. The numbers and the decay rule are in the design's configuration table (`design/shlf.md`). A child's session ends at the next midnight in one configured time zone, however late the child signed in, checked on read (8.2.2): after midnight a session cannot start a new visit, but a child who is still in the app keeps full access until every page or the app is closed (an open page sends a keep-alive, `design/shlf.md`), and a child who does nothing for 30 minutes is signed out. Each sign-in leaves a record under the internal child ID (`DI-usage-records`). A child whose consent was revoked or who is suspended, including by the suspension of their Main Parent (`OI-47`), cannot sign in. Revoking consent (`UC-PAR-revoke-consent`, per family) deletes every session of the family's children in the revocation's own transaction, and sign-in takes the consent lock inside its transaction (8.2.8), so no child session outlives or slips past a revocation (`design/par.md`).

**Authorization** (`SEC-role-authorization`). The roles are child, parent (primary and secondary) and admin. Beyond the role, every read and write is scoped: a child reaches only their own records; a parent reaches only children linked to their family; a sub parent's permissions relative to the primary parent are not defined by any rule (`UC-PAR-create-sub-parent-account`, `OI-25`); until they are, the team has decided (2026-10-15, to confirm with the client, `OI-25`) that a sub parent has the same access to linked children as the primary parent, but cannot create or delete accounts. An admin reaches the catalog, aggregate statistics, parent account references and the reported-books list (opaque references only), and never a child's details, with two exceptions. `UC-ADM-flag-review` reaches a flagged parent note and the flagged child's nickname, internal child ID, age, grade and username, with every view audited (`KD-admin-flag-review`). `UC-ADM-view-usage-stats` reaches one child's usage data by internal child ID, with no identifying field, and audits every lookup (`KD-admin-usage-lookup`). `BR-admin-limited-view` records this exception as the team's position (2026-10-26); the client has yet to confirm it (`OI-15`). The scope is applied in each component's data-access functions, not in pages, so a query cannot be written without it.

**Sensitive data** (`SEC-pii-boundary`, `DI-pii-segregation`). A child's age, grade and reading level (`DI-child-stored`) live only in the Child Identity Store's collection (`KD-pii-segregation`); the system holds no child real name (`OI-23`). The parent note and its flag are also sensitive: the note is visible to the parent, readable by the recommender and never sent to a child's screen (`BR-parent-note`). A flagged note and its flag category reach the admin only in `UC-ADM-flag-review`. A child's usage data is keyed by the internal child ID and is not identifying, but it is reachable by the admin only through the audited lookup. Parent reports (reason, comment and exclusion) are sensitive too, and the admin sees them only as opaque account references. The dangerous content list, created by a suspension and holding copies of flagged parent notes, is the most sensitive store in the system. Team decision, 2026-10-15: only the admin may view it, and each entry is deleted after a retention period the client has yet to set (`OI-27`). All of it is in MongoDB Atlas, encrypted in transit and at rest. The only external system that receives personal data is the Email Service, which gets parent names and email addresses and never child data. Parent note text is never sent to an outside service. The client agreed on 2026-10-28 (Q6) to a word list with human review and no outside service; a stronger detector, if testing calls for one, is decided later (`OI-19`). Retention and disposal are `DI-disposal` and `DI-retention` in section 7.4 of the specification, following `BR-coppa-retention`; the periods are configurable placeholders (12 months of inactivity, 14 days to confirm consent, `OI-22`), and the dangerous content period is still open (`OI-27`).

**Secrets.** The database connection string, the Auth.js secret, the cron secret and the email API key live in Vercel environment variables, separately for each environment, and in an untracked `.env.local` for development. They never appear in the repository or in this document.


### 8.2 Other concepts

_Due: Checkpoint 1, a subsection for every concept in the table below; then kept current, adding the file that shows each rule once code exists and a new concept whenever one appears. [Anything every component must do the same way. Your agent starts every session with no memory of the last, so a convention that is not written here gets reinvented each time. Write every concept now, while each is still cheap to choose; the last column says when a missing one would start to hurt._

_One short subsection each: the rule in one sentence, why, and the file that shows it done right once one exists. Put the one-line instruction in your charter too, citing this subsection, because the charter is what your agent always reads. Project Pulse's Crosscutting Concepts section is a worked example; its headings differ from this template's.]_

| Concept | The question it settles | When it usually bites |
|---|---|---|
| _Error handling_ | _What does a failure look like to the caller, and where is it caught?_ | _The second endpoint_ |
| _Time and time zones_ | _Whose clock decides a deadline, what zone is stored, and can a test set the time?_ | _The first deadline or "submitted late"_ |
| _API conventions_ | _What shape does every response take, and how are endpoints named?_ | _The second endpoint_ |
| _Code conventions_ | _Which libraries and idioms does every file use, and which are banned? (Formatting belongs to a formatter, not here.)_ | _The first file an agent writes_ |
| _Validation_ | _Where is input checked, and which check is the one that counts?_ | _The first form_ |
| _Configuration and secrets_ | _What differs between development and production, and where does it live?_ | _The first deploy_ |
| _Logging_ | _What is logged, at what level, and what must never be?_ | _The first bug you cannot reproduce_ |
| _Persistence and concurrency_ | _Where does a transaction begin and end, and what happens when two people edit at once?_ | _The first shared record_ |
| _Auditing_ | _Who changed what, and when?_ | _The first "who did this?"_ |
| _Testing_ | _Which kinds of test, at which layer, with what data?_ | _The first pull request_ |

**8.2.1 Error handling.** Every server action and route handler returns `{ ok: true, data }` or `{ ok: false, error: { code, message } }`, built by one shared helper; an unexpected error is caught at that boundary, logged with an error ID, and returned as a generic message. No response carries an exception's own message or stack, and each route segment has an `error.tsx` with a child-friendly message. Why: children need one calm, consistent error screen, and a database error can reveal what sits behind it. Shown in: not yet.

**8.2.2 Time and time zones.** Times are stored as UTC dates, and every "has this expired?" check compares against `now()` from one clock module that tests can set. A time-limited state stores its own deadline and is treated as expired the moment that passes, whether or not cleanup has run (`KD-time-rules-on-read`). Why: the consent-confirmation window, the retention deadlines and batch release all depend on time, the window and retention lengths are configuration (8.2.6), and Vercel runs no background process. Shown in: not yet.

**8.2.3 API conventions.** Our own pages change data through server actions, named verb-first (`moveBook`, `removeBookFromShelf`). Route handlers under `/api/` exist only for callers that are not our pages: Auth.js, the cron cleanup and the health check. Every action does the same three things in order: check the session (8.1), validate the input (8.2.5), then call the owning component. Why: one shape makes a missing authorization check easy to spot in review. Shown in: not yet.

**8.2.4 Code conventions.** TypeScript in strict mode everywhere, including the Catalog Import, with no `any` in domain code. Only a component's own data-access functions touch its collections; no page, action or other component imports the MongoDB client. Server-only modules are marked with the `server-only` package so they can never be bundled into the browser. Pure validation code that the browser, the server and the import script all share (no database, clock, session or Node-only imports) lives under `src/shared/<component>/` and is not marked `server-only`. Data access uses the native MongoDB driver with no Mongoose (team decision 2026-11-18, `docs/Team_Decisions.md`; reasoning in `design/adm.md`, Key decisions), and a person confirms the `mongodb` package and version before it is added. Why: an agent writing a new file needs to know where database code is allowed to live. Shown in: not yet.

**8.2.5 Validation.** Every server action and route handler validates its input with a zod schema before doing anything else, and that is the check that counts. Validation in the browser is only for friendliness. Free text comes only from parents (the parent note and a parent suggestion's note, each at most 250 characters, and report comments) and has length limits, as do keyword searches (1–100 characters) and custom tags (1–30 characters). A child's responses (reactions, decline reasons, ratings) are checked against fixed lists, never accepted as text (`BR-child-structured-responses`). Key collections also carry MongoDB schema validation as a backstop. Username and password rules are still TBD (`UC-PAR-create-kid-account`), so their checks are written once the rules are. Why: anything from the browser is untrusted (8.1). Shown in: not yet.

**8.2.6 Configuration and secrets.** All configuration comes from environment variables, read and validated once at startup by one config module; the recommender mode (`UC-REC-recommend-quiz-rules`), the consent-confirmation window and the retention periods (placeholders 14 days and 12 months), the consent method settings and the batch review window (`UC-REC-parent-review`, `OI-69`) are among them, so they can change after testing and legal review without a code change (client answers 2026-10-28, Q9, Q13). Development uses a local or development database; Vercel preview deployments use their own database and never production data; production has its own. Secrets follow 8.1. Why: a preview deployment pointed at production data would expose real children's data to anyone with the preview link. Shown in: not yet.

**8.2.7 Logging.** Server errors and security events (failed sign-ins, refused requests, cleanup runs) are logged with an error or request ID. Passwords, session IDs, consent confirmation, password reset and child-data download confirmation tokens, email addresses, usernames, child nicknames, ages, grades, parent note text, parent suggestion note text, decline reasons, report comments and flagged passages are never logged. Each is one JSON object on standard output or error, which Vercel keeps as the deployment's runtime log. An error's name, code and database code name are logged only when they are on a fixed list; its message and stack never are. `GET /api/health` answers 200 with the database response time and the deployed commit, or 503 with the error ID of its log line. A 200 means the environment passed the config module's schema and the database answered; it does not show that every setting a feature needs is present. Request counts, error rates and durations come from the Vercel and MongoDB Atlas dashboards; the application has no metrics code of its own. Why: Vercel's logs sit outside the data controls in 8.1, so nothing personal may reach them. Shown in: [`log.ts`](../src/server/lib/log.ts), [`route.ts`](../src/app/api/health/route.ts).

**8.2.8 Persistence and concurrency.** Any change that must never happen without another is one MongoDB transaction: a shelf removal and its notice (`UC-SHLF-parent-remove-book`), a parent's finish confirmation with its note and flag (`UC-SHLF-par-finish-book`), a parent account and its consent record, a child account, its Child Identity Store record and its credentials, with any parent note and its flag (`UC-PAR-create-kid-account`), a book report with its exclusion, the shelf removal, the child's notice and the deletion of any pending parent suggestion of the book (`UC-PAR-report-book`, `UC-PAR-suggest-book`), a block with its report decisions, the removal of the shelf entries and the deletion of the book's pending parent suggestions (`UC-ADM-block-content`, `UC-PAR-suggest-book`), a child's reaction with its shelf entry and the deletion of the book's pending parent suggestion (`UC-REC-kid-review`), a suspension with its session deletion and dangerous content entry (`UC-ADM-flag-review`; `UC-ADM-suspend-account` for a suspension alone), a parent's suspension with, for a Main Parent, the with-main-parent records of the family's child accounts and Sub Parent, every affected session's deletion, the parents' notices and the audit entry (`UC-ADM-suspend-parent-account`), a reinstatement, which for a child or Sub Parent first takes the family's suspension lock (`lockFamilyForSuspension`, written by every parent's suspension too), with, for a Main Parent, the closing of the suspensions of the accounts suspended with it, the family's parent notices and the audit entries (`UC-ADM-reinstate-account`; an account has at most one open suspension of its own and one with its Main Parent, enforced by a unique partial index, `design/adm.md`), and a child account's deletion with all of the child's records, its sessions, the Consent Record entry, the audit entry and any Sub Parent notices (`UC-PAR-delete-kid-account`), and a consent revocation with the deletion of every session of the family's children (`UC-PAR-revoke-consent`). Every write that collects or adds a child's data for the service, child sign-in included, also writes the family's Consent Record through `lockConsentForWrite(tx, familyId)`, a conditional update that matches only while consent is confirmed and not revoked, and refuses when it matches nothing; child creation does the same through its own counter. The revocation's conditional update writes that same document, so such a write and a revocation that race conflict, and either the write commits first or it refuses (`design/par.md`). Writes that only remove data or keep children safe take no consent lock and still run after a revocation: a child account's deletion (`UC-PAR-delete-kid-account`), safety removals (an admin block, `UC-ADM-block-content`, and the report decisions in `book-decisions.ts`), a parent's suspension with its with-main-parent records (`UC-ADM-suspend-parent-account`), the Scheduled Cleanup's purges of what has expired, and marking a child notice seen (`markNoticeSeen`). Creating and consuming a child-data download confirmation also take no consent lock, because a linked parent keeps the right to review and export retained data after a revocation; both still take `lockChildForWrite` (`UC-PAR-review-child-data`, `design/par.md`). For a child account's deletion, every component that stores records keyed by the internal child ID exports one `deleteChildRecords(tx, childId)` that deletes only its own records, and Accounts & Family calls them all in the one transaction (`design/par.md`). Every other write that inserts or upserts a record for a child starts its transaction with `lockChildForWrite(tx, childId)`, Accounts & Family's conditional write to that child's account document, and stops with `CHILD_NOT_FOUND` when no account matches, except a parent's suspension (`UC-ADM-suspend-parent-account`), which skips a child whose lock matches nothing, because that child was deleted with all its records and no orphan record can result (`design/adm.md`). A read-only check is not enough, because a transaction reads a snapshot and would not conflict with the deletion; the conditional write does, so a write that races a deletion fails instead of leaving an orphan record. Child creation, which inserts the account, is exempt, and so is a write that only updates or deletes existing records by a filter, since after the deletion it matches nothing. Two inserting writes for the same child contend on that document, and `withTransaction` reruns the one MongoDB aborts. Every parent's suspension first takes `lockFamilyForSuspension(tx, familyId)`, an unconditional write to the family's Consent Record. Consent confirmation writes that document too, and so must every write that creates an account in the family: child creation does, through its own counter, and the design of Sub Parent creation must. A new account is then either suspended with the family or refused, whatever the consent state (`design/adm.md`). State changes that only one person may make (a batch released, a shelf request approved) use a conditional update so the first one wins and the second sees the new state. One MongoDB client is created per server instance and reused, because serverless functions otherwise exhaust connections. Development and tests run MongoDB as a replica set, since transactions need one. Why: `ROB-no-data-loss`, `SAF-flag-delivery`. Shown in: not yet.

**8.2.9 Auditing.** An append-only audit collection records who (account ID and role), what, which record, and when, for parent shelf removals, parent book reports and the admin's report decisions, false-report warnings, shelf-request decisions, safety flags, every view of child details in `UC-ADM-flag-review`, every child lookup in `UC-ADM-view-usage-stats` (admin, internal child ID and time, written before the data is shown), admin catalog changes, suspensions and reinstatements, password resets, data deletions, and parent views and exports under `UC-PAR-review-child-data`. It holds IDs only, never child-identifying fields or note text. The admin reads it through `UC-ADM-view-audit-log`; nothing edits or deletes an entry. Why: the first "who removed this?" or "was the parent alerted?" question needs an answer that does not depend on logs. Shown in: not yet.

**8.2.10 Testing.** Unit tests (Vitest) cover the rules engine, flag screening and time rules, using a fixed clock. Integration tests run against an in-memory MongoDB replica set and cover data access, transactions and authorization, with at least one "another family is refused" test per component. Authorization tests also check that an admin session cannot reach a child's identifying details or a parent note outside `UC-ADM-flag-review`, that the usage lookup returns only its listed non-identifying fields and writes its audit entry first, that a reported book never returns for that child, and that a child cannot rate a book before a parent confirms the finish. End-to-end tests (Playwright) cover the core loop: onboarding, recommendation, review, shelf, parent confirmation, rating. Automated test data is invented, never real children's data. The few real child testers the client plans (client answers 2026-10-28, Q2; `OI-13`) go through the same consent flow and appear only in the pilot, never in fixtures. Every pull request to `main` runs six checks in [`.github/workflows/pull-request.yml`](../.github/workflows/pull-request.yml): `format` (Prettier), `lint` (ESLint with `typescript-eslint`'s strict type-checked rules, the static analysis), `typecheck` (`tsc --noEmit`), `build`, `test` (unit and integration) and `e2e` (Playwright against the production build). None may fail without failing its job, and the `main_protect` ruleset requires all six, so a pull request cannot merge while any is red. What the checks leave out is debt in section 11. Why: the rules that protect children are the ones a refactor breaks silently. Shown in: not yet.

**8.2.11 Child-facing views.** Anything sent to a child's screen carries book data, the child's own nickname and avatar, what `BR-kid-no-metrics` allows about the child's own reading, and nothing else: no streaks, page counts, reading level or comparisons (`UI-kid-no-metrics`, `BR-kid-anonymous-profile`). Team decision, 2026-10-15: the nickname and avatar are the only child identity fields on child-facing screens, as `BR-kid-anonymous-profile` says. `UC-PAR-create-kid-account` collects the nickname (use cases v0.13). The system holds no real name for the child, and a parent's note is never sent to a child's screen (`BR-parent-note`). The child dashboard (`UC-SHLF-kid-dashboard`) is shown to the child as book data, words and a radar chart with no numbers, scale marks or comparisons, which `BR-kid-no-metrics` allows. A parent's report produces a removal notice that gives no reason and does not name the parent (`BR-parent-report-book`). **Exception (developer, 2026-11-19):** a parent suggestion (`UC-PAR-suggest-book`) may carry the parent's suggestion note, shown as plain text, and the generic label "From your grown-up", which names no parent and does not say Main or Sub; nothing else about the parent reaches the child (`FR-REC-parent-suggest`, `design/par.md`). Why: a child-facing response is the easiest place to leak a field by accident. Shown in: not yet.

**8.2.12 Page layout.** Every page renders inside one shell for its audience (child, parent, admin, or public for pages with no session). Every page has the same parts in the same places:

- A **header bar** on every signed-in page, with the app name on the left and **Sign out** on the right. Parent and admin pages show Sign out on every page. The child shell shows it on the child home (`/child`) only: a child's password is generated by the system, so a child who signs out by accident usually needs a parent to sign back in. A child's header also shows the child's nickname and avatar, as 8.2.11 allows, except on the child home, whose own heading is the nickname under the avatar, so the header does not show them a second time.
- One **back link**, top-left above the page's heading, worded "← Back to <page>" with the page named in the glossary's terms. Each page has one fixed page to go back to, which its design names, and the back link always names and opens that page, however the user arrived; it never follows the browser's history or a `from` parameter. It appears only on a page that has a page to return to, so home pages have none, and it is the only back control on the page: an outcome screen shows its message under the same back link, never a second back button. A pop-up has no back link (below).
- One **action row** at the end of the page's content: the main action on the right, and Cancel or another secondary action on the left. On parent and admin screens, removing or deleting is a main action styled as destructive, in the same place. On a child's screen the safe choice (for example "Keep it on my shelf") takes the main slot and the removal goes on the left, so a child is not taught to press the right-hand button to remove something. Below about 360 px wide the row stacks in the same order, Cancel or the secondary action above and the main action below, so the order on screen is the keyboard's Tab order at every width.
- The **privacy notice link** where `BR-coppa-notice` requires it (`COPPA-online-notice`): on the child shell; on every side of the shared sign-in page, because `/` opens that page, so it is the home screen; and beside the consent notice on Create account.
- A **pop-up** opens over its page for an action on one item, as every shelf action has been since issue #172. It has no back link. Its title is its heading, and its action row is at its bottom, in the same order as a page's. Escape, a tap outside and the row's Cancel all close it, and all three count as Cancel. An outcome screen inside a pop-up shows its message and one control in the main slot, such as "Back to my shelf", which closes the pop-up; that control is the pop-up's only back control.

The shells, the back link, the action row and the pop-up are shared components under `src/app/_components/`, and colors, spacing and button styles are CSS variables in `globals.css`, so no page sets its own. A shell only displays; each page and action still checks the session itself (8.1). So a layout renders the shell and reads no session, and each page renders its own header after its session check, from what that check returned. A route's error page (`error.tsx`) replaces the page, header included, so it renders its audience's header itself. The signed-out pages are one shared sign-in page, in the public shell on every side (the Kid side included, since no one is signed in there), with a Kid / Parent toggle, and on the Parent side a Sign in / Create account toggle. Until `OI-95` is answered, the Kid / Parent toggle shows on the Parent side only, and the Kid side has no link to any parent page (8.1, Child sign-in). The toggles keep the side in the URL (`?as=child`, `?as=parent&mode=sign-up`), so a redirect or refresh lands on the right side. `as` decides first: `as=child` shows the Kid side and ignores `mode`, so the Kid side never shows Create account, and `mode=sign-up` applies only with `as=parent` or no `as`. The page opens on Parent sign-in. The shared sign-in page is the one exception to the styles above. It uses the link green as its brand color, and its card sets its own corners and input and button heights, none below `--control-min-height`. Its first toggle's buttons read "I'm a kid" and "Parent". A use case's design names the shared components each new screen uses, and a screen that needs a pattern this section lacks adds it here first. The project skill `.claude/skills/bookbuddies-ui/` applies this section in `/design` and `/implement`.

A parent's page, and a pop-up over a child's page (no Sign out: only `/child` has it):

```text
+-------------------------------------+    +-------------------------------------+
| BookBuddies              [Sign out] |    | BookBuddies    (avatar)             |
+-------------------------------------+    +-------------------------------------+
| <- Back to <page>                   |    | # My Shelf  +---------------------+ |
| # <Page heading>                    |    |             | # Rate this book    | |
| ...content...                       |    |             | ...choices...       | |
|                                     |    |             |                     | |
| [Cancel]                     [Save] |    |             | [Cancel]     [Save] | |
+-------------------------------------+    |             +---------------------+ |
                                           +-------------------------------------+
```

Why: after the first demo, back, confirm and sign-out controls sat in a different place on each page (issue #171); children aged 6–11 learn a screen by where things are. Team proposal, 2026-12-03, for the team to approve in the Stage A pull request. Shown in: not yet.

## 9. Architecture Decisions

_Due: the table and one decision at Checkpoint 1; more as they are made._

### 9.1 Architecturally significant requirements

_[Not every requirement shapes the architecture. The **architecturally significant requirements** are the few that do: quality attributes and constraints where a wrong guess costs a redesign, not a bug fix. Functionality can be delivered by many structures; these are what choose among them._

_Your quality goals from section 1.2 are usually the top rows; cite them by identifier and do not explain them again. This table can also hold what is nobody's goal but still forces structure, such as a `CO-*` constraint._

_List three to six, ranked by importance to your client times difficulty to achieve. Reuse the specification's identifiers, never new ones. **At least one row is a `SEC-*` attribute.** Every system your team builds this year holds some personal data, and if no security requirement appears here, that data's protection was never designed; it will be added later, which is where security bugs come from.]_

| Rank | Requirement | Specification handles | Importance × difficulty | Drives |
|---|---|---|---|---|
| 1 | A child's details never reach the admin or another family, except a flagged child's details inside flagged-content review; the admin's child lookup shows no identifying field | `SEC-pii-boundary`, `DI-pii-segregation`, `UC-ADM-flag-review`, `UC-ADM-view-usage-stats` | High × High | `KD-pii-segregation`, `KD-admin-flag-review`, `KD-admin-usage-lookup` |
| 2 | Every request is authorized on the server, scoped to one family | `SEC-role-authorization`, `SEC-auth` | High × Medium | `KD-auth-sessions` |
| 3 | A flag on a parent note is saved with the note and reaches human review in the flag list, not only a log | `SAF-flag-delivery`, `FR-NOTE-flagging`, `UC-ADM-flag-review` | High × Medium | `KD-tech-stack` (transactions), section 8.2.8 |
| 4 | A book a parent reports never returns for that child | `BR-parent-report-book`, `UC-PAR-report-book` | High × Medium | `KD-book-exclusion` |
| 5 | One application someone else can maintain | `CO-single-application`, `MNT-handover` | High × Low | `KD-deployment-shape`, `KD-tech-stack` |
| 6 | Recommendations come from rules over a vetted catalog | `CO-rules-first-recommender`, `SAF-child-content` | Medium × Low | `KD-catalog-import-offline` |

### 9.2 Key decisions

_[One entry per key decision (`KD-*`), in the form below; it is what the wider industry calls an architecture decision record (ADR). Checkpoint 1 requires exactly one: **`KD-deployment-shape`**, whether your system ships as one deployable or several, and why. Every team makes this decision, and it is where over-engineering usually shows up first. Add others when you make them; do not invent them to fill the section._

_A decision without a **rejected alternative** is not a decision, it is a description. Name what you did not do and why not, so the next person does not redo the argument._

_A decision that turns out wrong is not deleted or rewritten. Mark it **Superseded by `KD-<new-slug>`** and write the new decision as its own entry, so the reasoning behind both stays readable._

_BookBuddies' decisions. Accepted ones were made by the team; Proposed ones were drafted and need team review.]_

**`KD-deployment-shape`: one Next.js application.** _Accepted, 2026-10-05._

- **Driving requirements:** `CO-single-application`, `MNT-handover`, `OE-hosting`.
- **Context:** A limited prototype for a few dozen families and a 134-book seed catalog (`AS-limited-prototype`, `AS-seed-catalog-size`, `OI-12`), built so it can grow without a rebuild; a student team; and an unknown maintainer after graduation (`OI-9`).
- **Decision:** The user interface and all server code are one Next.js project in one repository, deployed as one Vercel project, with one MongoDB Atlas database. The catalog import is a script, not a service.
- **Rejected:** A separate backend API (for example Express) beside the front end, or a separate recommender service. Either adds a second deployment, cross-origin authentication and failure modes between the parts, to solve a scaling problem this cohort does not have.
- **Trade-off:** A bad deploy affects the whole system; Vercel's instant rollback to the previous deployment is the mitigation.

**`KD-tech-stack`: TypeScript, Next.js, MongoDB Atlas, Vercel.** _Accepted, 2026-10-05._

- **Driving requirements:** `OE-web-first`, `CO-single-application`, `MNT-handover`.
- **Context:** The stack was a team decision (`CO-technology-stack`); nothing external fixes it.
- **Decision:** TypeScript throughout. Next.js for the user interface and, through route handlers and server actions on the Node.js runtime, the backend. MongoDB on MongoDB Atlas. Vercel for hosting.
- **Rejected:** A separate Node.js/Express server on another host (see `KD-deployment-shape`). A relational database such as PostgreSQL was the other serious option, since families, children and shelves are naturally relational.
- **Trade-off:** MongoDB has no foreign keys, so "no child without a parent" (`DI-integrity`) and every paired write are enforced in code and transactions (section 8.2.8), not by the database. Vercel runs no long-lived process and limits function run time, which forces `KD-time-rules-on-read`. Free tiers of both services suit a small cohort, but Vercel's free plan is for non-commercial use, so hosting after graduation needs an answer (`OI-9`).

**`KD-auth-sessions`: Auth.js with database sessions.** _Accepted, 2026-10-05._

- **Driving requirements:** `SEC-auth`, `SEC-role-authorization`; `UC-ADM-suspend-account`, `UC-PAR-create-kid-account`, `UC-PAR-create-sub-parent-account`.
- **Context:** Parents and sub parents sign in with a password. Children sign in with a username the parent chooses and a password the system generates when the parent creates their account. Suspending an account must end its sessions at once.
- **Decision:** Auth.js with its MongoDB adapter and the `database` session strategy. The Credentials provider checks passwords, which are stored only as salted hashes, and the cookie holds only a random session token. Out of the box, Auth.js allows the Credentials provider only with JWT sessions, so sign-in needs one small piece of glue: after the password check succeeds, it creates the session through the Auth.js adapter and sets the session cookie. Everything after that (looking up, expiring and deleting sessions) is Auth.js's own. Confirm the exact glue against the Auth.js version installed.
- **Rejected:** Auth.js's default JWT sessions, which cannot be revoked before they expire, so a suspended child would stay signed in. A hosted service such as Clerk or Auth0, which would hold children's sign-in data outside the system and add an external system to section 3.
- **Trade-off:** The sign-in glue goes around an Auth.js default, so an Auth.js upgrade can break it. It is security-critical, so it needs its own tests (section 8.2.10), and it is a candidate risk for section 11 at Checkpoint 2.
- **Refinement, 2026-11-17** (`design/par.md`, `UC-PAR-onboarding`): the glue does not go through the Credentials provider. Identity & Access verifies the password and writes the session document in the adapter's own shape, because sign-up must create the session in the same transaction as the account and the adapter's `createSession` takes no transaction handle. Rejected: the Credentials provider with adapter glue, which cannot join that transaction. A test proves Auth.js reads such a session back. Database sessions, and the rejection of JWT, are unchanged.

**`KD-pii-segregation`: child details in their own collection.** _Proposed._

- **Driving requirements:** `SEC-pii-boundary`, `DI-pii-segregation`, `CO-coppa-adjacent`, `UC-ADM-flag-review`.
- **Context:** The system stores a child's age, grade and reading level (`DI-child-stored`) but no real name (`OI-23`). Whether the admin may reach a flagged child's age and grade through flagged-content review is still to be confirmed (`OI-15`).
- **Decision:** A child's identifying details are stored in one collection, reached only through the Child Identity Store. Every other collection refers to the child by an opaque ID plus nickname and avatar. Admin code never imports the Child Identity Store, except the one flagged-content review function that `KD-admin-flag-review` allows.
- **Rejected:** One child document holding everything, with fields hidden per role. One forgotten projection in one query would leak a child's details.
- **Trade-off:** Giving the recommender age and grade, or flagged-content review a flagged child's age and grade, needs an extra lookup through a narrow interface.

**`KD-admin-flag-review`: flagged-content review is the admin's only route to child details.** _Accepted by the team: proposed 2026-10-15, confirmed 2026-10-26; pending client confirmation (`OI-15`)._

- **Driving requirements:** `UC-ADM-flag-review`, `UC-PAR-create-kid-account`, `UC-SHLF-par-finish-book`, `SAF-flag-delivery`, `SEC-pii-boundary`, `BR-note-safety-flagging`.
- **Context:** The client wants an authorized admin to review a flagged parent note "and enough context to review it", with access limited to authorized users (client answers 2026-10-28, Q5, Q6). `UC-ADM-flag-review` lets the admin see the flagged child's nickname, internal child ID, age, grade and username. `BR-admin-limited-view` and `SEC-pii-boundary` say the admin sees no child details otherwise, so the team treats this as the one exception until the client confirms it (`OI-15`).
- **Decision:** One admin screen, flagged-content review, may read a flagged parent note, its flag category and detected passages, and the flagged child's nickname, internal child ID, age, grade and username (the system holds no real name). It does so through one function in the Child Identity Store and one in Identity & Access, and no other admin page can call either. Every view writes an audit record with the admin's ID, the entry ID and the time, but never the content. Unflagging and classification are the only actions.
- **Rejected:** (a) Reading the exception broadly, so that any admin page may show child details: the admin becomes a route to all child data. (b) Showing the admin the flagged note only, with the internal child ID and no other child detail. This keeps `SEC-pii-boundary` whole and is the fallback if the client refuses the exception; the admin could still look up the child's usage data by that ID (`KD-admin-usage-lookup`).
- **Trade-off:** `SEC-pii-boundary` ("not reachable through any admin-visible table, API, support or debug tool") has to be read as "except this one route". The route is small, audited and tested, but it is a privileged path that every change to admin code must be checked against.

**`KD-admin-usage-lookup`: the admin sees one child's usage data by internal child ID, through read-only projections.** _Proposed, 2026-10-29._

- **Driving requirements:** `BR-admin-limited-view`, `UC-ADM-view-usage-stats`, `SEC-pii-boundary`, `DI-child-id`, `DI-usage-records`.
- **Context:** The client wants an authorized admin to pull up one child by internal ID to see reading interests, recommendations and responses, shelf activity, ratings and usage patterns over time, without a name or other identifying detail (client answers 2026-10-28, Q5, Q14). `KD-pii-segregation` says admin code never reads child details except in flag review, so this path has to be named and bounded before it is built.
- **Decision:** One admin function takes an internal child ID, writes the audit record (admin, ID, time) before reading anything, and then calls read-only usage functions that Recommendation, Shelf and Identity & Access each export. Each returns only dated usage records and never the nickname, avatar, username, age, grade, reading level, parent note or anything about the parent. An unknown ID, a deleted child and a child whose parent revoked consent all return the same "no data" answer, so the page does not reveal which IDs exist. The admin never queries the child collections directly.
- **Rejected:** (a) Giving admin code direct query access to the child collections, which turns one forgotten projection into a leak of child details. (b) A separate analytics copy of usage data, which would be a second store of child data to keep in sync, export and delete (`FR-DATA-removal`), against `BR-coppa-minimization`.
- **Trade-off:** Each owning component must keep its usage projection free of identifying fields, and the audit write must succeed before the data is shown (`UC-ADM-view-usage-stats` 7c). Section 8.2.10 tests the field list.

**`KD-book-exclusion`: a parent's report is a permanent per-child exclusion, not a catalog change.** _Proposed._

- **Driving requirements:** `BR-parent-report-book`, `UC-PAR-report-book`, `UC-ADM-block-content`, `BR-parent-ultimate-say`.
- **Context:** A parent can report a book for one child, and the report is final with no undo. The admin decides whether the book is blocked for every family, but a parent's report cannot be undone for the child who received it.
- **Decision:** A report writes a row to the per-child exclusions held by Accounts & Family. Recommendation and manual search filter on those rows in the same query that filters blocked books. No code path deletes an exclusion. An admin block is a separate, global status on the Catalog (`UC-ADM-block-content`); discarding a report closes only that report.
- **Rejected:** (a) Blocking the book for every family on a parent's report, which would let one parent remove a book from everyone's choices and make the admin a gate on every parent's decision. (b) Removing the book from the child's shelf only, which lets it return in the next recommendation.
- **Trade-off:** Every recommendation and search query gets one more filter. The exclusion list is small, because reports are rare, so the cost is negligible. A missing filter in one query would show a reported book, which is why section 8.2.10 tests it.
- **Refinement, 2026-11-21** (`design/par.md`, `UC-PAR-report-book`): "in the same query" means Accounts & Family returns the child's excluded book IDs (`listExcludedBookIds`) and Recommendation and manual search add them to their Catalog query beside the blocked-book filter. No other component reads the exclusions' collection (8.2.4).
- **Refinement, 2026-12-03** (`design/rec.md`, `UC-REC-kid-onboarding`, issue #176): the onboarding favorite-book search filters the child's exclusions the same way, and its save refuses an excluded book, so a reported book cannot become one of the child's favorite books.

**`KD-time-rules-on-read`: deadlines are checked when data is read.** _Proposed._

- **Driving requirements:** `UC-PAR-onboarding` (consent-confirmation window), `BR-coppa-retention` (inactivity deadline, `OI-22`), `UC-REC-parent-review` (batch release). The 24-hour parent review and reflection pending deletion no longer exist (`OI-16`).
- **Context:** Vercel has no background process, and Vercel Cron jobs may run only daily on the free plan.
- **Decision:** Each time-limited record stores its deadline, and every read treats a passed deadline as expired. The window and retention lengths come from configuration, not code (8.2.6). A Vercel Cron job only purges what has already expired.
- **Rejected:** A scheduled job that changes states on time. A missed or delayed run would break the rule, and a background worker would be a second deployable.
- **Trade-off:** Every query on these records must include the deadline condition (section 8.2.2).

**`KD-catalog-import-offline`: the catalog is loaded by a script.** _Proposed._

- **Driving requirements:** `SI-book-dataset`, `CO-rules-first-recommender`, `SAF-child-content`.
- **Context:** The seed catalog is the client's curated `BookBuddies_Seed_Catalog.xlsx` (134 tagged books). The client said not to use the Kaggle or GitHub datasets, and wants a catalog that can later grow to thousands of titles through Open Library without a rebuild (client answers 2026-10-28, Q11; `OI-1` resolved).
- **Decision:** A TypeScript script, run by a developer, reads the spreadsheet, assigns each book an internal book ID, keeps the ISBN for matching to outside records, maps the Status field to catalog status, leaves out the "Kid Testing Reaction" column (test-profile data), and upserts books into the catalog so a rerun is safe. The book fields and keys are the ones a later Open Library import would use. The application never calls the dataset or any book API while a user waits. Admins add single books through `UC-ADM-add-content`, which writes through the Catalog's own functions; the script is for the bulk seed only.
- **Rejected:** Calling a live book API (such as Google Books) per request. It adds latency and an outage path, and it would show children books nobody has vetted.
- **Trade-off:** Refreshing the catalog is a manual step.

## 10. Quality Requirements

### 10.1 Quality requirements overview

_[Section 9 of your [specification](../docs/requirements/software-requirements-specification.md) is the overview. Link it here; do not copy it.]_

The quality requirements overview is section 9 of the [specification](../docs/requirements/software-requirements-specification.md).

### 10.2 Quality scenarios

_Due: one scenario at Checkpoint 2; one per top-ranked requirement in section 9.1 by Checkpoint 3._

_[A quality attribute says how good; a scenario says how you will know. Each one is: a **source** does a **stimulus** in an **environment**, the system gives a **response**, and a **measure** tells you it worked. The measure cites the specification's attribute for its number; it never introduces one._

_**Verified by** names the test, or the repeatable manual check, that shows the measure holds. Leave it empty until that test exists; an empty cell is an honest "not yet verified".]_

| ID | Source and stimulus | Environment | Response | Measure | Verified by |
|---|---|---|---|---|---|
| _`QS-cross-employee-order-denied`_ | _A signed-on patron requests another patron's order by its ID_ | _Normal operation_ | _Refused before any order data is read_ | _Every such request is refused and returns no order fields (`SEC-employee-own-orders`)_ | _An integration test that signs in as one patron and requests another patron's order_ |

## 11. Risks and Technical Debt

_Due: Checkpoint 2, kept current after._

_[**Technical** risks and debt only. Business risks are `RI-*` in [vision and scope](../docs/requirements/vision-and-scope.md); do not copy them here. Project risks, such as a teammate dropping the course, belong in neither document. Seed this list from the technical `RI-*` items and from any [OPEN-ISSUES.md](../docs/requirements/OPEN-ISSUES.md) entry whose answer could change the architecture._

_A **risk** might happen: an external system you have never called, a client dataset you have never seen. **Debt** has already happened: a shortcut you took on purpose and intend to pay back. Each row says how you would find out, or how you would fix it._

_A risk written as a category ("security", "performance") is not a risk. Write the mechanism: what fails, and what that breaks.]_

| ID | Type | What could go wrong, and what it breaks | Mitigation or fix | Cites |
|---|---|---|---|---|
| `RISK-admin-pii-route-widens` | Risk | If the flagged-content review route gains a field, a page or a second caller (or the usage lookup gains an identifying field), the admin role becomes a route to every child's details, and `SEC-pii-boundary` fails without any error. | A test that lists every admin route and fails if one reads the Child Identity Store outside flagged-content review; review every change to admin code against `KD-admin-flag-review`. | `KD-admin-flag-review`, `OI-15` |
| `RISK-flag-detection-unspecified` | Risk | The word list and flag categories are not written. A missed parent note never reaches an admin; a false positive sends the admin a harmless note to review. Either weakens `SAF-flag-delivery`. | Write the list and its test set before the flag path of `UC-PAR-create-kid-account` and `UC-SHLF-par-finish-book` is built, using invented examples only. Store each flag with its detection method and version and the admin's decision, so a better detector can replace the list without reshaping the data (`OI-19`). | `SAF-flag-delivery`, `OI-19` |
| `RISK-block-deletes-safety-evidence` | Retired 2026-10-29 | Moot: children write no reflections and a block keeps ratings, finish confirmations and finish notes (`UC-ADM-block-content`), so a block deletes no safety evidence. Kept so the identifier is not reused. | None needed. | `OI-24` |
| `RISK-dangerous-content-unbounded` | Risk | The dangerous content list keeps copies of flagged parent notes and has no retention period yet. Until the period is set, entries pile up as a second, unmanaged store of the most sensitive data. | Team decision: admin-only viewing, and each entry stores its deletion date when it is created (proposed, consistent with `KD-time-rules-on-read`). Set the period before `UC-ADM-flag-review` stores entries; keep the list out of exports and logs (section 8.2.7). A child's entries are also deleted with the child's account (`UC-PAR-delete-kid-account` 5a, team proposal pending `OI-59`), which bounds the list only for deleted children. | `UC-ADM-flag-review`, `OI-27`, `OI-59` |
| `RISK-24h-rule-revived` | Retired 2026-10-29 | The client dropped the 24-hour parent review (`OI-16` resolved), so no review deadline or suspension path is needed. Kept so the identifier is not reused. | None needed. | `OI-16` |
| `RISK-usage-lookup-leaks-identity` | Risk | A usage projection in Recommendation, Shelf or Identity & Access gains a nickname, avatar, username, age, grade, reading level or note field, and the admin's child lookup then shows identifying detail without any error. | A test that lists the exact fields each projection may return and fails on any other; the audit write comes before the read; review every change to those projections against `KD-admin-usage-lookup`. | `KD-admin-usage-lookup`, `SEC-pii-boundary` |
| `RISK-weekly-checkin-delivery` | Risk | The client describes the weekly check-in as a push notification, but the architecture is in-app only. A push channel needs an outside service and the parent's contact details, and Vercel Cron on the free plan may run only daily. A check-in that is never seen lowers the rating measures (`SM-checkin-rating`). | Build the check-in in-app first, generated by the existing cron route, and decide the channel and schedule with the client before adding a service (`OI-30`). | `OI-30`, `BR-coppa-no-third-party-disclosure` |
| `TD-lint-src-only` | Debt | ESLint runs only on `src/` (`npm run lint`), so `tests/` (fixtures, end-to-end specs, test setup), `scripts/` (the demo and seed scripts) and the config files (`*.config.ts`, `eslint.config.js`) are never linted. A type-unsafe fixture or an unhandled promise in an end-to-end spec passes CI unseen. Prettier covers all of them; `tsc` covers `tests/` and `*.config.ts`, but not `scripts/` or `eslint.config.js`, which `tsconfig.json` does not include. | In its own pull request, widen `npm run lint` to `src tests scripts *.config.ts eslint.config.js` and fix what it reports, so the `lint` job then covers them. The strict type-checked rules need type information, so the JavaScript files (`scripts/*.mjs`, `eslint.config.js`) also need either adding to `tsconfig.json` or `typescript-eslint`'s `disableTypeChecked` config (review of #126). Developer decision 2026-11-25 to record it rather than widen it now. | §8.2.10 |
| `TD-no-alerting` | Debt | Nothing probes the health check or watches the logs, so a failure is seen only when someone looks, and request metrics exist only in the platform dashboards. | Once the system is deployed, have an outside monitor call `GET /api/health` and notify the team when it fails. | §8.2.7 |
| `RISK-free-hosting-after-graduation` | Risk | Vercel's free plan is for non-commercial use, and the MongoDB Atlas free tier is size-limited. After graduation the application may stop running or need a paid plan. | Settle hosting and budget before the first pilot with families. | `KD-tech-stack`, `OI-9` |

## 12. Glossary

_[Domain terms live in your [project glossary](../docs/requirements/project-glossary.md). Link it and add nothing here unless you need an architecture term your team uses in a special sense.]_

Domain terms are in the [project glossary](../docs/requirements/project-glossary.md).

---

## Open questions raised by this revision

_Added 2026-10-15. Each needs a decision from the client, or confirmation of a team decision, before the component it names is built. All are filed in [OPEN-ISSUES.md](../docs/requirements/OPEN-ISSUES.md); `OI-24` to `OI-27` were numbered `OI-20` to `OI-23` here until 2026-10-25._

- **`OI-15` (team decision, 2026-10-15; client to confirm):** May the admin see a flagged child's nickname, internal child ID, age, grade and username in flagged-content review? The client agreed on 2026-10-28 that the admin may see the flagged note and enough context to review it, with access limited to authorized users, but did not name those fields. The team chose the narrow review path in `KD-admin-flag-review` and confirmed it on 2026-10-26: flagged-content review shows the flagged child's details, with every view audited, and no other admin screen shows them. If the client refuses, the fallback is rejected alternative (b) in `KD-admin-flag-review`.
- **`OI-19` (client and team):** Answered for V1 on 2026-10-28: an internal word list and human review, with no outside service. The word list and flag categories are not yet written. The client asked what to put in place now so a better detector can be added without rebuilding; the answer here is to store each flag with its detection method and version and the admin's decision (`UC-ADM-flag-review`), and to keep Safety Flagging as one component behind which the detector can change.
- **`OI-24` (closed 2026-10-29):** Moot. Children write no reflections, and a block keeps ratings, finish confirmations and finish notes.
- **`OI-25` (team decision, 2026-10-15; client to confirm):** A sub parent has the same access to linked children as the primary parent but cannot create or delete accounts. Whether there is a limit on sub parents per family is still open.
- **`OI-26` (team decision, 2026-10-15; client to confirm):** The parent can reset a child's password and sees the new one once; the child cannot change it. Whether the parent can see the current password is still open.
- **`OI-27` (team decision, 2026-10-15, on who may view it; client to set the period):** The dangerous content list is admin-only, and each entry is deleted after a retention period the client has yet to set. Whether it can be exported is still open. The period blocks any build of `UC-ADM-flag-review` that stores entries.
- **Reading interests and favorite books (team, closed 2026-10-29):** `BR-kid-data-stored` v0.8 now lists them and the interest profile. This design stores them with Recommendation under the internal child ID rather than in the Child Identity Store, because they are not identifying.
- **`OI-30`, `OI-32` (client):** the weekly check-in's channel and schedule (`RISK-weekly-checkin-delivery`), and whether follow-up books after a rating skip parent review.
- **Owner of the parent note (team):** this document proposes Accounts & Family as the owner, called from `UC-PAR-create-kid-account` and `UC-SHLF-par-finish-book`. The design-of-record for each area confirms it.

## Changes needed in other documents

_Found while writing v0.4 (2026-10-15). Each belongs to the document named, not here. Pruned on 2026-10-25 to what is still outstanding: the specification gaps, the open-issue filing, the glossary terms, the vision diagram and the `BR-admin-no-pii` citations are done._

- **Use cases:** `UC-PAR-create-sub-parent-account` has no business rule behind it (`OI-25`).
- **Business rules:** no rule covers the parent approval of manual-search shelf requests (`UC-SHLF-manual-search`), or sub-parent permissions.

---

## Working this document with your agent

_[Delegate: drawing the C4 diagrams in mermaid from your use case list and your specification's interfaces; checking that every use case area has a component and every external system has a component that depends on it; checking that every identifier this document cites exists in the document that owns it; drafting the rejected alternative for a decision you have already made._

_Keep human: the ranking in section 9.1 and every `KD-*`. The decisions are the part of this document your client and the team that inherits this system will hold you to, and they depend on facts about your client that are not in any file._

_**The specific failure to watch for: over-engineering.** Ask an agent for an architecture and it will propose the one it has seen most often in writing, which is built for a company a thousand times your size: microservices, a message queue, Kubernetes, a cache in front of a database that holds ten thousand rows. Every one of those is a real answer to a problem you do not have, and each one adds something that can break at 2 a.m. with nobody to fix it. For every container and every decision the agent proposes, ask which requirement in section 9.1 forces it. If the answer is none, cut it.]_
