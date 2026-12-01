import { z } from "zod";

export const MAX_FINISH_NOTE_LENGTH = 250;
export const finishRecordId = z.string().min(1).max(100);
const objectId = z.string().regex(/^[0-9a-f]{24}$/i);

export const confirmFinishSchema = z.object({
  childId: finishRecordId,
  bookId: finishRecordId,
  expectedEntryId: objectId,
  expectedWriteVersion: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.int().min(0)),
  attemptId: objectId,
  note: z.string().trim().max(MAX_FINISH_NOTE_LENGTH).optional(),
});
