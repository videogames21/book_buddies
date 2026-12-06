import { describe, expect, it } from "vitest";
import { recapParamsSchema } from "./schema";

// UC-PAR-view-growth-report (design/par.md, Tests "schema"; §8.2.5).

const CHILD = "33333333-3333-4333-8333-333333333333";

describe("recapParamsSchema", () => {
  it("keeps week and month", () => {
    for (const period of ["week", "month"]) {
      expect(recapParamsSchema.parse({ childId: CHILD, period })).toEqual({
        childId: CHILD,
        period,
      });
    }
  });

  it("reads any other period, a repeated one, or none as week", () => {
    for (const period of [undefined, "", "year", "WEEK", ["month", "week"]]) {
      expect(recapParamsSchema.parse({ childId: CHILD, period }).period).toBe(
        "week",
      );
    }
  });

  it("fails a child ID that is not a UUID", () => {
    for (const childId of ["", "child-1", "../shelf", `${CHILD}x`]) {
      expect(
        recapParamsSchema.safeParse({ childId, period: "week" }).success,
      ).toBe(false);
    }
  });
});
