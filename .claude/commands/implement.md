---
description: "Build one use case from its merged design-of-record: plan, a refactor proposed first if one is needed, trunk then leaves, the main success scenario before extensions, the design's test list, and a pull request. Run /design first."
argument-hint: <UC-ID>  (for example /implement UC-ORD-place-order)
---

# /implement: build a use case from its design

Take the use case named in `$ARGUMENTS` (for example `UC-ORD-place-order`) from its **design-of-record** to working, tested code in a pull request. This is the second of two build stages. The use case is the contract, its business rules and cited `FR-*` are the acceptance criteria, the glossary fixes the vocabulary, and **the design is how you build it**.

**Precondition: a merged design.** Confirm `design/<area>.md` is on `main` and covers this use case: its *Realizes* line lists the `UC-*`, and its row in `docs/traceability.md` reads `📐 Designed`, or `🟡 In progress` when an earlier pull request of this build has merged (then build only what is not yet on `main`). **If there is no merged design, stop and tell the developer to run `/design <UC-ID>` first.** Do not design inside the build.

**Precondition: a fresh session.** The build reads the merged design, not the conversation that produced it. If this session already holds the `/design` conversation or unrelated work, ask the developer to run `/clear` and start again. Anything the documents do not answer is a gap in the design: ask, then fix `design/<area>.md` on this branch and name the change under Areas to Look At in the pull request.

**The specification and the design are authoritative, not infallible. Challenge them.** When a step is ambiguous, a decision contradicts the code or the specification, or a constraint looks stale, **ask or push back. Do not silently comply and do not invent the missing detail.** Propose the specification edit, or update the design. Saying a better way exists is not building it: an improvement the use case does not need is proposed, never made unasked.

If no UC-ID is given, ask which use case to build, or list the rows in `docs/traceability.md` whose **Build** is `📐 Designed` or `🟡 In progress`, earliest **Release** first.

The design was approved at its pull request, so there is no second approval of the design. **You stop in three places:** before any code, if the use case needs a refactor the design does not name; after the trunk commit, so the developer reads the shared code before the leaves are built on it; and after the main success scenario, until its pull request is merged. Stop as well whenever the documents contradict each other or leave a decision open.

## Phase 1: understand the design and the specification (read only)

1. **The design-of-record**, `design/<area>.md`: the sequence diagrams, components, API contract, key decisions, data model, and the **test list**. This is what you build.
2. **The use case** in `docs/requirements/use-cases.md`, found by its identifier: the main success scenario and **every extension**. These are the flows your tests cover.
3. **Its business rules** (`docs/requirements/business-rules.md`) and any `FR-*` or quality attribute in `docs/requirements/software-requirements-specification.md` it depends on. Confirm every cited identifier exists.
4. **The COPPA Restrictions** (`docs/coppa/coppa-design-requirements`) These restrictions are mandatory and cannot be broken without permission. If an action results in a breaking of a rule, then ask the developer to review the rule and determine if they wish to keep going.
5. **The vocabulary** in `docs/requirements/project-glossary.md`. Use its terms in identifiers and UI text.
6. **The architecture-of-record**, `design/architectural-design.md`: the containers and this area's component, and **section 8 (Crosscutting Concepts) in full**, 8.1 Security and every 8.2 rule (error handling, time, and the rest). Where existing code breaks a convention, follow the convention, not the code, and note the drift for the pull request.
7. **The UI rules**, if the use case adds or changes a screen: load the `bookbuddies-ui` skill and read what it lists, architecture §8.2.12 (Page layout) first.
8. **The team's charter** (`CLAUDE.md` or `AGENTS.md`), including the list of things the agent must not do. Two of them hold everywhere: **no dependency is added until a person confirms it exists and is the one we meant**, and never remove the `Co-Authored-By` trailer from a commit.
9. **The row** in `docs/traceability.md`, and **the existing code** the design points at.

**If the design disagrees with the specification or the code, say so now,** before building on the contradiction.

## Phase 2: plan, then go on (no approval gate, except for a refactor)

State a short plan and go on to Phase 3 after the developer has confirmed they have logged the change list:

- **Acceptance criteria**: the main flow and every extension, as testable outcomes.
- **Back end and front end changes**, realizing the design's components and API contract, including who may call each endpoint and how that is enforced.
- **Tests**: every row of the design's test list, mapped to the code that will make it pass. An extension with no test is an untested requirement.
- **Where the plan departs from the design**, if anywhere. A departure updates the design in Phase 3.
- **The trunk**: which commits are shared code (code many flows depend on, code that changes behavior existing users rely on, or code that is hard to roll back), and which are leaves.
- **Pull requests**: which test rows ship with the main success scenario, and which extensions come after it.
- **Open questions and risks.** A real blocker stops you here.
- **List of files expected to change or add.** Remind the developer before continuing that they have to update the GitHub issue with Paths you expect to change, or "new:" and the path. You are to give the developer the list they need.

## Phase 3: build

Work on a branch, never on `main`, and **commit in steps a reviewer can read, cut along the design.**

- **A refactor the use case needs is proposed before it is made.** If the existing code must change shape first (a method extracted, a class split, logic moved to one owner), stop before writing any code. Tell the developer what you would change, why the use case needs it, and every place the old way appears. Make it only after they agree, in a commit of its own, first: no behavior change, the existing tests green before and after, finished everywhere the old way appears. A refactor the design already names needs no second approval.
- **Trunk next, in a commit of its own.** Then **stop**: tell the developer which commit to read, and ask them to say what it changed and why. Continue when they can.
- **Then one commit per leaf**: each flow's own endpoint, view, or job, the main success scenario's first.
- **A security rule or a schema migration goes in a commit of its own,** so the reviewer sees it alone.
- **Each commit carries the tests for what it adds** and passes them, run as targeted tests, not the full suite.
- **A small use case with no trunk** needs no trunk pause. Its main success scenario is one commit, except that a security rule or migration still goes alone, and it still gets its own pull request before any extension.
- **The main success scenario first, extensions next.** Build the trunk, the main success scenario, and every guard the rules require (access checks, validation, consent, exclusions, and rule refusals), even where the use case writes that guard as an extension. A case not yet built must fail safely, with no partial write. Then **stop**: run Phases 4 and 5, tell the developer to open a pull request (Build `🟡 In progress`, linking the issue without `Fixes` or `Closes`), and wait. Start no other extension until all of this is merged into `main`; then merge `main` into the branch and build the extensions.
  - **If no extensions remain** (the use case has none, so most guards do not apply, or every one was built as a guard), this is the final pull request: Build is `✅ Built`, it links the issue with `Closes`, and no extension stage follows. Access checks and any other guard the rules or section 8 require still apply.
  - **Note: if the main success scenario is shorter than 2000 changed lines, do not go further without a pull request, even if you or the developer think more would fit within 2000 lines.**
- **Keep each pull request under 2000 changed lines as far as possible** (added + deleted, excluding lockfiles and generated files; check with `git diff --shortstat main...HEAD`). A pull request slightly over, such as 2200 lines, need not be split. Before a commit that would take the branch past 2000, tell the developer the expected size and let them decide whether to split. A much larger main success scenario or set of extensions is split into roughly equal parts, within reason. **Where a split happens:** at a commit where the tests pass. Run Phases 4 and 5, tell the developer to open a pull request with the branch as it stands (Build `🟡 In progress` in the traceability row), and wait. Once it is merged, merge `main` into the branch and continue with the remaining commits in a new pull request.

Inside each commit, follow the project's conventions and the design. **Screens** are built from the shared layout components and tokens, as the `bookbuddies-ui` skill says. Keep the change to this use case: a rename, a tidier method, or a convention fixed elsewhere is listed under Areas to Look At in the pull request as a follow-up, not made. **Keep the design honest:** if the build forced a change from the design, update `design/<area>.md` to describe what was built.

## Phase 4: test and verify

Phase 3 says where each pull request happens. These steps and Phase 5 are what to do before **each** one, covering what is built so far.

1. **Every row of the design's test list for what is built so far has a test.** When a pull request is suggested or confirmed as the final one for this use case, confirm that **every** row of the list has a test, the main flow and every extension. A test asserts what the use case and its rules require (its oracle), not what the code happens to return.
2. **Check the diff against section 8 before running anything.** For each 8.2 rule, confirm the new code follows it (for example: errors in the shape 8.2 fixes, calendar time from the injected clock, the caller's identity from the session and never the request body). For 8.1, confirm every new endpoint has its access rule and a test for each refusal. Fix a miss, or record it as a deliberate departure.
3. **Check the UI**, if the pull request adds or changes a screen: run the `web-design-guidelines` skill on the changed `.tsx` and `.css` files and fix or explain each finding. Then take a screenshot of each new or changed screen at 320 px and at desktop width, as the `bookbuddies-ui` skill says.
4. **Run the full test suites** once every commit for the pull request is in, and make them pass. If they take long, the developer may run them; report the result either way.
5. **Run the feature** where practical and confirm what is built behaves as the use case says, including the whole main success scenario once it is complete.
6. **Report faithfully** what passed, what was skipped, and why.

## Phase 5: trace it back

Update the row in `docs/traceability.md`: **Build** to `🟡 In progress` or `✅ Built`, and **Verify** from the tests that exist (`✅ Verified` only if they cover the main flow and every extension and pass; `🟡 Partial`, naming the gap in the Tests cell; `🔎 None` if nothing tests it). Fill Code and Tests, noting which extensions each test covers. Built but untested reads `✅ Built` and `🔎 None`; that honesty is the point. While extensions remain, **Build** stays `🟡 In progress` and the Tests cell names the flows still missing.

If the build showed the use case or a rule to be wrong or incomplete, say so and propose the specification edit.

Once completed tell the developer to review the code before committing changes.