// The child's remove confirmation (UC-SHLF-kid-remove-book steps 3 to 6, 1a, 5a, 5b),
// kept pure so it is tested without a browser. No step sends anything: the page calls the
// action on "Remove from my shelf" and feeds the answer back as an event. "Keep it on my
// shelf" is a link back to the shelf, not a step (3a). The child's wording lives here,
// not in the server's messages, and no error ID is ever shown (§8.2.11).

/** Why the removal cannot go on from here; the only way on is back to the shelf. */
export type StopReason = "alreadyOffShelf" | "askAGrownUp" | "checkYourShelf";

export type ChildRemoveState =
  /** `saveFailed`: 5a, nothing was saved, so the child may try again. */
  | { step: "confirm"; saveFailed?: true }
  | { step: "pending" }
  /** Step 6: the page replaces itself with the shelf. */
  | { step: "backToShelf" }
  /** The session has ended or is not a child's: the page goes to the child sign-in. */
  | { step: "signIn" }
  | { step: "stopped"; reason: StopReason };

export type ChildRemoveEvent =
  | { type: "remove" }
  | { type: "answer"; answer: { ok: true } | { ok: false; code: string } }
  /** The action call itself failed, so the request may have reached the server. */
  | { type: "rejected" };

export const INITIAL_CHILD_REMOVE_STATE: ChildRemoveState = { step: "confirm" };

export const STOP_MESSAGES: Record<StopReason, string> = {
  alreadyOffShelf: "This book is already off your shelf.",
  askAGrownUp: "Something went wrong. Please ask a grown-up.",
  checkYourShelf: "We’re not sure that worked. Look at your shelf to check.",
};

/** 5a, nothing saved: shown on the confirmation, whose button works again. */
export const SAVE_FAILED_MESSAGE =
  "That didn’t work. Your book is still on your shelf. You can try again.";

const STOP_REASONS: Record<string, StopReason> = {
  ALREADY_OFF_SHELF: "alreadyOffShelf", // 1a
  CHILD_NOT_FOUND: "askAGrownUp", // 5b
  CONSENT_NOT_CONFIRMED: "askAGrownUp", // 5b
};

function afterAnswer(
  answer: Extract<ChildRemoveEvent, { type: "answer" }>["answer"],
): ChildRemoveState {
  if (answer.ok) return { step: "backToShelf" };
  if (answer.code === "NOT_SIGNED_IN" || answer.code === "NOT_A_CHILD") {
    return { step: "signIn" };
  }
  if (answer.code === "SAVE_FAILED") {
    return { step: "confirm", saveFailed: true }; // 5a: nothing was saved
  }
  // Any other code, including OUTCOME_UNKNOWN, is answered as "look at your shelf": the
  // screen never says the book is still there when it may not be.
  return {
    step: "stopped",
    reason: STOP_REASONS[answer.code] ?? "checkYourShelf",
  };
}

export function nextChildRemoveState(
  state: ChildRemoveState,
  event: ChildRemoveEvent,
): ChildRemoveState {
  if (event.type === "remove") {
    // Step 4. A second tap while pending changes nothing.
    return state.step === "confirm" ? { step: "pending" } : state;
  }
  if (state.step !== "pending") return state;
  return event.type === "answer"
    ? afterAnswer(event.answer)
    : { step: "stopped", reason: "checkYourShelf" };
}
