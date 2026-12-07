// Shared by the reading-profile save and its form (UC-REC-kid-onboarding; architecture
// §8.2.4: no database, clock or session code here).

/**
 * The save's outcome is unknown: the server's OUTCOME_UNKNOWN (5a), and the form's
 * answer when the action call itself throws, since the save may have run either way.
 */
export const SAVE_OUTCOME_UNKNOWN_MESSAGE =
  "We couldn't tell whether the reading profile was saved. Save again: if it was saved, you'll be told so.";
