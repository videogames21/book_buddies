import { z } from "zod";

export const MAX_FINISH_NOTE_LENGTH = 250;

/** The form counts the same trimmed UTF-16 length as the schema. */
export function finishNoteLength(note: string): number {
  return note.trim().length;
}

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
  note: z
    .string()
    .trim()
    .refine((note) => note.length <= MAX_FINISH_NOTE_LENGTH, {
      message: "The note must be 250 characters or fewer.",
    })
    .optional(),
});

/** "Not finished yet" (4b) sends the same page fields and no note. */
export const declineFinishSchema = confirmFinishSchema.omit({ note: true });

/** "Edit note" (4c): an empty note after trimming clears it. */
export const saveFinishNoteSchema = confirmFinishSchema.pick({
  childId: true,
  bookId: true,
  note: true,
});
