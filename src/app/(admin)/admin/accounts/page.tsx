import { Shell } from "@/app/_components/shell";
import { requireAdminPage } from "../access";
import { AdminHeader } from "../admin-header";
import { AccountLookup } from "./account-lookup";

/**
 * UC-ADM-reinstate-account step 1. The admin check comes first (§8.1). The page reads no
 * query from its URL: the search is the `findAccounts` server action, posted by the form,
 * so a parent's email or name never lands in the address bar, history or request logs
 * (§8.2.7; review of #218). The lookup is the admin's starting page here, so it has no
 * back link (§8.2.12).
 */
export default async function AccountLookupPage() {
  await requireAdminPage();
  return (
    <Shell audience="admin" header={<AdminHeader />}>
      <main>
        <h1>Account lookup</h1>
        <AccountLookup />
      </main>
    </Shell>
  );
}
