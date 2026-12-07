import { notFound } from "next/navigation";
import { z } from "zod";
import { AppHeader } from "@/app/_components/app-header";
import { BackLink } from "@/app/_components/back-link";
import { Shell } from "@/app/_components/shell";
import { getAccountStatusForAdmin } from "@/server/administration/account-suspensions";
import { logUnexpectedError } from "@/server/lib/log";
import { ACCOUNTS_PATH, requireAdminPage } from "../../../access";
import { AccountDetail } from "./account-detail";

type Props = { params: Promise<{ kind: string; accountId: string }> };

const CHILD_ID = z.uuid();
const USER_ID = /^[0-9a-f]{24}$/;

/**
 * UC-ADM-reinstate-account step 2. The admin check comes first (§8.1). A kind other than
 * `child` or `parent`, an ID that does not fit it, or an unknown account is not found
 * (1a); a child ID is checked as the action checks it (`z.uuid()`). A failed read shows a
 * message with an error ID under the back link, as the lookup's failed search does, and
 * logs no account ID (§8.2.1, §8.2.7).
 */
export default async function AccountPage({ params }: Props) {
  await requireAdminPage();
  const { kind, accountId } = await params;
  const accountKind =
    kind === "child" && CHILD_ID.safeParse(accountId).success
      ? "child"
      : kind === "parent" && USER_ID.test(accountId)
        ? "parent"
        : null;
  if (!accountKind) notFound();
  let status;
  try {
    status = await getAccountStatusForAdmin(accountKind, accountId);
  } catch (err) {
    const errorId = logUnexpectedError("getAccountStatusForAdmin", err);
    return (
      <Shell audience="admin" header={<AppHeader />}>
        <main>
          <BackLink href={ACCOUNTS_PATH} page="account lookup" />
          <h1>Account</h1>
          <p role="alert">
            We couldn&apos;t load this account. Please reload the page to try
            again. Error ID {errorId}.
          </p>
        </main>
      </Shell>
    );
  }
  if (!status) notFound();
  return <AccountDetail status={status} />;
}
