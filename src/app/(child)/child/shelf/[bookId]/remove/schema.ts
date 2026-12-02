import { z } from "zod";

// removeBookFromMyShelf's input (UC-SHLF-kid-remove-book step 4; architecture §8.2.5).
// Each issue's message is the error code design/shlf.md's API contract names. The child
// is the session's, so any other key, such as a childId, is stripped.

export type RemoveFromMyShelfInputErrorCode = "INVALID_INPUT" | "NOT_CONFIRMED";

/** `confirmed` must be the literal `true`: the server does not trust the page's step 3. */
export const removeFromMyShelfSchema = z.object({
  bookId: z
    .string({ error: "INVALID_INPUT" })
    .min(1, "INVALID_INPUT")
    .max(100, "INVALID_INPUT"),
  confirmed: z.literal(true, { error: "NOT_CONFIRMED" }),
});

/**
 * `NOT_CONFIRMED` only when the confirmation is the one thing wrong; a malformed request
 * (a bad book ID, or not an object at all) is `INVALID_INPUT`.
 */
export function firstErrorCode(
  error: z.ZodError,
): RemoveFromMyShelfInputErrorCode {
  const codes = error.issues.map((issue) => issue.message);
  return codes.length > 0 && codes.every((code) => code === "NOT_CONFIRMED")
    ? "NOT_CONFIRMED"
    : "INVALID_INPUT";
}
