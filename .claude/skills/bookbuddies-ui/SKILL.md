---
name: bookbuddies-ui
description: BookBuddies page layout and UI rules. Use when designing or building any BookBuddies screen, page, form or layout, including during /design and /implement, and when reviewing UI changes. It points to the binding layout standard (architecture §8.2.12) and says which rules win over the vendored web-design-guidelines and frontend-ui-engineering skills.
---

# BookBuddies UI

This skill applies the project's UI rules. It restates none of them: read the sources below, and cite them by section or identifier in designs and pull requests.

## Read first

1. **`design/architectural-design.md` §8.2.12 Page layout**: the shells, header, back link, action row, pop-ups, sign out, the shared sign-in page, shared components and design tokens.
2. **§8.2.11 Child-facing views**: what a child's screen may show.
3. **§8.1**: a shell or layout only displays. Every page and action still checks the session itself.
4. **`BR-coppa-notice`** (`docs/requirements/business-rules.md`) and **`COPPA-online-notice`** (`docs/coppa/coppa-design-requirements.md`): where the privacy notice link must appear.
5. **`docs/requirements/project-glossary.md`**: the words for page names, buttons and back links. Add no synonyms.
6. **`src/app/_components/`** and the tokens in `src/app/globals.css`: reuse them. `Shell`, `AppHeader`, `BackLink`, `ActionRow` and `buttonClass` arrived in #171 Stage B. The pop-up is still `src/app/_shelf/popup.tsx` until it moves; import it from there.

## In /design

For each screen the use case adds or changes, the design says:

- which shell it uses (child, parent, admin or public), and whether it is a page or a pop-up;
- for a page, whether it has a back link, and to which fixed page;
- what goes in its action row (main action, secondary action);
- for a child screen, that it shows only what §8.2.11 allows;
- whether it collects information from a child, and if so where the privacy notice link goes.

Sketch a new screen in a `text` code block in the design, in the shape of the sketch in §8.2.12. A screen that needs a pattern §8.2.12 doesn't have is raised as a change to §8.2.12 under "Changes to the architecture-of-record", not invented in the page.

## In /implement

- Build screens only from the shared components and tokens. A page's own CSS module may lay out its content, but it never sets its own colors, button styles or the position of the back link, action row or sign out.
- Read `.claude/skills/frontend-ui-engineering/SKILL.md` while building, subject to the overrides below.
- Before the pull request, run the `web-design-guidelines` skill on the changed `.tsx` and `.css` files. Fix each finding, or list it under Areas to Look At with the reason it does not apply.
- Run the feature with `npm run demo` and attach a screenshot of each new or changed screen to the pull request. Include a narrow phone width (320 px) and a desktop width.
- Work through the Verification list in `frontend-ui-engineering`. Say which checks you could not run.

## Where project rules win over the vendored skills

The vendored skills are general advice. When they conflict with this repository, the repository wins:

| Vendored advice | BookBuddies rule |
|---|---|
| Tailwind classes in examples, `src/components/` folders | CSS modules and the tokens in `globals.css`; shared components in `src/app/_components/` (§8.2.12) |
| React Query, Zustand, nuqs, virtua, `npx @axe-core/cli`, pa11y | No new dependency or tool until a person confirms it (`CLAUDE.md`, "Must not"). Use what `package.json` has. |
| Title Case for headings and buttons | Sentence case, as the existing pages use, in the glossary's words |
| "Numerals for counts", stats and progress displays | On a child's screen, only what §8.2.11 and `BR-kid-no-metrics` allow |
| A confirmation modal or undo window for destructive actions | The flow the use case and its design specify |
| Generic empty, loading and error states | Errors in the §8.2.1 shape and the route's `error.tsx`; wording from the design |
| Logging or analytics for UI events | Nothing personal is logged (§8.2.7); no analytics code |
