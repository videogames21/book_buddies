// The account lookup's paths, with no server code, so the lookup form (a client
// component) can link to an account page. `access.ts` re-exports them.

export const ACCOUNTS_PATH = "/admin/accounts";

/** The admin's page for one account (UC-ADM-reinstate-account step 2). */
export function accountPath(kind: "child" | "parent", accountId: string) {
  return `${ACCOUNTS_PATH}/${kind}/${accountId}`;
}
