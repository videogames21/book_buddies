import { findAccountsForAdmin } from "@/server/administration/account-suspensions";
import { logUnexpectedError } from "@/server/lib/log";
import { requireAdminPage } from "../access";
import { AccountLookup } from "./account-lookup";

const MAX_QUERY = 254;

type Props = { searchParams: Promise<{ q?: string | string[] }> };

/**
 * UC-ADM-reinstate-account step 1. The admin check comes first (§8.1). A query is trimmed
 * and 1 to 254 characters; a longer one matches nothing (1a). The query is never logged
 * (§8.2.7): a failed search logs only its error ID.
 */
export default async function AccountLookupPage({ searchParams }: Props) {
  await requireAdminPage();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  if (!query) return <AccountLookup query="" matches={null} />;
  if (query.length > MAX_QUERY) {
    return <AccountLookup query={query.slice(0, MAX_QUERY)} matches={[]} />;
  }
  let matches;
  try {
    matches = await findAccountsForAdmin(query);
  } catch (err) {
    const errorId = logUnexpectedError("findAccountsForAdmin", err);
    return <AccountLookup query={query} matches={null} errorId={errorId} />;
  }
  return <AccountLookup query={query} matches={matches} />;
}
