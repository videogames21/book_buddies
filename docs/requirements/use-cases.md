# Use Cases

**Project:** Book Buddies\
**Team:** Team 5\
**Client:** Yang Yang, Research Scientist IBR/Knight D Research\
**Version:** 0.47

---

## Identifiers

_Use cases are identified as `UC-<AREA>-<slug>`, where the area code groups related functionality and the slug is coined from the goal: `UC-RUB-create-rubric`, `UC-WAR-manage-activities`, `UC-STU-invite-students`._

_Pick your own area codes from your project's feature areas, three or four letters each, and list them at the top of the Use Case List. Areas correspond to the `FEAT-*` entries in your [vision and scope](vision-and-scope.md), which is where use cases come from._

_**Never renumber, rename, or repoint an identifier.** Moving a use case between areas would change its identifier, so put it in the right area the first time, and if you get it wrong, leave it. An identifier is an address, not a description._

_Within one use case, `PRE-1`, `POST-1`, and the step numbers are local and may be renumbered freely, because nothing outside the use case cites them._

## Revision History

| Date           | Version | Description                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Author                          |
|----------------|---------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------------------|
| _[2026-09-13]_ | 0.1     | File setup and ready for feature list                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | _Grayson Whittingham_           |
| _[2026-09-17]_ | 0.2     | Added Area Codes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | _Grayson Whittingham_           |
| _[2026-09-17]_ | 0.3     | Added Scope and First Use Case                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | _Grayson Whittingham_           |
| _[2026-09-27]_ | 0.4     | Added Feature List                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | _Grayson Whittingham_           |
| _[2026-10-01]_ | 0.5     | Replaced temporary feature dump with the Use Case List table, cross-referenced to `FEAT-*`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | _Grayson Whittingham_, _Claude_ |
| _[2026-10-04]_ | 0.6     | Wrote the `REC` area use cases: kid-onboarding, recommend-quiz-rules, recommend-quiz-ai (post-MVP), parent-review, kid-review; recommender mode is mutually exclusive between the rules and AI flows                                                                                                                                                                                                                                                                                                                                                                               | _Claude_                        |
| _[2026-10-04]_ | 0.7     | Wrote the `SHLF` area use cases: parent-view-shelf, kid-view-shelf, kid-move-book, kid-remove-book, kid-rate-book, kid-add-note, parent-remove-book. Rating scale and reflection-visibility conflicts are left as open issues, not decided                                                                                                                                                                                                                                                                                                                                         | _Claude_                        |
| _[2026-10-04]_ | 0.8     | Reflection deletion (24-hour pending window, restore, unflagged only) and kept ratings and reflections on shelf removal; wrote the `ADM` area use cases (add-content with custom tags, block-content, suspend-account, view-recommender-stats, view-usage-stats); wrote `UC-SHLF-manual-search` (keyword search, parent approval before a shelf add)                                                                                                                                                                                                                               | _Claude_                        |
| _[2026-10-06]_ | 0.9     | Parent confirm-or-deny step in `UC-SHLF-manual-search`; folded the Sub Parent's account setup (username and password) into `UC-PAR-create-sub-parent-account` instead of a separate use case; added a Parent-entered username and a system-generated password, shown with a note, to `UC-PAR-create-kid-account`; wrote `UC-ADM-flag-review` (admin reviews flagged reviews and notes, the one exception to `BR-admin-limited-view`)                                                                                                                                               | _Grayson Whittingham_, _Claude_ |
| _[2026-10-13]_ | 0.10    | Wrote `UC-PAR-report-book` (parent reports a book from a recommendation batch or the shelf; report screen with a reason and a false-report warning; final, per-child exclusion; child notice with no reason; Sub Parent reports bind the Main Parent) and `BR-parent-report-book`; `UC-ADM-block-content` now has a list of reported books with confirmed block, discard, or warn-parent actions, and a block deletes ratings and reflections after warning the admin; Sub Parent pop-up warns the Main Parent; linked from `UC-REC-parent-review` and `UC-SHLF-parent-view-shelf` | _Grayson Whittingham_, _Claude_ |
| _[2026-10-20]_ | 0.11    | Rewrote `UC-PAR-onboarding` consent steps from the FTC COPPA Rule text: consent notice content, confirmation email, no child collection until confirmed, unconfirmed-account cleanup, consent record field                                                                                                                                                                                                                                                                                                                                                              | _Grayson Whittingham_, _Claude_ |
| _[2026-10-25]_ | 0.12    | Cleanup of stale references, no flow changed: rewrote §1.1 Purpose without groups; corrected the `FEAT-*` mapping in the Use Case List; replaced `BR-admin-no-pii` with `BR-admin-limited-view` and removed citations of undefined rules (`BR-no-behavioral-analytics`, `BR-flagging-disclosure`); applied the four-option rating scale (`OI-17` resolved); removed "not yet filed" notes for `OI-15`–`OI-19`; marked `UC-PAR-view-growth-report` post-MVP per vision-and-scope §4.3 | _Claude_                        |
| _[2026-10-26]_ | 0.13    | Applied team decisions and source-backed fixes, and added the remaining areas' use cases. `UC-PAR-create-kid-account` is Main Parent only (Sub Parents cannot create accounts), requires confirmed consent, and adds a nickname so the child never sees their real name; onboarding POST-4 and the 1a cross-reference (now extension 8a) agree; per-child exclusions are applied in the rules quiz, manual search and parent suggestions; a block now removes shelf entries in both shelf views and copies flagged reflections to the dangerous content list (`OI-24`); decline reasons follow the glossary; ratings and reflections feed the rule-based MVP per the 2026-09-24 notes; parent removal keeps ratings and reflections; flag review covers reflections only and is the recorded exception to `BR-admin-limited-view` (team position, `OI-15`); suspension notices are in-app only; the reflection disclosure notes `OI-18`; catalog status includes draft; Added `UC-PAR-review-child-data`, `UC-PAR-delete-child-data`, `UC-PAR-revoke-consent`, `UC-PAR-delete-kid-account`, `UC-PAR-approve-shelf-request`, `UC-ADM-unblock-content` and `UC-ADM-reinstate-account`; the admin may suspend accounts (team decision: the client is, in practice, the admin); the admin sees parents' and Sub Parents' names, usernames and emails, never passwords; mapped the new `FEAT-consent-privacy`, `FEAT-parent-book-report`, `FEAT-admin-catalog` and `FEAT-flag-review`; Added `UC-ADM-edit-content`, `UC-ADM-suspend-parent-account` and `UC-ADM-view-audit-log`; `UC-ADM-reinstate-account` now covers parent accounts; repeated false reports point to the parent-account suspension | _Claude_ |
| _[2026-10-29]_ | 0.14    | Applied the client's 2026-10-28 answers (`docs/external/client-answers-10-28-2026.md`): removed `UC-SHLF-kid-add-note` and all child free text; the optional 250-character parent note, an internal child ID and no real name in `UC-PAR-create-kid-account`; flagged parent notes in `UC-ADM-flag-review` (internal word list, human review, no outside reporting); dropped the 24-hour review rule; configurable retention and consent; the parent weekly dashboard, post-rating recommendations and V1 success measures; the curated seed catalog fields; added `UC-SHLF-par-finish-book`: a parent confirms a child finished a book before the child can rate it, and may add a note for the recommender that `UC-ADM-flag-review` also screens; `UC-SHLF-kid-move-book`, `UC-SHLF-kid-rate-book`, `UC-SHLF-kid-view-shelf` and `UC-SHLF-parent-view-shelf` updated to match; added `UC-SHLF-kid-dashboard`: a screen the child opens from the shelf with parent-approved recommended books, a radar chart of current reading interests and bookshelf activity and history (no badges yet); `UC-ADM-view-usage-stats` now includes the admin's lookup of one child's usage data by internal child ID, recorded in the audit log; the weekly check-in is covered by `FR-NOT-weekly-reminder` in the SRS, so the use cases that said it had no use case now cite it; `UC-SHLF-kid-view-shelf` links to the dashboard; the export and both deletion use cases now name the interest profile, shelf history and usage records (derived and per-child data), matching the inventory in `BR-kid-data-stored`; the admin's child lookup shows nothing for a child whose consent was revoked | _Claude_ |
| _[2026-11-17]_ | 0.15    | `UC-SHLF-parent-view-shelf`: the confirmed-finished icon and "Edit note" show on a confirmed book in any category, as `UC-SHLF-par-finish-book` POST-1 and `UC-SHLF-kid-move-book` 3d already say; added extension 1b (no linked child) and the no-existence-leak wording in 2c; stated that a rating shows on any entry still on the shelf and is not shown once its entry is removed or the book is blocked (team proposal, `OI-41`). The same rule is now stated in `UC-SHLF-kid-remove-book`, `UC-SHLF-parent-remove-book` and `UC-ADM-block-content`, which had left it open | _Tam Nguyen_, _Claude_ |
| _[2026-11-17]_ | 0.16    | `UC-PAR-onboarding`, from its design (`design/par.md`): added extension 5b (the confirmation email fails to send; the account is kept and resend is offered); step 7 has the Parent confirm on the page the link opens; 4a's password-reset link leads to the reset flow designed with this use case (`OI-44`); the parent password rule is set (8–128 characters, developer decision); the data tables of `UC-PAR-onboarding` and `UC-PAR-create-kid-account` now carry the values the developer approved in `design/par-field-values.md`; 6a treats the account as expired from the deadline on; open issues cite `OI-44` (no sign-in use case) | _Claude_ |
| _[2026-11-21]_ | 0.17    | `UC-PAR-report-book`, from its design (`design/par.md`) and its review: the open issues cite the conflict between the "Reported book" rule and 7b (`OI-54`) and the comment limit, still TBD (`OI-55`); the reason list cites `OI-52`; the "Reported by" row no longer says parent-visible, since no step shows the reporter, and cites `OI-53` for the client to confirm; `BR-parent-content-removal` is no longer cited, since it governs flagged content and abuse reports, not book reports | _McKenzie Mitchell-Richardson_, _Claude_ |
| _[2026-11-20]_ | 0.18    | `UC-SHLF-kid-view-shelf`, from its design (`design/shlf.md`): step 5 shows the book's details (title, author, series name) and the child's own rating; 2a and 3a say the four categories always show, with the empty-state message at the top and nothing under an empty category; 3c lets the child move or remove an entry awaiting confirmation; 3d and 3f keep a notice on screen until the child taps OK; new Associated Information rows for the book details and the child's rating; `UC-SHLF-par-finish-book` 1a and its child notice row match; `BR-parent-shelf-removal` added; step 3 and its Associated Information show the title and no cover, which is left to its own use case | _Claude_ |
| _[2026-11-21]_ | 0.19    | `UC-SHLF-parent-view-shelf`: noted that no catalog document defines a book cover, so the built view shows title and author (`OI-65`) | _Tam Nguyen_, _Claude_ |
| _[2026-11-24]_ | 0.20    | `UC-PAR-delete-kid-account` (from its design in `design/par.md`): 5a deletes a flagged note, its flag and dangerous content list entries with the account (team proposal, `OI-59`); POST-2 says what a report keeps and that audit entries stay; the consent need not be active (Assumptions, citing `UC-PAR-revoke-consent` 2a); the nickname match rule is in Associated Information; 4a counts a wrong password in the same count as sign-in; the Sub Parent notice does not name the child. `UC-PAR-delete-child-data` Open Issues point to `OI-59`. Numbered v0.20 because open #118 and #111 both claim v0.19; whichever of the three merges later renumbers on rebase. | _Ethan Paredez_, _Claude_ |
| _[2026-11-24]_ | 0.21    | `UC-REC-parent-review`, from its design (`design/rec.md`): 6a now says release is part of the confirmation's save, so a failed release is 5a and nothing is retried separately; the data table gains the release deadline (`OI-69`); open issues cite the review window (`OI-69`) and the parent's late review of a released batch (`OI-66`). | _Claude_ |
| _[2026-11-24]_ | 0.22    | `UC-PAR-suggest-book`, from its design (`design/par.md`): the trigger names the parent's list of active catalog books, since no use case gives a parent a book detail page or search; PRE-4 requires confirmed consent; the note is at most 250 characters (new extension 3b) and is not checked against the word list (`OI-68`); extension 4a's warning comes before the Parent confirms, and "suggest anyway" on a pending suggestion replaces its note; extension 5a and the Open Issues cite `OI-67`. Renumbered from v0.19 on merging `main`; open #118 claims v0.21 | _Cabdifataax Maxamuud_, _Claude_ |
| _[2026-11-25]_ | 0.23    | From the review of #120 (`UC-PAR-suggest-book`): step 1 says "Suggest", since the child is chosen in 1a; 4a no longer says what the check covers until other use cases are built (that is in `design/par.md`); `UC-PAR-review-child-data` step 5 lists parent suggestions and their notes, and `UC-PAR-delete-child-data` POST-1 deletes them, matching the `BR-kid-data-stored` row; 5a says a report or a block of the book also removes the suggestion | _Cabdifataax Maxamuud_, _Claude_ |
| _[2026-11-25]_ | 0.24    | `UC-SHLF-parent-remove-book`, from its design (`design/shlf.md`): the open issues cite `OI-71` (notice wording) and `OI-72` (recommended again), and a new one notes that "Removed by" is shown to no parent; from the review of #121, 5a now separates a failed save (the Parent is told nothing was saved) from one the system cannot confirm (the removal may have been saved, so the Parent checks the shelf before retrying), and new extension 5d refuses the removal, changing nothing, when the family's consent is not confirmed or has been revoked | _McKenzie Mitchell-Richardson_, _Claude_ |
| _[2026-11-25]_ | 0.25    | `UC-REC-kid-review`, from its design (`design/rec.md`): step 2 shows each book's title and author, with a cover once covers exist (`OI-65`); 4a covers "Yes" and "Maybe later" for a book already on the shelf, which is neither added again nor moved, and the reaction is still recorded; 7a separates a save that saved nothing from one the system cannot confirm (check the shelf or try again; a retry finds the book already answered); the open issues cite `OI-73` (whether the parent sees decline reasons outside review and export) and `OI-2` (a declined book can be recommended again). | _McKenzie Mitchell-Richardson_, _Claude_ |
| _[2026-11-27]_ | 0.26 | `UC-SHLF-kid-move-book`, from its design (`design/shlf.md`): main step 6's in-app parent finish prompt is the only exception to the closing no-notice sentence; ordinary moves and already-confirmed books remain parent-silent, and the prompt is the existing `UC-SHLF-par-finish-book` flow rather than an additional notification. Extension 6a applies the proposed Finished-only rating rule (`OI-75`). Extension 5a distinguishes a failed save from an unconfirmed save. | _Pradeep1029_, _Claude_ |
| _[2026-11-27]_ | 0.27    | `UC-SHLF-par-finish-book`, from its design (`design/shlf.md`): the flag record is the admin's alert, as `design/par.md` decided for `UC-PAR-create-kid-account`, so the Secondary Actors, step 8, POST-5, POST-6, 8a, 8b and the Associated Information no longer speak of a separate alert, and 8b has nothing to retry; 3a shows the book as it now is, since a "not finished yet" leaves no record of who decided, and 1a and 3a say the book isn't waiting for a decision any more where the system cannot tell a child's move from the other parent's "not finished yet" (review of #155); 8a says what the parent sees when the save's outcome is unknown; from the review of #155, 8d refuses every save after consent is revoked, 4c says clearing deletes the note and a blocked book's note cannot be edited, the data table says an earlier note is deleted unless flagged, POST-4 says the recommender does not use finish notes yet (`OI-76`), the open issues cite `OI-76` to `OI-79`, and `UC-ADM-flag-review` no longer speaks of a separate alert (team decision 2026-11-27); 3a says the book's finish was already confirmed, naming no parent, since the same parent in another window can confirm too; 1a refuses a book blocked or set back to draft. Numbered v0.27 because open #150 claims v0.26; whichever merges later renumbers on rebase. | _Ethan Paredez_, _Claude_ |
| _[2026-11-28]_ | 0.28    | `UC-SHLF-kid-remove-book`, from its design (`design/shlf.md`): 5a now separates a failed save (the child is told the book is still on the shelf and may try again) from one the system cannot confirm (the child is told to look at their shelf), as v0.24 did for `UC-SHLF-parent-remove-book`; from the review of #161, new extension 5b refuses the removal when consent is not confirmed or is revoked (the same message if the child's account was deleted), 1a shows a message with a "Back to my shelf" button, new extension 1b offers a book the Catalog no longer returns as "this book", and the trigger, step 2 and the open issues cite `OI-84` (the child-facing wording); the open issues cite `OI-82` (whether a child may remove a book at all, the client confirmation the Description asks for), `OI-83` (whether the parent is told; team proposal no), `OI-72` (whether a removed book can be recommended again; team proposal yes, no exclusion) and `OI-41` (the kept rating), and `OI-72` now covers a child's removal as well as a parent's. | _McKenzie Mitchell-Richardson_, _Claude_ |
| _[2026-11-29]_ | 0.29    | `UC-SHLF-kid-dashboard`, from its design (`design/shlf.md`) and review of #158: step 7 opens the child's recommendation list instead of a per-book page, and 7a says a book that is no longer available is simply absent from that list, with no message. Both are team proposals for the use case's owner to confirm. | _Tam Nguyen_, _Claude_ |
| _[2026-12-01]_ | 0.30    | Followed the `BR-kid-no-metrics` change (business rules v0.10): the child dashboard question under `OI-31` is answered, statements that the rule bars all counts are corrected, and the parent recap no longer cites the child rule. `OI-31` is resolved: `BR-recap-qualitative-only` changed, so step 3 and the recap text rule of `UC-PAR-view-growth-report` follow it. `OI-82` is decided, so the Description of `UC-SHLF-kid-remove-book` no longer waits for the client. | Team 05 (with Claude) |
| _[2026-12-02]_ | 0.31    | `OI-47` resolved (team decision 2026-12-02): in `UC-ADM-suspend-parent-account`, suspending the Main Parent also suspends the family's child accounts and its Sub Parent, and suspending a Sub Parent suspends only that Sub Parent, so the Secondary Actors, Description, POST-3, POST-4, steps 4 and 6, extension 4a, the Assumptions and the Open Issues change; an account can carry both its own suspension and the one with its Main Parent and is active only when both are lifted, so in `UC-ADM-reinstate-account` reinstating the Main Parent reinstates the accounts suspended with it unless they also carry their own, and no account in the family can be reinstated while the Main Parent is suspended (Description, step 6, new POST-5, new extension 2c); `UC-ADM-suspend-account` PRE-2 and 2a, `UC-ADM-suspend-parent-account` PRE-2 and 2a, and `UC-ADM-flag-review` 5a let an account suspended only with its Main Parent also be suspended on its own. | _Cabdifataax Maxamuud_, _Claude_ |
| _[2026-12-01]_ | 0.32    | `UC-SHLF-kid-dashboard`, from its build (#76): the interests on the dashboard are the catalog's genres and subjects, the keys the recommender's signals score, not the onboarding options (developer decision 2026-12-01). | _Tam Nguyen_, _Claude_ |
| _[2026-12-01]_ | 0.33    | `UC-PAR-revoke-consent`, from its design (`design/par.md`): consent is revoked for the whole family, not one child at a time (`OI-45`, team proposal for the client to confirm), so the Description, Secondary Actors, PRE-2, POST-1, POST-2, steps 1, 2 and 5, the Consent status row and the Assumptions say so; step 5 no longer sets a child account to consent revoked; 5a is removed, because the child sessions end in the same save, so a failure there is 5b; new 5c says calmly that consent was already withdrawn; 2a revokes and then offers each child's deletion; new open issues cite `OI-85` (how long a revoked family's data is kept), `OI-86` (a suspended family has no parent who can exercise these rights) and `OI-88` (whether the admin may still review a revoked family's flagged note); PRE-1 requires a signed-in Main Parent, since the email link carries no token and 1b asks for sign-in; POST-3 names `OI-88` as a pending exception. `UC-PAR-delete-kid-account` 7a does not offer a new child to a family whose consent is revoked. Other owners' use cases: `UC-ADM-flag-review` gains an open issue citing `OI-88`; `UC-REC-parent-review` gains 4b and 5b (a revoked family's removal and confirmation are refused) and 2a says a revoked family's past-deadline batch still reads as released, but no child sees it and it cannot be confirmed or changed; `UC-REC-kid-onboarding` gains PRE-4 (consent confirmed and not revoked) and 5b (the save is refused after revocation). | _McKenzie Mitchell-Richardson_, _Claude_ |
| _[2026-12-03]_ | 0.34    | The child dashboard is the child's home screen (team decision, review of the `UC-SHLF-kid-dashboard` build). `UC-SHLF-kid-dashboard`: the trigger and steps 1, 3 and 8 start and end at the home screen; 2a keeps the navigation and "Sign out" and replaces only the three sections with a retry message; 4a points at the home screen's "Get recommendations". `UC-SHLF-kid-view-shelf` 3e returns home in place of "My Dashboard".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | _Claude_                                 |
| _[2026-12-02]_ | 0.35    | Shelf GUI redesign (issue #172): `UC-SHLF-kid-view-shelf` and `UC-SHLF-parent-view-shelf` show four shelves without page scrolling, first-letter placeholders for covers and pop-ups for details and notices, and the parent view has a back button; `UC-SHLF-kid-move-book` gains drag-and-drop (1a) and a "Move where?" pop-up; `UC-SHLF-kid-remove-book` 1b follows | _Grayson Whittingham_, _Claude_ |
| _[2026-12-03]_ | 0.36    | Book details pop-ups (issue #172, developer): `UC-SHLF-parent-view-shelf` step 5 shows every catalog field of the book, and `UC-SHLF-kid-view-shelf` step 5 adds year, genres, moods, format and length. The notice of `UC-SHLF-kid-view-shelf` 3d and `UC-SHLF-par-finish-book` 4b now names the book that went back. Both shelf views order a category with the most recently moved book last. Both shelf views gain a sort menu (parent 3a, kid 3g). From the review of #194: `UC-SHLF-kid-move-book` 3c asks in plainer words and the book stays in Finished until the child says yes; `UC-SHLF-par-finish-book` step 6 offers "Skip note" | _Grayson Whittingham_, _Claude_ |
| _[2026-12-02]_ | 0.37 | `UC-PAR-review-child-data` presents field explanations in readable tables and offers a matching self-contained HTML file. One password confirmation covers review and one download (`OI-64` resolved for now). | _Jayapradeep Jayaraman Srinivas_ |
| _[2026-12-01]_ | 0.40 | `UC-ADM-reinstate-account`, from its design (`design/adm.md`): step 7 notifies the family's parents, as POST-3 says; 7a is folded into 6a, because the reinstatement and its notices are saved together. Numbered v0.40; open pull requests claim v0.32 and v0.34 (#190), v0.37 (#183) and v0.39 (#199). | _Ethan Paredez_, _Claude_ |
| _[2026-12-03]_ | 0.41 | `UC-ADM-suspend-parent-account`, from its design (`design/adm.md`): the suspension, the ended sessions and the notices are one save, so 6a (ending the sessions fails and is retried) and 7a (a notice fails and is retried) are folded into 6b, renumbered 6a, and step 7 says the notices are saved with step 6. The project has no retry mechanism, and architecture §8.2.8 already pairs a suspension with its session deletion. Numbered v0.41 on `main` at v0.40 (first drafted as v0.38, renumbered when #188 merged as v0.40); open pull requests claim v0.32 and v0.34 (#190), v0.37 (#183) and v0.39 (#199). | _Tam Nguyen_, _Claude_ |
| _[2026-12-05]_ | 0.42 | `UC-ADM-edit-content` (#186, `OI-94` resolved): allow incomplete draft and blocked Saves when base fields and supplied tags are valid. Publish and ordinary active Saves require all required tags. Confirm before returning an active book to draft; saving never unblocks a book. `OI-93` tracks re-import overwrites. | _Jayapradeep Jayaraman Srinivas_, _Codex_ |
| _[2026-12-03]_ | 0.43    | `UC-REC-kid-onboarding`, from issue #176 and its design (`design/rec.md`): step 2 offers a search of catalog books with the favorite books chosen so far instead of a picker of the whole catalog, step 4 says the Parent searches, and 4a also refuses a book the Parent has reported for this child (`BR-parent-report-book`, added to the Business Rules field). Numbered 0.43 because `main` is at 0.41 (#200) and open #186 claims 0.42. | _Tam Nguyen_, _Claude_ |
| _[2026-12-05]_ | 0.45 | `UC-SHLF-parent-view-shelf`: new 3b, a "Removed confirmed books" list so a parent can reach the note of a confirmed book that is no longer on the shelf (`UC-SHLF-par-finish-book` 4c; developer, 2026-12-05, review of #205). |
| _[2026-12-05]_ | 0.46 | `UC-PAR-view-growth-report`, from its design (`design/par.md`): the Trigger and steps 1–2 open the recap from the parent home's list of children, since no other per-child parent dashboard exists (the glossary's Parent Dashboard is this recap); 3b is any failed read, as no analytics service exists; the Open Issues cite `OI-98` (interests over time) and `OI-99` (a scheduled recap); the Associated Information drops "Recap text", since the recap shows the child's data and no generated text, and the Recap period defaults to weekly, a rolling 7 days; Related Use Cases add `UC-SHLF-kid-dashboard` and `UC-SHLF-par-finish-book`. From the review of #204: new 2b refuses the recap after a revocation (`UC-PAR-revoke-consent` POST-3). `UC-SHLF-parent-view-shelf` step 1 starts at "Shelf" beside the child on the parent home and step 6 says "Back to home". Numbered v0.46 on `main` at v0.45; v0.44 was never used. | _McKenzie Mitchell-Richardson_, _Claude_ |
| _[2026-12-06]_ | 0.47 | `UC-SHLF-manual-search`, from its design (`design/shlf.md`): the Trigger names the "Find a book" search on the "My recommendations" page (developer, 2026-12-06), because the home screen has no search field. The child chooses no category: step 6 is the tap alone, 6b and the Requested category property are removed, and approval (step 9, POST-3) adds the book to Maybe Later (developer, 2026-12-06). | _Claude_ |

---

## 1. Introduction

### 1.1 Purpose

BookBuddies lets kids get book recommendations based on their profile, a short quiz, and suggestions from their parents, and keep track of what they read on a personal shelf. Parents create and manage the family's accounts, suggest books, review their child's recommendations, shelf and ratings, add an optional note about their child's reading interests, remove and report books, approve books a child finds through search, and can have their child's data deleted. Children respond only through structured choices, never free text. System admins manage the book catalog, review reported books and flagged parent notes, and check statistics on the recommender and on accounts.

### 1.2 Scope

After deliberation the client has cut any social aspects of the app. As such the only features being covered are the ones that fit into Parent, Shelf, Recommend, and Admin.


---

## 2. Use Case Template

_[The field definitions. Every use case below uses exactly these fields, in this order.]_

**UC ID and Name.** _The identifier plus a concise name stating the value this use case provides to a user. Begin with an action verb, followed by an object: "Create a rubric", not "Rubric creation" and not "Rubric management", which is a feature, not a goal._

**Created By** and **Date Created.** _Who wrote it, and when._

**Primary and Secondary Actors.** _An actor is a person or other entity outside the system that interacts with it. The primary actor initiates this use case; secondary actors participate in completing it. Actors usually correspond to the user classes you identified in the vision and scope._

**Trigger.** _The business event, system event, or user action that starts the use case. The trigger tells the system to begin testing the preconditions._

**Description.** _A brief statement of the reason for and the outcome of this use case._

**Preconditions.** _What must already be true before this use case can start. **The system must be able to test each precondition**, which is what separates a precondition from a hope. Label them `PRE-1`, `PRE-2`. Example: PRE-1. The user's identity has been authenticated._

**Postconditions.** _The state of the system at successful conclusion. Label them `POST-1`, `POST-2`. Example: POST-1. The price of the item in the database has been updated with the new value._

**Main Success Scenario.** _The actor's actions and the system's responses under normal, expected conditions, as a numbered list that alternates between the two and ends by accomplishing the goal in the name. Write "The system validates..." not "The system will validate..."; use cases are written in the present tense._

**Extensions.** _Where the real work is. Two kinds, both numbered relative to the step they branch from:_

- _**Alternative flows**, other ways the use case can still succeed. Number them `4a`, `4b` for branches from step 4, with their own sub-steps `4a1`, `4a2`. Say where the flow branches off and, if it does, where it rejoins._
- _**Exceptions**, anticipated error conditions and how the system responds. Numbered the same way._

_**A use case with no extensions is not finished.** For every step, ask: what if the input is invalid, the thing is not found, the user cancels, the user is not allowed, or the external system is down? An agent building from a flow with no failure paths will invent the error handling, and you will not find out until a demo._

**Priority.** _Relative priority of implementing this. Use the same scheme across all your use cases._

**Frequency of Use.** _Roughly how often this is performed, per an appropriate unit of time. An early indicator of load, concurrency, and transaction volume, and it is the field that tells your architecture which use cases matter._

**Business Rules.** _The `BR-*` identifiers that govern this use case. **Identifiers only, never the rule's text**, so the rule has one home in [business-rules.md](business-rules.md) and cannot go stale here._

**Associated Information.** _Everything a developer needs that is not a step: the data fields and their validation rules, quality attributes that apply, display and sort strategies, and what happens if execution fails for a systemic reason such as a network timeout. If the use case makes a durable change, say whether a failure rolls it back, completes it, or leaves it partially done._

_Data fields are specified as a table:_

| Property name | Data type | Validation rule             | Security or access concerns | Glossary reference |
|---------------|-----------|-----------------------------|-----------------------------|--------------------|
| _[field]_     | _[type]_  | _[required, format, range]_ | _[who may see or set it]_   | _[term]_           |

**Related Use Cases.** _Other use cases this one invokes or is invoked by, by identifier and name._

**Assumptions.** _Anything assumed about this use case or how it executes._

**Open Issues.** _What you do not know yet. Mirror it into [OPEN-ISSUES.md](OPEN-ISSUES.md) so it is visible in one place._

---

## 3. Use Case List

| Area code | Feature area                                                                                                                                           | Use cases                                                                                                                                                                                                         |
|-----------|--------------------------------------------------------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `PAR`     | Parent — account linking, oversight and privacy rights (`FEAT-parent-account-linking`, `FEAT-parent-review-dashboard`, `FEAT-parent-suggest-book`, `FEAT-parent-book-report`, `FEAT-consent-privacy`, `FEAT-manual-search`, `FEAT-recap-adult`) | `UC-PAR-onboarding`, `UC-PAR-create-sub-parent-account`, `UC-PAR-create-kid-account`, `UC-PAR-suggest-book`, `UC-PAR-view-growth-report`, `UC-PAR-report-book`, `UC-PAR-review-child-data`, `UC-PAR-delete-child-data`, `UC-PAR-revoke-consent`, `UC-PAR-delete-kid-account`, `UC-PAR-approve-shelf-request` |
| `SHLF`    | Shelf — tracking and rating what a child has read (`FEAT-shelf`, `FEAT-ratings`, `FEAT-manual-search`)                         | `UC-SHLF-parent-view-shelf`, `UC-SHLF-kid-view-shelf`, `UC-SHLF-kid-dashboard`, `UC-SHLF-kid-move-book`, `UC-SHLF-kid-remove-book`, `UC-SHLF-kid-rate-book`, `UC-SHLF-par-finish-book`, `UC-SHLF-parent-remove-book`, `UC-SHLF-manual-search` |
| `REC`     | Recommend — quiz and (later) AI-assisted recommendations (`FEAT-onboarding-profile`, `FEAT-reading-level-input`, `FEAT-recommendation-quiz`, `FEAT-ai-recommendation`) | `UC-REC-kid-onboarding`, `UC-REC-recommend-quiz-rules`, `UC-REC-recommend-quiz-ai`, `UC-REC-parent-review`, `UC-REC-kid-review`                                                                                   |
| `ADM`     | Admin — PII-segregated content and system oversight (`FEAT-admin-pii-segregation`, `FEAT-admin-catalog`, `FEAT-book-tagging`, `FEAT-flag-review`, `FEAT-parent-book-report`) | `UC-ADM-suspend-account`, `UC-ADM-suspend-parent-account`, `UC-ADM-reinstate-account`, `UC-ADM-add-content`, `UC-ADM-edit-content`, `UC-ADM-block-content`, `UC-ADM-unblock-content`, `UC-ADM-view-recommender-stats`, `UC-ADM-view-usage-stats`, `UC-ADM-view-audit-log`, `UC-ADM-flag-review` |

Notes on the table above:

- `UC-PAR-create-sub-parent-account` is the identifier already specified in section 4 below; it replaces an earlier, inconsistent name for the same use case (`UC-PAR-create-second-parent-account`) that appeared in a draft version of this list. Per the identifier rule in this document, the already-specified name wins and is never renamed.
- `UC-PAR-suggest-book` corresponds to `FEAT-parent-suggest-book`, which is in the MVP (`vision-and-scope.md` §4.3). `UC-PAR-view-growth-report` corresponds to `FEAT-recap-adult`, which is in the MVP (team decision 2026-10-29, following the client's answer). No use case implements `FEAT-adult-influence-notes`, whose status is unclear in §4.2.
- The `REC` use cases form two alternative flows that converge on the same downstream steps: `UC-REC-recommend-quiz-rules` → `UC-REC-parent-review` → `UC-REC-kid-review`, and `UC-REC-recommend-quiz-ai` → `UC-REC-parent-review` → `UC-REC-kid-review`. `FEAT-ai-recommendation` (and therefore `UC-REC-recommend-quiz-ai`) is explicitly out of scope for the MVP per §4.3 — carry that priority into the detailed use case.
- `UC-ADM-add-content` and `UC-ADM-block-content` depend on `FEAT-book-tagging`, which `vision-and-scope.md` v0.4 moved into MVP scope. The client's 2026-10-28 answers settle the seed-catalog source: the curated 134-book `BookBuddies_Seed_Catalog.xlsx`, not Kaggle or GitHub data (`docs/external/client-answers-10-28-2026.md`, Q11).
- `UC-SHLF-kid-add-note` was removed on 2026-10-28: the client removed free text from the child side (`docs/external/client-answers-10-28-2026.md`, Q8). Its identifier is retired and is not reused. The optional parent note that replaces it is entered in `UC-PAR-create-kid-account`.

---

## 4. Use Cases

## [PAR] Parent Feature Area

### UC-PAR-onboarding: Create a Parent Account

**UC ID and Name:** `UC-PAR-onboarding`: Create a Parent Account\
**Created By:** _Claude_\
**Date Created:** _2026-10-01_\
**Primary Actor:** A Parent\
**Secondary Actors:** none\
**Trigger:** The parent taps "Sign Up" / "Create Account" from the landing screen.\
**Description:** A parent creates the Main Parent account that every linked child account will hang off of. This is the first use case in the system for any new family, since `BR-parent-account-linked` requires every child account to be linked to a parent account, and `BR-parent-creates-kid-account` requires the parent (never the child) to be the one who creates it.

**Preconditions:**

- PRE-1. No existing parent account is registered under the email address the user supplies.

**Postconditions:**

- POST-1. A new Main Parent account exists, linked to the supplied email.
- POST-2. The parent is logged in.
- POST-3. Parental consent has been recorded and confirmed by the Parent through the emailed link, per `BR-coppa-parental-consent`.
- POST-4. At least one child account exists, linked to the new parent account. The system carries the Parent directly into `UC-PAR-create-kid-account`, and onboarding is not complete until a child account exists; if the Parent leaves first, the account is kept and the Parent is routed back on the next login (extension 8a).

**Main Success Scenario:**

1. The Parent taps "Create Account."
2. The system displays a sign-up form requesting name, email, and password, together with the direct consent notice and a link to the online privacy notice, per `BR-coppa-notice`. The consent notice states what will be collected from the child and how it is used, that nothing is collected without the Parent's consent, and that no information is shared with third parties.
3. The Parent enters their name, email, and password, acknowledges the consent notice, and submits the form.
4. The system validates the email format and checks that it is not already registered.
5. The system creates the Main Parent account in an "awaiting confirmation" state, records the consent acknowledgment (date, method, and notice version), sends a confirmation email that restates what was consented to and how to revoke it, and logs the Parent in.
6. The system holds the Parent on a "check your email" screen. No child account can be created and no child information can be collected until the Parent confirms through the link in the email.
7. The Parent opens the link and confirms on the page it opens; the system marks the consent confirmed.
8. The system immediately invokes `UC-PAR-create-kid-account`, since a parent account cannot exist without at least one linked child.
9. Use case ends once `UC-PAR-create-kid-account` completes successfully.

**Extensions:**

- 3a. The Parent cancels before submitting. Use case ends; no account is created.
- 3b. The Parent does not acknowledge the consent notice. The system blocks submission and keeps the form open; no account is created until consent is given, per `BR-coppa-parental-consent`.
- 4a. The email is already registered to an existing account. The system displays an error and offers a sign-in or password-reset link instead; returns to step 3.
- 4b. The email is not a valid email format. The system displays an inline validation error; returns to step 3.
- 4c. The password does not meet the minimum strength policy. The system displays an inline validation error; returns to step 3.
- 5a. The system fails to persist the new account (e.g., database timeout). The system displays an error and does not log the parent in; no partial account record is left behind.
- 5b. The account is saved but the confirmation email cannot be sent. The system keeps the account, logs the Parent in, and shows the "check your email" screen with a notice that the email could not be sent and an option to send it again (6b). *Developer decision, 2026-11-17.*
- 6a. The Parent has not confirmed within the configurable time limit (placeholder 14 days, to be set after legal review; `OI-22`; client answers 2026-10-28, Q9). From the moment the limit passes the account is treated as expired: the link no longer confirms and the Parent is told to start again. The system deletes the Parent's name and email, which were held only to obtain consent, and the unconfirmed account; a later sign-up with the same email starts again at step 1.
- 6b. The Parent did not receive the email and asks for it again. The system sends a new confirmation email and invalidates the earlier link; returns to step 6.
- 8a. The Parent abandons the flow during `UC-PAR-create-kid-account` (e.g., closes the app, navigates away) before a child account is created. The system keeps the Main Parent account but does not treat onboarding as finished — on the Parent's next login, the system routes them straight back into `UC-PAR-create-kid-account` before allowing access to anything else, rather than restarting this use case.

**Priority:** High — nothing else in the `PAR` area can happen without a parent account.\
**Frequency of Use:** Once per family, at signup; rare after that.\
**Business Rules:** `BR-parent-account-linked`, `BR-parent-creates-kid-account`, `BR-parent-account-structure`, `BR-coppa-parental-consent`

**Associated Information:**

| Property name          | Data type | Validation rule                                             | Security or access concerns                                                                                                                      | Glossary reference |
|------------------------|-----------|-------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------|--------------------|
| Parent name            | string    | required; 1–100 characters after trimming (`design/par-field-values.md`) | Visible to the parent, any linked sub parent, and the system admin; the admin sees a parent's name, username and email, never a password or a child's details (`BR-admin-limited-view`) | —                  |
| Email                  | string    | required; valid email format; at most 254 characters; stored lowercased; unique across parent accounts (`design/par-field-values.md`) | Used for login, account recovery and account emails; visible to the system admin (`BR-admin-limited-view`)                                       | —                  |
| Password               | string    | required; 8–128 characters, no character-class rules, not equal to the email (developer decision 2026-11-17, `design/par-field-values.md`) | Stored hashed; never visible to anyone, including admin                                                                                          | —                  |
| Consent acknowledgment | boolean   | required; must be explicitly acknowledged, not pre-checked  | Recorded as part of the account for compliance purposes, per `BR-coppa-parental-consent`                                                         | —                  |
| Consent record         | structure | acknowledgment date, method (email-plus), notice version, confirmation date | Kept for as long as the child account exists; visible to the parent; never visible to the admin beyond the fact that consent exists (`DI-consent-record`) | —                  |

If account creation fails partway (step 5a), the operation rolls back completely — no row is written for the account, so a retry with the same email does not collide with a half-created record.

**Related Use Cases:** `UC-PAR-create-kid-account` (invoked immediately, in step 8 once the Parent has confirmed consent, as a mandatory continuation of this use case — not optional)\
**Assumptions:** none beyond what's listed in Open Issues.\
**Open Issues:**
- **Sign-in, sign-out and password reset (`OI-44`).** These are not part of this use case. It depends on two of them: 8a assumes the Parent can sign in again to resume, and 4a offers a password-reset link. No use case covers them; the design (`design/par.md`) includes them as supporting flows for Main Parents.
- `OI-8` is resolved — `business-rules.md` §2.1 `BR-parent-creates-kid-account` and `BR-parent-account-structure`, and `vision-and-scope.md` §2.7 `AS-parent-account-first`, all confirm (2026-09-24/2026-10-01) that a parent account always exists before any child account, a child cannot self-register, and one parent account can manage multiple children. This use case's parent-first ordering is the client-confirmed design, not an assumption.
- `business-rules.md` v0.2 replaced the 2026-09-10 "admin sees zero PII" rule (once cited as `BR-admin-no-pii`) with `BR-admin-limited-view`; every use case now cites the current identifier.
- The consent steps now follow the FTC COPPA Rule text in `docs/coppa/coppa-full` (`BR-coppa-parental-consent`, `BR-coppa-notice`). The rule text is the document the client supplied. The client accepted the email-plus consent with a consent record and revocation for V1 (client answers 2026-10-28, Q13) and accepted a 14-day confirmation limit as a placeholder (Q9). Both must be configurable, not hardcoded, since testing and legal review may change them. Still open for broader release: the final consent method (`OI-21`; email-plus holds only while the system shares no child data with third parties) and the final time limit (`OI-22`). The wording of the consent notice itself still needs a review before launch.

---

### UC-PAR-create-sub-parent-account: A Parent Creates A Sub Parent Account

**UC ID and Name:** `UC-PAR-create-sub-parent-account`: A Parent Creates A Sub Parent Account\
**Created By:** _Grayson Whittingham_; extensions, business rules, and associated information added by _Claude_\
**Date Created:** _2026-09-25_\
**Primary Actor:** A Parent (the Main Parent)\
**Secondary Actors:** A Sub Parent (invited; completes their own account by choosing a username and password)\
**Trigger:** The parent taps "Add Sub Parent" on account management.\
**Description:** A parent invites a second adult as a sub parent, and the sub parent finishes creating their account by choosing a username and password, so they can help manage the children's reading listed under the Main Parent Account.

**Preconditions:**

- PRE-1. The Parent is logged into the system.
- PRE-2. The Parent is the Main Parent on the account.

**Postconditions:**

- POST-1. A Sub Parent account record is created and linked to the Main Parent's family.
- POST-2. An invitation has been sent to the Sub Parent's email.
- POST-3. If the Sub Parent completes setup, their account is active with their chosen username and password, and they can log in.

**Main Success Scenario:**

1. The Parent taps "Add Sub Parent Account."
2. The Parent enters the name and email of the Sub Parent.
3. The Parent taps confirm on a pop-up notifying them that the Sub Parent will have the same access to the child as they do, except for creating and deleting accounts, and that any book the Sub Parent reports (`UC-PAR-report-book`) is final and binds the Main Parent as if they had reported it.
4. The system creates the Sub Parent account record and sends an invitation to the supplied email.
5. The Sub Parent opens the invitation link.
6. The Sub Parent enters a username and a password, and confirms the password.
7. The Sub Parent submits the form.
8. The system saves the username and password, marks the account active, and tells the Sub Parent they can log in. Use case ends.

**Extensions:**

- 1a. The Parent is a Sub Parent, not the Main Parent (PRE-2 fails). The system does not display the "Add Sub Parent Account" option, or blocks the action with an explanation if attempted directly.
- 2a. The Parent cancels before confirming. Use case ends; no Sub Parent account is created.
- 2b. The email entered is not a valid email format. The system displays an inline validation error; returns to step 2.
- 2c. The email is already associated with an existing Main Parent account on a different family. The system displays an error and does not proceed — a person cannot be a Main Parent on one family and a Sub Parent on another (assumption; not yet confirmed with the client).
- 4a. The invitation email fails to send. The system notifies the Parent that the account was created but the invite needs to be resent, and offers a retry.
- 5a. The invitation link is expired or already used. The system tells the Sub Parent the link is no longer valid and does not show the form; the Main Parent may resend the invitation (expiry period TBD).
- 6a. The username is already taken. The system displays an inline error; returns to step 6.
- 6b. The username does not meet the format rules (TBD). The system displays an inline error; returns to step 6.
- 6c. The password does not meet the strength rules (TBD). The system displays an inline error; returns to step 6.
- 6d. The password and its confirmation do not match. The system displays an inline error; returns to step 6.
- 6e. The Sub Parent leaves before submitting. No username or password is saved, and the account stays in the "invited, not yet set up" state; the invitation link remains usable until it expires.
- 8a. Saving the credentials fails. The system shows an error, the account stays "invited, not yet set up", and the Sub Parent may retry.

**Priority:** Medium\
**Frequency of Use:** Occasional; mostly when an account is first created.\
**Business Rules:** None currently defined in `business-rules.md` specifically govern sub parent accounts or their exact permissions relative to the Main Parent — see Open Issues.

**Associated Information:**

| Property name       | Data type | Validation rule                                                   | Security or access concerns                                                                                                              | Glossary reference |
|---------------------|-----------|-------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------|--------------------|
| Sub Parent name     | string    | required                                                          | Visible to the Main Parent, the Sub Parent, and the system admin (`BR-admin-limited-view`)                                                     | —                  |
| Sub Parent email    | string    | required; valid email format; not already a Main Parent elsewhere | Used to deliver the setup invitation and account emails; visible to the system admin (`BR-admin-limited-view`)                           | —                  |
| Sub Parent username | string    | required; unique; format rules TBD                                | Chosen by the Sub Parent; visible to the Main Parent and the system admin (`BR-admin-limited-view`)                                      | —                  |
| Sub Parent password | string    | required; strength rules TBD; must match confirmation             | Never displayed or logged; stored only as a salted hash                                                                                  | —                  |

If the account record is created but the invite email fails (4a), the account record is not rolled back — it persists in an "invited, not yet set up" state so the Parent can resend rather than starting over.

**Related Use Cases:** `UC-PAR-report-book` (a Sub Parent may report a book; the pop-up in step 3 warns the Main Parent that the report binds them).\
**Assumptions:** Assumes one email can be a Sub Parent on only one family at a time (see 2c); not yet confirmed with the client.\
**Open Issues:** No `BR-*` rule in `business-rules.md` currently scopes what a Sub Parent can and cannot do, or whether there is a limit on the number of Sub Parents per family — worth raising with the client and filing as a new entry in `OPEN-ISSUES.md`.

---

### UC-PAR-create-kid-account: Create a Linked Child Account

**UC ID and Name:** `UC-PAR-create-kid-account`: Create a Linked Child Account\
**Created By:** _Claude_\
**Date Created:** _2026-10-01_\
**Primary Actor:** The Main Parent (a Sub Parent cannot create accounts; see extension 1b)\
**Secondary Actors:** none\
**Trigger:** Either (a) immediately and automatically, as a mandatory continuation of `UC-PAR-onboarding` for the family's first child; or (b) the Main Parent taps "Add a Child" from the account dashboard, for any additional child.\
**Description:** The Main Parent creates a linked child profile, entering a nickname (the child's profile name), age, grade, a username, an optional reading level, and an optional short note about the child's reading interests, so the recommender has what it needs from the first use. The system gives the profile an internal child ID and generates the child's password, which it shows to the parent to pass on to the child. The system never asks for the child's real or legal name; the child sees only their nickname and avatar (`BR-kid-anonymous-profile`). This corresponds to `FEAT-onboarding-profile` in `vision-and-scope.md` §4.2.

**Preconditions:**

- PRE-1. The Parent is logged in.
- PRE-2. The Parent is the family's Main Parent, and the account is not suspended (`UC-ADM-suspend-parent-account`).
- PRE-3. The family's parental consent is confirmed (`UC-PAR-onboarding` step 7, `BR-coppa-parental-consent`, `FR-ACCT-consent-confirm`).

**Postconditions:**

- POST-1. A child profile exists, linked to the Parent's account.
- POST-2. The child profile has an internal child ID and includes the nickname, age, grade, and avatar; it includes a reading level and a parent note only if the Parent chose to enter them.
- POST-3. The child has login credentials: the username the Parent entered and a system-generated password.
- POST-4. The Parent has been shown the credentials with a note to tell the child to log in with them.
- POST-5. If the parent note matched the internal word list, it is marked flagged and appears in the flagged content list of `UC-ADM-flag-review`. No automatic action is taken and nothing is sent to an outside service (`BR-note-safety-flagging`).
- POST-6. The child's reading-interest onboarding (`UC-REC-kid-onboarding`) has finished and the Parent has been shown that onboarding is complete.

**Main Success Scenario:**

1. The Parent arrives at this use case either straight from `UC-PAR-onboarding` (first child) or by tapping "Add a Child" from the account dashboard (additional child).
2. The system displays a form requesting a nickname, age, grade, a username, an optional reading level, an optional parent note, and an avatar/character selection. The note box shows the prompt: "Share anything that may help BookBuddies better understand your child's reading interests and provide more relevant recommendations. Please do not include personal, identifying, sensitive, or confidential information, such as full names, school names, addresses, or contact information."
3. The Parent enters the nickname the child will be shown as, age, grade, and the username the child will log in with; optionally enters the child's reading level using a scale they already know (e.g., Lexile, AR/ATOS, DRA, Guided Reading Level, or a grade-level range), or skips it; optionally writes a note of up to 250 characters; and selects an avatar.
4. The system validates the entered values.
5. The system creates the child profile, linked to the Parent's account, with a new internal child ID, and with the entered nickname, age, grade, username, and (if given) reading level and note available to the recommender.
5.1. The system checks the note, if one was given, against an internal word list (`BR-note-safety-flagging`). If it matches, the system saves the note with a flag, and the flagged note appears in the flagged content list of `UC-ADM-flag-review`; no alert is sent.
6. The system generates a password for the child's account.
7. The system displays the username and generated password to the Parent with a note: "Tell your child to log in with these credentials."
8. The Parent acknowledges the note.
9. The system takes the Parent into `UC-REC-kid-onboarding` for this child and waits there until the child's onboarding is finished.
10. When `UC-REC-kid-onboarding` completes, the system shows a message that onboarding is complete. Use case ends.

**Extensions:**

- 1a. The Parent cancels before completing the form. If this is the family's first child (arrived via `UC-PAR-onboarding`), the use case ends without a profile, which triggers `UC-PAR-onboarding`'s extension 8a on the Parent's next login. If this is an additional child (arrived via "Add a Child"), the use case simply ends with no new profile created.
- 1b. The Parent is a Sub Parent (PRE-2 fails). The system does not display "Add a Child", and blocks the action with an explanation if it is attempted directly.
- 1c. The family's consent is not yet confirmed (PRE-3 fails). The system does not show the form and returns the Parent to the "check your email" screen of `UC-PAR-onboarding` step 6.
- 4a. The nickname is empty, or contains anything other than letters and numbers. The system displays an inline validation error; returns to step 3.
- 4i. The note is longer than 250 characters. The system displays an inline validation error and does not save the profile; returns to step 3.
- 4b. The age entered is outside the product's target age band (roughly 6–11, per `vision-and-scope.md` §2.4). The system warns the Parent but does not necessarily block the entry (see Open Issues — whether a sibling outside the target band should be allowed is unconfirmed).
- 4c. The grade entered is not a recognized school grade. The system displays an inline validation error; returns to step 3.
- 4f. The username is empty. The system displays an inline validation error; returns to step 3.
- 4g. The username is already taken. The system displays an inline error; returns to step 3.
- 4h. The username does not meet the format rules (TBD), is contact information (for example an email address or a phone number), or contains the child's nickname. The system displays an inline error; returns to step 3. The system holds no real name, so it cannot check the username against one; the form tells the Parent not to use the child's real name.
- 4d. The Parent enters a reading level that does not match one of the accepted scales. The system displays an inline validation error and shows the accepted scales/formats; returns to step 3. Skipping the field entirely is not an error, per `BR-reading-level-parent-entered`.
- 4e. The Parent is unsure of the child's reading level. The system may offer referral links to an external resource (e.g., AR Bookfinder, Scholastic Book Wizard) for the Parent's own reference; the system itself never assesses or estimates the level, per `BR-no-reading-level-assessment`.
- 5a. The system fails to persist the child profile (e.g., database timeout). The system displays an error; no partial child record is left behind.
- 5b. The word-list check cannot run. The system saves the note unflagged and records that the check did not run; it does not discard the note or block profile creation. No re-run is specified. *Team proposal; confirm with the client.*
- 6a. The system fails to generate or save the password. The system displays an error; no child profile or credentials are left behind, and the Parent may retry from step 5.
- 7a. The Parent leaves the credentials screen before acknowledging the note (step 8). The account already exists. Whether the Parent can view the password again, or must reset it, is TBD (see Open Issues).

**Priority:** High — a family cannot use any `SHLF` or `REC` feature without a child profile, and per `UC-PAR-onboarding` a parent account cannot exist without one either.\
**Frequency of Use:** Once per family immediately after onboarding (first child), with occasional repeats for additional children.\
**Business Rules:** `BR-parent-account-linked`, `BR-parent-creates-kid-account`, `BR-parent-account-structure`, `BR-kid-data-stored`, `BR-kid-anonymous-profile`, `BR-coppa-parental-consent`, `BR-no-reading-level-assessment`, `BR-reading-level-parent-entered`, `BR-admin-limited-view`, `BR-note-safety-flagging`, `BR-parent-note`

**Associated Information:**

| Property name | Data type                                                                                | Validation rule                                                                                                                                                                           | Security or access concerns                                                                                                                                                                                                    | Glossary reference                                 |
|---------------|------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|----------------------------------------------------|
| Internal child ID | opaque identifier | system-generated; unique; never reused | Used instead of any name to link the child's reading data over time; the system admin may look a child up by this ID to see usage data, never identifying details (`BR-admin-limited-view`; the lookup is `UC-ADM-view-usage-stats`) | — |
| Parent note | string | optional; at most 250 characters; shown with the privacy prompt in step 2 | Visible to the parent; used by the recommender; never shown to the child; the system admin sees it only if flagged, in `UC-ADM-flag-review` (`OI-15`) | — |
| Note flag | enum: none, flagged, check not run | system-set by the internal word list (`BR-note-safety-flagging`); `check not run` when the check could not run (5b) | Admin-visible only through `UC-ADM-flag-review`, where a flagged note is listed with no separate alert | — |
| Nickname      | string                                                                                   | required; letters and numbers only, no special characters; 1–20 characters (`design/par-field-values.md`); the child's profile name. The system collects and stores no real or legal name (client answers 2026-10-28, Q3), so the Parent is told not to use one                                                                                                  | Shown to the child and the parent; the only name on child-facing screens (`BR-kid-anonymous-profile`)                                                                                                                         | Kid-Facing Profile                                 |
| Age           | integer                                                                                  | required (team decision 2026-11-05: age and grade stay, since collecting them with verified parental consent for the purpose in `BR-reading-level-proxy` is within `BR-coppa-minimization`, `OI-29`); expected range roughly 6–11 (see 4b and Open Issues)                                                                                                  | Visible to the parent; used by the recommender as the primary signal (`BR-reading-level-proxy`); the system admin sees it only in flagged-content review (`UC-ADM-flag-review`)                                                                   | —                                                  |
| Grade         | string/enum: pre-school and under, kindergarten, or grades 1–12 (`design/par-field-values.md`) | required, per `BR-kid-data-stored`; must be a recognized school grade                                                                                                                     | Visible to the parent; used by the recommender alongside age (`BR-reading-level-proxy`); the system admin sees it only in flagged-content review (`UC-ADM-flag-review`)                                                                           | —                                                  |
| Reading level | string/number, one of Lexile, AR/ATOS, DRA, Guided Reading Level, or a grade-level range | optional, per `BR-kid-data-stored`; manually entered by the parent, or skipped — never assessed by the system, per `BR-no-reading-level-assessment` and `BR-reading-level-parent-entered` | Visible to the parent; used by the recommender if given, otherwise age/grade stand in (`BR-reading-level-proxy`); never visible to the system admin (`BR-admin-limited-view`)                                                  | Lexile (Lexile Framework), Accelerated Reader (AR) |
| Username      | string                                                                                   | required; unique; 3–20 letters, digits and underscores, stored lowercased, with no run of seven or more digits (`design/par-field-values.md`); must not be contact information (such as an email address or phone number) and must not contain the nickname (4h)                                                                                                                                                        | Entered by the Parent; visible to the Parent and the child; the system admin sees it only in flagged-content review (`UC-ADM-flag-review`)                                                                                                        | —                                                  |
| Password      | string                                                                                   | system-generated; three words and two digits from a cryptographically secure source (`design/par-field-values.md`)                                                                                                                                           | Shown to the Parent once, on the credentials screen; stored only as a salted hash; never logged                                                                                                                                | —                                                  |
| Avatar        | enum / image reference                                                                   | required; selected from a provided set                                                                                                                                                    | Visible to the parent and child (`BR-kid-anonymous-profile`)                                                                                                                                                                   | Kid-Facing Profile                                 |

**Related Use Cases:** `UC-PAR-onboarding` (invokes this use case immediately for the first child); `UC-REC-kid-onboarding` (invoked in step 9; on its completion this use case shows the message in step 10); `UC-ADM-flag-review` (lists a flagged note)\
**Assumptions:** Assumes no hard limit on the number of children one parent account can link; not yet confirmed with the client.\
**Open Issues:**
- **Parent note edits (`OI-33`).** This use case creates the optional parent note. Where a parent edits or deletes it later is not specified, and no other use case covers it. The team will add it to a menu later; raise with the client before building.
- Whether the Parent can see the generated password again after leaving the credentials screen, how the Parent resets it, and whether the child can change it, are not specified. No business rule in `business-rules.md` covers child login credentials.
- Whether this use case, and the product generally, needs to support a child outside the roughly 6–11 target age band (see extension 4b) is not specified anywhere.

---

### UC-PAR-suggest-book: Suggest a Book to a Child

**UC ID and Name:** `UC-PAR-suggest-book`: Suggest a Book to a Child\
**Created By:** _Claude_\
**Date Created:** _2026-10-01_\
**Primary Actor:** A Parent\
**Secondary Actors:** A Child (recipient of the suggestion)\
**Trigger:** The Parent taps "Suggest" on a book in the parent's list of active catalog books. (No use case gives a parent a book detail page or a search, so the list is the entry point; `design/par.md`.)\
**Description:** A parent directly suggests a specific catalog book to their child. The suggestion is added only to the child's recommendation list — never placed directly on the child's shelf, since a parent cannot manually add anything to the shelf. The child decides whether to accept it, exactly like any other recommendation. This use case corresponds to `FEAT-parent-suggest-book` in `vision-and-scope.md` §4.2, which is confirmed in scope for the MVP (§4.3).

**Preconditions:**

- PRE-1. The Parent is logged in.
- PRE-2. The Parent has at least one linked child account.
- PRE-3. The book being suggested is an active book in the catalog (not blocked), and is not excluded for that child by an earlier report (`BR-parent-report-book`).
- PRE-4. The family's parental consent is confirmed and not revoked (`BR-coppa-parental-consent`), since a suggestion is data about the child (`BR-kid-data-stored`).

**Postconditions:**

- POST-1. The book is added to the child's recommendation list, not the shelf, per `BR-parent-rec-not-forced`.
- POST-2. Any note the Parent entered is stored alongside the suggestion and shown to the child as part of it — e.g., "I think you'll like this because...". Unlike the hidden growth/theme notes governed by `BR-adult-influence-hidden`, this note is client-confirmed as visible to the child, not private.

**Main Success Scenario:**

1. The Parent finds a book in the list of books and taps "Suggest."
2. The system displays a confirmation screen with an optional note field of up to 250 characters (e.g., "I think you'll like this because...").
3. The Parent confirms the suggestion, with or without a note.
4. The system adds the book, with any note, to the child's recommendation list.
5. The system surfaces the book to the child the next time they view recommendations, labeled as a suggestion from their grown-up, with the Parent's note shown if one was given. The book is not placed on the child's shelf — only the child's own action (accepting the recommendation) can do that, via a separate `REC`-area use case.

**Extensions:**

- 1a. The Parent has more than one linked child. The system asks which child to suggest the book to before continuing.
- 3a. The Parent cancels before confirming. Use case ends; no suggestion is recorded.
- 3b. The note is longer than 250 characters. The system displays an inline validation error and records no suggestion; returns to step 3.
- 1b. The book is excluded for the chosen child by an earlier report (PRE-3 fails). The system tells the Parent the book cannot be suggested to this child and records no suggestion; a report is final (`BR-parent-report-book`).
- 4a. The book is already on the child's shelf or already in their recommendation list. The system tells the Parent on the confirmation screen, before they confirm, and asks whether to suggest it anyway or cancel. If the book is already suggested and still waiting for the child, "suggest anyway" replaces that suggestion's note with the new one (or removes it, if the new note is blank), so the child sees the book once (developer, 2026-11-19).
- 5a. The child never logs in to see the suggestion. The suggestion remains pending indefinitely in the recommendation list; no expiry is currently defined (`OI-67`). It is removed if the book is later reported for the child (`UC-PAR-report-book`) or blocked (`UC-ADM-block-content`), and with the child's other data by `UC-PAR-delete-child-data`, `UC-PAR-delete-kid-account` or the inactivity limit of `BR-coppa-retention`.

**Priority:** Medium-High — `FEAT-parent-suggest-book` is confirmed in scope for the MVP.\
**Frequency of Use:** Occasional; whenever a parent spots a book they think fits their child.\
**Business Rules:** `BR-parent-rec-not-forced`, `BR-parent-report-book` (no suggestion of an excluded book), `BR-kid-data-stored`, `BR-coppa-parental-consent`

**Associated Information:**

| Property name  | Data type | Validation rule                          | Security or access concerns                                                                                                                                             | Glossary reference |
|----------------|-----------|------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------|
| Book reference | reference | required; an active catalog book not excluded for the child | Visible to parent and child (as a suggestion in the recommendation list only)                                                                                           | Seed Catalog       |
| Note           | string    | optional, free text, at most 250 characters after trimming; a blank note is no note; not checked against the word list (`OI-68`) | Visible to the child as part of the suggestion (not private, per `BR-parent-rec-not-forced`'s source note); never visible to the system admin (`BR-admin-limited-view`) | —                  |

**Related Use Cases:** `UC-REC-kid-review` (the child accepts or declines the suggestion; accepting is what moves it onto the shelf); this use case only ever populates the recommendation list.\
**Assumptions:** none beyond what's listed in Open Issues.\
**Open Issues:** Whether a pending suggestion in the recommendation list ever expires is undefined anywhere in the current requirements docs (`OI-67`). Whether the note, which the child reads, should be checked against the word list or shown with a privacy prompt like the parent note's is for the client (`OI-68`). Separately, `vision-and-scope.md` §4.2 still lists `FEAT-adult-influence-notes` (a private, hidden-from-child growth note) as a distinct, status-unclear feature that may or may not have been folded into this one — this use case assumes they are separate, with `FEAT-adult-influence-notes`/`BR-adult-influence-hidden` not yet implemented by any use case.

---

### UC-PAR-view-growth-report: View a Child's Reading Recap

**UC ID and Name:** `UC-PAR-view-growth-report`: View a Child's Reading Recap\
**Created By:** _Claude_\
**Date Created:** _2026-10-01_\
**Primary Actor:** A Parent\
**Secondary Actors:** none\
**Trigger:** The Parent taps "View recap" beside the child on the parent home. A scheduled weekly/monthly notification is not sent in V1 (`OI-99`); the weekly check-in (`FR-NOT-weekly-reminder`) will open this recap when it is built (`OI-30`).\
**Description:** A parent views a weekly dashboard of their child's reading journey: changing interests, shelf activity, and progress over time, built from the child's data under the internal child ID. The client wants it as an engagement feature (client answers 2026-10-28, Q10). This corresponds to `FEAT-recap-adult`, which is in the MVP (team decision 2026-10-29, following the client's answer).

**Preconditions:**

- PRE-1. The Parent is logged in.
- PRE-2. The Parent has at least one linked child account.

**Postconditions:**

- POST-1. The recap has been displayed to the Parent.

**Main Success Scenario:**

1. The Parent opens the parent home, which lists the family's children.
2. The Parent taps "View recap" beside the child.
3. The system reads the child's reading journey, interests and activity for the period, per `BR-recap-qualitative-only`.
4. The system displays the recap to the Parent.

**Extensions:**

- 2a. The Parent has more than one linked child. The Parent chooses the child in step 2 from the list of children.
- 2b. Consent for the family has been revoked. The system shows that consent was withdrawn, links to "Review or download child data" (`UC-PAR-review-child-data`), and reads none of the child's data (`UC-PAR-revoke-consent` POST-3). Use case ends.
- 3a. No activity is recorded for the child in the selected period. The system displays an empty-state message rather than a fabricated report.
- 3b. The child's data cannot be read. The system displays a retry message and does not show stale, partial or fabricated data.

**Priority:** Medium — the client asked for a weekly dashboard on 2026-10-28 (Q10), which put it in the MVP (team decision 2026-10-29; it was post-MVP in `vision-and-scope.md` before that). It is an engagement feature, not a blocking gate.\
**Frequency of Use:** Periodic; weekly or monthly per the recap's own cadence.\
**Business Rules:** `BR-recap-qualitative-only`

**Associated Information:**

| Property name | Data type               | Validation rule                                                                                                | Security or access concerns                                                                  | Glossary reference |
|---------------|-------------------------|----------------------------------------------------------------------------------------------------------------|----------------------------------------------------------------------------------------------|--------------------|
| Recap period  | enum (weekly, monthly)  | defaults to weekly; weekly means the rolling 7 days ending now, and monthly the rolling 30 days | Parent-only; never shown to the child; never visible to the system admin (`BR-admin-limited-view`) | Recap |

**Related Use Cases:** `UC-SHLF-parent-view-shelf` (the everyday shelf view, not this recap, also linked from the parent home's list of children); `UC-SHLF-kid-dashboard` (the child's counterpart, whose data this recap reads); `UC-SHLF-par-finish-book` (the confirmed finishes it shows)\
**Assumptions:** none beyond what's listed in Open Issues.\
**Open Issues:**
- **Qualitative only vs. a dashboard (answered 2026-12-01).** `BR-recap-qualitative-only` now lets the parent see the child's reading journey, interests and activity over time (client answers 2026-10-28, Q10), as a parent may review their child's data (`BR-coppa-parent-rights`). It still bars peer comparisons and performance summaries (`OI-31`). What counts as a performance summary, which lets a parent see counts of the child's own activity, is a team decision (2026-12-06, business rules v0.11).
- **Child view.** The child's version is `UC-SHLF-kid-dashboard` (recommended books, a radar chart of interests, shelf activity and history; badges are left out until `OI-14` is settled). `BR-kid-no-metrics` allows it (team decision 2026-12-01), and also allows a count of books read, badges and progress, which that screen does not show yet.
- **Changing interests over time.** No history of the child's interests is kept, so V1 shows the current interests only; keeping one is `OI-98`.
- **A scheduled recap.** Whether the recap is also sent weekly or monthly, and how, is `OI-99`.

### UC-PAR-report-book: Report a Book for a Child

**UC ID and Name:** `UC-PAR-report-book`: Report a Book for a Child\
**Created By:** _Claude_\
**Date Created:** _2026-10-13_\
**Primary Actor:** A Parent (Main or Sub Parent)\
**Secondary Actors:** A Child (receives an in-app notice if the book was on their shelf); the System Admin (reviews the report in `UC-ADM-block-content` and may warn the parent if it is false)\
**Trigger:** The Parent taps "Report" on a book in a recommendation batch under review (`UC-REC-parent-review`) or on a book in the child's shelf (`UC-SHLF-parent-view-shelf`).\
**Description:** A parent reports a book they consider unsuitable for their child. The parent gives a reason and confirms, after being warned that false reports may be punished. Once the report is sent it is final: the book no longer appears for that child, it is never recommended to them again, and it is removed from their shelf. The book is not hidden from other children unless the admin blocks it. The report also goes to the admin's list of reported books. This corresponds to `BR-parent-report-book`. It differs from `UC-ADM-block-content`, which removes a book from the catalog for everyone.

**Preconditions:**

- PRE-1. The Parent is logged in.
- PRE-2. The Parent has a linked child account (`BR-parent-account-linked`).
- PRE-3. The book is in a recommendation batch pending that parent's review for that child, or on that child's shelf.
- PRE-4. This book has not already been reported for this child.

**Postconditions:**

- POST-1. A report exists, recording the book, the child, the reporting parent, the reason, and the time. It appears in the admin's list of reported books.
- POST-2. The book is excluded from every future recommendation and search result for that child.
- POST-3. The book is no longer in the child's current recommendation batch or on the child's shelf.
- POST-4. If the book was on the child's shelf, the child has an in-app notice that it was removed. The notice gives no reason.
- POST-5. The report, the exclusion, the removal, and the notice were saved together. No report exists without its exclusion.
- POST-6. The child's rating for the book, if any, is kept. The book is unchanged for every other child.
- POST-7. The report cannot be undone.

**Main Success Scenario:**

1. The Parent taps "Report" on a book, from the recommendation batch under review or from the child's shelf.
2. The system displays the report screen, showing the book's title and the child it is being reported for.
3. The Parent selects a reason and may add a comment.
4. The Parent taps "Continue."
5. The system displays a confirmation stating that the report is final, that the book will no longer appear for this child, and that sending a false report may be punished, and asks the Parent to confirm.
6. The Parent confirms.
7. The system saves the report, excludes the book for that child, removes it from the child's current batch and shelf, and creates the child's removal notice if the book was on the shelf, in one save.
8. The system confirms to the Parent that the report was sent and that the book will no longer appear for the child. Use case ends.

**Extensions:**

- 3a. The Parent does not select a reason. The system shows that a reason is required and does not continue.
- 3b. The Parent cancels the report screen. The system makes no change and returns the Parent to where they started.
- 5a. The Parent declines the confirmation. The system makes no change and returns the Parent to the report screen.
- 7a. Saving fails. The system shows an error, creates no report, and leaves the book where it was. The Parent may retry. The report, exclusion, removal, and notice are all-or-nothing.
- 7b. The book was removed from the batch or shelf since the Parent opened it, for example by the child. The system still saves the report and the exclusion, so the book cannot come back. No removal notice is created, since nothing was removed.
- 7c. This book is already reported for this child, for example by the other parent on the account. The system tells the Parent it is already reported and creates no second report.
- 7d. The Parent reported the book from a recommendation batch. The system removes it from the batch as if the Parent had removed it in `UC-REC-parent-review` step 4, and the batch continues to review. The child never saw the book, so no notice is created.
- 7e. The child is not online. The notice stays pending until the child's next session and does not expire.

**Priority:** Medium — an occasional parental correction, but it is the only way a parent's concern about a book reaches the admin.\
**Frequency of Use:** Rare; occasional correction (estimate).\
**Business Rules:** `BR-parent-report-book`, `BR-parent-ultimate-say`, `BR-parent-shelf-removal` (the notice, with no reason), `BR-parent-account-linked`

**Associated Information:**

| Property name       | Data type                                                                         | Validation rule                                                                  | Security or access concerns                                                                                                         | Glossary reference |
|---------------------|-----------------------------------------------------------------------------------|----------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------|--------------------|
| Reason              | enum: inappropriate content, too difficult, not interested, other (team proposal; `OI-52`) | required                                                                         | Parent-set; admin-visible in the reported books list; not shown to the child                                                        | —                  |
| Comment             | string                                                                            | optional; length limit TBD (`OI-55`)                                             | Parent-set; admin-visible in the reported books list, so it must not carry the child's identity (`BR-admin-limited-view`)           | —                  |
| Confirmation        | boolean                                                                           | required; the Parent must actively confirm after seeing the false-report warning | Parent-set                                                                                                                          | —                  |
| Reported book       | reference to a catalog book                                                       | must be in the child's batch under review or on the child's shelf                | Parent-visible; child-visible only as an absence and the removal notice                                                             | —                  |
| Reported for        | reference to the child account                                                    | system-set from the linked child                                                 | Parent-visible; shown to the admin only as an opaque account reference                                                              | —                  |
| Reported by         | reference to the parent account (Main or Sub Parent)                              | system-set                                                                       | Not shown to either parent in this use case (7c does not say which parent reported); the only route by which a parent could see it is the child's data review and export (`UC-PAR-review-child-data`), which does not yet say whether it shows the reporter (`OI-53`); not visible to the child; shown to the admin only as an opaque account reference, so a false report can be acted on | —                  |
| Report status       | enum: open, blocked, discarded                                                    | system-set; changed only by `UC-ADM-block-content`                               | Admin-visible; the status does not change the child's exclusion                                                                     | —                  |
| Per-child exclusion | flag on the book for one child                                                    | system-set; permanent, with no undo                                              | Honoured by the recommender and by `UC-SHLF-manual-search`; kept even when the admin discards the report                            | —                  |
| Removal notice      | in-app message                                                                    | created only when a shelf entry is removed; gives no reason                      | Visible to the child; the parent's identity is not shown to the child                                                               | —                  |

Quality attributes: `ROB-no-data-loss` (a failed report leaves the book as it was, not half-excluded); `USE-parent-light` (a report takes a reason, a tap, and a confirm).

A report is final. There is no way for the Parent or the admin to remove the exclusion once the report is sent. Discarding a report in `UC-ADM-block-content` closes it in the admin's list only.

**Related Use Cases:** `UC-REC-parent-review` (invokes this use case from step 4); `UC-SHLF-parent-view-shelf` (also invokes it); `UC-SHLF-parent-remove-book` (removes a shelf book without excluding it from future recommendations; same notice, no reason); `UC-ADM-block-content` (reviews the report; may block the book for everyone, discard the report, or warn the parent about a false report); `UC-ADM-suspend-parent-account` (how a repeated false report is punished); `UC-PAR-create-sub-parent-account` (warns the Main Parent that a Sub Parent's reports bind them); `UC-REC-recommend-quiz-rules` and `UC-REC-recommend-quiz-ai` (must skip excluded books)\
**Assumptions:** The exclusion applies only to the child the book was reported for. A Sub Parent's report acts as the Main Parent's: it is final and the Main Parent cannot reverse it. A report removes the shelf entry as well, because the book must "no longer appear" for the child. Punishing a false report is manual: the admin decides, and may warn the parent (`UC-ADM-block-content` extension 3a) or suspend the account. The reporting parent is not told whether a report was acted on, except through that warning. Neither the child nor the parent is told when the admin later blocks the book and it leaves the shelf. The business rule is confirmed by the client, but no source document records it yet.\
**Open Issues:**
- **Admin identification.** The admin sees opaque account references only (`BR-admin-limited-view`). How an admin decides a report is false, using only that and the reason and comment, is not defined.
- **Reason list (`OI-52`).** Whether "too difficult" and "not interested" belong in a report that is final and warns of punishment, rather than a plain removal (`UC-SHLF-parent-remove-book`).
- **Who reported (`OI-53`).** Whether parents are ever shown which parent sent a report, including in the data export.
- **"Reported book" against 7b (`OI-54`).** The rule requires the book to be in the batch or on the shelf; 7b saves the report after the book has left. Which wins is for the client.
- **Comment length (`OI-55`).** Not set; the team proposes 250 characters, the parent note's limit.

---

### UC-PAR-review-child-data: Review and Export a Child's Data

**UC ID and Name:** `UC-PAR-review-child-data`: Review and Export a Child's Data\
**Created By:** _Claude_\
**Date Created:** _2026-10-26_\
**Primary Actor:** A Parent (Main or Sub Parent)\
**Secondary Actors:** none\
**Trigger:** The Parent taps "My child's data" in account settings.\
**Description:** A parent sees what categories of personal information BookBuddies holds about their child, why each is held, and the actual data, and can download a copy. This is the parent's review right under the COPPA Rule (`BR-coppa-parent-rights`, `FR-DATA-review`). It changes nothing. Deleting the data is `UC-PAR-delete-child-data` or `UC-PAR-delete-kid-account`; stopping further collection is `UC-PAR-revoke-consent`. This corresponds to `FEAT-consent-privacy`.

**Preconditions:**

- PRE-1. The Parent is logged in.
- PRE-2. The Parent has at least one linked child account (`BR-parent-account-linked`).

**Postconditions:**

- POST-1. The Parent has seen each category of the child's data, with its purpose, its contents and an explanation of what each field means and why it is kept.
- POST-2. If the Parent asked for an export, a file of the child's data was offered to that Parent only.
- POST-3. The view, and any export, is recorded in the audit log with IDs only (architecture §8.2.9).
- POST-4. No data has been changed.

**Main Success Scenario:**

1. The Parent taps "My child's data."
2. The system asks which child, if the Parent has more than one.
3. The system asks the Parent to enter their password again, so the person reviewing is that child's parent (`BR-coppa-parent-rights`: the requester must be confirmed as the parent).
4. The Parent enters their password.
5. The system opens a separate review dialog and displays the child's data in readable tables by category, with each category's purpose and an explanation of what each field means and why it is kept: identity (nickname, internal child ID, age, grade, optional reading level, username, avatar); reading profile (interests, favorite books) and the interest profile built from the child's choices, ratings and shelf activity; the parent note and any safety flag on it; recommendations and reactions, including decline reasons; shelf and shelf history; ratings; shelf requests; usage records (sign-in and action times); books reported for the child and their per-child exclusions; notifications; books a parent suggested to the child, with any note (`UC-PAR-suggest-book`); and the family's consent record. The child's password is never shown.
6. The Parent taps "Download a copy." The confirmation from step 4 covers this download.
7. The system generates a readable, self-contained HTML file that matches the current report, including field explanations, and offers it for download.
8. The system records the view and the export. Use case ends.

**Extensions:**

- 2a. The requested child is not linked to the Parent. The system denies the request and shows no data (`SEC-role-authorization`).
- 4a. The password is wrong. The system shows an error and returns to step 3.
- 4b. The password is wrong too many times. The system slows further attempts, as for sign-in (`SEC-signin-throttling`).
- 5a. A category holds no data. The system shows the category with an empty-state line rather than hiding it, so the Parent sees the full list of what could be held.
- 5b. Loading fails. The system shows a retry message and no partial data.
- 6a. The Parent leaves without exporting. Use case ends after step 5; the view is still recorded.
- 7a. Preparing the file fails. The system shows an error and offers a retry without offering a partial file. If the confirmation was already used, the Parent starts a new review.
- 7b. The review confirmation is no longer valid. The system prompts the Parent to start a new review before offering a download.

**Priority:** High — the COPPA review right (`BR-coppa-parent-rights`) applies from the first child.\
**Frequency of Use:** Rare; on request.\
**Business Rules:** `BR-coppa-parent-rights`, `BR-parent-account-linked`, `BR-parent-note`

**Associated Information:**

| Property name     | Data type                       | Validation rule                                  | Security or access concerns                                                                                   | Glossary reference |
|-------------------|---------------------------------|--------------------------------------------------|---------------------------------------------------------------------------------------------------------------|--------------------|
| Data categories   | fixed list with stated purposes | system-defined; must match the privacy notice    | Parent-visible; the list must be the same one the online privacy notice gives (`BR-coppa-notice`)             | —                  |
| Export file       | file                            | system-generated, self-contained HTML with the same data and explanations as the report | Offered only to the requesting Parent, over the authenticated session; never emailed; not kept after download | —                  |
| Re-authentication | password check                  | one check before step 5 covers the review and one download                           | Counted with sign-in attempts (`SEC-signin-throttling`)                                                      | —                  |

Quality attributes: `SEC-role-authorization` (a parent reaches only linked children's data); `USE-parent-light`.

**Related Use Cases:** `UC-PAR-delete-child-data`, `UC-PAR-delete-kid-account`, `UC-PAR-revoke-consent` (the parent's other COPPA rights); `UC-SHLF-parent-view-shelf` (the everyday view of the shelf and ratings)\
**Assumptions:** A Sub Parent may review and export, since a Sub Parent has the same access to linked children as the Main Parent (`OI-25`). The data shown is only what is linked to this child; other families' data and aggregate statistics are not included. Re-entering the password is accepted for requester confirmation for now (`OI-64`).\
**Open Issues:**
- Whether the export may include a parent note with a safety flag, and whether the Parent sees entries about the child on the dangerous content list, is not decided (`OI-27`).

---

### UC-PAR-delete-child-data: Delete a Child's Reading Data

**UC ID and Name:** `UC-PAR-delete-child-data`: Delete a Child's Reading Data\
**Created By:** _Claude_\
**Date Created:** _2026-10-26_\
**Primary Actor:** The Main Parent\
**Secondary Actors:** A Sub Parent (is told the data was deleted)\
**Trigger:** The Main Parent taps "Delete my child's reading data" in account settings or in `UC-PAR-review-child-data`.\
**Description:** The Main Parent deletes everything the child has done in BookBuddies and their reading profile, while keeping the child's account so the child can start again. Deleting the account itself is `UC-PAR-delete-kid-account`. This is the parent's deletion right under the COPPA Rule (`BR-coppa-parent-rights`, `FR-DATA-removal`). This corresponds to `FEAT-consent-privacy`.

**Preconditions:**

- PRE-1. The Parent is logged in and is the family's Main Parent.
- PRE-2. The child account is linked to the Parent's family (`BR-parent-account-linked`).

**Postconditions:**

- POST-1. The child's reading profile (interests, favorite books), the interest profile built from their activity, recommendation batches, reactions and decline reasons, shelf entries and shelf history, ratings, the parent note, shelf requests, notifications, parent suggestions and their notes (`UC-PAR-suggest-book`) and usage records are deleted, so they are no longer retrievable in the normal course of business.
- POST-2. The child account, its internal child ID, its identity fields (nickname, age, grade, optional reading level, username, avatar), its credentials, the family's consent record and any per-child exclusions are kept.
- POST-3. Onboarding is marked incomplete for the child, so the Parent is asked to fill in the reading profile again (`UC-REC-kid-onboarding`; how the Parent returns to the form is `OI-39`).
- POST-4. Any aggregate statistic derived from the child's data no longer counts it (`FR-DATA-removal`).
- POST-5. The deletion is recorded in the audit log with IDs only (architecture §8.2.9).

**Main Success Scenario:**

1. The Parent taps "Delete my child's reading data" and chooses the child.
2. The system lists what will be deleted and what will be kept (POST-1 and POST-2), and states that deletion cannot be undone.
3. The system asks the Parent to enter their password.
4. The Parent enters their password and confirms.
5. The system deletes the data in POST-1 in one save, marks onboarding incomplete, and records the deletion.
6. The system notifies any Sub Parent in-app that the child's reading data was deleted.
7. The system confirms the deletion to the Parent. Use case ends.

**Extensions:**

- 1a. The Parent is a Sub Parent (PRE-1 fails). The system does not offer the action; deleting is an account change only the Main Parent makes (`OI-25`).
- 2a. The Parent cancels. No change.
- 4a. The password is wrong. The system shows an error and returns to step 3; repeated failures are slowed (`SEC-signin-throttling`).
- 5a. The child has a flagged parent note that is still open in `UC-ADM-flag-review`, or entries on the dangerous content list. How a parent's deletion treats them is not decided (see Open Issues). Until it is, the system must not complete this step for that child.
- 5b. Deleting fails part way. Nothing is deleted; the system shows an error and the Parent may retry. Deletion is all-or-nothing.
- 6a. The Sub Parent notice cannot be saved. The deletion stands, and the system retries the notice.

**Priority:** High — the COPPA deletion right (`BR-coppa-parent-rights`) applies from the first child.\
**Frequency of Use:** Rare.\
**Business Rules:** `BR-coppa-parent-rights`, `BR-coppa-retention`, `BR-parent-account-linked`, `BR-parent-report-book` (exclusions are kept)

**Associated Information:**

| Property name  | Data type        | Validation rule                      | Security or access concerns                                                       | Glossary reference |
|----------------|------------------|--------------------------------------|-----------------------------------------------------------------------------------|--------------------|
| Confirmation   | password + boolean | required; the Parent must re-enter their password and confirm | Main Parent only                                                    | —                  |
| Audit record   | record           | system-set: parent ID, child ID, time, "reading data deleted" | Holds IDs only, never the deleted content (architecture §8.2.9)        | —                  |

Deletion covers backups only through their own expiry; the backup window must be stated in the retention policy (`BR-coppa-retention`, `OI-22`). The retention periods are configurable, with 12 months of inactivity as the development placeholder (client answers 2026-10-28, Q9).

**Related Use Cases:** `UC-PAR-review-child-data` (often precedes this); `UC-PAR-delete-kid-account` (deletes the account as well); `UC-REC-kid-onboarding` (the profile is filled in again)\
**Assumptions:** Per-child exclusions are kept, because a parent's report is final while the account is in service (`BR-parent-report-book`). A parent who wants them gone deletes the account.\
**Open Issues:**
- **Flagged content.** Whether a parent's deletion removes a flagged parent note that is under admin review, or entries on the dangerous content list, needs a decision. `FR-DATA-removal` says no preservation exception may be assumed (`OI-27`, `OI-18`). `UC-PAR-delete-kid-account` 5a now deletes them with the account, as a team proposal the client is asked to confirm (`OI-59`). Until `OI-59` is answered and this use case is designed, its 5a still refuses, so the two differ; this use case's 5a should follow the same answer.
- Whether the Main Parent may delete only some categories, rather than all reading data at once, is not specified.
- Whether the parent gets an email confirming the deletion is not specified; notifications are otherwise in-app only (`CI-in-app-alerts`).

---

### UC-PAR-revoke-consent: Revoke Consent for a Child

**UC ID and Name:** `UC-PAR-revoke-consent`: Revoke Consent for a Child\
**Created By:** _Claude_\
**Date Created:** _2026-10-26_\
**Primary Actor:** The Main Parent\
**Secondary Actors:** The family's children (can no longer sign in); a Sub Parent (is told)\
**Trigger:** The Main Parent taps "Stop collecting my child's information" in account settings, or opens the revoke link in the consent confirmation email (`UC-PAR-onboarding` step 5).\
**Description:** The Main Parent withdraws the family's consent, so BookBuddies stops using the information of every child in the family and collects nothing more from them. Consent is per family, so revoking covers all of the family's children (`OI-45`, team proposal 2026-12-01, for the client to confirm). The COPPA Rule lets the service end for those children, so they can no longer sign in (`BR-coppa-parent-rights`, `BR-coppa-parental-consent`). The data already held is kept until the Parent deletes it or the retention policy removes it. This corresponds to `FEAT-consent-privacy`.

**Preconditions:**

- PRE-1. The Parent is the family's Main Parent and is signed in.
- PRE-2. The family's consent is active (confirmed and not revoked).

**Postconditions:**

- POST-1. The family's consent record shows consent revoked, with the date and the method (settings or email link).
- POST-2. The sessions of every child in the family are ended, and none of them can sign in.
- POST-3. Nothing further is collected from or about the family's children, and their data is not used for recommendations, statistics or any other purpose. Whether the admin may still review a flagged parent note the family wrote before the revocation (`UC-ADM-flag-review`) is pending as a possible exception (`OI-88`).
- POST-4. The children's existing data is kept until the Parent deletes it (`UC-PAR-delete-child-data`, `UC-PAR-delete-kid-account`) or the retention policy's deadline passes (`BR-coppa-retention`, `OI-22`).
- POST-5. Any Sub Parent has an in-app notice.

**Main Success Scenario:**

1. The Parent taps "Stop collecting my child's information."
2. The system explains what revoking does: it covers every child in the family, the children can no longer use BookBuddies, nothing more is collected, and the data already held is kept until it is deleted. It says the Parent can delete each child's data or account once consent is withdrawn.
3. The system asks the Parent to enter their password.
4. The Parent enters their password and confirms.
5. The system records the revocation on the family's consent record and ends every session of the family's children, in one save.
6. The system notifies any Sub Parent in-app.
7. The system confirms the revocation to the Parent. Use case ends.

**Extensions:**

- 1a. The Parent is a Sub Parent. The system does not offer the action (`OI-25`).
- 1b. The Parent arrived from the email link without being signed in. The system asks the Parent to sign in first, then continues at step 2.
- 2a. The Parent wants to delete a child's data or account as well. After step 7, the confirmation offers each child's deletion, which continues in `UC-PAR-delete-child-data` or `UC-PAR-delete-kid-account` with that use case's own confirmation.
- 2b. The Parent cancels. No change.
- 4a. The password is wrong. The system shows an error and returns to step 3; repeated failures are slowed (`SEC-signin-throttling`).
- 5b. Saving the revocation fails, including ending the children's sessions, which is part of the same save. Nothing changes; the system shows an error and the Parent may retry.
- 5c. Consent was already revoked, for example by a second tap or another tab. Nothing changes; the system says calmly that consent was already withdrawn.

**Priority:** High — the COPPA right to refuse further collection (`BR-coppa-parent-rights`) applies from the first child.\
**Frequency of Use:** Rare.\
**Business Rules:** `BR-coppa-parent-rights`, `BR-coppa-parental-consent`, `BR-coppa-retention`, `BR-parent-account-linked`

**Associated Information:**

| Property name  | Data type                        | Validation rule                              | Security or access concerns                                                              | Glossary reference |
|----------------|----------------------------------|----------------------------------------------|------------------------------------------------------------------------------------------|--------------------|
| Consent status | enum: pending, confirmed, revoked | per family (`OI-45`); set to revoked only by this use case | Parent-visible; the admin sees only whether consent exists (`DI-consent-record`)      | Consent Record     |
| Revoke method  | enum: settings, email link       | system-set                                   | Kept on the consent record                                                               | Consent Record     |

A revoked account is not a suspended account: only the Parent can end a revocation, and the admin cannot reinstate it (`UC-ADM-reinstate-account`).

**Related Use Cases:** `UC-PAR-onboarding` (records the consent and sends the email with the revoke link); `UC-PAR-delete-child-data` and `UC-PAR-delete-kid-account` (offered in step 2); `UC-PAR-review-child-data`\
**Assumptions:** Consent is revoked for the whole family at once, because the consent record is per family (`DI-consent-record`). A parent who wants one child to stop while another goes on deletes that child's account instead (`UC-PAR-delete-kid-account`) (team proposal 2026-12-01, `OI-45`, for the client to confirm). A revoked family cannot add a child (`UC-PAR-create-kid-account` PRE-3).\
**Open Issues:**
- How a parent gives consent again after revoking, and whether that needs a fresh notice and confirmation email, is not specified (`BR-coppa-parental-consent`, `OI-21`). Until it is, a revoked family stays revoked.
- How long a revoked family's data is kept when the Parent deletes nothing, now that its only purpose is the Parent's review and deletion (`BR-coppa-retention`, `OI-85`).
- Suspending the Main Parent suspends the family's Sub Parent too (`UC-ADM-suspend-parent-account`, `OI-47`), so a suspended family has no parent who can sign in to revoke consent here, or to review, export or delete the children's data, and V1 offers no other route (`BR-coppa-parent-rights`, `OI-86`).
- Whether the admin may still review a flagged parent note of a revoked family (`UC-ADM-flag-review`), or the revocation forbids that use (POST-3, `OI-88`).
- Whether a revoked child's data is kept until the general retention deadline, or deleted sooner, needs the retention period (`OI-22`). The client accepted 12 months of inactivity as a configurable placeholder and may set different periods for different data types (client answers 2026-10-28, Q9). The consent method is likewise configurable (Q13).

---

### UC-PAR-delete-kid-account: Delete a Child Account

**UC ID and Name:** `UC-PAR-delete-kid-account`: Delete a Child Account\
**Created By:** _Claude_\
**Date Created:** _2026-10-26_\
**Primary Actor:** The Main Parent\
**Secondary Actors:** A Sub Parent (is told)\
**Trigger:** The Main Parent taps "Delete this child's account" in account settings, or chooses it in `UC-PAR-revoke-consent` or `UC-PAR-review-child-data`.\
**Description:** The Main Parent deletes a child's account and every piece of personal information held about the child, so none of it is retrievable in the normal course of business (`BR-coppa-parent-rights`, `FR-DATA-removal`). This corresponds to `FEAT-consent-privacy` and `FEAT-parent-account-linking`.

**Preconditions:**

- PRE-1. The Parent is logged in and is the family's Main Parent.
- PRE-2. The child account is linked to the family (`BR-parent-account-linked`).

**Postconditions:**

- POST-1. The child account and its credentials no longer exist, and its sessions are ended.
- POST-2. Everything in `FR-DATA-removal` is deleted: the identity fields and internal child ID in the Child Identity Store, the reading profile, the interest profile, the parent note, recommendation batches and reactions, shelf and shelf history, ratings, shelf requests, usage records, the per-child exclusions, notifications, a flagged parent note with its flag and any dangerous content list entries for the child (5a), and the child's entries in applicable logs. Reports made for the child keep only the book, the reason and the reporting parent's reference; the child reference and the parent's comment are deleted (see Associated Information). Audit entries stay, because they are append-only and hold IDs only, so the deleted child ID resolves to nothing (architecture §8.2.9).
- POST-3. Aggregate statistics no longer count the child (`FR-DATA-removal`).
- POST-4. The family's consent record shows the child removed, with the date.
- POST-5. The deletion is recorded in the audit log with IDs only (architecture §8.2.9).
- POST-6. Any Sub Parent has an in-app notice.

**Main Success Scenario:**

1. The Parent taps "Delete this child's account" and chooses the child.
2. The system states that the account and all of the child's information will be deleted, that this cannot be undone, and that the child will no longer be able to sign in.
3. The system asks the Parent to enter their password and to type the child's nickname to confirm (team proposal, so the wrong child is not deleted).
4. The Parent enters both and confirms.
5. The system ends the child's sessions and deletes the account and the data in POST-2, in one save, and records the deletion.
6. The system notifies any Sub Parent in-app.
7. The system confirms the deletion to the Parent. Use case ends.

**Extensions:**

- 1a. The Parent is a Sub Parent (PRE-1 fails). The system does not offer the action; only the Main Parent creates or deletes accounts (`OI-25`).
- 2a. The Parent cancels. No change.
- 4a. The password is wrong, or the nickname does not match. The system shows an error and returns to step 3; a wrong password counts toward the account's failed-password count, the same count sign-in uses, and repeated failures are slowed (`SEC-signin-throttling`).
- 5a. The child has a flagged parent note, open in `UC-ADM-flag-review` or not, or entries on the dangerous content list. The system deletes them with everything else in step 5. Nothing is kept as safety evidence: V1 reports nothing outside the system (`OI-18`), and `FR-DATA-removal` allows no assumed preservation exception (team proposal 2026-11-19, for the client to confirm, `OI-59`).
- 5b. Deleting fails part way. Nothing is deleted; the system shows an error and the Parent may retry.
- 7a. This was the family's last child. The Main Parent account stays, and the Parent is offered `UC-PAR-create-kid-account` on the next sign-in, as in `UC-PAR-onboarding` 8a, unless the family's consent is revoked (`UC-PAR-revoke-consent`): then no child can be added, and the Parent goes to account settings.

**Priority:** High — the COPPA deletion right (`BR-coppa-parent-rights`) applies from the first child.\
**Frequency of Use:** Rare.\
**Business Rules:** `BR-coppa-parent-rights`, `BR-coppa-retention`, `BR-parent-account-linked`, `BR-parent-account-structure`

**Associated Information:**

| Property name | Data type                      | Validation rule                                  | Security or access concerns                                               | Glossary reference |
|---------------|--------------------------------|--------------------------------------------------|---------------------------------------------------------------------------|--------------------|
| Confirmation  | password + typed nickname      | both required; the nickname must match exactly: compared after trimming spaces at either end, letter case included (team proposal 2026-11-19) | Main Parent only                                                          | —                  |
| Audit record  | record                         | system-set: parent ID, deleted child ID, time    | IDs only; the deleted child ID no longer resolves to any data             | —                  |

Deletion covers backups only through their own expiry, stated in the retention policy (`BR-coppa-retention`, `OI-22`). Reports in the admin's list that named this child keep the book, the reason and the reporting parent's reference, and lose the child reference and the parent's comment.

**Related Use Cases:** `UC-PAR-delete-child-data` (deletes the reading data but keeps the account); `UC-PAR-revoke-consent` (may lead here); `UC-PAR-create-kid-account` (the reverse); `UC-ADM-block-content` (a report that loses its child reference stays in the admin's list)\
**Assumptions:** Deleting a child account never deletes the parent account. There is no undo or grace period (team proposal). The family's consent need not be active: `UC-PAR-revoke-consent` 2a revokes first and then continues here, so a parent who has revoked consent can still delete the account (team proposal 2026-11-19).\
**Open Issues:**
- **Flagged content.** This use case deletes flagged content with the account (5a, team proposal 2026-11-19); the client is asked to confirm (`OI-59`). `UC-PAR-delete-child-data` 5a still refuses until `OI-59` is answered and that use case is designed, so the two differ until then; `OI-27` (how long list entries are kept) stays open either way.
- The Sub Parent notice of step 6 does not name the child, because the nickname is the deleted child's data (team proposal 2026-11-19).
- Whether a parent can delete their own Main Parent account, and what happens to the family, has no use case.
- Whether a short grace period should apply is not specified.

---

### UC-PAR-approve-shelf-request: Approve or Decline a Child's Shelf Request

**UC ID and Name:** `UC-PAR-approve-shelf-request`: Approve or Decline a Child's Shelf Request\
**Created By:** _Claude_\
**Date Created:** _2026-10-26_\
**Primary Actor:** A Parent (Main or Sub Parent)\
**Secondary Actors:** A Child (is told the outcome)\
**Trigger:** The Parent taps the in-app prompt about a pending shelf request, or opens "Shelf requests" on the child's dashboard.\
**Description:** A parent decides on a book their child asked to add to their shelf from manual search (`UC-SHLF-manual-search`). Approving adds the book to the shelf in the category the child chose; declining adds nothing. The child is told either way. This is the parent's side of `UC-SHLF-manual-search` steps 8–9, and corresponds to `FEAT-manual-search`.

**Preconditions:**

- PRE-1. The Parent is logged in.
- PRE-2. A pending shelf request exists for a child linked to the Parent's family (`BR-parent-account-linked`).

**Postconditions:**

- POST-1. If approved: the book is on the child's shelf in the requested category, the request is approved, and it records the deciding parent and the time.
- POST-2. If declined: no shelf entry is created, and the request is declined with the deciding parent and the time.
- POST-3. The child has an in-app notice of the outcome, in neutral wording that does not name the parent.
- POST-4. The decision, the shelf entry and the notice were saved together.

**Main Success Scenario:**

1. The Parent opens the pending shelf requests.
2. The system lists the pending requests for the family's children, newest first, each with the child's nickname, the book's cover and title, and the requested category.
3. The Parent opens a request.
4. The system shows the book's details and the requested category, with "Approve" and "Decline."
5. The Parent taps "Approve."
6. The system adds the book to the child's shelf in the requested category, marks the request approved, and creates the child's notice, in one save. Only the first decision on a request counts (architecture §8.2.8).
7. The system confirms to the Parent and returns to the list. Use case ends.

**Extensions:**

- 2a. There are no pending requests. The system shows an empty-list message.
- 3a. The request is for a child not linked to the Parent. The system denies it and shows nothing (`SEC-role-authorization`).
- 5a. The Parent taps "Decline." The system marks the request declined and creates a neutral notice for the child that the book was not added this time (`UC-SHLF-manual-search` 8a). Use case ends.
- 5b. The Parent wants the book never to appear for the child. The Parent taps "Report" and continues in `UC-PAR-report-book`; the request is closed as declined.
- 6a. The other parent decided first. The system shows the recorded outcome and makes no change.
- 6b. The book was blocked, or excluded for this child, after the request was made. The system does not add it, closes the request, and tells the child the book is no longer available (`UC-SHLF-manual-search` 8c).
- 6c. The book is already on the child's shelf by another route. The system creates no duplicate and records the request as already satisfied (`UC-SHLF-manual-search` 9b).
- 6d. The child cancelled the request. The system shows it as cancelled; no change.
- 6e. Saving fails. Nothing is committed; the system shows an error and the Parent may retry (`UC-SHLF-manual-search` 9a).

**Priority:** Medium — needed if manual search keeps its approval step; see Open Issues.\
**Frequency of Use:** As often as children send shelf requests; a few times per week per active family (estimate).\
**Business Rules:** `BR-parent-ultimate-say`, `BR-parent-account-linked`, `BR-parent-report-book`

**Associated Information:**

| Property name | Data type                                                       | Validation rule                                   | Security or access concerns                                           | Glossary reference |
|---------------|-----------------------------------------------------------------|---------------------------------------------------|-----------------------------------------------------------------------|--------------------|
| Decision      | enum: approved, declined                                        | one decision per request; the first one counts    | Parent-set; recorded with the deciding parent                         | Shelf Request      |
| Child notice  | in-app message                                                  | created with every decision; neutral wording TBD  | Visible to the child; does not name the parent                        | —                  |

**Related Use Cases:** `UC-SHLF-manual-search` (creates the request); `UC-PAR-report-book` (from 5b); `UC-SHLF-parent-remove-book` (a parent may remove the book later)\
**Assumptions:** The Parent cannot change the requested category when approving (`UC-SHLF-manual-search` Open Issues). A declined request does not stop the child asking again.\
**Open Issues:**
- **Is approval wanted?** The 2026-09-24 notes say there is "no parent approval step for kid book selections", with purchasing treated as implicit approval (`client-interview-2026-09-24.md` §5). The approval step in `UC-SHLF-manual-search` has no business rule or client source behind it. Confirm with the client before this use case is built.
- Request expiry, decline reasons and the notice wording are not specified.

---

## [REC] Recommend Feature Area

_Recommendation flows. The recommender runs in exactly one mode at a time, set system-wide:_

- _**Rules mode (MVP):** `UC-REC-recommend-quiz-rules` → `UC-REC-parent-review` → `UC-REC-kid-review`._
- _**AI mode (post-MVP):** `UC-REC-recommend-quiz-ai` → `UC-REC-parent-review` → `UC-REC-kid-review`._

_The two quiz use cases are mutually exclusive. Which one a request enters is decided by the recommender-mode setting, never by the child or the parent, and neither flow may fall back to the other mid-request. `UC-REC-kid-onboarding` is not part of either flow; it runs once per child at setup._

### UC-REC-kid-onboarding: Capture a Child's Reading Interests and Favorite Books

**UC ID and Name:** `UC-REC-kid-onboarding`: Capture a Child's Reading Interests and Favorite Books\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A Parent (sets up the child's profile on the child's behalf)\
**Secondary Actors:** none\
**Trigger:** Immediately after `UC-PAR-create-kid-account` completes for a child profile.\
**Description:** A parent records the reading interests and favorite books already read for a newly created child, giving the recommender its starting profile. This corresponds to the reading-interest and favorite-book parts of `FEAT-onboarding-profile` in `vision-and-scope.md` §4.2.

**Preconditions:**

- PRE-1. The Parent is logged in.
- PRE-2. A child profile exists, linked to the Parent's account (created by `UC-PAR-create-kid-account`).
- PRE-3. Onboarding is not already marked complete for this child profile.
- PRE-4. The family's consent is confirmed and not revoked (`UC-PAR-revoke-consent`).

**Postconditions:**

- POST-1. The child's reading interests are recorded, if any were selected.
- POST-2. The child's favorite books already read are recorded, if any were selected.
- POST-3. Onboarding is marked complete for this child profile.

**Main Success Scenario:**

1. The Parent starts onboarding for the new child profile.
2. The system displays a set of reading-interest options, a search of catalog books with the favorite books chosen so far (none at first), and a link to the online privacy notice (`BR-coppa-notice`).
3. The Parent selects zero or more reading interests.
4. The Parent searches the catalog and selects zero or more favorite books the child has already read.
5. The system saves the onboarding profile and marks onboarding complete.
6. If this use case was started from `UC-PAR-create-kid-account` step 9, the system returns the Parent there, which shows the onboarding-complete message (step 10). Use case ends.

**Extensions:**

- 1a. If onboarding is already complete, raise an error to the parent. The kid should still be able to access their account like normal.
- 4a. The Parent tries to add a favorite book that is not in the seed catalog, or one the Parent has reported for this child (`BR-parent-report-book`). The system does not accept it; the search only offers active catalog books that are not reported for this child, so the recommender can use the entry.
- 5a. The system fails to save the onboarding profile. The system displays an error and keeps every selection the Parent has made so far in the form; onboarding is not marked complete.
- 5b. The family's consent was revoked before the save (`UC-PAR-revoke-consent`). The system saves nothing, does not mark onboarding complete, and tells the Parent that consent was withdrawn.

**Priority:** High — the recommender's starting profile depends on it, and `FR-ONB-profile` in the SRS places its collection at child account creation.\
**Frequency of Use:** Once per child profile, at setup; rare after that.\
**Business Rules:** `BR-parent-creates-kid-account`, `BR-kid-data-stored`, `BR-reading-level-proxy`, `BR-no-reading-level-assessment`, `BR-child-structured-responses`, `BR-coppa-notice`, `BR-coppa-parent-rights`, `BR-coppa-retention`, `BR-parent-report-book`

**Associated Information:**

| Property name               | Data type                             | Validation rule                                                  | Security or access concerns                                                                                                                                                          | Glossary reference |
|-----------------------------|---------------------------------------|------------------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|--------------------|
| Reading interests           | multi-select from a fixed option list | optional; each value must come from the list (list contents TBD) | Visible to the parent only, and the child sees only the derived interest profile (`BR-kid-data-stored`); used by the recommender; the system admin never sees one child's interests, only totals across all accounts (`BR-admin-limited-view`, `UC-ADM-view-usage-stats`) | —                  |
| Favorite books already read | list of catalog book references       | optional; each entry must exist in the seed catalog              | Visible to the parent only, and the child sees only the derived interest profile (`BR-kid-data-stored`); used by the recommender; the system admin never sees one child's favorites, only totals across all accounts (`BR-admin-limited-view`, `UC-ADM-view-usage-stats`) | Seed Catalog       |
| Onboarding complete         | boolean                               | required; set only by step 5                                     | Parent-set; not visible to the admin                                                                                                                                                 | —                  |

**Related Use Cases:** `UC-PAR-create-kid-account` (invokes this use case); `UC-REC-recommend-quiz-rules` (consumes the saved profile); `UC-PAR-review-child-data` (the parent reviews and exports the saved profile); `UC-PAR-delete-child-data`, `UC-PAR-delete-kid-account` and `UC-PAR-revoke-consent` (remove or stop use of it); inactivity retention (`BR-coppa-retention`, `OI-22`) also deletes it\
**Assumptions:** The Parent, not the child, enters interests and favorite books, consistent with `BR-parent-creates-kid-account`. If the Parent selects no interests, the system allows this and continues; the recommender then relies on age and grade alone, per `BR-reading-level-proxy`, and the child can still request recommendations on that basis.\
**Open Issues:**
- `BR-kid-data-stored` lists reading interests and favorite books, and the interest profile built from them, each with its purpose.
- `UC-PAR-create-kid-account` and this use case both run at child setup. Whether the profile fields belong in the parent's create-kid form or a separate onboarding step is undecided; the SRS currently puts all of them in the creation step (`FR-ONB-profile`).
- The reading-interest option list and its contents are not specified anywhere in the requirements.
- The child sees no reflection disclosure, because children write no free text (client answers 2026-10-28, Q8); the parent's privacy prompt in `UC-PAR-create-kid-account` step 2 covers the parent note.

---

### UC-REC-recommend-quiz-rules: Recommend Books With the Rules-Based Quiz

**UC ID and Name:** `UC-REC-recommend-quiz-rules`: Recommend Books With the Rules-Based Quiz\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A Child\
**Secondary Actors:** none\
**Trigger:** The child taps "Get recommendations" on their home screen. This can happen on any request, not only at onboarding.\
**Description:** A child answers a short button-based quiz and receives a batch of books from the tagged seed catalog, filtered and ranked by a rules engine against the child's profile. The batch is then handed to `UC-REC-parent-review`. This is the MVP recommendation flow and corresponds to `FEAT-recommendation-quiz` and `FR-REC-rules`/`FR-REC-every-request` in the SRS.

**Preconditions:**

- PRE-1. The child is logged in to their child session.
- PRE-2. The child profile has an age and a grade recorded.
- PRE-3. The system's recommender-mode setting is **rules**. If it is not, this use case does not start.
- PRE-4. The seed catalog contains at least one tagged book.

**Postconditions:**

- POST-1. A recommendation batch for this request is stored, with source "rules," and is pending parent review.
- POST-2. The batch has been handed to `UC-REC-parent-review`.

**Main Success Scenario:**

1. The child taps "Get recommendations."
2. The system displays the quiz as button options; no free text is offered.
3. The child selects one option for each quiz question.
4. The system filters the active tagged catalog against the child's profile, using age and grade as the primary signal and the reading level as a difficulty input only if one is recorded, per `BR-reading-level-proxy`. It also uses the child's ratings, decline reasons and shelf history under the internal child ID, and the parent's notes (from child setup and from confirming finished books) if any exist. It leaves out books the admin has blocked, books whose catalog status does not allow recommendation, and books excluded for this child by a parent's report (`BR-parent-report-book`).
5. The system ranks the matching books and selects the top results.
6. The system stores the batch as rules-sourced recommendations and hands it to `UC-REC-parent-review`.

**Extensions:**

- 1a. The child profile has no age or grade. The system blocks the request and shows the child a message asking them to get a parent to finish their profile; the request is recorded as failed, not retried silently.
- 2a. The child closes the quiz before answering. Use case ends; no batch is created.
- 3a. A quiz question is left unanswered when the child taps to continue. The system highlights the unanswered question and returns to step 3.
- 4a. The filter returns no matching books. The system shows an empty-state message and offers to restart the quiz. It does not widen the filter or fill the batch with unrelated books.
- 4b. The catalog cannot be read (e.g., database timeout). The system shows an error and offers a retry; no partial batch is stored.
- 5a. Fewer books match than the batch size. The system stores and presents the books that do match, and does not pad the batch.
- 6a. The batch cannot be stored. The system shows an error; the batch is not handed to `UC-REC-parent-review`.

**Priority:** High — this is the core MVP loop.\
**Frequency of Use:** Several times per active child per week; the most frequent `REC` use case.\
**Business Rules:** `BR-reading-level-proxy`, `BR-no-reading-level-assessment`, `BR-parent-report-book` (per-child exclusions), `BR-child-structured-responses`

**Associated Information:**

| Property name         | Data type                           | Validation rule                                                        | Security or access concerns                                                                                                   | Glossary reference |
|-----------------------|-------------------------------------|------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------|--------------------|
| Quiz answers          | button selections, one per question | required, each from the provided option set; questions and options TBD | Child-visible; used only to filter this request; not stored as a reading-level estimate, per `BR-no-reading-level-assessment` | —                  |
| Batch size            | integer                             | system-defined; exact number TBD (`OI-2`)                              | Not user-set                                                                                                                  | —                  |
| Recommendation source | enum                                | set to "rules" by this use case                                        | Visible to the parent (source only)                                                                                           | Recommender        |

Quality attributes: the batch should return quickly for the 134-book seed catalog (`PER-recommendation-latency`; numeric target TBD).

**Related Use Cases:** `UC-REC-parent-review` (step 6 hand-off); `UC-REC-kid-onboarding` (provides the starting profile); `UC-REC-kid-review` (runs after parent review)\
**Assumptions:** The seed catalog is tagged with at least genre/mood/length/age fit (`FEAT-book-tagging`); this use case depends on that tagging being in place.\
**Open Issues:**
- The quiz questions, their options, and the number of books per batch are not specified (`OI-2`).
- The exact matching criteria beyond "age/grade primary, reading level as difficulty input" are not specified (`OI-2`). The client confirmed on 2026-10-28 that V1 is rules-based (Q7) and that it learns from the child's choices and ratings, the parent's input and optional note, and shelf history over time (overall comment 3). How ratings, decline reasons, notes and history enter the rules is not yet specified.
- The seed catalog source is the curated 134-book `BookBuddies_Seed_Catalog.xlsx` (client answers 2026-10-28, Q11), which resolves `OI-1`. Only books with a recommendable Status may be offered.

---

### UC-REC-recommend-quiz-ai: Recommend Books With the AI Recommender (Post-MVP)

**UC ID and Name:** `UC-REC-recommend-quiz-ai`: Recommend Books With the AI Recommender (Post-MVP)\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A Child\
**Secondary Actors:** none\
**Trigger:** The child taps "Get recommendations," while the recommender-mode setting is **AI**.\
**Description:** The rules engine narrows the tagged catalog to a candidate set, and an ML model re-ranks those candidates using behavioral similarity to other children. The batch is then handed to `UC-REC-parent-review`. This is `FEAT-ai-recommendation` stages 2–3 and `FR-REC-ml` in the SRS. It is post-MVP and is written now only so its identifier and flow exist; it is never run in the MVP.

**Preconditions:**

- PRE-1. The child is logged in to their child session.
- PRE-2. The child profile has an age and a grade recorded.
- PRE-3. The system's recommender-mode setting is **AI**. If it is not, this use case does not start.
- PRE-4. The seed catalog contains at least one tagged book.
- PRE-5. The behavioral similarity model is available.

**Postconditions:**

- POST-1. A recommendation batch for this request is stored, with source "AI," and is pending parent review.
- POST-2. The batch has been handed to `UC-REC-parent-review`.

**Main Success Scenario:**

1. The child taps "Get recommendations."
2. The system displays the quiz as button options; no free text is offered.
3. The child selects one option for each quiz question.
4. The rules engine narrows the tagged catalog to a candidate set, using the same profile filters as `UC-REC-recommend-quiz-rules`.
5. The ML model re-ranks the candidate set using behavioral signals only, never age, location, or other demographic traits (`BR-similarity-signal-weights`, `BR-similarity-data-boundary`).
6. The system stores the top-ranked batch as AI-sourced recommendations and hands it to `UC-REC-parent-review`.

**Extensions:**

- 1a. The child profile has no age or grade. Same handling as `UC-REC-recommend-quiz-rules` 1a.
- 2a–3a. As in `UC-REC-recommend-quiz-rules`.
- 4a. The rules narrowing returns no candidates. Same empty-state handling as `UC-REC-recommend-quiz-rules` 4a; the request does not switch to rules mode.
- 5a. The similarity model has too little behavioral data for this child (cold start). The system returns the rule-narrowed candidates unranked and marks the batch as unranked. It does **not** fall back to `UC-REC-recommend-quiz-rules`, because the two flows may not run for the same request. *The exact cold-start behavior is a team decision still to be confirmed.*
- 5b. The model is unavailable. The system shows an error and offers a retry; no batch is stored and the request does not switch to rules mode.
- 6a. The batch cannot be stored. Same handling as `UC-REC-recommend-quiz-rules` 6a.

**Priority:** Post-MVP (`FEAT-ai-recommendation` is out of MVP scope per `vision-and-scope.md` §4.3). Do not build in the MVP.\
**Frequency of Use:** Same as the rules flow once enabled.\
**Business Rules:** `BR-reading-level-proxy`, `BR-similarity-signal-weights` (flagged for reconfirmation), `BR-similarity-data-boundary`, `BR-no-reading-level-assessment`

**Associated Information:**

| Property name         | Data type                                                  | Validation rule                       | Security or access concerns                              | Glossary reference          |
|-----------------------|------------------------------------------------------------|---------------------------------------|----------------------------------------------------------|-----------------------------|
| Behavioral signals    | saved, loved, rated highly, recommended to a peer, skipped | only these signals; never demographic | Used for similarity across users; not shown to any child | Similarity ("Similar Kids") |
| Recommendation source | enum                                                       | set to "AI" by this use case          | Visible to the parent (source only)                      | Recommender                 |

**Related Use Cases:** `UC-REC-parent-review`, `UC-REC-kid-review` (both shared with the rules flow); `UC-REC-recommend-quiz-rules` (mutually exclusive — never run for the same request)\
**Assumptions:** The recommender-mode setting is changed only by a deliberate system-level configuration step, never per child or mid-session.\
**Open Issues:**
- The client asked on 2026-10-28 (Q7) for an outline of what adding AI later would need: outside services, infrastructure, data storage and processing, and ongoing cost. That outline is not part of this use case. Any outside AI service would be a third-party disclosure (`BR-coppa-no-third-party-disclosure`), so it needs separate consent and written assurances first.
- Cold-start behavior (extension 5a) must be decided without falling back to the rules flow.
- `BR-similarity-signal-weights` is flagged in `business-rules.md`: the "rated highly" weight conflicts with the client's own note to keep rating weight low early on.
- The "recommended to a peer" signal depends on peer sharing, which was cut from the MVP; it has no data source until social features return.

---

### UC-REC-parent-review: Parent Reviews a Child's Recommendation Batch

**UC ID and Name:** `UC-REC-parent-review`: Parent Reviews a Child's Recommendation Batch\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A Parent\
**Secondary Actors:** none\
**Trigger:** A recommendation batch is handed off by `UC-REC-recommend-quiz-rules` (MVP) or `UC-REC-recommend-quiz-ai` (post-MVP).\
**Description:** A parent sees the batch generated for their child before the child does, and may remove any book they object to. The parent is not required to approve each book, per `BR-parent-ultimate-say`. Books that remain are released to the child for `UC-REC-kid-review`.

**Preconditions:**

- PRE-1. The Parent is logged in.
- PRE-2. A recommendation batch exists for a child linked to the Parent's account and is pending review.

**Postconditions:**

- POST-1. Each book in the batch is either removed by the Parent or released to the child.
- POST-2. The released books are handed to `UC-REC-kid-review`. Books the Parent removed are never shown to the child.

**Main Success Scenario:**

1. The system notifies the Parent that a new recommendation batch is ready for their child.
2. The Parent opens the batch.
3. The system displays each recommended book with its title and tags.
4. The Parent removes one or more books they object to, or removes none.
5. The Parent confirms the batch.
6. The system releases the remaining books to the child and hands them to `UC-REC-kid-review`.

**Extensions:**

- 2a. The Parent does not open the batch. The system releases the batch to the child unchanged. Parent review is non-blocking, per `BR-parent-ultimate-say`. *This default is a team decision awaiting client confirmation.* If the family's consent has been revoked (`UC-PAR-revoke-consent`), a batch past its deadline still reads as released, but no child sees it, because the family's children cannot sign in, and it can no longer be confirmed or changed (4b, 5b).
- 4a. The Parent removes every book. The system releases an empty batch, and the child sees a message that there are no new picks right now and that they can ask again.
- 4b. The family's consent has been revoked (`UC-PAR-revoke-consent`). The system refuses the removal, changes nothing in the batch, and tells the Parent that consent was withdrawn.
- 5a. The confirmation fails to save. The system shows an error and keeps the batch pending; nothing is released to the child until the save succeeds.
- 5b. The family's consent has been revoked (`UC-PAR-revoke-consent`). The system refuses the confirmation, changes nothing in the batch, and tells the Parent that consent was withdrawn.
- 6a. Release to the child is part of the confirmation's save (step 5): the batch is released whole or not at all. If that save fails, 5a applies; the child never sees a partial batch.

**Priority:** Medium — required by the flow you specified, but no `FEAT-*` in `vision-and-scope.md` v0.4 currently describes parent review of recommendations (see Open Issues).\
**Frequency of Use:** Once per recommendation request, so roughly as often as `UC-REC-recommend-quiz-rules`.\
**Business Rules:** `BR-parent-ultimate-say`, `BR-parent-rec-not-forced` (parent-suggested books bypass this review; see Assumptions)

**Associated Information:**

| Property name | Data type                       | Validation rule                     | Security or access concerns                          | Glossary reference |
|---------------|---------------------------------|-------------------------------------|------------------------------------------------------|--------------------|
| Batch status  | enum (pending, released, empty) | system-set                          | Parent-visible; never shown to the child as a status | —                  |
| Removed books | list of book references         | optional; each must be in the batch | Parent-only; never shown to the child                | —                  |
| Release deadline | date                          | system-set when the batch is stored: its creation time plus the review window (24 hours, provisional, `OI-69`) | Parent-visible; never shown to the child | — |

**Related Use Cases:** `UC-REC-recommend-quiz-rules` and `UC-REC-recommend-quiz-ai` (upstream, mutually exclusive); `UC-REC-kid-review` (downstream); `UC-PAR-report-book` (the Parent may report a book from step 4 instead of only removing it, so it is never recommended to this child again)\
**Assumptions:** Parent-suggested books (`UC-PAR-suggest-book`) go straight to the child's recommendation list and do not pass through this review, per `BR-parent-rec-not-forced`.\
**Open Issues:**
- **No `FEAT-*` covers this.** `FEAT-parent-review-dashboard` in `vision-and-scope.md` v0.4 covers viewing the child's shelf and removing a shelf book, not reviewing recommendations. Confirm with the client that this review is wanted before it is built.
- Whether the batch is blocked until the parent acts (extension 2a) contradicts nothing in `business-rules.md` as long as it stays non-blocking, but it has not been confirmed.
- The 24-hour review rule is dropped (client answers 2026-10-28, Q10), so a missed review never suspends an account and extension 2a stands.
- **Review window (`OI-69`).** How long a batch waits for the parent before 2a releases it unchanged. Built with 24 hours, configurable.
- **Late review (`OI-66`).** Once a batch is released, the parent can no longer remove or report its books before the child reacts.

---

### UC-REC-kid-review: Child Reacts to Recommended Books

**UC ID and Name:** `UC-REC-kid-review`: Child Reacts to Recommended Books\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A Child\
**Secondary Actors:** A Parent (sees the decline reason only if it is later shown to them; see Open Issues)\
**Trigger:** Books are released to the child by `UC-REC-parent-review`, or a parent-suggested book is added to the child's recommendation list.\
**Description:** A child decides what to do with each recommended book: accept it (it goes onto the shelf as "Reading Now"), save it for later ("Maybe Later"), or decline it with an optional reason chosen from a fixed list. The child's choice is the only way a recommended book reaches the shelf. Every response is a structured choice; the child types nothing (`BR-child-structured-responses`). Each reaction and reason is recorded under the child's internal ID, so the recommender can learn from them over time.

**Preconditions:**

- PRE-1. The child is logged in to their child session.
- PRE-2. At least one recommendation is in the child's recommendation list and has not yet been reacted to.

**Postconditions:**

- POST-1. Each book the child acted on has one recorded reaction: accepted, maybe later, or declined.
- POST-2. Accepted books are on the child's shelf in "Reading Now"; "Maybe Later" books are on the shelf in "Maybe Later."
- POST-3. Declined books are removed from the recommendation list and are not placed on the shelf.

**Main Success Scenario:**

1. The child opens their recommendation list.
2. The system displays each recommended book with its title and author (a cover is shown once covers exist, `OI-65`).
3. The child chooses a reaction for a book: "Yes," "Maybe later," or "Not for me."
4. If the reaction is "Yes," the system places the book on the shelf in "Reading Now."
5. If the reaction is "Maybe later," the system places the book on the shelf in "Maybe Later."
6. If the reaction is "Not for me," the system offers an optional reason (Not interested in topic, Too easy / too short, Too hard / too long, Not my style, or Other; glossary "Decline Reason", from the flowchart, slide 1), and records the decline.
7. The system removes the book from the recommendation list.
8. The child repeats steps 3–7 for each book, then leaves the list. Use case ends.

**Extensions:**

- 3a. The child leaves the list without reacting to a book. The book stays in the recommendation list for the next visit.
- 4a. The reaction is "Yes" or "Maybe later" and the book is already on the child's shelf. The system does not add a duplicate or move the book, tells the child it is already on their shelf, records the reaction, and continues at step 7.
- 6a. The child skips the optional reason. The decline is recorded with no reason.
- 7a. Saving the shelf change or the reaction fails. When the system knows nothing was saved, it shows an error and keeps the book in the list; the reaction is not recorded. When the system cannot confirm whether the save completed, it tells the child calmly that their answer may have been saved and to check their shelf or try again. If the answer was saved, a retry finds the book already answered, and the book leaves the list with no error.

**Priority:** High — the child's accept/decline is the step that moves a recommendation onto the shelf.\
**Frequency of Use:** Several times per active child per week, following each recommendation request.\
**Business Rules:** `BR-parent-rec-not-forced` (the child may accept or decline any recommendation, including parent suggestions), `BR-kid-no-metrics` (what a child may and may not be shown), `BR-child-structured-responses`

**Associated Information:**

| Property name  | Data type                                               | Validation rule                              | Security or access concerns                                                        | Glossary reference   |
|----------------|---------------------------------------------------------|----------------------------------------------|------------------------------------------------------------------------------------|----------------------|
| Reaction       | enum: yes, maybe later, not for me                      | required; one per book                       | Child-set; visible to the parent as part of the shelf; recorded under the internal child ID for the recommender | —                    |
| Decline reason | enum: not interested in topic, too easy / too short, too hard / too long, not my style, other | optional; only when reaction is "not for me"; fixed list, no free text | Parent visibility not yet decided (see Open Issues); the system admin may see it only as child-level usage data under the internal child ID (`BR-admin-limited-view`) | Decline Reason       |
| Shelf category | enum: Reading Now, Maybe Later                          | set by the reaction                          | Visible to the parent and child                                                    | Shelf (`FEAT-shelf`) |

**Related Use Cases:** `UC-REC-parent-review` (upstream); `UC-REC-recommend-quiz-rules` / `UC-REC-recommend-quiz-ai` (originating flows, mutually exclusive); `UC-SHLF-kid-view-shelf` (where accepted books appear)\
**Assumptions:** The reaction options and shelf categories follow the 2026-09-25 flowchart; `FR-REC-react` in the SRS lists accept/defer/decline, which maps onto the same three choices.\
**Open Issues:**
- Whether a declined book, or its reason, is ever shown to the parent outside the parent's review and export of the child's data (`UC-PAR-review-child-data`) is `OI-73`.
- A declined book can be recommended again in a later batch: the rules ranking proposal lowers it rather than excluding it (`OI-2`, `design/rec-field-values.md`).
- The shelf category for an accepted book is "Reading Now" per the flowchart; `FR-SHLF-categories` in the SRS lists the four categories.

---

## [SHLF] Shelf Feature Area

_The shelf is the child's record of what they are reading, want to read, or have finished. Books reach the shelf only through the child's own reaction in `UC-REC-kid-review`; a parent can remove a book from the shelf but cannot add one (`BR-parent-rec-not-forced`). The four categories follow `FEAT-shelf` as shown in the 2026-09-25 flowchart, and `FR-SHLF-categories` in the SRS. The shelf shows no streaks or comparisons to other children (`BR-kid-no-metrics`), and no counts._

### UC-SHLF-parent-view-shelf: View a Child's Shelf and Ratings

**UC ID and Name:** `UC-SHLF-parent-view-shelf`: View a Child's Shelf and Ratings\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A Parent (Main or Sub Parent)\
**Secondary Actors:** none\
**Trigger:** The Parent taps "View Shelf" on a child's dashboard.\
**Description:** A parent sees everything a linked child has placed on their shelf, grouped by category, with each finished book's rating. This is the parent's oversight view under `FR-PAR-review`. It changes nothing, and it is the entry point to `UC-SHLF-parent-remove-book`. This corresponds to `FEAT-parent-review-dashboard`.

**Preconditions:**

- PRE-1. The Parent is logged in.
- PRE-2. The Parent has at least one linked child account (`BR-parent-account-linked`).

**Postconditions:**

- POST-1. The child's shelf entries and ratings have been displayed to the Parent.
- POST-2. No shelf entry or rating has been changed.

**Main Success Scenario:**

1. The Parent taps "Shelf" beside the child in "Your children" on the parent home.
2. The system loads the child's shelf entries, with their ratings.
3. The system displays four shelves, Reading Now, Want to Read, Maybe Later, and Finished, all on screen together without scrolling the page. Each book stands on its shelf as its cover; until covers exist (`OI-65`), a rectangle with the first letter of its title stands in. A shelf with more books than fit scrolls sideways. A Finished book awaiting confirmation is a different color.
4. The Parent taps a book.
5. The system displays, in a pop-up over the shelf that needs no scrolling, the book's details (title, author, series name, year published, genres, subjects, moods, format, length, suggested age range, reading challenge, the book's reading level, custom tags and ISBN, leaving out any the book does not have) and its rating if there is one, with the actions the book allows. Closing the pop-up returns to the shelf.
6. The Parent leaves the shelf view, for example with "Back to home," which opens the parent's home. Use case ends.

**Extensions:**

- 1a. The Parent has more than one linked child. The system asks which child's shelf to view before step 2.
- 1b. The Parent has no linked child account (PRE-2 is not met). The system shows no shelf data. It takes a Main Parent to `UC-PAR-create-kid-account` and tells a Sub Parent to ask the family's Main Parent to add a child (a Sub Parent cannot create accounts, `OI-25`). *Team proposal.*
- 2a. The child has no shelf entries. The system displays an empty-state message for the shelf instead of an empty list.
- 2b. Loading fails. The system displays a retry message and does not show a partial or stale shelf.
- 2c. The Parent is not linked to the requested child. The system denies the request and returns no shelf data, with the same response as for a child that does not exist, so the response does not reveal whether the child exists (`SEC-role-authorization`).
- 3a. The Parent picks a sort order from the sort menu: Alphabetical (A–Z), Alphabetical Inverse (Z–A) (both by title), Year (Oldest–Newest), Year (Newest–Oldest) (both by year published) and Most Recent Move (the display order below, and the default). The system reorders the books on every shelf and keeps the choice in that browser for the next visit. No shelf entry changes (developer, 2026-12-03).
- 3b. The Parent taps "Removed confirmed books." The system lists, by title, the books with a confirmed finish that are no longer on the shelf, each with its author and "Edit note," which invokes `UC-SHLF-par-finish-book` (4c). It shows no rating (`OI-41`) and leaves out a blocked or draft book, whose note cannot be edited (`OI-77`). If there are none, it says so. If the list cannot be read, it says so and offers to try again. No shelf entry changes (developer, 2026-12-05, review of #205).
- 5a. The book is in Finished and its finish is awaiting confirmation (no parent has confirmed it). When the Parent selects it, the system shows "Confirm finished," which invokes `UC-SHLF-par-finish-book`. A book with a confirmed finish shows the confirmed-finished icon and "Edit note," which invokes the same use case, in whichever category the book sits, because the confirmation and icon stay wherever the child moves it (`UC-SHLF-par-finish-book` POST-1, `UC-SHLF-kid-move-book` 3d).
- 5b. The admin blocks the book while the Parent is viewing the shelf. `UC-ADM-block-content` removes the shelf entry, so the entry is gone the next time the view loads. The book's rating, finish confirmation and note are kept (`UC-ADM-block-content` POST-3) but are not shown here. Neither the parent nor the child is told (`UC-ADM-block-content` Assumptions).

**Priority:** High — reviewing the child's shelf is the parent's core oversight action.\
**Frequency of Use:** Several times per week per family (estimate).\
**Business Rules:** `BR-parent-account-linked`

**Associated Information:**

| Property name  | Data type                                              | Validation rule                                                                                                             | Security or access concerns                                                                                | Glossary reference   |
|----------------|--------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------|----------------------|
| Shelf category | enum: Reading Now, Want to Read, Maybe Later, Finished | required; one value per entry                                                                                               | Visible to the parent and child                                                                            | Shelf (`FEAT-shelf`) |
| Rating         | enum: Loved it, Liked it, It was okay, Not for me      | optional; set only on a Finished book whose finish is confirmed (`UC-SHLF-kid-rate-book`); shown while the entry is on the shelf | Parent-visible while the book is on the shelf; the system admin sees it only through the lookup by internal child ID (`BR-admin-limited-view`, `UC-ADM-view-usage-stats`)                                | Rating               |
| Book details   | catalog fields: all listed in step 5                   | shown when the parent taps a book; an absent optional field is left out (developer, 2026-12-03)                             | Visible to the parent; the reading level is the book's, not the child's                                    | Seed Catalog         |
| Display order  | system-set                                             | Categories are fixed in the order listed in step 3; entries within a category are most-recently-moved last, so a moved book goes to the right end (developer, 2026-12-03) | Not shown as a number                                                                                      | —                    |

The view runs from a stored shelf and does not recompute anything, so a failed load leaves the child's data untouched. Quality attributes: `USE-parent-light` (the parent reaches the shelf in one tap from the dashboard).

**Related Use Cases:** `UC-SHLF-parent-remove-book` (invoked from step 4); `UC-SHLF-kid-view-shelf` (the child's view of the same shelf); `UC-PAR-report-book` (also invoked from this view); `UC-SHLF-par-finish-book` (invoked from step 5 to confirm a finish or edit a note); `UC-ADM-block-content` (extension 5b); `UC-PAR-view-growth-report` (a separate weekly dashboard, not this view)\
**Assumptions:** A secondary parent sees the same shelf as the primary parent, per `UC-PAR-create-sub-parent-account`. The parent view shows no counts or totals, a team proposal (`BR-kid-no-metrics` governs only child screens). A rating belongs to the child and the book. This view shows it for any entry still on the shelf, whatever its category, so a confirmed book that the child moved back to Reading Now to re-read keeps its icon, its "Edit note" and its rating on screen (team proposal, `OI-41`). A rating whose shelf entry has been removed, by the child, a parent or a block, is kept for the recommender but is not shown in this view (team proposal, `OI-41`).\
**Open Issues:**
- Whether a parent should see when a child moved a book, or any history of moves, is not specified anywhere in the requirements.
- Step 3 shows each book's cover, but no catalog field, form field or seed column defines one. The built view shows the first letter of the title until the client answers (`OI-65`); the title is in the pop-up of step 5.
- Whether a parent should see a rating while its book is outside Finished, or after its entry was removed or its book blocked, is a team proposal awaiting the client (`OI-41`).

---

### UC-SHLF-kid-view-shelf: View My Shelf

**UC ID and Name:** `UC-SHLF-kid-view-shelf`: View My Shelf\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A Child\
**Secondary Actors:** none\
**Trigger:** The child taps "My Shelf" on their home screen.\
**Description:** A child sees the books they have placed on their shelf, grouped by category, as the place where their reading is tracked. The shelf is the only place a recommended book lands after the child accepts it. This corresponds to `FEAT-shelf`.

**Preconditions:**

- PRE-1. The child is logged in to their child session.
- PRE-2. The child profile is linked to a parent account (`BR-parent-account-linked`).

**Postconditions:**

- POST-1. The child has seen their shelf entries.
- POST-2. No shelf entry or rating has been changed.

**Main Success Scenario:**

1. The child taps "My Shelf."
2. The system loads the child's shelf entries.
3. The system displays four shelves, Reading Now, Want to Read, Maybe Later, and Finished, all on screen together without scrolling the page, on any screen. Each book stands on its shelf as a large tap target. It will show only its cover; until covers exist (`design/shlf.md`, Open items), a rectangle with the first letter of its title stands in. A shelf with more books than fit scrolls sideways, with arrows.
4. The child taps a book.
5. The system displays, in a pop-up over the shelf, the book's details (title, author, for a book in a series the series name, year, genres, moods, format and length) and the child's own rating if there is one, with the book's shelf actions: move, remove, and, for books whose finish the parent has confirmed, rate. Closing the pop-up (its close button, Escape, or a tap outside it) returns to the shelf. A book with a confirmed finish carries the confirmed-finished icon in any category.
6. The child leaves the shelf. Use case ends.

**Extensions:**

- 2a. The child has no shelf entries. The system still shows the four categories, with a short message at the top that points the child to find a book and get recommendations, not a count or a zero.
- 2b. Loading fails. The system displays a retry message and does not show a partial shelf.
- 3a. A category has no entries. The system still shows the category heading with nothing under it and no message, so the four-category layout stays the same for every child.
- 3c. A book is in Finished with its finish awaiting confirmation. The system shows it grayed out, in a different color from other books, without the confirmed-finished icon and without a rating action. The child can still move or remove it, which cancels the parent's request (`UC-SHLF-par-finish-book` 1a).
- 3d. A parent said a book was not finished (`UC-SHLF-par-finish-book` 4b). When the child opens the shelf afterwards, the system shows in a pop-up: "Whoops! Looks like you didn't finish _&lt;title&gt;_. It went back to where it was.", with "your book" in place of the title when the title cannot be shown. The book is already back in its earlier category. The notice stays, with an OK button, every time the child opens the shelf until the child taps OK, and then it does not show again.
- 3e. The child taps "Home." The system returns to the child's home screen, which is `UC-SHLF-kid-dashboard`.
- 3b. The admin blocks a book on the child's shelf. `UC-ADM-block-content` removes the shelf entry, so the book is no longer on the shelf the next time it loads; the child is not told (`UC-ADM-block-content` Assumptions).
- 3f. A parent removed a book from the shelf (`UC-SHLF-parent-remove-book`) or reported it (`UC-PAR-report-book`) and the child has not yet tapped OK on the notice. When the child opens the shelf afterwards, the system shows the removal notice with an OK button every time the child opens the shelf until the child taps OK, and then it does not show again. The book is already off the shelf. Closing a notice pop-up of this extension or 3d without OK (Escape, or a tap outside it) puts it away for the visit only.
- 3g. The child picks a sort order from the sort menu, which explains each choice in a short line: Alphabetical (A–Z), Alphabetical Inverse (Z–A) (both by title), Year (Oldest–Newest), Year (Newest–Oldest) (both by year published) and Most Recent Move (the display order below, and the default). The system reorders the books on every shelf and keeps the choice in that browser for the next visit. No shelf entry changes (developer, 2026-12-03).
- 5a. The child taps an action that the book's current state does not allow, such as rating a book whose finish is not confirmed. The system does not offer the action.

**Priority:** High — the shelf is the child's main place in the app after a recommendation is accepted.\
**Frequency of Use:** Several times per week per active child.\
**Business Rules:** `BR-kid-anonymous-profile`, `BR-kid-no-metrics`, `BR-parent-account-linked`, `BR-parent-shelf-removal`

**Associated Information:**

| Property name        | Data type                                              | Validation rule                                              | Security or access concerns     | Glossary reference   |
|----------------------|--------------------------------------------------------|--------------------------------------------------------------|---------------------------------|----------------------|
| Shelf category       | enum: Reading Now, Want to Read, Maybe Later, Finished | required; one value per entry                                | Visible to the child and parent | Shelf (`FEAT-shelf`) |
| Book title           | catalog reference                                      | required; from the seed catalog; no cover yet, so the shelf shows its first letter and the title is in the step 5 pop-up | Visible to the child and parent | Seed Catalog         |
| Display order        | system-set                                             | Within a category, most-recently-moved last, so a moved book goes to the right end (developer, 2026-12-03) | Not shown as a number           | —                    |
| Book details         | catalog fields: title, author, series name, year, genres, moods, format, length | shown when the child taps a book; subjects, age range, reading challenge, reading level, custom tags and ISBN are not shown (developer, 2026-12-03) | Visible to the child and parent | Seed Catalog         |
| Child's own rating   | enum: Loved it, Liked it, It was okay, Not for me      | shown only if the child has rated the book; rated only after a parent confirmed the finish (`UC-SHLF-par-finish-book`) | Visible to the child and parent; shown as words, never a number | Rating |

The child interface shows no streaks, reading level, or comparisons (`BR-kid-no-metrics`; `UI-kid-no-metrics` in the SRS), and this screen shows no counts. Quality attributes: `USE-child-first-run` (a child finds the shelf without adult help).

**Related Use Cases:** `UC-SHLF-kid-move-book`, `UC-SHLF-kid-remove-book`, `UC-SHLF-kid-rate-book` (all invoked from step 5); `UC-SHLF-kid-dashboard` (the home screen, returned to by extension 3e); `UC-REC-kid-review` (the flow that places accepted books here); `UC-SHLF-parent-view-shelf` (the parent's view of the same data)\
**Assumptions:** Books reach the shelf through `UC-REC-kid-review` or, with parent approval, through `UC-SHLF-manual-search`. `UC-SHLF-kid-move-book` only changes a book already on the shelf.\
**Open Issues:**

---

### UC-SHLF-kid-dashboard: View My Reading Dashboard

**UC ID and Name:** `UC-SHLF-kid-dashboard`: View My Reading Dashboard\
**Created By:** _Claude_\
**Date Created:** _2026-10-29_\
**Primary Actor:** A Child\
**Secondary Actors:** none\
**Trigger:** The child arrives at their home screen: after signing in, or by going back to it from another child screen.\
**Description:** The child's home screen shows, with the child's ways into the rest of the app, three things: books recommended for them that a parent has approved, a radar chart of their current reading interests, and their bookshelf activity and history. It is built from the child's own data under the internal child ID and keeps the child engaged between visits. It is the child's counterpart of the parent's `UC-PAR-view-growth-report` and follows the client's request for periodic feedback to children (client answers 2026-10-28, Q10). The screen shows only book data, the child's nickname and avatar.

**Preconditions:**

- PRE-1. The child is logged in to their child session.
- PRE-2. The child profile is linked to a parent account (`BR-parent-account-linked`).

**Postconditions:**

- POST-1. The child has seen the dashboard.
- POST-2. No shelf entry, rating, interest or recommendation has been changed. Reacting to a recommended book is a separate use case (`UC-REC-kid-review`).

**Main Success Scenario:**

1. The child signs in, or goes back to their home screen.
2. The system loads the child's approved recommended books, reading interests and shelf history, leaving out books that are blocked or excluded for this child (`KD-book-exclusion`).
3. The system displays the home screen with the child's nickname and avatar, the ways into My Shelf and their recommendations, "Get recommendations" when the quiz is available, "Sign out", and three sections: Recommended for You, My Interests and My Shelf History.
4. In Recommended for You, the system lists each recommended book that a parent has approved, with its cover and title. A book counts as approved when a parent confirmed its batch in `UC-REC-parent-review`, or when it was recommended after a parent confirmed a finished book (`UC-SHLF-par-finish-book`, `UC-SHLF-kid-rate-book` step 6).
5. In My Interests, the system draws a radar chart with one axis for each of the child's current reading interests, named in words. The shape shows which interests are stronger, with no numbers, scale marks or percentages, and no comparison with other children.
6. In My Shelf History, the system lists what the child did with their books, newest first, in plain words and grouped under "Today," "This week" and "Earlier." The entries are: a book added to the shelf, moved to another category, finished (once a parent confirmed it) and rated, with the child's own rating.
7. The child taps a recommended book. The system opens the child's recommendation list, where the book has the choices to accept, defer or decline (`UC-REC-kid-review`) (team proposal, `design/shlf.md`).
8. The child leaves the home screen, for example by tapping "My Shelf." Use case ends.

**Extensions:**

- 2a. Loading the dashboard sections fails. The system displays one retry message in place of all three sections and shows none of them. The nickname, avatar, ways into the rest of the app and "Sign out" stay.
- 4a. No approved recommended book exists, including when a batch is still waiting for a parent. The system shows a short message that points the child to the home screen's "Get recommendations." It does not say that a parent has not yet approved anything.
- 4b. A book was blocked or reported for this child after it was approved. The system leaves it out, and the child is not told (`UC-ADM-block-content` Assumptions, `UC-PAR-report-book`).
- 5a. The child has fewer than 3 current interests, so there is no shape to draw. The system lists the interest names, if any, in place of the chart.
- 5b. The child has no recorded interests, for example the parent chose none. The system shows a short message that the chart fills in as the child picks books, with no empty chart.
- 5c. The child has more than 6 current interests. The system draws the 6 strongest (team proposal).
- 6a. The child has no shelf activity yet. The system shows a short empty-state message and no zero or count.
- 6b. A history entry is about a book that is now blocked or excluded for this child, or removed by a parent. The system leaves the entry out. A parent's removal has its own one-time notice (`BR-parent-shelf-removal`).
- 7a. The tapped book is no longer available. It is not in the recommendation list, and the system shows no message about it (team proposal, `design/shlf.md`).

**Priority:** Medium — an engagement feature the client asked for, not needed for the shelf or the recommendation flow to work.\
**Frequency of Use:** About weekly per active child (estimate).\
**Business Rules:** `BR-kid-anonymous-profile`, `BR-kid-no-metrics`, `BR-parent-account-linked`, `BR-parent-ultimate-say`, `BR-parent-report-book`, `BR-parent-shelf-removal`, `BR-parent-note` (the parent's note is never shown here)

**Associated Information:**

| Property name           | Data type                                                    | Validation rule                                                                                  | Security or access concerns                                         | Glossary reference |
|-------------------------|--------------------------------------------------------------|--------------------------------------------------------------------------------------------------|---------------------------------------------------------------------|--------------------|
| Approved recommendations | list of catalog book references                              | each book was approved by a parent as in step 4; none blocked or excluded for this child         | Visible to the child and parent                                     | Recommendation Batch |
| Reading interests (derived interest profile) | list of interest names, each with a relative strength | names come from the catalog's fixed genre and subject lists, the keys the recommender's signals score (`design/rec-field-values.md`); the parent's onboarding choices (`UC-REC-kid-onboarding`) count toward them; the strength is never shown as a number | Visible to the child and parent; never visible to the system admin except by internal child ID (`BR-admin-limited-view`); included in the parent's export and removed by both deletion use cases | —                  |
| Shelf history entry     | event type (added, moved, finished, rated), book reference, time | finished only once a parent confirmed it; at most one entry per change                      | Visible to the child and parent                                     | Shelf (`FEAT-shelf`) |
| Time group              | enum: Today, This week, Earlier                              | system-set from the entry's time (UTC stored, shown in the child's local time)                   | Shown in words, not as a date or count                              | —                  |

The dashboard carries book data, the child's nickname and avatar, and nothing else (architecture §8.2.11, `UI-kid-no-metrics` in the SRS). It reads stored data and recomputes nothing that is saved, so a failed load leaves the child's data untouched. Quality attributes: `USE-child-first-run` (a child sees the dashboard on signing in, without adult help).

**Related Use Cases:** `UC-SHLF-kid-view-shelf` (opened from this screen, and returns to it by 3e); `UC-REC-parent-review` (the parent's approval of a batch); `UC-REC-kid-review` (invoked from step 7); `UC-SHLF-par-finish-book` and `UC-SHLF-kid-rate-book` (the confirmed finish, the rating and the follow-up books); `UC-REC-kid-onboarding` (the starting interests); `UC-PAR-view-growth-report` (the parent's counterpart)\
**Assumptions:** The dashboard is read when opened and always current; there is no weekly snapshot. How the interest strengths are worked out from the child's choices, ratings and shelf activity is part of the rules-based recommender and is not yet specified (`OI-2`).\
**Open Issues:**
- **No-metrics rule (answered 2026-12-01).** `BR-kid-no-metrics` allows this screen (team decision, `docs/Team_Decisions.md`). It also allows a count of books read, badges and progress, which this use case does not show; adding them is a change to this use case and its design. Badges also wait for `OI-14`.
- **Approval.** Step 4 shows a book only after a parent explicitly confirmed it. `UC-REC-parent-review` extension 2a still releases an unopened batch to the child unchanged, so such a book reaches `UC-REC-kid-review` but not this list. Confirm that this difference is intended, and whether the follow-up books after a rating also wait for a parent (`OI-32`).
- The interest list contents, and the cap of 6 axes, are not specified (`UC-REC-kid-onboarding` Associated Information).
- The screen is `FEAT-kid-dashboard` in `vision-and-scope.md`, and `BR-kid-data-stored` lists reading interests.

---

### UC-SHLF-kid-move-book: Move a Book Between Shelf Categories

**UC ID and Name:** `UC-SHLF-kid-move-book`: Move a Book Between Shelf Categories\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A Child\
**Secondary Actors:** none\
**Trigger:** The child chooses "Move" on an open book, or drags a book to another shelf.\
**Description:** A child changes which category a book sits in, for example from Want to Read to Reading Now, or from Reading Now to Finished. This is how the child tracks their own progress through a book.

**Preconditions:**

- PRE-1. The child is logged in to their child session.
- PRE-2. The book is on the child's shelf.

**Postconditions:**

- POST-1. The shelf entry's category is the category the child chose.
- POST-2. The shelf entry is in no other category.
- POST-3. Moving a book to Finished does not require a rating. Unless the parent confirmed this book's finish before, the finish is awaiting the parent's confirmation (`UC-SHLF-par-finish-book`), the child is told to have a parent confirm their reading, and the book shows grayed out on the Finished shelf without the icon. The rating step is offered only once the finish is confirmed. The category the book came from is kept so it can go back there.

**Main Success Scenario:**

1. The child opens a book on their shelf.
2. The child chooses "Move." The system asks "Move where?" and offers the categories the book is not in.
3. The child selects one.
4. The system validates that the book is still on the shelf and that the chosen category is one of the four.
5. The system saves the new category, closes the pop-ups, and shows the book in its new place on the shelf.
6. If the new category is Finished and the finish is not already confirmed, the system records the previous category, marks the finish as awaiting confirmation, tells the child to have a parent confirm their reading, shows the book grayed out on the Finished shelf without the icon, and notifies the Parent in-app (`UC-SHLF-par-finish-book`). The child can rate the book once the Parent confirms. Use case ends.

**Extensions:**

- 1a. The child drags the book onto another shelf, pressing and holding it first on a touch screen. The scenario continues at step 4.
- 2a. The book is no longer on the shelf, for example because the parent removed it in `UC-SHLF-parent-remove-book` while the child was viewing it. The system tells the child the book is no longer on their shelf and shows the shelf without it. No move occurs.
- 3a. The category chosen is the one the book is already in, for example a book dragged back onto its own shelf. The system makes no change.
- 3b. The child closes "Move where?" without selecting (cancel, Escape, or a tap outside it), or lets go of a dragged book outside every shelf. The system makes no change.
- 3c. The book is in Finished with its finish awaiting confirmation, and the child chooses another category. The book stays in Finished while the system asks: "Your grown-up hasn't checked this book yet. Take it off Finished and put it in _&lt;category&gt;_?", with "Yes, move it" and "Keep it in Finished". On confirm, the system moves the book to the chosen category, clears the awaiting state and withdraws the Parent's prompt. If the child keeps it, including with Escape or a tap outside the question, the book stays in Finished, grayed out.
- 3d. The book's finish is confirmed. The child may move it freely to Reading Now, Want to Read, Maybe Later or Finished with no warning; the confirmed-finished icon stays wherever it sits on the shelf, and is the proof that a parent confirmed the finish. The icon shows only while the book is on the shelf; removing the book hides it, and adding the book back brings it back (`UC-SHLF-kid-remove-book`).
- 4a. The chosen category is not one of the four, for example from a tampered request. The system rejects the request and makes no change.
- 5a. Saving fails. The system shows an error and keeps the book in its previous category; the child's choice is shown as not saved (`ROB-no-data-loss`). If the system cannot confirm whether the save applied, it tells the child to check the shelf before trying again.
- 6a. The Parent has already confirmed this book's finish, for example when the child is re-reading it. The system does not ask for confirmation again. *Team proposal pending `OI-75`: offer `UC-SHLF-kid-rate-book` only when the confirmed book is moved into Finished.* The book is not grayed out. Moving a confirmed book within the shelf never removes the confirmation or its icon.

**Priority:** High — moving books is how the child's shelf reflects their reading.\
**Frequency of Use:** A few times per week per active child.\
**Business Rules:** `BR-kid-no-metrics`

**Associated Information:**

| Property name  | Data type                                              | Validation rule                    | Security or access concerns                    | Glossary reference   |
|----------------|--------------------------------------------------------|------------------------------------|------------------------------------------------|----------------------|
| Shelf category | enum: Reading Now, Want to Read, Maybe Later, Finished | required; must be one of the four  | Child-set; visible to the parent               | Shelf (`FEAT-shelf`) |
| Last moved at  | timestamp                                              | system-set on each successful move | Not shown to the child; used for display order | —                    |
| Previous category | enum: Reading Now, Want to Read, Maybe Later        | system-set when a book moves to Finished with an unconfirmed finish | Not shown to anyone; used only by `UC-SHLF-par-finish-book` | —                    |

A failed save changes nothing, so the entry is never left in two categories or in none. Moves generate no parent notice except the in-app finish prompt in step 6 for an unconfirmed move into Finished; ordinary category changes and moves of already-confirmed books appear when the parent next views the shelf. This is the prompt described in `UC-SHLF-par-finish-book`, not an additional notification.

**Related Use Cases:** `UC-SHLF-kid-view-shelf` (invokes this use case from a shelf entry); `UC-SHLF-par-finish-book` (triggered from step 6; the rating follows its confirmation); `UC-SHLF-kid-rate-book`; `UC-SHLF-parent-remove-book` (can remove the book while the child is moving it)\
**Assumptions:** A child may move a book to Finished without having read it; the system does not verify reading.\
**Open Issues:**
- The difference between Want to Read and Maybe Later is not defined in any source. `UC-REC-kid-review` sends a "maybe later" reaction to Maybe Later and never uses Want to Read.
- Whether a book can move out of Finished back into a reading category (for re-reading) is not specified; this use case allows it.

---

### UC-SHLF-kid-remove-book: Remove a Book From My Shelf

**UC ID and Name:** `UC-SHLF-kid-remove-book`: Remove a Book From My Shelf\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A Child\
**Secondary Actors:** none\
**Trigger:** The child chooses "Remove from shelf" on a book on their shelf (the child-facing wording waits for the client, `OI-84`).\
**Description:** A child takes a book off their own shelf. This corresponds to the archive behavior in `FEAT-shelf`. No source explicitly describes child-initiated removal; the 2026-09-25 flowchart shows only parent removal, so this use case is included on the basis of `FEAT-shelf`. The team decided on 2026-12-01 that a child may remove a book, as a child can already decline a recommended book (`OI-82`).

**Preconditions:**

- PRE-1. The child is logged in to their child session.
- PRE-2. The book is on the child's shelf.

**Postconditions:**

- POST-1. The shelf entry no longer exists.
- POST-2. The entry's rating is kept. The recommender uses it, so removing the shelf entry does not delete it.
- POST-4. The book's confirmed finish and finish note, if any, are kept, like the rating. The confirmed-finished icon is not shown while the book is off the shelf, and returns if the book is added back.
- POST-3. The book is not added to the child's recommendation list by this use case.

**Main Success Scenario:**

1. The child opens a book on their shelf.
2. The child chooses "Remove from shelf" (wording: `OI-84`).
3. The system asks the child to confirm that the book comes off their shelf, and states that their rating and any parent-confirmed finish stay on record. The finished icon is hidden until the book is added back.
4. The child confirms.
5. The system removes the shelf entry only. The rating is kept.
6. The system shows the shelf without the book. Use case ends.

**Extensions:**

- 1a. The book is no longer on the shelf. The system shows a message that the book has already been removed, with a "Back to my shelf" button that returns the child to the shelf.
- 1b. The Catalog stops returning the book (set back to draft, or blocked while its shelf entry survives) after the child opened it. On confirmation the system still removes the shelf entry, and the scenario continues at step 5. The shelf does not show such a book, so it cannot be opened afterwards.
- 3a. The child cancels. The system makes no change.
- 5a. Saving fails. Removal is all-or-nothing. When the system knows nothing was saved, it tells the child the book is still on their shelf, keeps the shelf entry, and the child may try again. When the system cannot confirm whether the save completed, it tells the child to look at their shelf. If the removal was saved, the book is gone from the shelf, and trying again finds it already removed (1a).
- 5b. The family's consent is not confirmed or has been revoked, including during the save. The system refuses the removal and tells the child to ask a grown-up. The entry stays on the shelf. The same message is shown if the child's account has been deleted.

**Priority:** Medium — the child can usually leave a book on the shelf without harm, so this is not a blocking flow.\
**Frequency of Use:** Occasional, about once a month per active child (estimate).\
**Business Rules:** `BR-child-structured-responses`

**Associated Information:**

| Property name                  | Data type | Validation rule                                                                                             | Security or access concerns                                                                                                              | Glossary reference |
|--------------------------------|-----------|-------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------|--------------------|
| Confirmation                   | boolean   | required; the child must actively confirm                                                                   | Child-set                                                                                                                                | —                  |
| Retained rating | reference | kept after the shelf entry is removed | The rating stays with the child's record for the recommender; parent-visible only while the book is on the shelf | —                  |

Only the shelf entry is deleted, in one save. The rating is not touched, so a failed save leaves the entry in place (`ROB-no-data-loss`).

**Related Use Cases:** `UC-SHLF-kid-view-shelf` (invokes this use case from a shelf entry); `UC-SHLF-parent-remove-book` (the parent's counterpart, which does notify the child)\
**Assumptions:** A child-removed book is not put back into the recommendation list automatically; a later recommendation is a new request under `UC-REC-recommend-quiz-rules`.\
**Open Issues:**
- Whether a child may remove their own shelf entries is decided (team decision 2026-12-01, `OI-82`): yes.
- A rating whose shelf entry has been removed is not shown on the shelf. The parent view does not show it either (`UC-SHLF-parent-view-shelf` Assumptions, team proposal), and the recommender still uses it. Whether the parent should be able to see it is not specified (`OI-41`).
- Whether the parent should see that the child removed a book is not specified. Team proposal: no notice and nothing a parent reads; the parent's shelf view simply no longer shows the book (`OI-83`).
- Whether a removed book can be recommended again is not specified (also open for `UC-SHLF-parent-remove-book`). Team proposal: yes, a removal writes no exclusion (`OI-72`).
- The child-facing wording ("Remove", "Remove from my shelf", "Keep it on my shelf" and the confirmation's kept-records sentence) is the team's and waits for the client (`OI-84`).

---

### UC-SHLF-kid-rate-book: Rate a Finished Book

**UC ID and Name:** `UC-SHLF-kid-rate-book`: Rate a Finished Book\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A Child\
**Secondary Actors:** none\
**Trigger:** The child taps "Rate this book" on a Finished book whose finish the parent has confirmed (`UC-SHLF-par-finish-book`), including a confirmed book that the child has moved back into Finished to re-read.\
**Description:** A child records how they felt about a book they have finished. The rating is the child's own, shown to their parent, and it is not shown to other children in the MVP. This corresponds to `FEAT-ratings`.

**Preconditions:**

- PRE-1. The child is logged in to their child session.
- PRE-2. The book is on the child's shelf in the Finished category.
- PRE-3. A parent has confirmed the finish (`UC-SHLF-par-finish-book`).

**Postconditions:**

- POST-1. One rating is recorded for this child and this book. A new choice replaces any earlier rating.
- POST-2. The rating is visible to the child and to their parent, and to no other child.

**Main Success Scenario:**

1. The child opens a Finished book and taps "Rate this book."
2. The system displays the rating options from the current scale, each with a short label and icon.
3. The child selects one option.
4. The system validates that the option belongs to the current scale.
5. The system saves the rating and shows it on the book.
6. The system shows the child a follow-up: "Thanks, [nickname]! Since you [loved or saved] \[book\], here are 3 books you might like next." The 3 books come from the rules-based recommender, using the new rating, and are subject to the same exclusions as `UC-REC-recommend-quiz-rules`. The child reacts to them in `UC-REC-kid-review`. Use case ends.

**Extensions:**

- 1a. The book is not in Finished. The system does not offer the rating option.
- 1b. The book is in Finished but a parent has not yet confirmed the finish. The system does not offer the rating option and shows no reason or status.
- 2a. The child closes the rating step without selecting. The system records no rating; the book stays unrated.
- 3a. The child selects a different option from an earlier rating. The system replaces the earlier rating; the earlier value is not kept.
- 4a. The option is not on the current scale, for example from a tampered request. The system rejects it and records no rating.
- 5a. Saving fails. The system shows an error, keeps the child's selection on screen so they can retry, and records no rating (`ROB-no-data-loss`).
- 6a. The rules engine returns fewer than 3 books, or none. The system shows the books it has, or a short thank-you with no recommendations. It does not pad the list.
- 6b. Generating the follow-up fails. The rating stays saved; the system shows a short thank-you without recommendations.

**Priority:** Medium — `FEAT-ratings` is in the MVP, and ratings are the "child feedback loop" among the client's MVP goals (glossary, "MVP"). A child can still get recommendations without rating anything, so this does not block the core loop.\
**Frequency of Use:** Once per finished book; roughly one to two per active child per week (estimate).\
**Business Rules:** `BR-kid-no-metrics`, `BR-child-structured-responses`

**Associated Information:**

| Property name | Data type                   | Validation rule                         | Security or access concerns                                                                             | Glossary reference |
|---------------|-----------------------------|-----------------------------------------|---------------------------------------------------------------------------------------------------------|--------------------|
| Rating        | enum: Loved it, Liked it, It was okay, Not for me | required when set; must be one of the four | Child-set; visible to the child and parent; the system admin sees it only through the lookup by internal child ID (`BR-admin-limited-view`, `UC-ADM-view-usage-stats`) | Rating             |
| Rated at      | timestamp                   | system-set on each save                 | Parent-visible                                                                                          | —                  |

**The rating scale is the four options Loved it / Liked it / It was okay / Not for me** (team decision 2026-10-07, following the 2026-09-25 flowchart; `OI-17` resolved; glossary "Rating"; `FR-RATE-rating`). The "community aggregate" rating is not part of the MVP, because `FEAT-ratings` drops the peer and social layer. The client's Q14 wording "taps their stars" is read as this four-option scale, not a star rating (team decision 2026-10-29).

**Related Use Cases:** `UC-SHLF-par-finish-book` (must confirm the finish first); `UC-SHLF-kid-move-book` (moves the book to Finished); `UC-SHLF-kid-view-shelf` (where the rating shows); `UC-SHLF-parent-view-shelf` (where the parent sees it)\
**Assumptions:** The 2026-09-24 notes say the rule-based MVP draws on the child's ratings (`client-interview-2026-09-24.md`, "Initial ideas"), with rating weight kept low while the user base is small. How a rating enters the rules is not yet specified (`OI-2`); the later ML stage uses it as a behavioral signal (`FEAT-ai-recommendation`, Stage 2). The client counts the share of weekly check-in notifications that lead to a rating within 7 days, and the share of active families who rated a book in the past 30 days, as V1 success measures (client answers 2026-10-28, Q14), so each rating is recorded with its time and whether it followed a weekly check-in.\
**Open Issues:**
- **Weekly check-in notification.** `FR-NOT-weekly-reminder` in the SRS covers the weekly parent-only notification (client answers Q5, Q14), so it needs no use case of its own. Its confirm form opens `UC-SHLF-par-finish-book`, and the rating happens here afterwards; its general form opens the parent's dashboard. The client calls the channel a push notification while the architecture is in-app only (`CI-in-app-alerts`); that is `OI-30`.
- **Parent review of the follow-up.** Step 6 shows the 3 books immediately, as the client asked. `UC-REC-parent-review` would otherwise hold any batch for the parent. Confirm whether follow-up books skip it (`BR-parent-ultimate-say`).
- The 2026-09-24 notes say to keep rating weight low early on, which conflicts with the "rated highly" weight in `BR-similarity-signal-weights`. Relevant only to the later ML stage.

---

### UC-SHLF-par-finish-book: Confirm a Child Finished a Book

**UC ID and Name:** `UC-SHLF-par-finish-book`: Confirm a Child Finished a Book\
**Created By:** _Claude_\
**Date Created:** _2026-10-29_\
**Primary Actor:** A Parent (Main or Sub Parent)\
**Secondary Actors:** A Child (can rate the book once the finish is confirmed); the System Admin (sees a flagged note in the flag review list, and reads it only in `UC-ADM-flag-review`)\
**Trigger:** Either (a) the child moves a book to Finished in `UC-SHLF-kid-move-book` and the Parent taps the in-app prompt or the weekly check-in notification that asks them to confirm; (b) the Parent taps "Confirm finished" on a Finished book in `UC-SHLF-parent-view-shelf`; or (c) the Parent taps "Edit note" on a book whose finish is already confirmed.\
**Description:** A parent confirms whether their child really finished a book the child moved to Finished. If the parent confirms, the child can rate the book (`UC-SHLF-kid-rate-book`) and the book is marked with a confirmed-finished icon for good. The child is told to have a parent confirm, and until then the book is grayed out on the Finished shelf without the icon. If the parent says "not finished yet," the book goes back to the shelf category it came from and the child is told. The child can also retract an unconfirmed completion themselves (`UC-SHLF-kid-move-book`). After confirming, the parent may add a short note, kept for the recommender (it does not use finish notes yet, `OI-76`), and may edit or clear it at any time. The note is screened by the internal word list, and a match is flagged for the admin (`UC-ADM-flag-review`). This corresponds to `FEAT-shelf` and `FEAT-ratings`, and is a team decision of 2026-10-29.

**Preconditions:**

- PRE-1. The Parent is logged in.
- PRE-2. The Parent has a linked child account (`BR-parent-account-linked`).
- PRE-3. For triggers (a) and (b): the book is on that child's shelf in Finished, and its finish is awaiting confirmation. For trigger (c): the book's finish is confirmed.

**Postconditions:**

- POST-1. If confirmed: the book's finish is confirmed, with the confirming parent and the time recorded, and the book carries the confirmed-finished icon. The icon and the confirmation stay wherever the child later moves the book on the shelf: Reading Now, Want to Read, Maybe Later or Finished. Removing the book from the shelf hides the icon but keeps the confirmation; the icon returns if the book is added back.
- POST-2. If confirmed: the child can rate the book (`UC-SHLF-kid-rate-book`).
- POST-3. If the Parent said "not finished yet": the book is back in the category it was in before the child moved it, its finish is no longer awaiting, and the child has a pending notice that shows the next time they open their shelf.
- POST-4. If the Parent entered or edited a note, it is saved for this child and this book. The recommender does not use finish notes yet; it uses the note from `UC-PAR-create-kid-account` until how finish notes count is settled (`OI-76`, developer 2026-11-27). It is never shown to the child.
- POST-5. If the note matched the internal word list, it is marked flagged, and the flag appears in the system admin's flag review list (`UC-ADM-flag-review`), which is the admin's alert, as for the note of `UC-PAR-create-kid-account` (team decision 2026-11-27, `docs/Team_Decisions.md`). The flag carries no note content. No automatic action is taken and nothing is sent to an outside service (`BR-note-safety-flagging`).
- POST-6. The confirmation (or move back and the child's notice), the note and the flag were saved together.

**Main Success Scenario:**

1. The system notifies the Parent in-app that the child moved one or more books to Finished and asks them to confirm whether the child finished them. If the notification is the weekly check-in, it names the books; tapping it opens this use case.
2. The Parent opens the prompt.
3. The system shows the book's cover and title and the child's nickname, with "Confirm finished" and "Not finished yet." If several books are waiting, the system lists them and the Parent handles them one at a time.
4. The Parent taps "Confirm finished."
5. The system shows an optional note box with the prompt: "Share anything that may help BookBuddies better understand your child's reading interests and provide more relevant recommendations. Please do not include personal, identifying, sensitive, or confidential information, such as full names, school names, addresses, or contact information." The limit is 250 characters.
6. The Parent writes a note and taps "Save," or leaves the box empty and taps "Skip note." Until then nothing is confirmed, and the pop-up's closing button reads "Cancel" (4a).
7. The system checks the note, if any, against the internal word list.
8. The system saves the confirmation, the note and any flag in one save, marks the book with the confirmed-finished icon, and makes the rating step available to the child. A flag appears in the admin's flag review list.
9. The system confirms to the Parent. Use case ends.

**Extensions:**

- 1a. The book is no longer in Finished when the Parent acts, for example because the child moved it back, or the book was removed or blocked. The system clears the awaiting state, tells the Parent, and makes no other change. This includes a child retracting an unconfirmed completion (`UC-SHLF-kid-move-book` 3c). If the Parent had already tapped "Confirm finished" or "Not finished yet" and saved when the child moved or removed the book, the system says the book isn't waiting for a decision any more, shows it as it now is, and saves nothing. The system cannot tell a child's move from the other parent's "not finished yet" (3a), so the message names neither. If the book has been blocked or set back to draft in the Catalog, including while the page was open, the system says the book isn't available right now and saves nothing, even if it is still in Finished.
- 2a. The Parent does not open the prompt. The book stays in Finished and awaiting confirmation, the child cannot rate it, and the prompt stays until the Parent acts. It does not expire.
- 2b. The request is for a child not linked to the Parent. The system denies it and shows nothing (`SEC-role-authorization`).
- 3a. The book was decided first, by the other parent or by the same Parent in another window. If it was confirmed, the system says the book's finish was already confirmed and shows it as confirmed. If "not finished yet" was chosen, that is not recorded apart from the move, so the system cannot tell it from a child's move: it says the book isn't waiting for a decision any more and shows it back in its earlier category, as in 1a. Either way it makes no change and does not say who decided.
- 4a. The Parent leaves without deciding. No change; the book stays awaiting confirmation.
- 4b. The Parent taps "Not finished yet." The system moves the book back to the category it was in before the child moved it, clears the awaiting state, and offers no note box or rating step. In the same save, the system creates a notice for the child, shown the next time they open their shelf, with the wording of `UC-SHLF-kid-view-shelf` 3d, which names the book. If the earlier category is no longer known, the book goes to Reading Now (team proposal). Use case ends.
- 4c. The Parent chose trigger (c) to edit a note. The system shows the book's current note (empty if none); the Parent changes, adds or clears it and taps "Save"; the system continues at step 7. Clearing the note deletes it, and a changed note replaces the earlier one, which is deleted unless it is flagged (8c). The confirmation and icon are unchanged. The Parent can do this at any time, except while the book is blocked, when the note is kept but cannot be edited, even from a page opened before the block (`OI-77`).
- 6a. The Parent skips the note. The system saves the confirmation with no note.
- 6b. The note is longer than 250 characters. The system shows an inline error, disables Save and keeps the text.
- 7a. The word-list check cannot run. The system saves the note unflagged and records that the check did not run, so an admin can re-run it. It does not discard the note or block the confirmation. *Team proposal; confirm with the client.*
- 8a. Saving fails. The system shows an error and keeps the text on screen. Nothing is saved, so no flag is stored and the child still cannot rate the book (`ROB-no-data-loss`). If the system cannot tell whether the save went through, it says so and shows the book as it now is, rather than saying nothing was saved.
- 8b. The admin is not signed in. The flag is saved with the note and stays in the admin's flag review list until they next sign in; there is nothing to deliver or retry. A flag is never only a log entry (`SAF-flag-delivery`).
- 8c. The Parent edits a note that is already flagged and open in `UC-ADM-flag-review`. The system saves the new text and re-screens it, and keeps the original flagged text for the admin's review. An edit does not close the flag.
- 8d. The family's consent is not confirmed or has been revoked, including by a revocation saved while the decision or note is being saved. This applies to "Confirm finished", "Not finished yet" (4b) and an edited note (4c). The system saves nothing and says it couldn't save that right now, without giving a reason. Nothing changes: the book stays where it is, and no confirmation, note, flag or notice is created (developer, 2026-11-27, as `UC-SHLF-parent-remove-book` 5d).

**Priority:** Medium — it gates the rating step, and the rating is an input to the recommender. It does not block the core recommendation loop.\
**Frequency of Use:** Once per finished book; roughly one to two per active child per week (estimate).\
**Business Rules:** `BR-parent-note`, `BR-note-safety-flagging`, `BR-parent-account-linked`, `BR-parent-ultimate-say`

**Associated Information:**

| Property name           | Data type                          | Validation rule                                                                                   | Security or access concerns                                                                                                                    | Glossary reference |
|-------------------------|------------------------------------|---------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------|--------------------|
| Finish status           | enum: none, awaiting, confirmed    | awaiting when the child moves a book to Finished; confirmed only by this use case; once confirmed it stays confirmed, including after the book leaves the shelf | Parent-visible; the child sees only the icon and whether the rating step is available, not the status                               | —                  |
| Confirmed-finished icon | derived from finish status         | shown on a book whose finish is confirmed, wherever it sits on the shelf; not shown when the book is not on the shelf                          | Visible to the child and the parent; shows no count                                                                      | Shelf (`FEAT-shelf`) |
| Child notice            | in-app message                     | created only when a parent says "not finished yet"; fixed wording with the book's title (developer, 2026-12-03); shown on the child's next shelf visit until the child taps OK | Visible to the child; does not name the parent | —                  |
| Previous category       | enum: Reading Now, Want to Read, Maybe Later | system-set when the child moves a book to Finished; used only by "Not finished yet"    | Not shown to anyone                                                                                                                            | —                  |
| Confirmed by            | reference to the parent account    | system-set                                                                                        | Parent-visible; not shown to the child                                                                                                         | —                  |
| Confirmed at            | timestamp                          | system-set                                                                                        | Parent-visible                                                                                                                                 | —                  |
| Finish note             | string                             | optional; at most 250 characters; shown with the privacy prompt in step 5; editable at any time  | Parent-visible; kept for the recommender, which does not use it yet (`OI-76`); never shown to the child; the system admin sees it only if flagged, in `UC-ADM-flag-review` (`OI-15`). On an edit or clear, the earlier note is deleted, unless it is flagged, in which case it is kept, marked superseded, for `UC-ADM-flag-review` (8c) | —                  |
| Note flag               | enum: none, flagged, check not run | system-set by the internal word list (`BR-note-safety-flagging`)                                  | Admin-visible only through `UC-ADM-flag-review`, whose list is the admin's alert                                                               | —                  |
| Note saved at           | timestamp                          | system-set on each save                                                                           | Parent-visible                                                                                                                                 | —                  |

The confirmation, note and flag are one save (architecture §8.2.8). Only the first decision on a book counts.

**Related Use Cases:** `UC-SHLF-kid-move-book` (sets the finish to awaiting and records the previous category); `UC-SHLF-kid-rate-book` (available after this use case); `UC-SHLF-parent-view-shelf` (also invokes this use case); `UC-SHLF-kid-view-shelf` (shows the icon); `UC-ADM-flag-review` (reviews a flagged note); `UC-REC-recommend-quiz-rules` (will use the note, `OI-76`); `UC-PAR-create-kid-account` (the other place a parent note is entered)\
**Assumptions:** A Sub Parent may confirm and edit, like the Main Parent. Notification is in-app only (`CI-in-app-alerts`). A rating cannot exist without a confirmed finish; a rating made before this change stays valid. The weekly check-in has two forms: when no book is awaiting, it asks whether the child finished any books since last week and opens the general dashboard (`UC-PAR-view-growth-report`); when a book is awaiting, it asks the Parent to confirm and opens this use case. A confirmed book that moves back into Finished needs no new confirmation. There is no separate re-read action or status: the child moves the book freely to any part of the shelf, and the icon is the proof that a parent confirmed it. If the book is removed from the shelf, the icon is hidden but the confirmation, rating and finish note are kept; if the book is added back, the icon returns, and moving it to Finished needs no new confirmation. A catalog block deletes neither the rating nor the finish confirmation nor the finish note, because a block can be undone (`UC-ADM-unblock-content`). Only if a book is completely removed from the system are its ratings, finish confirmations and finish notes deleted.\
**Open Issues:**
- **Book removal.** No use case removes a book from the system entirely, so the rule that this deletes its ratings, finish confirmations and finish notes has nothing to attach to yet. It applies when one is written.
- **Check-in cadence and what it can confirm.** `FR-NOT-weekly-reminder` in the SRS specifies the weekly check-in. As specified today, a parent can confirm only a book the child has moved to Finished (PRE-3); a check-in with no such book opens the dashboard, not a confirmation. The client's example asks about a book in Reading Now and says "tap to let them rate it", which would let the parent unlock a rating for a book the child has not moved to Finished. Schedule, channel (the client says push; the architecture is in-app only), wording and this difference are `OI-30`.
- Whether a parent who never acts is reminded again is not specified (`OI-79`).
- The wording of 1a and 3a, which cannot tell a child's move from the other parent's "not finished yet", is for the client to confirm (`OI-78`).
- Whether the note of a blocked book becomes editable again when the book is unblocked (`OI-77`).
- How finish notes count for the recommender (`OI-76`).

---
### UC-SHLF-parent-remove-book: Remove a Book From a Child's Shelf

**UC ID and Name:** `UC-SHLF-parent-remove-book`: Remove a Book From a Child's Shelf\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A Parent (Main or Sub Parent)\
**Secondary Actors:** A Child (receives an in-app notice that the book was removed)\
**Trigger:** The Parent taps "Remove from shelf" on a book in the child's shelf view.\
**Description:** A parent removes a book from a child's shelf, for example because it is not appropriate. The child is always told the book was removed. Removal and notice happen together, so a removal is never silent. This corresponds to `BR-parent-shelf-removal` and `FEAT-parent-review-dashboard`.

**Preconditions:**

- PRE-1. The Parent is logged in.
- PRE-2. The Parent has a linked child account (`BR-parent-account-linked`), and the book is on that child's shelf.
- PRE-3. The Parent is viewing the child's shelf (`UC-SHLF-parent-view-shelf`).

**Postconditions:**

- POST-1. The shelf entry no longer exists on the child's shelf.
- POST-2. An in-app notice that the book was removed exists for the child and remains until the child sees it.
- POST-3. The removal and the notice were saved together. No removal exists without its notice.

**Main Success Scenario:**

1. The Parent opens a book on the child's shelf.
2. The Parent taps "Remove from shelf."
3. The system asks the Parent to confirm, and states that the child will be told the book was removed.
4. The Parent confirms.
5. The system removes the shelf entry and creates the in-app removal notice for the child, in one save.
6. The system confirms to the Parent that the book was removed. Use case ends.

**Extensions:**

- 3a. The Parent cancels. The system makes no change and no notice is created.
- 3b. The book is no longer on the child's shelf, for example because the child removed it first. The system tells the Parent the book is already off the shelf. No notice is created, since nothing was removed.
- 5a. Saving fails. Removal and notice are all-or-nothing. When the system knows nothing was saved, it tells the Parent that nothing was saved; the entry stays on the shelf, no notice is created, and the Parent may retry. When the system cannot confirm whether the save completed, it tells the Parent that the removal may have been saved and to check the shelf before trying again. If the removal was saved, a retry finds the book already off the shelf (3b).
- 5b. The child is not online. The notice stays pending until the child's next session and does not expire.
- 5c. The child's rating for the book is kept, as in `UC-SHLF-kid-remove-book` and `BR-parent-report-book`. The parent view does not show a rating whose shelf entry is gone (`UC-SHLF-parent-view-shelf` Assumptions, `OI-41`).
- 5d. The family's consent is not confirmed or has been revoked, including by a revocation saved while the removal is being saved. The system refuses the removal and tells the Parent. Nothing changes: the entry stays on the shelf and no notice is created.

**Priority:** Medium — `BR-parent-shelf-removal` is confirmed, but removal is an occasional correction rather than a routine step.\
**Frequency of Use:** Occasional; a few times per family per month (estimate).\
**Business Rules:** `BR-parent-shelf-removal`, `BR-parent-ultimate-say`, `BR-parent-account-linked`

**Associated Information:**

| Property name  | Data type                       | Validation rule                                                                     | Security or access concerns                                                                          | Glossary reference |
|----------------|---------------------------------|-------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------|--------------------|
| Removal notice | in-app message                  | required whenever a shelf entry is removed by a parent; references the book's title | Visible to the child; wording TBD (see Open Issues); the parent's identity is not shown to the child | —                  |
| Confirmation   | boolean                         | required; the Parent must actively confirm                                          | Parent-set                                                                                           | —                  |
| Removed by     | reference to the parent account | system-set                                                                          | Parent-visible; not visible to the child                                                             | —                  |

Quality attributes: `ROB-no-data-loss` (a failed removal leaves the book on the shelf rather than half-removed); `USE-parent-light` (the parent removes a book in two taps plus confirm).

**Related Use Cases:** `UC-SHLF-parent-view-shelf` (invokes this use case from step 1); `UC-SHLF-kid-remove-book` (the child's counterpart, which does not notify anyone)\
**Assumptions:** The parent does not have to give a reason for removal. No source requires one.\
**Open Issues:**
- Notice wording, and whether the child sees a reason, are not specified (`BR-parent-shelf-removal` requires only that a notice is shown). Team proposal: no reason (`OI-71`).
- Whether a removed book can be recommended again, for example by a later quiz, is not specified. Team proposal: yes, a removal writes no exclusion (`OI-72`).
- The "Removed by" property is marked parent-visible, but no step shows it to a parent. The design keeps it in the audit log only (`design/shlf.md`).

---

### UC-SHLF-manual-search: Search the Catalog and Request a Shelf Addition

**UC ID and Name:** `UC-SHLF-manual-search`: Search the Catalog and Request a Shelf Addition\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A Child\
**Secondary Actors:** A Parent (approves or declines the child's shelf request)\
**Trigger:** The child opens "My recommendations" from their home screen, taps the "Find a book" search field there and types a keyword.\
**Description:** A child searches the active catalog by keyword, without using the recommender. The child may ask to put a book they find on their shelf. The book is added only after a linked parent approves the request. This corresponds to `FEAT-manual-search` and to `FEAT-shelf` ("archive books they're interested in"). The approval requirement comes from the client's direction for this feature and does not yet appear in `business-rules.md` (see Open Issues).

**Preconditions:**

- PRE-1. The child is logged in to their child session.
- PRE-2. The catalog contains at least one active book.

**Postconditions:**

- POST-1. The child has seen the search results.
- POST-2. No shelf entry exists for the book unless a parent has approved it.
- POST-3. If approved, the book is on the child's shelf in Maybe Later.
- POST-4. The request and its outcome (pending, approved, declined, or cancelled) are recorded.

**Main Success Scenario:**

1. The child taps the search field and types a keyword.
2. The system matches the keyword against the titles and authors of active books.
3. The system displays the matching books with covers and titles.
4. The child taps a result.
5. The system displays the book's detail page with an "Add to my shelf" action.
6. The child taps "Add to my shelf".
7. The system records a pending shelf request for the child's linked parents and tells the child it is waiting for a grown-up to approve.
8. A linked parent reviews the request and must either confirm or deny adding the book to the child's shelf.
9. The parent confirms the request. The system adds the book to the child's shelf in Maybe Later and tells the child in-app. Use case ends.

**Extensions:**

- 1a. The keyword is empty. The system does not search and shows a short prompt to type a word.
- 1b. The keyword is longer than 100 characters. The system shows an inline message and does not search.
- 2a. No active book matches. The system shows a "no books found" message and does not show unrelated books.
- 2b. The search cannot run. The system shows a retry message and no partial results.
- 2c. A blocked book matches. The system omits it (`UC-ADM-block-content`).
- 2d. A book excluded for this child by a parent's report matches. The system omits it (`BR-parent-report-book`, `UC-PAR-report-book`).
- 5a. The book is already on the child's shelf. The system shows its current category and does not create a request.
- 6a. The child already has a pending request for this book. The system shows that it is pending and does not create a duplicate.
- 7a. Recording the request fails. The system shows an error and creates no request; the child may retry.
- 8a. The parent denies the request. No shelf entry is created. The child is told, in neutral wording (TBD), that the book was not added this time. The request is closed.
- 8b. No parent responds. The request stays pending, and the child sees that it is still waiting. No expiry is defined (see Open Issues).
- 8c. The book is blocked after the request was made but before approval. The system does not add it, and the child is told the book is no longer available.
- 9a. Adding the book to the shelf fails. The approval is not committed, the parent sees an error, and the parent may retry.
- 9b. The book was added to the shelf by another route (for example, a recommendation the child accepted) before approval. The system does not create a duplicate and records the request as already satisfied.

**Priority:** Medium — `FEAT-manual-search` is in the MVP per `vision-and-scope.md` §4.3.\
**Frequency of Use:** A few times per week per active child (estimate).\
**Business Rules:** `BR-parent-ultimate-say` (parent authority over which books a child may access), `BR-parent-account-linked`, `BR-parent-report-book` (per-child exclusions)

**Associated Information:**

| Property name      | Data type                                                                    | Validation rule                                                            | Security or access concerns                                                                   | Glossary reference   |
|--------------------|------------------------------------------------------------------------------|----------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------|----------------------|
| Keyword            | string                                                                       | required; trimmed; 1–100 characters                                        | Child-entered; used only for this search                                                      | —                    |
| Shelf request      | record: book reference, status, requested at, decided by | status is one of pending, approved, declined, cancelled, already satisfied | Visible to the child and linked parents; never visible to the admin (`BR-admin-limited-view`) | Shelf (`FEAT-shelf`) |
| Requested category | enum: Reading Now, Want to Read, Maybe Later, Finished                       | required when requesting                                                   | Child-set; the parent may see it                                                              | —                    |

Search matches standard catalog fields only. Whether custom tags (`UC-ADM-add-content`) are searchable is open.

**Related Use Cases:** `UC-SHLF-kid-view-shelf` (where an approved book appears); `UC-SHLF-kid-move-book` (after the book is added); `UC-REC-kid-review` (the other route onto the shelf); `UC-ADM-block-content` (removes books from results); `UC-SHLF-parent-remove-book` (a parent may remove the book again later)\
**Assumptions:** Approval applies to one request for one book. It does not approve later requests or other books. A child's approved request is not a standing permission.\
**Open Issues:**
- **Parent-side approval** is `UC-PAR-approve-shelf-request` (steps 8–9 and extensions 8a–8c, 9a–9b of this use case, from the parent's side).
- **No business rule yet.** The approval requirement is not in `business-rules.md`. It should be added there, with its source, before this use case is built.
- **Expiry.** Whether a pending request expires, and after how long, is not defined (8b).
- **Decline.** The wording the child sees, whether a decline reason is given, and whether the child may ask again after a decline are not defined (8a).
- **Category.** The child chooses no category; approval adds the book to Maybe Later (developer, 2026-12-06).
- **Recommendations.** Whether accepted recommendations also need parent approval is not specified. Step 9b assumes they do not.
- **Still planned?** The 2026-09-25 flowchart does not show `FEAT-manual-search`. Confirm it is still in the MVP.

---

## [ADM] Admin Feature Area

_The system admin operates the catalog and the system and receives safety alerts. The admin sees no child's identifying details except in flagged-content review: the admin may see parent credentials and the number of child accounts under each parent, and may look at child-level usage data by internal child ID, never with a name (`BR-admin-limited-view`). `UC-ADM-flag-review` is the one exception for identifying details, with every view recorded. That exception is the team's position (2026-10-26, `KD-admin-flag-review`) and still needs the client's confirmation (`OI-15`). Admin account creation (`UC-ADM-add-admin`) is post-MVP and not written here._

### UC-ADM-add-content: Add a Book to the Seed Catalog

**UC ID and Name:** `UC-ADM-add-content`: Add a Book to the Seed Catalog\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A System Admin\
**Secondary Actors:** none\
**Trigger:** The admin taps "Add Book" in catalog management.\
**Description:** An admin adds one book, with its tags, to the seed catalog so the recommender can offer it. Bulk loading of the curated seed catalog (`BookBuddies_Seed_Catalog.xlsx`, 134 tagged books) is a separate hand-run import (`SI-book-dataset`, `KD-catalog-import-offline`) and is not covered here; the catalog is structured so it can later grow to thousands of titles through Open Library without being rebuilt (client answers 2026-10-28, Q11). This corresponds to `FEAT-book-tagging` and `FR-ADM-catalog`.

**Preconditions:**

- PRE-1. The admin is logged in with the admin role.

**Postconditions:**

- POST-1. The book is in the catalog with all its tags saved.
- POST-2. The book is saved as draft, even when it has every required tag. It is eligible for recommendation only after an admin publishes it, which makes it active (`UC-ADM-edit-content` POST-2).
- POST-3. The add is recorded in the audit log with the admin, the book's internal book ID and the time (architecture §8.2.9).

**Main Success Scenario:**

1. The admin taps "Add Book."
2. The system displays the book form: title, author, year, ISBN with a "This book has no ISBN" checkbox, tag fields for genre, subjects, mood, format, length, suggested age min, suggested age max, reading challenge and an optional reading level, and a custom tag field that offers the existing custom tags and lets the admin type a new one.
3. The admin enters the book's details (the system assigns an internal book ID on save), chooses standard tags, and adds custom tags by choosing an existing custom tag or typing a new one.
4. The system validates the required fields, checks each standard tag value against its approved list, and normalizes each custom tag (trims spaces and ignores letter case).
5. The system checks that the book is not already in the catalog: no book, in any status, has the same ISBN, or the same title and author (ignoring letter case, extra spaces, accents and punctuation).
6. The system saves the book as draft and records the add in the audit log.
7. The system shows the book in the catalog list. Use case ends.

**Extensions:**

- 1a. The user is not an admin. The system refuses the request and shows nothing.
- 3a. The admin cancels. No book is saved.
- 4a. A required field is empty. The system shows an inline error and returns to step 3.
- 4b. A standard tag value is not on its approved list. The system rejects the value, names the list, and returns to step 3. Custom tags are not checked against the approved list.
- 4c. The year is not a four-digit year, is in the future, the suggested age min is greater than the suggested age max, or a given reading level is not on an accepted scale. The system shows an inline error and returns to step 3.
- 4d. A new custom tag matches an existing custom tag after normalization (for example, "Friend" and "friends" if the normalization treats them as one). The system offers the existing tag instead of creating a new one.
- 4e. A custom tag is empty or longer than the length limit (team proposal: 30 characters). The system shows an inline error and returns to step 3.
- 4f. The ISBN is not a valid ISBN-10 or ISBN-13. The system shows an inline error and returns to step 3.
- 4g. More custom tags are given than the limit (team proposal: 10). The system shows an inline error and returns to step 3.
- 4h. The admin leaves the ISBN empty without ticking "This book has no ISBN", or fills in the ISBN and ticks the box. The system shows an inline error and returns to step 3.
- 4i. A suggested age is outside 0 to 21 (team proposal). The system shows a warning, not an error, and the admin may save anyway. An age range never rejects a book.
- 5a. A matching book already exists, whatever its status, including a blocked book. The system shows the existing entry and offers to open it instead. No new record is created.
- 6a. Saving fails. The system shows an error and saves nothing; no partial book and no audit entry is left behind.

**Priority:** Medium — `FEAT-book-tagging` is in the MVP per `vision-and-scope.md` v0.4. The seed-catalog source is settled (the client's curated 134-book spreadsheet, Q11); the approved tag lists are agreed in `design/adm-field-values.md` (`OI-42`).\
**Frequency of Use:** Occasional; the 134-book seed catalog is loaded by the import script, not through this use case.\
**Business Rules:** None in `business-rules.md` governs catalog content directly. Age-appropriate catalog content is required by `SAF-child-content` in the SRS.

**Associated Information:**

| Property name       | Data type                    | Validation rule                                                                                                                                                                                                    | Security or access concerns                                                                                                        | Glossary reference |
|---------------------|------------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------|--------------------|
| Title               | string                       | required                                                                                                                                                                                                           | Admin-set; visible to children and parents                                                                                         | Seed Catalog       |
| Author              | string                       | required                                                                                                                                                                                                           | Admin-set; visible to children and parents                                                                                         | Seed Catalog       |
| Year                | integer                      | required; the year the book came out; a four-digit year, not in the future (team proposal)                                                                                                                         | Admin-set; visible to children and parents                                                                                         | —                  |
| Genre (one or more) | list of enums                | required; at least one; each value from the approved genre list (`design/adm-field-values.md`)                                                                                                   | Admin-set; used by the recommender                                                                                                 | —                  |
| Subjects            | list of enums                | optional; each value from the approved subject list (`design/adm-field-values.md`)                                                                                                               | Admin-set; used by the recommender                                                                                                 | —                  |
| Mood (one or more)  | list of enums                | required; at least one; each value from the approved mood list (`design/adm-field-values.md`)                                                                                                    | Admin-set; used by the recommender                                                                                                 | —                  |
| Format              | enum                         | required; one value from the approved format list (`design/adm-field-values.md`)                                                                                                                                                | Admin-set; used by the recommender                                                                                                 | —                  |
| Length              | string                       | required; one value from the approved length list (`design/adm-field-values.md`)                                                                                                    | Admin-set; used by the recommender                                                                                                 | —                  |
| Suggested age min   | integer                      | required; a whole number; not greater than suggested age max; a value outside 0 to 21 is a warning only (4i, team proposal)                                                                                        | Admin-set; used by the recommender                                                                                                 | —                  |
| Suggested age max   | integer                      | required; a whole number; not less than suggested age min                                                                                                                                                          | Admin-set; used by the recommender                                                                                                 | —                  |
| Reading challenge   | enum                         | required; one value from the approved reading challenge list (`design/adm-field-values.md`)                                                                                                                              | Admin-set; used by the recommender                                                                                                 | —                  |
| Reading level       | string                       | optional; if given, a value on an accepted scale (Lexile, AR/ATOS, DRA, Guided Reading Level, or a grade-level range)                                                                                              | Admin-set; used by the recommender as a difficulty input (`BR-reading-level-proxy`); never shown to children (`BR-kid-no-metrics`) | Reading Level      |
| Custom tags         | list of strings              | optional; each entry trimmed and case-normalized; 1–30 characters; at most 10 per book (team proposal); must not duplicate an existing custom tag (team proposal)                                                  | Admin-created; shared across the catalog; whether children see them is TBD                                                         | —                  |
| ISBN                | string                       | optional, but the admin must tick "This book has no ISBN" to leave it empty (4h); a valid ISBN-10 or ISBN-13 when given (team proposal)                                                                            | Admin-set; used for external matching                                                                                              | —                  |
| Internal book ID    | opaque identifier            | system-generated; unique; never reused; the key every other record uses                                                                                                                                            | System-set; the ISBN is only for matching to outside records                                                                       | —                  |
| Catalog status      | enum: draft, active, blocked | system-set; a new book is always draft and becomes active only when an admin publishes it (`UC-ADM-edit-content`); only active books can be recommended (maps to the seed spreadsheet's Status field; mapping TBD) | Admin-visible; see `UC-ADM-block-content`                                                                                          | —                  |

Only the admin role may write catalog data (`SEC-role-authorization`). A failed save leaves the catalog unchanged.

**Related Use Cases:** `UC-ADM-block-content` (the reverse action); `UC-ADM-view-audit-log` (where the add is recorded); `UC-PAR-suggest-book` (requires the book to exist in the catalog); `UC-REC-recommend-quiz-rules` (draws only from active, tagged books)\
**Assumptions:** The seed catalog is loaded in bulk from the client's spreadsheet, and the spreadsheet's "Kid Testing Reaction" column is test-profile data, not catalog data (Q11). This use case handles single additions and corrections of new entries only. Custom tags are free-form labels for the admin's own use. They are shared across the catalog, they do not replace standard tags, and the rules engine does not use them unless the client says so.\
**Open Issues:**
- The source is now the curated seed spreadsheet (`OI-1` resolved by the client, Q11), and the team agreed the approved tag lists on 2026-11-17 (`design/adm-field-values.md`; the client confirms them in `OI-42`). How its Status values map to draft, active and blocked is not specified.
- Whether custom tags such as "Cute," "Scary but Warming," and "Friends" are shown to children, used by the rules-based recommender, or used only for admin browsing is not specified.
- Who may create custom tags, rename them, or delete them is not specified. This use case allows any admin to create one.
- The normalization rule (case, spacing, and whether plurals such as "Friend" and "Friends" are merged) and the 30-character limit are team proposals that need client input.
- Editing an existing book's details and tags is `UC-ADM-edit-content`.
- Whether ISBN is required for de-duplication is a team proposal. The form makes the admin tick "This book has no ISBN" to leave it empty (team decision 2026-11-17).
- A new book is always saved as draft and goes live only when an admin publishes it (team decision 2026-11-17, `OI-43`; client to confirm).

---

### UC-ADM-edit-content: Edit a Catalog Book

**UC ID and Name:** `UC-ADM-edit-content`: Edit a Catalog Book\
**Created By:** _Claude_\
**Date Created:** _2026-10-26_\
**Primary Actor:** A System Admin\
**Secondary Actors:** none\
**Trigger:** The admin opens a book in catalog management and taps "Edit."\
**Description:** An admin corrects or completes a catalog book's details and tags, whether it came from the bulk import or from `UC-ADM-add-content`. Publishing a draft book, once it has all its required tags, is how it becomes recommendable. This corresponds to `FEAT-admin-catalog` and `FEAT-book-tagging`.

**Preconditions:**

- PRE-1. The admin is logged in with the admin role.
- PRE-2. The book exists in the catalog.

**Postconditions:**

- POST-1. The book's details and tags are the edited values, with the admin and the time recorded.
- POST-2. A draft book becomes active only when the admin explicitly publishes it with all required tags. Saving an active book normally requires all required tags. If a required tag is missing, the active book returns to draft only after the admin confirms (4c). A blocked book stays blocked. Saving an edit changes the status in no other way.
- POST-3. Shelf entries, ratings and per-child exclusions that refer to the book are unchanged; they refer to the book, not to its details.
- POST-4. The edit is recorded in the audit log (architecture §8.2.9).

**Main Success Scenario:**

1. The admin opens a book and taps "Edit."
2. The system displays the same form as `UC-ADM-add-content`, filled in with the book's current title, author, year, ISBN, standard tags (genre, subjects, mood, format, length, suggested ages, reading challenge and reading level) and custom tags, and shows its status.
3. The admin changes one or more values and, for a draft book with all required tags, may choose "Publish".
4. The system validates the required base fields and every supplied tag as in `UC-ADM-add-content` steps 4–5, and checks for duplicates. A draft or blocked book can be saved with missing required tags. An ordinary Save of an active book requires all required tags (see 4c), and Publish requires all required tags (see 4d).
5. The system saves the changes and sets the status by POST-2 if the admin chose "Publish" or confirmed a return to draft.
6. The system shows the updated book and its status. Use case ends.

**Extensions:**

- 3a. The admin cancels. No change.
- 4a. A value fails validation. The system shows the error as in `UC-ADM-add-content` 4a–4e and returns to step 3.
- 4b. The changed title and author, or the ISBN, now match another catalog book. The system shows that book and does not save; merging duplicates is not covered.
- 4c. The edit removes a required tag from an active book. The system warns that the book will return to draft and stop appearing in recommendations and search until all required tags are supplied and the admin publishes it again, and asks the admin to confirm.
- 5a. Another admin changed the book after this form was opened. The system shows the newer values and does not overwrite them; the admin may edit again.
- 4d. The admin chooses "Publish" on a book that lacks a required tag. The system names the missing tags, does not publish, and returns to step 3.
- 5b. Saving fails. The book is unchanged; the system shows an error and the admin may retry.

**Priority:** Medium — imported data will need correcting, and draft books cannot be recommended until an admin publishes them.\
**Frequency of Use:** Occasional; heavier just after the seed import.\
**Business Rules:** None in `business-rules.md` governs catalog content directly. Age-appropriate catalog content is required by `SAF-child-content` in the SRS.

**Associated Information:**

Fields and validation are those of `UC-ADM-add-content`, plus:

| Property name   | Data type                      | Validation rule | Security or access concerns | Glossary reference |
|-----------------|--------------------------------|-----------------|-----------------------------|--------------------|
| Last edited by  | reference to the admin account | system-set      | Admin-visible only          | —                  |
| Last edited at  | timestamp                      | system-set      | Admin-visible only          | —                  |

A change to a book's tags affects only future recommendations. Batches already generated are not recomputed.

**Related Use Cases:** `UC-ADM-add-content` (the form and its rules); `UC-ADM-block-content` and `UC-ADM-unblock-content` (the other status changes); `UC-ADM-view-audit-log` (where edits are recorded)\
**Assumptions:** A book becomes active only through "Publish" here, never automatically and never at add; a book with a missing required tag cannot be published. Editing a blocked book does not unblock it. The internal book ID never changes.\
**Open Issues:**
- `OI-93` asks whether the next catalog import may overwrite an admin's edits (`KD-catalog-import-offline`).
- Renaming or deleting a custom tag across the whole catalog is not covered (`UC-ADM-add-content` Open Issues).

---

### UC-ADM-block-content: Block a Catalog Book

**UC ID and Name:** `UC-ADM-block-content`: Block a Catalog Book\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A System Admin\
**Secondary Actors:** none\
**Trigger:** The admin opens the list of reported books, or taps "Block book" on a catalog book.\
**Description:** An admin removes a catalog book from every child's view and from every recommendation list. This is the admin's content-safety control under `SAF-child-content`. Parents' reports (`UC-PAR-report-book`) arrive in a list of reported books, where the admin can block a book or discard its reports with one tap and a confirmation. The admin may also open any book in the catalog and block it without going through the list. If a single report looks false, the admin can warn that parent not to send false reports. Blocking removes the book from every shelf but keeps ratings, finish confirmations and finish notes, so unblocking loses only the shelf entries.

**Preconditions:**

- PRE-1. The admin is logged in with the admin role.
- PRE-2. The book exists in the catalog and is not already blocked.
- PRE-3. For the list path, at least one open report exists for the book.

**Postconditions:**

- POST-1. If blocked: the book's status is blocked, with the reason, the admin, and the time recorded.
- POST-2. If blocked: the book does not appear in any recommendation, quiz result, or keyword search result (`FEAT-manual-search`), and is removed from every child's recommendation list.
- POST-3. If blocked: every shelf entry for the book is removed. Ratings, finish confirmations and finish notes are kept.
- POST-4. If blocked from the list: every open report for the book is marked blocked.
- POST-5. If discarded: the open reports for the book are marked discarded and the book stays in the catalog. The per-child exclusions that parents created are not changed.
- POST-6. If a parent was warned: that report is marked discarded, the parent has an in-app warning, and the book's other reports are unchanged.

**Main Success Scenario:**

1. The admin opens the list of reported books.
2. The system displays every book with at least one open report, newest first. Each row shows the title, the number of open reports, and the reasons given. It shows no child or parent name.
3. The admin selects a book and reads its reports: the reasons and opaque account references. Showing comments is pending `OI-57`.
4. The admin taps "Block book" on the row or on the book's page.
5. The system tells the admin that blocking removes it from every shelf (ratings and finish notes are kept), shows how many shelf entries are affected, and asks the admin to choose a reason and confirm.
6. The admin chooses a reason and confirms.
7. The system sets the book to blocked, removes it from recommendation lists and search results, removes the shelf entries, and marks the book's open reports as blocked, in one save.
8. The system shows the book as blocked and returns the admin to the list. Use case ends.

**Extensions:**

- 1a. The admin does not use the list and opens a book in the catalog instead. The admin taps "Block book" there. The flow continues at step 5, with no report to mark, and the list is not changed.
- 2a. There are no open reports. The system shows an empty-list message.
- 3a. The admin judges one report to be false and taps "Warn parent" on it. The system asks the admin to confirm. On confirm, the system sends that parent an in-app warning that false reports are not allowed and may lead to the account being suspended, marks that report discarded, and returns the admin to the book's other reports. If the admin cancels, no change is made. The warning does not say whether the book was blocked. Any suspension is a separate, manual choice under `UC-ADM-suspend-parent-account`.
- 4a. The admin taps "Discard reports" instead. The system asks the admin to confirm that the reports do not justify blocking the book. On confirm, the system marks the book's open reports as discarded, keeps the book in the catalog, and returns the admin to the list. If the admin cancels, no change is made. Use case ends.
- 4b. The book is already blocked, for example by another admin. The system shows its status and the recorded reason and marks the open reports blocked; no other change.
- 5a. The admin cancels. No change; the report stays open.
- 6a. No reason is chosen. The system does not allow confirmation.
- 7a. Removing the book from lists or shelves fails part way. The system does not commit the block, shows an error, and the admin may retry. The book is never left half-blocked.
- 7b. A child has the book open when it is blocked. The book is hidden the next time the child's screen loads; the system does not force-close the child's session.

**Priority:** High — this is the admin's safety control over what children see.\
**Frequency of Use:** Rare; only when content is reported or an error is found.\
**Business Rules:** `BR-parent-report-book` (the list of reported books); required by `SAF-child-content` in the SRS.

**Associated Information:**

| Property name        | Data type                                                                   | Validation rule                                                                             | Security or access concerns                                                                                     | Glossary reference |
|----------------------|-----------------------------------------------------------------------------|---------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------|--------------------|
| Catalog status       | enum: draft, active, blocked                                                | required; changed only by this use case or its reverse                                      | Admin-visible only                                                                                              | —                  |
| Block reason         | enum: age-inappropriate, content concern, data error, other (team proposal) | required when blocking                                                                      | Admin-visible only; never shown to children                                                                     | —                  |
| Blocked by           | reference to the admin account                                              | system-set                                                                                  | Admin-visible only                                                                                              | —                  |
| Blocked at           | timestamp                                                                   | system-set                                                                                  | Admin-visible only                                                                                              | —                  |
| Reported book        | catalog book with its open reports                                          | system-set; one row per book, not per report                                                | Admin-only; no child or parent name; account references are opaque (`BR-admin-limited-view`)                    | —                  |
| Report status        | enum: open, blocked, discarded                                              | set only by blocking, discarding, or warning, each with confirmation                        | Admin-visible; a discarded report does not undo any parent's per-child exclusion                                | —                  |
| False-report warning | in-app message                                                              | sent only by the admin, one report at a time; fixed wording; never names the book's outcome | Visible to the reporting parent only; the admin sees the account only as an opaque reference                    | —                  |
| Affected counts      | integers: shelf entries                                        | system-computed before confirmation                                                         | Admin-only; shown only as numbers, never the child's content                                                    | —                  |

**Related Use Cases:** `UC-PAR-report-book` (creates the reports in the list); `UC-ADM-suspend-parent-account` (the admin's manual punishment for a repeated false report); `UC-ADM-add-content` (the book was added there); `UC-SHLF-kid-view-shelf` and `UC-SHLF-parent-view-shelf` (how a blocked book appears); `UC-SHLF-kid-rate-book` (ratings are kept when a book is blocked); `UC-REC-recommend-quiz-rules` (no longer offers blocked books)\
**Assumptions:** Blocking is reversed by `UC-ADM-unblock-content`, which does not bring back the shelf entries the block removed. Discarding a report closes it in the list only; it does not give the book back to the child it was reported for. Neither the child nor the parent is told when a block removes a book from a shelf. The rating, finish confirmation and note that a block keeps are not shown in the parent's shelf view, because the shelf entry is gone (`UC-SHLF-parent-view-shelf`, `OI-41`). The reporting parent is not told whether a report was acted on, except for the false-report warning.\
**Open Issues:**
- The reason list is a team proposal and needs client input.
- `OI-24` (keeping a flagged reflection on a block) no longer applies, because reflections were removed on 2026-10-28; a flagged parent note is not tied to a book.
- Unblocking is `UC-ADM-unblock-content`.
- When a Sub Parent's report is warned about, whether the Main Parent also gets the warning is not specified.
- The warning's exact wording and whether a count of warnings leads to suspension are not specified.

---

### UC-ADM-unblock-content: Unblock a Catalog Book

**UC ID and Name:** `UC-ADM-unblock-content`: Unblock a Catalog Book\
**Created By:** _Claude_\
**Date Created:** _2026-10-26_\
**Primary Actor:** A System Admin\
**Secondary Actors:** none\
**Trigger:** The admin opens the list of blocked books and taps "Unblock" on one.\
**Description:** An admin reverses a block, for example one made in error, so the book can be recommended and found in search again once it is published. Unblocking does not bring back what the block deleted, and it never overrides a parent's per-child exclusion. This is the reverse of `UC-ADM-block-content` and corresponds to `FEAT-admin-catalog`.

**Preconditions:**

- PRE-1. The admin is logged in with the admin role.
- PRE-2. The book exists in the catalog and is blocked.

**Postconditions:**

- POST-1. The book's status is draft, with the reason, the admin and the time recorded. The block's own record is kept.
- POST-2. Once an admin publishes the book again, it can appear in new recommendations and search results, except for children with a per-child exclusion for it (`BR-parent-report-book`).
- POST-3. The shelf entries the block removed stay removed; ratings, finish confirmations and finish notes were never deleted and are still there, and the reports it closed stay closed.
- POST-4. Dangerous content list entries made when the book was blocked are unchanged.

**Main Success Scenario:**

1. The admin opens the list of blocked books.
2. The system lists the blocked books, newest first, each with its title, block reason and block date.
3. The admin selects a book and taps "Unblock."
4. The system states what unblocking does and does not do (POST-2 and POST-3), and asks for a reason and confirmation.
5. The admin chooses a reason and confirms.
6. The system sets the book's status and records the unblock, in one save.
7. The system shows the book as draft and returns to the list. Use case ends.

**Extensions:**

- 2a. No book is blocked. The system shows an empty-list message.
- 5a. The admin cancels. No change.
- 5b. No reason is chosen. The system does not allow confirmation.
- 6a. Another admin unblocked the book first. The system shows its current status and makes no change.
- 6b. Saving fails. The book stays blocked; the system shows an error and the admin may retry.

**Priority:** Low — corrects an admin error; children are safe while a book stays blocked.\
**Frequency of Use:** Rare.\
**Business Rules:** `BR-parent-report-book` (per-child exclusions survive an unblock)

**Associated Information:**

| Property name  | Data type                                                | Validation rule        | Security or access concerns              | Glossary reference |
|----------------|----------------------------------------------------------|------------------------|------------------------------------------|--------------------|
| Unblock reason | enum: blocked in error, content re-reviewed, other (team proposal) | required when unblocking | Admin-visible only                 | —                  |
| Unblocked by   | reference to the admin account                           | system-set             | Admin-visible only                       | —                  |
| Unblocked at   | timestamp                                                | system-set             | Admin-visible only                       | —                  |

**Related Use Cases:** `UC-ADM-block-content` (the reverse); `UC-ADM-edit-content` (publishing the book again); `UC-REC-recommend-quiz-rules` and `UC-SHLF-manual-search` (offer the book again once it is active)\
**Assumptions:** No parent or child is told about an unblock, as no one is told about a block (`BR-parent-report-book`).\
**Open Issues:**
- The reason list is a team proposal.
- Whether a book blocked because of parent reports may be unblocked at all, and whether anyone else must agree, is not specified.

---

### UC-ADM-suspend-account: Suspend a Child Account

**UC ID and Name:** `UC-ADM-suspend-account`: Suspend a Child Account\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A System Admin\
**Secondary Actors:** A Parent (is notified of the suspension)\
**Trigger:** The admin taps "Suspend account" on a child account.\
**Description:** An admin suspends a child's account so the child can no longer sign in or request recommendations, while keeping the account's data. The admin has the authority to suspend accounts (team decision, 2026-10-26: the client is, in practice, the system admin). The suspension that follows a flagged parent note is covered by `UC-ADM-flag-review`; this use case is a suspension on any other ground. The automatic 24-hour review suspension was dropped by the client (answers 2026-10-28, Q10) and is not part of the product.

**Preconditions:**

- PRE-1. The admin is logged in with the admin role.
- PRE-2. The child account exists and is not suspended on its own. It may be suspended with its Main Parent (`UC-ADM-suspend-parent-account`); it then carries both suspensions (`OI-47`).

**Postconditions:**

- POST-1. The child account's status is suspended, with the reason, the admin, and the time recorded.
- POST-2. The child cannot start a child session or request recommendations while suspended.
- POST-3. The child's data is kept; suspension does not delete anything.
- POST-4. The parent has been notified that the account is suspended.

**Main Success Scenario:**

1. The admin finds the account by its account reference, or by the parent's name, username or email. The admin does not see the child's name, age, or grade (`BR-admin-limited-view`).
2. The admin taps "Suspend account."
3. The system asks the admin to choose a reason and to confirm.
4. The admin chooses a reason and confirms.
5. The system sets the account to suspended and ends the child's active sessions.
6. The system notifies the parent in-app that the account is suspended.
7. The system shows the account as suspended to the admin. Use case ends.

**Extensions:**

- 1a. No account matches the reference. The system shows a not-found message.
- 2a. The account is already suspended on its own. The system shows its status; no change.
- 4a. The admin cancels. No change.
- 5a. Ending active sessions fails. The suspension is kept, because blocking new sign-ins is the control that matters. The system retries ending the sessions and shows the admin that retry is pending.
- 6a. The parent notification cannot be sent. The system retries it and keeps the suspension in place.

**Priority:** Medium — the admin's authority is settled; the list of grounds is still a team proposal (see Open Issues).\
**Frequency of Use:** Rare.\
**Business Rules:** `BR-admin-limited-view`

**Associated Information:**

| Property name     | Data type                                                                              | Validation rule                                        | Security or access concerns                             | Glossary reference |
|-------------------|----------------------------------------------------------------------------------------|--------------------------------------------------------|---------------------------------------------------------|--------------------|
| Account status    | enum: active, suspended                                                                | required; changed only by this use case or its reverse | Admin-visible; parent-visible                           | —                  |
| Suspension reason | enum: safety flag, multiple spam reports, other (team proposal) | required when suspending                               | Admin-visible; parent-visible                           | —                  |
| Account reference | opaque identifier                                                                      | required; never derived from the child's name          | Admin-visible; the only child identifier the admin sees | —                  |

**Related Use Cases:** `UC-ADM-reinstate-account` (the reverse action); `UC-ADM-flag-review` (the suspension that follows a flagged parent note); `UC-ADM-block-content` (the other admin control); `UC-REC-parent-review` (a suspended child receives no recommendations)\
**Assumptions:** Suspension is not deletion; the child's data stays on record. Reinstatement is `UC-ADM-reinstate-account`.\
**Open Issues:**
- **Grounds:** The reason list is a team proposal. "Review non-compliance" was removed with the 24-hour review rule (client answers 2026-10-28, Q10).
- **Parent accounts:** suspending a parent account, for example for repeated false reports, is `UC-ADM-suspend-parent-account`.
- **Notification channel:** in-app only. The 2026-09-24 notes rule out SMS and push for the web app (`client-interview-2026-09-24.md` §5; `CI-in-app-alerts`).

---

### UC-ADM-suspend-parent-account: Suspend a Parent Account

**UC ID and Name:** `UC-ADM-suspend-parent-account`: Suspend a Parent Account\
**Created By:** _Claude_\
**Date Created:** _2026-10-26_\
**Primary Actor:** A System Admin\
**Secondary Actors:** A Parent (the suspended Main or Sub Parent, who is notified); the family's other parent, if any (is notified, and is suspended too when the Main Parent is suspended)\
**Trigger:** The admin taps "Suspend parent account" on a parent account, usually from a reported book after warning that parent about false reports (`UC-ADM-block-content` 3a).\
**Description:** An admin suspends a Main or Sub Parent account so that parent can no longer sign in, for example after repeated false book reports, which `BR-parent-report-book` says may be punished. The admin has the authority to suspend accounts (team decision 2026-10-26). Suspending the Main Parent also suspends the family's child accounts and its Sub Parent, if any; suspending a Sub Parent suspends only that Sub Parent (team decision 2026-12-02, `OI-47`). This corresponds to `FEAT-parent-book-report`.

**Preconditions:**

- PRE-1. The admin is logged in with the admin role.
- PRE-2. The parent account exists and is not suspended on its own. A Sub Parent may be suspended with their Main Parent; they then carry both suspensions (`OI-47`).

**Postconditions:**

- POST-1. The parent account's status is suspended, with the reason, the admin and the time recorded.
- POST-2. The parent's sessions are ended, and the parent cannot sign in while suspended.
- POST-3. If the suspended parent is the Main Parent, every child account in the family and the Sub Parent, if any, are suspended too, each recorded as suspended with the Main Parent, and their sessions are ended. An account already suspended on its own carries both suspensions and stays suspended until both are lifted. If it is a Sub Parent, the family's child accounts and the Main Parent are unchanged. No account's data is deleted.
- POST-4. The suspended parent, and the family's other parent if there is one, have an in-app notice. The suspended parent's notice is shown on their next sign-in attempt, and so is the Sub Parent's when the Sub Parent was suspended with the Main Parent.
- POST-5. The suspension is recorded in the audit log (architecture §8.2.9).

**Main Success Scenario:**

1. The admin finds the parent account by its account reference, or by the parent's name, username or email (`BR-admin-limited-view`).
2. The system shows the account's status, whether it is a Main or Sub Parent, the number of child accounts in the family, and the false-report warnings already sent to it.
3. The admin taps "Suspend parent account."
4. The system asks the admin to choose a reason and confirm, and states which accounts will be suspended: for a Main Parent, the family's child accounts and Sub Parent too; for a Sub Parent, only that account.
5. The admin chooses a reason and confirms.
6. The system sets the parent account, and for a Main Parent the family's other accounts (POST-3), to suspended and ends their sessions, in one save, and records the suspension.
7. The system creates the in-app notices, in the same save as step 6.
8. The system shows the account as suspended to the admin. Use case ends.

**Extensions:**

- 1a. No account matches. The system shows a not-found message.
- 2a. The account is already suspended on its own. The system shows its status; no change.
- 4a. The parent is the Main Parent. The system warns the admin that every child account in the family, and the Sub Parent if there is one, will be suspended too and no one in the family will be able to sign in until the Main Parent is reinstated; the admin must confirm again (team proposal).
- 5a. The admin cancels. No change.
- 5b. No reason is chosen. The system does not allow confirmation.
- 6a. Saving fails, whether saving the suspension, ending a session or saving a notice. Every account stays active, no session is ended and no notice is created; the system shows an error and the admin may retry.

**Priority:** Low — the punishment for repeated false reports; reports are rare.\
**Frequency of Use:** Rare.\
**Business Rules:** `BR-parent-report-book` (false reports may be punished), `BR-admin-limited-view`, `BR-parent-account-structure`

**Associated Information:**

| Property name     | Data type                                                       | Validation rule                                   | Security or access concerns                                        | Glossary reference |
|-------------------|-----------------------------------------------------------------|---------------------------------------------------|--------------------------------------------------------------------|--------------------|
| Account status    | enum: active, suspended                                         | changed only by this use case and `UC-ADM-reinstate-account` | Admin-visible; visible to the family's parents          | —                  |
| Suspension reason | enum: repeated false reports, misuse, other (team proposal)     | required when suspending                          | Admin-visible; shown to the suspended parent                       | —                  |
| Warning history   | count and dates of false-report warnings                        | system-computed from `UC-ADM-block-content` 3a    | Admin-visible only                                                 | —                  |

**Related Use Cases:** `UC-ADM-block-content` (the false-report warning that usually comes first); `UC-PAR-report-book` (the reports); `UC-ADM-reinstate-account` (the reverse); `UC-ADM-suspend-account` (suspends a child account instead)\
**Assumptions:** A Sub Parent's suspension does not affect the Main Parent or the children. Safety flags already raised still reach the admin while a family is suspended.\
**Open Issues:**
- **Children while a parent is suspended (answered 2026-12-02, team decision, `OI-47`).** Suspending the Main Parent suspends the family's children and Sub Parent; suspending a Sub Parent does not.
- How many false reports justify a suspension, and whether the admin must warn first, is not specified (`UC-ADM-block-content` Open Issues).

---

### UC-ADM-reinstate-account: Reinstate a Suspended Account

**UC ID and Name:** `UC-ADM-reinstate-account`: Reinstate a Suspended Account\
**Created By:** _Claude_\
**Date Created:** _2026-10-26_\
**Primary Actor:** A System Admin\
**Secondary Actors:** A Parent (is notified of the reinstatement)\
**Trigger:** The admin taps "Reinstate account" on a suspended child or parent account.\
**Description:** An admin ends a suspension, so the child or parent can sign in and use BookBuddies again with the same account and data. This is the reverse of `UC-ADM-suspend-account`, of the suspension in `UC-ADM-flag-review`, and of `UC-ADM-suspend-parent-account`, and corresponds to `FEAT-flag-review`. Reinstating a Main Parent also reinstates the child and Sub Parent accounts suspended with it. An account can carry both its own suspension and the one with its Main Parent, and is active again only when both are lifted; while the Main Parent is suspended, no other account in the family can be reinstated (team decision 2026-12-02, `OI-47`).

**Preconditions:**

- PRE-1. The admin is logged in with the admin role.
- PRE-2. The child or parent account exists and is suspended. A child account whose consent the parent revoked is not suspended and cannot be reinstated here (`UC-PAR-revoke-consent`).

**Postconditions:**

- POST-1. The account's status is active, with the reason, the admin and the time recorded. The suspension's own record is kept.
- POST-2. The child or parent can sign in with their existing username and password.
- POST-3. The family's parents have an in-app notice that the account is active again.
- POST-4. Any dangerous content list entry from the suspension is unchanged.
- POST-5. For a Main Parent, every account suspended with it by `UC-ADM-suspend-parent-account` is active again, with the reinstatement recorded for each, unless it also carries its own suspension; that account stays suspended until its own suspension is lifted.

**Main Success Scenario:**

1. The admin finds the account by its account reference, or by the parent's name, username or email. For a child account, the admin does not see the child's name, age or grade (`BR-admin-limited-view`).
2. The system shows the account status, the suspension reason and its date.
3. The admin taps "Reinstate account."
4. The system asks the admin to choose a reason and confirm.
5. The admin chooses a reason and confirms.
6. The system sets the account, and for a Main Parent the accounts suspended with it (POST-5), to active in one save, and records the reinstatement.
7. The system notifies the family's parents in-app.
8. The system shows the account as active to the admin. Use case ends.

**Extensions:**

- 1a. No account matches. The system shows a not-found message.
- 2a. The account is not suspended. The system shows its status and does not offer "Reinstate account."
- 2b. The suspension came from `UC-ADM-flag-review` with the content marked as breaking the law and for escalation. The system warns the admin that the escalation is still marked open (`OI-18`) and asks for a second confirmation (team proposal).
- 2c. The account is a child or Sub Parent account whose Main Parent is suspended, whether or not it also carries its own suspension. The system shows that the account can be reinstated only after the Main Parent is, and does not offer "Reinstate account" for it (team decision 2026-12-02, `OI-47`).
- 5a. The admin cancels. No change.
- 5b. No reason is chosen. The system does not allow confirmation.
- 6a. Saving fails, including saving the parent notices. The account stays suspended; the system shows an error and the admin may retry.

**Priority:** Medium — without it, any suspension is permanent.\
**Frequency of Use:** Rare.\
**Business Rules:** `BR-admin-limited-view`

**Associated Information:**

| Property name        | Data type                                                       | Validation rule              | Security or access concerns     | Glossary reference |
|----------------------|-----------------------------------------------------------------|------------------------------|---------------------------------|--------------------|
| Account status       | enum: active, suspended                                         | changed only by `UC-ADM-suspend-account`, `UC-ADM-flag-review`, `UC-ADM-suspend-parent-account` and this use case | Admin-visible; parent-visible | —                  |
| Reinstatement reason | enum: suspension in error, issue resolved with the parent, other (team proposal) | required | Admin-visible; parent-visible     | —                  |

**Related Use Cases:** `UC-ADM-suspend-account`, `UC-ADM-flag-review` and `UC-ADM-suspend-parent-account` (the suspensions this reverses); `UC-PAR-revoke-consent` (a different state the admin cannot reverse)\
**Assumptions:** Reinstatement keeps the account's existing password. For a child, a parent who wants a new one resets it (`OI-26`).\
**Open Issues:**
- Whether a parent can ask for reinstatement in the app, and whether the admin must speak with the parent first, is not specified.
- The reason list is a team proposal.

---

### UC-ADM-view-recommender-stats: View Recommender Statistics

**UC ID and Name:** `UC-ADM-view-recommender-stats`: View Recommender Statistics\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A System Admin\
**Secondary Actors:** none\
**Trigger:** The admin opens the recommender statistics page.\
**Description:** An admin sees aggregate figures on how the recommender is performing, such as how many quiz requests were made, how often recommendations were accepted, deferred, or declined, and the V1 rating measures: the share of weekly check-in notifications that led to a rating within 7 days (client target 30% or more) and the share of active families who rated at least one book in the past 30 days (target 30% or more) (client answers 2026-10-28, Q14). The admin sees totals only, never a per-child row. The rest of the contents are not yet decided (SRS §7.3).

**Preconditions:**

- PRE-1. The admin is logged in with the admin role.

**Postconditions:**

- POST-1. The aggregate figures for the chosen date range have been displayed.
- POST-2. No data has been changed.

**Main Success Scenario:**

1. The admin opens recommender statistics.
2. The system selects the last 30 days as the default date range (team proposal).
3. The system computes the aggregate figures from stored requests and reactions.
4. The system displays each figure with its date range.
5. The admin changes the date range, and the system recomputes the figures. Use case ends when the admin leaves the page.

**Extensions:**

- 3a. There is no data in the date range. The system shows an empty-state message, not zeros presented as results.
- 3b. A figure would describe fewer than 5 children (team proposal for a small-cell threshold). The system shows "not enough data" for that figure, so a single child cannot be identified from it.
- 3c. The computation fails. The system shows an error and no partial figures.
- 5a. The admin enters an invalid range, such as an end date before the start date. The system rejects it and keeps the previous range.

**Priority:** Low — useful for the team and client, not needed for a child or parent to use the product.\
**Frequency of Use:** Occasional; about once a week per admin (estimate).\
**Business Rules:** `BR-admin-limited-view`

**Associated Information:**

| Property name        | Data type           | Validation rule                                      | Security or access concerns                              | Glossary reference |
|----------------------|---------------------|------------------------------------------------------|----------------------------------------------------------|--------------------|
| Date range           | start and end dates | required; end not before start                       | Admin-only                                               | —                  |
| Aggregate figures    | counts and rates    | each figure must meet the small-cell threshold in 3b | Admin-only; no child identifiers, names, ages, or grades | Recommender        |
| Small-cell threshold | integer             | 5 (team proposal; client to confirm)                 | Not shown to the admin                                   | —                  |

The two rating measures are set by the client (Q14); the rest of the figure list is TBD (SRS §7.3). They are reported from aggregate or de-identified data. The AI-mode figures are post-MVP.

**Related Use Cases:** `UC-ADM-view-usage-stats` (sister page); `UC-REC-recommend-quiz-rules` and `UC-REC-kid-review` (the source of the figures)\
**Assumptions:** The figures are computed from stored data on demand and do not need a live feed.\
**Open Issues:**
- The figure list beyond the two rating measures, and the small-cell threshold, need client input. The notification measure depends on the weekly check-in notification (`FR-NOT-weekly-reminder`).
- Whether book-level figures (for example, how often a book is declined across all children) are acceptable under `BR-admin-limited-view` is undecided.

---

### UC-ADM-view-usage-stats: View Usage Statistics

**UC ID and Name:** `UC-ADM-view-usage-stats`: View Usage Statistics\
**Created By:** _Claude_\
**Date Created:** _2026-10-04_\
**Primary Actor:** A System Admin\
**Secondary Actors:** none\
**Trigger:** The admin opens the usage statistics page.\
**Description:** An admin sees aggregate usage figures for the system, such as the number of parent accounts, the number of child accounts per parent, and how many accounts were active in a period. It also reports the client's V1 engagement measures: day-30 retention (the share of families who return within 30 days of sign-up; target 25% or more) and weekly active families (the share of families with at least one meaningful action in a week: a rating, a shelf save, or a "not for me" response) (client answers 2026-10-28, Q14). The aggregate figures are totals only, from aggregate or de-identified data. They include which reading interests and which favorite books children's profiles hold across all accounts (`UC-REC-kid-onboarding`), as totals; the child lookup never shows one child's interests or favorite books. The admin can also look up one child by internal child ID to see that child's usage data over time (recommendation responses, shelf activity and ratings), never a name or other identifying detail, so the admin can understand how the product is used (client answers 2026-10-28, Q5, Q14). Each lookup is recorded in the audit log. The rest of the contents are not yet decided (SRS §7.3).

**Preconditions:**

- PRE-1. The admin is logged in with the admin role.

**Postconditions:**

- POST-1. The aggregate figures for the chosen date range have been displayed.
- POST-2. No usage or account data has been changed.
- POST-3. Each child lookup has added one entry to the audit log (`UC-ADM-view-audit-log`).

**Main Success Scenario:**

1. The admin opens usage statistics.
2. The system selects the last 30 days as the default date range (team proposal).
3. The system computes the figures from stored account and activity records.
4. The system displays each figure with its date range.
5. The admin changes the date range, and the system recomputes the figures.
6. The admin enters one child's internal child ID in the child lookup.
7. The system checks the ID, records the lookup in the audit log (the admin's account, the child ID and the time), and loads that child's usage data for the date range.
8. The system displays that data under the internal child ID only: recommendation responses (accepted, deferred or declined, with the decline reasons), shelf activity, and ratings, each with its date.
9. The admin returns to the aggregate figures or enters another ID. Use case ends when the admin leaves the page.

**Extensions:**

- 3a. There is no data in the date range. The system shows an empty-state message.
- 3b. A figure would describe fewer than 5 accounts (team proposal). The system shows "not enough data" for that figure.
- 3c. The computation fails. The system shows an error and no partial figures.
- 5a. The admin enters an invalid range. The system rejects it and keeps the previous range.
- 7a. The ID is not in the valid format. The system rejects it and records nothing.
- 7b. No child has that ID, the child's data was deleted (`UC-PAR-delete-child-data`, `UC-PAR-delete-kid-account`, retention), or the parent revoked consent for the child (`UC-PAR-revoke-consent`, which stops all use of the data). The system shows the same "no data for this ID" message in both cases, so the page does not confirm which IDs exist. The lookup is still recorded.
- 7c. The audit entry cannot be written. The system does not show the child's data (the record and the view are one step).
- 8a. The child has no activity in the date range. The system shows an empty-state message.
- 8b. The lookup never shows the child's nickname, avatar, username, age, grade, reading level, parent note or anything about the parent. The small-number rule in 3b does not apply to a single child.

**Priority:** Low — needed for operating the system, not for the child or parent experience.\
**Frequency of Use:** Occasional; about once a week per admin (estimate).\
**Business Rules:** `BR-admin-limited-view` (the admin may see the number of child accounts under each parent and, by internal child ID, a child's usage data, and nothing else about a child)

**Associated Information:**

| Property name         | Data type           | Validation rule                                                | Security or access concerns                       | Glossary reference |
|-----------------------|---------------------|----------------------------------------------------------------|---------------------------------------------------|--------------------|
| Date range            | start and end dates | required; end not before start                                 | Admin-only                                        | —                  |
| Account counts        | integers            | parent accounts overall; child accounts per parent             | Admin-only; parent credentials are not shown here | —                  |
| Active account counts | integers            | a figure below 5 is shown as "not enough data" (team proposal) | Admin-only                                        | —                  |
| Day-30 retention      | percentage          | families who return within 30 days of sign-up, over all families who signed up in the range | Admin-only; aggregate only | —                  |
| Weekly active families | percentage         | families with at least one meaningful action in the week (rating, shelf save, "not for me") | Admin-only; aggregate only | —                  |
| Onboardings completed (team proposal) | integer | children whose reading-profile onboarding (`UC-REC-kid-onboarding`) was completed in the date range; a figure below 5 is shown as "not enough data" | Admin-only; a count only, never which child or when | — |
| Reading interests across accounts (team proposal) | list of interest, count | for each fixed interest, how many children's profiles hold it; a count below 5 is shown as "not enough data" | Admin-only; totals only, never which child | — |
| Favorite books across accounts (team proposal) | list of catalog book, count | for each catalog book, how many children's profiles list it; a count below 5 is shown as "not enough data" | Admin-only; totals only, never which child | — |
| Internal child ID      | opaque identifier  | required for the child lookup; must match the system's ID format                              | Admin-only; never shown with a name; each lookup is audit-logged | —  |
| Child usage data       | records by date    | recommendation responses and decline reasons, shelf activity, ratings; nothing identifying; never the child's onboarding interests or favorite books | Admin-only; shown only under the internal child ID | —  |

**Related Use Cases:** `UC-ADM-view-recommender-stats` (sister page); `UC-ADM-view-audit-log` (shows each child lookup); `UC-PAR-onboarding` and `UC-PAR-create-kid-account` (the source of account records); `UC-REC-kid-onboarding` (the source of the onboardings-completed count)\
**Assumptions:** "Active" means a session in the date range for the general figures; the definition is a team proposal. The V1 measure "weekly active families" is stricter: a rating, a shelf save or a "not for me" response (client answers 2026-10-28, Q14). The admin learns a child's ID from outside this page, for example from a test-profile list or the client's own records; this use case does not list IDs. Usage data is a stored record of what the child did, not child details.\
**Open Issues:**
- The figure list beyond the two measures above, and the definition of "active," need client input.
- The client set targets for two measures (Q14) but said other success metrics may stay open; `vision-and-scope.md` §2.3 records them.
- **Onboardings completed (team proposal, 2026-11-16).** The figure counts completed onboardings in the date range, from the time `UC-REC-kid-onboarding` saved each profile. It is a total only: the admin sees no child, no save time and no profile content. It differs from account sign-ups, because a parent can leave a child's onboarding unsaved (`OI-39`). If a parent's data deletion is followed by a new fill-in (`UC-PAR-delete-child-data`), the child counts at the later save. Needs the client's or team's confirmation that the figure is wanted.
- **Interests and favorite books are totals only (developer, 2026-11-16).** The admin can check which interests and favorite books are common across all accounts, but the child lookup never shows one child's interests or favorites. `BR-admin-limited-view`, `BR-kid-data-stored`, `FR-ADM-child-lookup` and architecture `KD-admin-usage-lookup` were edited to match.
- **Child-level lookup.** `BR-admin-limited-view` allows it, and architecture `KD-admin-usage-lookup` names the path (usage data under an opaque ID, no identifying fields). The client's list of usage data (Q5) is the field list above; whether more is wanted is open.

---

### UC-ADM-view-audit-log: View the Audit Log

**UC ID and Name:** `UC-ADM-view-audit-log`: View the Audit Log\
**Created By:** _Claude_\
**Date Created:** _2026-10-26_\
**Primary Actor:** A System Admin\
**Secondary Actors:** none\
**Trigger:** The admin opens the audit log.\
**Description:** An admin looks up who did what, to which record, and when: for example, who removed a book from a child's shelf, whether a parent was alerted about a flag, or who viewed a flagged child's details. The log is append-only and holds IDs, never child details or parent note text (architecture §8.2.9). It also supports the yearly review the COPPA security program requires (`SEC-coppa-program`). This corresponds to `FEAT-admin-pii-segregation`.

**Preconditions:**

- PRE-1. The admin is logged in with the admin role.

**Postconditions:**

- POST-1. The matching audit entries have been displayed.
- POST-2. No audit entry has been changed or deleted.
- POST-3. The admin's own viewing of the log is recorded in it.

**Main Success Scenario:**

1. The admin opens the audit log.
2. The system shows the last 7 days of entries, newest first (team proposal), each with the time, the actor's account reference and role, the action, and the affected record's reference.
3. The admin filters by date range, action type, actor, or account reference.
4. The system shows the matching entries.
5. The admin opens an entry.
6. The system shows the entry's full record: still IDs and action details only. Use case ends when the admin leaves.

**Extensions:**

- 3a. The date range is invalid, for example an end before the start. The system rejects it and keeps the previous filter.
- 4a. No entry matches. The system shows an empty-state message.
- 4b. Loading fails. The system shows a retry message and no partial list.
- 6a. The entry refers to a record that has since been deleted, such as a deleted child account. The system shows the entry with the reference marked as deleted; the deleted data is not brought back.

**Priority:** Medium — needed to answer "who did this?" and to show alerts were delivered, without reading server logs.\
**Frequency of Use:** Occasional; when something needs explaining, and at each security review.\
**Business Rules:** `BR-admin-limited-view`

**Associated Information:**

| Property name    | Data type                                         | Validation rule                          | Security or access concerns                                                        | Glossary reference |
|------------------|---------------------------------------------------|------------------------------------------|------------------------------------------------------------------------------------|--------------------|
| Audit entry      | record: time, actor reference and role, action, record reference | system-set; append-only; never edited | Admin-only; holds IDs only, never child-identifying fields or parent note text    | —                  |
| Action type      | enum of the actions in architecture §8.2.9        | fixed list                               | —                                                                                  | —                  |
| Filters          | date range, action type, actor, account reference | end not before start                     | Filtering by a child's name is not possible, because names are not in the log | —                  |

Entries carry account references, which the admin resolves to a child only through flagged-content review (`UC-ADM-flag-review`), so the log never becomes a second route to child details (`KD-admin-flag-review`).

**Related Use Cases:** every use case that writes an audit entry, including `UC-SHLF-parent-remove-book`, `UC-PAR-report-book`, `UC-ADM-block-content`, `UC-ADM-edit-content`, `UC-ADM-flag-review`, `UC-ADM-suspend-account`, `UC-ADM-suspend-parent-account`, `UC-PAR-delete-child-data` and `UC-PAR-delete-kid-account`\
**Assumptions:** There is no export of the log in the MVP (team proposal).\
**Open Issues:**
- **Who checks the admin.** The client is, in practice, the only admin, so the person whose actions are logged is the one reading the log. Whether someone else should review admin actions, for example views of child details in flag review, is not specified (`SEC-coppa-program`, `OI-20`).
- The client asked whether a basic access log is appropriate and feasible for V1 (Q5, answers 2026-10-28). This log is that access log: it already records every view of a flagged note and its account details, and records each child-level usage lookup in `UC-ADM-view-usage-stats` (admin account, internal child ID and time).
- How long audit entries are kept is not set; it belongs in the retention policy (`BR-coppa-retention`, `OI-22`).

---

### UC-ADM-flag-review: Review Flagged Parent Notes

**UC ID and Name:** `UC-ADM-flag-review`: Review Flagged Parent Notes\
**Created By:** _Claude_\
**Date Created:** _2026-10-06_\
**Primary Actor:** A System Admin\
**Secondary Actors:** A Parent (is notified if the account is suspended)\
**Trigger:** The admin opens the flagged content list, where a parent note flagged in `UC-PAR-create-kid-account` step 5.1 or `UC-SHLF-par-finish-book` step 8 appears. The list is the admin's alert; no separate alert is stored (team decision 2026-11-27).\
**Description:** An admin views a list of parent notes that the internal word list has flagged, whether entered at child setup or after confirming a finished book, opens an entry to see the note with the matched passages highlighted, and sees enough of the account behind it to judge it. The admin then either suspends the account or unflags the content, and each choice needs a further confirmation. Nothing happens automatically and nothing is sent to an outside party or service (client answers 2026-10-28, Q4 and Q6). **This is the only use case in which `BR-admin-limited-view` does not apply.** For security and safety reasons, the admin sees the child's nickname, internal child ID and account details here, and nowhere else, and every view is recorded. The system holds no real name for the child. This is the team's position (2026-10-26, `KD-admin-flag-review`), for the client to confirm (`OI-15`). A suspension saves the content to a list of dangerous content and notifies the parent. The suspension confirmation asks whether the content breaks only the app's conduct rules or also breaks the law and should be marked for escalation.

**Preconditions:**

- PRE-1. The admin is logged in with the admin role.

**Postconditions:**

- POST-1. The admin has seen the list of flagged content.
- POST-2. If the admin suspended the account: the account is suspended, the flagged content is saved to the dangerous content list with its classification (conduct only, or law-breaking and marked for escalation), and the parent has been notified.
- POST-3. If the admin unflagged the content: the flag is removed and the decision is recorded.
- POST-4. Every time the admin opens an entry, the access is recorded with the admin, the entry, and the time, because child details were shown.
- POST-5. A resolved entry is marked resolved and no longer appears as open.

**Main Success Scenario:**

1. The admin opens the flagged content list.
2. The system displays the open flagged parent notes, newest first. Each row shows the flag category, and the date flagged. It does not show the child's name or any content in the list.
3. The admin taps an entry.
4. The system displays the flagged content in full, with the passages that triggered the flag highlighted, and the flag category.
5. The system displays information about the account: the child's nickname, internal child ID, age, grade, and username, the account status, the parent's name and email, and the number of earlier flags on the account. The system records the access (POST-4).
6. The admin taps "Suspend account."
7. The system displays a suspension confirmation screen. It asks the admin to choose one of two classifications: the content breaks only the app's conduct rules, or the content broke the law and should be marked for further escalation.
8. The admin chooses a classification and confirms the suspension.
9. The system sets the account to suspended and ends the child's active sessions.
10. The system saves the flagged content to the dangerous content list with the classification, the account reference, and the time. If the content was classified as breaking the law, the system marks it for further escalation.
11. The system notifies the parent in-app that the account is suspended.
12. The system marks the flag resolved and shows the admin the outcome. Use case ends.

**Extensions:**

- 2a. There is no open flagged content. The system shows an empty-list message.
- 2b. The list cannot load. The system shows a retry message and no partial list.
- 3a. The entry was resolved by another admin since the list loaded. The system tells the admin, shows the recorded outcome, and returns to the list.
- 4a. The parent has since changed or removed the note (`BR-parent-content-removal`). The system still shows its retained copy to the admin and says it was changed or removed by the parent.
- 4b. No passage can be highlighted. The system shows the content without highlights and the flag category.
- 5a. The account is already suspended on its own. The system shows its status and does not offer "Suspend account." An account suspended only with its Main Parent can still be suspended here, and then carries both suspensions (`OI-47`). The admin may still unflag the content (6b) or return to the list.
- 6a. The admin leaves the entry without choosing. No change; the entry stays open.
- 6b. The admin taps "Unflag content." The system displays a confirmation asking the admin to confirm that the content does not break the rules. On confirm, the system removes the flag, records the admin, the time, and the decision, marks the entry resolved, and returns to the list. If the admin cancels, no change is made. Use case ends.
- 8a. The admin cancels the suspension. No change; the system returns to the entry (step 4).
- 8b. The admin confirms without choosing a classification. The system shows an inline error and does not suspend; returns to step 7.
- 9a. Ending the active sessions fails. The suspension is kept, because blocking new sign-ins is the control that matters. The system retries and shows the admin that the retry is pending (as in `UC-ADM-suspend-account` 5a).
- 9b. Setting the suspension fails. The system shows an error; the account stays active, nothing is saved to the dangerous content list, and the admin may retry from step 6.
- 10a. Saving to the dangerous content list fails. The suspension is kept. The system shows the admin that saving failed, keeps the flag open, and retries. The content must not be lost.
- 11a. The parent notification cannot be sent. The system retries it and keeps the suspension in place. A notification is never only a log entry (`SAF-flag-delivery`).

**Priority:** High — flagged content involves violence or self-harm, and the admin needs a way to act on it. Blocked in part by the open issues below.\
**Frequency of Use:** Rare; only when the content check flags something.\
**Business Rules:** `BR-note-safety-flagging`, `BR-parent-content-removal`, `BR-parent-note`; `BR-admin-limited-view` is **suspended for this use case only** (see Open Issues)

**Associated Information:**

| Property name                | Data type                                                                                            | Validation rule                                          | Security or access concerns                                                                                        | Glossary reference |
|------------------------------|------------------------------------------------------------------------------------------------------|----------------------------------------------------------|--------------------------------------------------------------------------------------------------------------------|--------------------|
| Flagged entry                | record: parent note content, flag category, detected passages, detection method and version, flagged at, status, decision | status is open or resolved                               | Admin-visible only through this use case; the list shows no content                                                | —                  |
| Flag category                | enum: violence, self-harm                                                                            | system-set by the word-list check (`UC-PAR-create-kid-account`, `UC-SHLF-par-finish-book`) | Admin-visible here                                                                                                 | —                  |
| Detected passages            | list of character ranges in the content                                                              | system-set; may be empty (4b)                            | Admin-visible here                                                                                                 | —                  |
| Account information          | child's nickname, internal child ID, age, grade, username; account status; parent's name and email; earlier flag count | read-only                                                | Child PII shown to the admin **only** in this use case; each view is recorded; never shown on any other admin page | —                  |
| Classification               | enum: conduct only, breaks the law (escalate)                                                        | required when suspending                                 | Admin-visible                                                                                                      | —                  |
| Dangerous content list entry | record: content, flag category, classification, account reference, saved at, saved by                | created by a suspension here; never edited | Admin-only; holds child content and must be protected like the child's data                                        | —                  |

Unflagging is the only way an admin clears a flag. An unflagged entry is not saved to the dangerous content list.

**Related Use Cases:** `UC-PAR-create-kid-account` and `UC-SHLF-par-finish-book` (raise the flag that this list shows); `UC-ADM-suspend-account` (the same suspension, but this use case adds the content review, classification, and dangerous content list)\
**Assumptions:** Only parent notes are screened and flagged (`UC-PAR-create-kid-account` and `UC-SHLF-par-finish-book`); children enter no free text, and a rating is one of four fixed options, so neither can be flagged. A flag stays open until an admin resolves it. Any admin may resolve an entry.\
**Open Issues:**
- **Exception to `BR-admin-limited-view`:** `business-rules.md` now records this use case as the rule's one exception, as the team's position (2026-10-26). The client still has to confirm it (`OI-15`). A flag from `UC-PAR-create-kid-account` step 5.1 or `UC-SHLF-par-finish-book` step 8 appears in the list with no content; the admin reads it only here.
- **Authority:** settled; the admin may suspend accounts (team decision 2026-10-26).
- **Escalation:** what "further escalation" means, who receives a law-breaking item, and how, is not specified (`OI-18`).
- **Dangerous content list:** retention period and whether it can be exported are not specified (`OI-27`; the team decided only the admin may view it).
- **Notifications:** whether the parent is told the reason or the classification, and whether the child is told anything, are not specified. Whether the parent is notified when content is unflagged is also open.
- **Reinstatement:** `UC-ADM-reinstate-account`. Whether reinstating an account suspended here needs any extra step is open there.
- **Detection:** V1 uses an internal word list and human review, with no outside service (client answers 2026-10-28, Q6). The word list and the flag categories (violence, self-harm) are not yet written, and the client may want more categories for parent notes, such as personal information. For later growth, each flag is stored with its detection method and version and the admin's decision, so a better detector or a review queue can be added without reshaping the data.
- **Reporting outside:** the client wants no report to authorities or anyone else in V1, and wants to learn from testing what parents actually enter before seeking legal advice (Q4). `OI-18` stays open for broader release.
- **Revoked consent:** a family's flagged notes stay in the list after the Main Parent revokes consent (`UC-PAR-revoke-consent`). Whether that review is an allowed exception to POST-3 of `UC-PAR-revoke-consent` (no further use of the children's data) is pending (`OI-88`).

---

## Working these with your agent

_[Delegate: drafting the main success scenario once you have the trigger and the goal; proposing extensions you have not thought of, which it is genuinely good at; turning a filled-in use case into a first set of test cases; checking that every `BR-*` you cite exists in [business-rules.md](business-rules.md).]_

_Keep human: whether this is one use case or three, what the priority is, and whether an extension the agent proposed is a real path in your client's business or a generic one it has seen elsewhere. "The system handles concurrent edits" is a real requirement for some projects and invented complexity for others, and only you have met the client._

_The verification that catches the most: read the main success scenario aloud to someone who has not read the document, and stop wherever they ask a question. Every question is a missing step or a missing extension._

_**Checklist for each use case:** Does the name start with a verb? Can the system test every precondition? Does every step alternate actor and system? Is there at least one extension per step that can fail? Does every business rule appear as an identifier only? Could a tester write test cases from this without asking you anything?_
