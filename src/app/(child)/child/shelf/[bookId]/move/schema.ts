import { z } from "zod";
import { SHELF_CATEGORIES } from "@/server/shelf/shelf-collections";

export const moveBookSchema = z.object({
  bookId: z.string().min(1).max(100),
  category: z.enum(SHELF_CATEGORIES),
  retractConfirmed: z.boolean().optional(),
});
