import { describe, expect, it } from "vitest";
import {
  INITIAL_CHILD_REMOVE_STATE,
  nextChildRemoveState,
  SAVE_FAILED_MESSAGE,
  STOP_MESSAGES,
  type ChildRemoveEvent,
  type ChildRemoveState,
} from "./remove-state";

// design/shlf.md, Tests, "UC-SHLF-kid-remove-book 3, form steps".

const PENDING: ChildRemoveState = { step: "pending" };
const answer = (code: string): ChildRemoveEvent => ({
  type: "answer",
  answer: { ok: false, code },
});

describe("nextChildRemoveState (UC-SHLF-kid-remove-book)", () => {
  it("step 4: Remove moves the confirmation to pending, and a second tap changes nothing", () => {
    const pending = nextChildRemoveState(INITIAL_CHILD_REMOVE_STATE, {
      type: "remove",
    });
    expect(pending).toEqual(PENDING);
    expect(nextChildRemoveState(pending, { type: "remove" })).toBe(pending);
  });

  it("step 6: ok returns the child to the shelf", () => {
    expect(
      nextChildRemoveState(PENDING, { type: "answer", answer: { ok: true } }),
    ).toEqual({ step: "backToShelf" });
  });

  it("1a: ALREADY_OFF_SHELF gives the already-off message", () => {
    expect(nextChildRemoveState(PENDING, answer("ALREADY_OFF_SHELF"))).toEqual({
      step: "stopped",
      reason: "alreadyOffShelf",
    });
    expect(STOP_MESSAGES.alreadyOffShelf).toBe(
      "This book is already off your shelf.",
    );
  });

  it("5a: SAVE_FAILED returns to the confirmation with “Your book is still on your shelf”, and Remove works again", () => {
    const failed = nextChildRemoveState(PENDING, answer("SAVE_FAILED"));
    expect(failed).toEqual({ step: "confirm", saveFailed: true });
    expect(SAVE_FAILED_MESSAGE).toBe(
      "That didn’t work. Your book is still on your shelf. You can try again.",
    );
    expect(nextChildRemoveState(failed, { type: "remove" })).toEqual(PENDING);
  });

  it("5b: CHILD_NOT_FOUND and CONSENT_NOT_CONFIRMED give the ask-a-grown-up message", () => {
    for (const code of ["CHILD_NOT_FOUND", "CONSENT_NOT_CONFIRMED"]) {
      expect(nextChildRemoveState(PENDING, answer(code))).toEqual({
        step: "stopped",
        reason: "askAGrownUp",
      });
    }
    expect(STOP_MESSAGES.askAGrownUp).toBe(
      "Something went wrong. Please ask a grown-up.",
    );
  });

  it("the two session codes go to the child sign-in", () => {
    for (const code of ["NOT_SIGNED_IN", "NOT_A_CHILD"]) {
      expect(nextChildRemoveState(PENDING, answer(code))).toEqual({
        step: "signIn",
      });
    }
  });

  it("5a: a rejected call, OUTCOME_UNKNOWN and any other code say to look at the shelf, never that the book is still there", () => {
    const events: ChildRemoveEvent[] = [
      { type: "rejected" },
      answer("OUTCOME_UNKNOWN"),
      answer("INVALID_INPUT"),
      answer("SOMETHING_NEW"),
    ];
    for (const event of events) {
      expect(nextChildRemoveState(PENDING, event)).toEqual({
        step: "stopped",
        reason: "checkYourShelf",
      });
    }
    for (const message of Object.values(STOP_MESSAGES)) {
      expect(message).not.toMatch(/still on your shelf|nothing was/i);
    }
  });

  it("an answer that arrives when nothing is pending changes nothing", () => {
    expect(
      nextChildRemoveState(INITIAL_CHILD_REMOVE_STATE, {
        type: "answer",
        answer: { ok: true },
      }),
    ).toBe(INITIAL_CHILD_REMOVE_STATE);
  });
});
