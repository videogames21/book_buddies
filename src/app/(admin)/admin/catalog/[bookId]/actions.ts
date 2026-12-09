"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  editBook,
  type CatalogEditError,
  type CatalogEditOutcome,
} from "@/server/catalog/books";
import {
  endCurrentSession,
  requireAdmin,
  type AdminSessionErrorCode,
} from "@/server/identity-access/sessions";
import { fail, ok, type ActionResult } from "@/server/lib/action-result";
import { logUnexpectedError } from "@/server/lib/log";

const requestSchema = z.object({
  id: z.string().min(1).max(128),
  revision: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
  intent: z.enum(["save", "publish", "confirm-draft"]),
  fields: z.record(z.string(), z.unknown()),
});

export async function editCatalogBook(
  request: unknown,
): Promise<
  ActionResult<
    CatalogEditOutcome,
    CatalogEditError | AdminSessionErrorCode | "INVALID_INPUT"
  >
> {
  try {
    const admin = await requireAdmin();
    if (!admin.ok) return admin;
    const parsed = requestSchema.safeParse(request);
    if (!parsed.success)
      return fail("INVALID_INPUT", "Reload the editor before trying again.");
    const result = await editBook(admin.data, parsed.data);
    if (result.ok && result.data.kind === "saved") {
      try {
        revalidatePath("/admin/catalog");
        revalidatePath(`/admin/catalog/${parsed.data.id}`);
      } catch (error) {
        logUnexpectedError("editCatalogBook refresh", error);
      }
    }
    return result;
  } catch (error) {
    return fail(
      "SAVE_FAILED",
      "We couldn't open the save request. Please try again.",
      logUnexpectedError("editCatalogBook", error),
    );
  }
}

export async function signOutCatalogAdmin(): Promise<
  ActionResult<null, AdminSessionErrorCode | "SIGN_OUT_FAILED">
> {
  try {
    const admin = await requireAdmin();
    if (!admin.ok) return admin;
    await endCurrentSession();
    return ok(null);
  } catch (error) {
    return fail(
      "SIGN_OUT_FAILED",
      "We couldn't sign you out. Please try again.",
      logUnexpectedError("signOutCatalogAdmin", error),
    );
  }
}
