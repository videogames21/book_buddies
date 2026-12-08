// The completion page (UC-PAR-create-kid-account step 10). The path template is fixed
// here; the child ID in it comes from the route, never from a request field, so the
// redirect cannot be steered elsewhere. Not `server-only`: the form navigates with it.
export const onboardingCompletePath = (childId: string) =>
  `/parent/children/${childId}/onboarding-complete`;

// The parent's home page, linked from the "already complete" errors (1a): the page's,
// and the form's when a save meets a profile saved elsewhere.
export const PARENT_HOME_PATH = "/parent";
