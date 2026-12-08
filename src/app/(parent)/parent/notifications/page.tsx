import { notFound, redirect } from "next/navigation";
import { getChildForFamily } from "@/server/accounts-family/child-accounts";
import { getParentNameForFamily } from "@/server/identity-access/parent-accounts";
import {
  requireParent,
  type ParentSession,
} from "@/server/identity-access/sessions";
import {
  listParentNotices,
  type StoredParentNotice,
} from "@/server/notification/parent-warnings";
import { REINSTATEMENT_REASON_LABELS } from "@/shared/administration/reinstatement";
import { ParentHeader } from "@/app/(parent)/parent-header";
import { NoticeList } from "./notice-list";

const FALSE_REPORT_WARNING =
  "False reports are not allowed and may lead to your account being suspended.";
const WITH_IT = ", and so are the family accounts suspended with it.";
const OTHERS_STAY =
  " Any account with a suspension of its own stays suspended.";

/**
 * A reinstatement notice's text (design/adm.md, UC-ADM-reinstate-account; provisional
 * until the team agrees them, `OI-92`). The nickname or name is read now, through the
 * parent's own family reads, and never stored. A notice whose subject is no longer in
 * the family is left out.
 */
async function reinstatementText(
  parent: ParentSession,
  notice: StoredParentNotice,
): Promise<string | null> {
  let sentence: string;
  if (notice.childId !== undefined) {
    const child = await getChildForFamily(parent.familyId, notice.childId);
    if (!child) return null;
    sentence = `${child.nickname}'s account is active again.`;
  } else if (notice.subjectParentId !== undefined) {
    const subjectId = notice.subjectParentId.toHexString();
    const subject = await getParentNameForFamily(parent.familyId, subjectId);
    if (!subject) return null;
    const own = subjectId === parent.userId;
    const whose = own ? "Your" : `${subject.name ?? "The other parent"}'s`;
    sentence =
      subject.parentRole === "main"
        ? `${whose} account is active again${WITH_IT}`
        : `${whose} account is active again.`;
  } else {
    return null;
  }
  const stays = notice.othersStaySuspended ? OTHERS_STAY : "";
  const reason = notice.reason
    ? ` Reason: ${REINSTATEMENT_REASON_LABELS[notice.reason]}.`
    : "";
  return `${sentence}${stays}${reason}`;
}

/**
 * The signed-in parent's notices (§8.1): the false-report warning (a stored warning with
 * no kind is one) and the reinstatement notices (UC-ADM-reinstate-account step 7).
 */
export default async function ParentNotifications() {
  const parent = await requireParent();
  if (!parent.ok) {
    if (parent.error.code === "NOT_SIGNED_IN") redirect("/sign-in");
    notFound();
  }
  const stored = await listParentNotices(parent.data);
  const notices = [];
  for (const notice of stored) {
    const text =
      notice.kind === "account-reinstated"
        ? await reinstatementText(parent.data, notice)
        : FALSE_REPORT_WARNING;
    if (text !== null) {
      notices.push({
        id: notice._id.toHexString(),
        createdAt: notice.createdAt,
        text,
      });
    }
  }
  return (
    <>
      <ParentHeader back={{ href: "/parent", page: "home" }} />
      <NoticeList notices={notices} />
    </>
  );
}
