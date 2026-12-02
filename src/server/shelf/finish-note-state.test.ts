import { describe, expect, it } from "vitest";

import type { ScreenResult } from "@/server/safety-flagging/screen-note";
import { finishNoteState } from "./finish";

const screening = (state: ScreenResult["state"]): ScreenResult => ({
  state,
  version: "unit-test-list",
  passages: [],
});

describe("finishNoteState", () => {
  it.each([
    { result: screening("flagged"), expected: "flagged" },
    { result: screening("none"), expected: "none" },
    { result: null, expected: "check_not_run" },
  ] as const)("maps $result.state to $expected", ({ result, expected }) => {
    expect(finishNoteState(result)).toBe(expected);
  });
});
