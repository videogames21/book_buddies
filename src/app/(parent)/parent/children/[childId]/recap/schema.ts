import { z } from "zod";
import { RECAP_PERIODS } from "@/server/accounts-family/recap";

// The recap page's input (UC-PAR-view-growth-report; §8.2.5; design/par.md, Parent
// Dashboard components). A child ID that is not a UUID is not found; a period other than
// week or month, or none, is week.
export const recapParamsSchema = z.object({
  childId: z.uuid(),
  period: z.enum(RECAP_PERIODS).catch("week"),
});
