import { notFound } from "next/navigation";
import { getAccountStatusForAdmin } from "@/server/administration/account-suspensions";
import { requireAdminPage } from "../../../access";
import { AccountDetail } from "./account-detail";

type Props = { params: Promise<{ kind: string; accountId: string }> };

const CHILD_ID = /^[0-9a-f-]{36}$/;
const USER_ID = /^[0-9a-f]{24}$/;

/**
 * UC-ADM-reinstate-account step 2. The admin check comes first (§8.1). A kind other than
 * `child` or `parent`, an ID that does not fit it, or an unknown account is not found
 * (1a).
 */
export default async function AccountPage({ params }: Props) {
  await requireAdminPage();
  const { kind, accountId } = await params;
  const accountKind =
    kind === "child" && CHILD_ID.test(accountId)
      ? "child"
      : kind === "parent" && USER_ID.test(accountId)
        ? "parent"
        : null;
  if (!accountKind) notFound();
  const status = await getAccountStatusForAdmin(accountKind, accountId);
  if (!status) notFound();
  return <AccountDetail status={status} />;
}
