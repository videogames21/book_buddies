import "server-only";
import { getChildDisplay } from "@/server/accounts-family/child-accounts";
import { logUnexpectedError } from "@/server/lib/log";
import type { ChildHeader } from "./child-header";

type HeaderChild = Parameters<typeof ChildHeader>[0]["child"];

/**
 * The nickname and avatar for the header of a page whose content does not need them.
 * The header only shows them, so a failed read logs an error ID and leaves them out
 * (the app name alone), and the page keeps its own error handling.
 */
export async function readChildHeader(childId: string): Promise<HeaderChild> {
  try {
    return (await getChildDisplay(childId)) ?? undefined;
  } catch (err) {
    logUnexpectedError("readChildHeader", err);
    return undefined;
  }
}
