import { describe, expect, it } from "vitest";
import {
  canConfirmReinstatement,
  needsReloadAfter,
  parseReinstatement,
  suspensionReasonLabel,
} from "./reinstatement";

// UC-ADM-reinstate-account 5b and validation (design/adm.md, Tests).

const CHILD = "6b0f2c6e-0f3c-4b5e-9d51-0c2d5e1a7b01";
const SUSPENSION = "65a1b2c3d4e5f6a7b8c9d0e1";
const valid = {
  accountKind: "child",
  accountId: CHILD,
  suspensionId: SUSPENSION,
  reason: "suspension-in-error",
  confirmed: true,
};

const code = (input: unknown) => {
  const result = parseReinstatement(input);
  return result.ok ? "ok" : result.code;
};

describe("parseReinstatement", () => {
  it("accepts a complete request and drops unknown fields", () => {
    const result = parseReinstatement({
      ...valid,
      adminId: "someone-else",
      escalationAcknowledged: true,
    });
    expect(result).toEqual({
      ok: true,
      data: {
        accountKind: "child",
        accountId: CHILD,
        suspensionId: SUSPENSION,
        reason: "suspension-in-error",
        escalationAcknowledged: true,
      },
    });
  });

  it("5b: no reason, or an empty one, is REASON_REQUIRED", () => {
    expect(code({ ...valid, reason: undefined })).toBe("REASON_REQUIRED");
    expect(code({ ...valid, reason: "" })).toBe("REASON_REQUIRED");
  });

  it("refuses a reason off the list, free text included", () => {
    expect(code({ ...valid, reason: "because I said so" })).toBe(
      "REASON_REQUIRED",
    );
  });

  it("refuses a bad kind, or an ID that does not fit the kind, as not found (1a)", () => {
    expect(code({ ...valid, accountKind: "admin" })).toBe("ACCOUNT_NOT_FOUND");
    expect(code({ ...valid, accountKind: "parent" })).toBe("ACCOUNT_NOT_FOUND");
    expect(code({ ...valid, accountId: SUSPENSION })).toBe("ACCOUNT_NOT_FOUND");
    expect(code({ ...valid, accountId: "-".repeat(36) })).toBe(
      "ACCOUNT_NOT_FOUND",
    );
    expect(code(null)).toBe("ACCOUNT_NOT_FOUND");
  });

  it("refuses a missing or non-boolean confirmation", () => {
    expect(code({ ...valid, confirmed: undefined })).toBe(
      "CONFIRMATION_REQUIRED",
    );
    expect(code({ ...valid, confirmed: "yes" })).toBe("CONFIRMATION_REQUIRED");
  });

  it("treats a malformed suspension ID as a stale page", () => {
    expect(code({ ...valid, suspensionId: "x" })).toBe("SUSPENSION_CHANGED");
  });

  it("reads the escalation box as ticked only when it is exactly true", () => {
    const parsed = parseReinstatement({
      ...valid,
      escalationAcknowledged: "on",
    });
    expect(parsed.ok && parsed.data.escalationAcknowledged).toBe(false);
  });
});

describe("canConfirmReinstatement (5b, 2b)", () => {
  const form = {
    reason: "other" as string | null,
    escalationOpen: false,
    escalationAcknowledged: false,
  };

  it("is disabled until a reason on the list is chosen", () => {
    expect(canConfirmReinstatement({ ...form, reason: null })).toBe(false);
    expect(canConfirmReinstatement({ ...form, reason: "x" })).toBe(false);
    expect(canConfirmReinstatement(form)).toBe(true);
  });

  it("with an open escalation, stays disabled until the box is ticked", () => {
    expect(canConfirmReinstatement({ ...form, escalationOpen: true })).toBe(
      false,
    );
    expect(
      canConfirmReinstatement({
        ...form,
        escalationOpen: true,
        escalationAcknowledged: true,
      }),
    ).toBe(true);
  });
});

describe("suspensionReasonLabel", () => {
  it("labels the suspend-parent-account reasons and shows any other as stored", () => {
    expect(suspensionReasonLabel("repeated-false-reports")).toBe(
      "Repeated false reports",
    );
    expect(suspensionReasonLabel("conduct")).toBe("conduct");
  });
});

describe("needsReloadAfter (review of #206)", () => {
  it("offers a reload when the page's status may be out of date", () => {
    expect(needsReloadAfter("OUTCOME_UNKNOWN")).toBe(true);
    expect(needsReloadAfter("SUSPENSION_CHANGED")).toBe(true);
    expect(needsReloadAfter("NOT_SUSPENDED")).toBe(true);
  });

  it("keeps Confirm for a refusal the admin can fix in the pop-up or that a retry may clear", () => {
    for (const code of [
      "REASON_REQUIRED",
      "ESCALATION_CONFIRMATION_REQUIRED",
      "REINSTATE_FAILED",
      "MAIN_PARENT_SUSPENDED",
      "CONSENT_NOT_CONFIRMED",
      "ACCOUNT_NOT_FOUND",
    ]) {
      expect(needsReloadAfter(code)).toBe(false);
    }
  });
});
