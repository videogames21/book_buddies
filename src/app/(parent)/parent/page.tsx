import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { avatarSrc } from "@/server/accounts-family/avatars";
import { listChildrenForFamily } from "@/server/accounts-family/child-accounts";
import { getOnboardingStep } from "@/server/accounts-family/families";
import { requireAdmin, requireParent } from "@/server/identity-access/sessions";
import { listPendingBatchesForFamily } from "@/server/recommendation/batches";
import { listAwaitingFinishesForFamily } from "@/server/shelf/finish";
import { ParentHeader } from "@/app/(parent)/parent-header";
import { AwaitingFinishes } from "./awaiting-finishes";
import {
  CHECK_EMAIL_PATH,
  NEW_CHILD_PATH,
  SIGN_IN_PATH,
} from "./onboarding/paths";
import styles from "./children/new/new-child.module.css";
import { PendingBatches } from "./pending-batches";
import yourChildren from "./your-children.module.css";

export const metadata = { title: "Home · BookBuddies" };
// The pending batches change with every confirmation and deadline (UC-REC-parent-review 1).
export const dynamic = "force-dynamic";

// The parent entry point and onboarding gate (UC-PAR-onboarding 8a), and the parent home:
// the family's children, each with View recap and Shelf (UC-PAR-view-growth-report steps
// 1-2, 2a; design/par.md, Parent Dashboard screens).
export default async function ParentHomePage() {
  const session = await requireParent();
  if (!session.ok) {
    if (session.error.code === "NOT_SIGNED_IN") redirect(SIGN_IN_PATH);
    // An admin signs in on the parent page and goes on to the catalog.
    if ((await requireAdmin()).ok) redirect("/admin/catalog");
    notFound();
  }

  if (session.data.parentRole === "main") {
    const step = await getOnboardingStep(session.data.familyId);
    if (step === "awaiting" || step === "expired") redirect(CHECK_EMAIL_PATH);
    if (step === "revoked") redirect("/parent/settings");
    if (step === "needs-first-child") redirect(NEW_CHILD_PATH);
  }

  const { familyId } = session.data;
  const [pending, awaiting, family] = await Promise.all([
    listPendingBatchesForFamily(familyId),
    listAwaitingFinishesForFamily(familyId),
    listChildrenForFamily(familyId),
  ]);
  return (
    <>
      {/* A home page: no back link (§8.2.12). */}
      <ParentHeader />
      <main className={styles.page}>
        <h1>Welcome to BookBuddies</h1>
        <PendingBatches batches={pending} />
        <AwaitingFinishes books={awaiting} />
        {family.length > 0 && (
          <section aria-labelledby="your-children">
            <h2 id="your-children">Your children</h2>
            <ul className={yourChildren.list}>
              {family.map((child) => (
                <li key={child._id} className={yourChildren.row}>
                  <Image
                    src={avatarSrc(child.avatar)}
                    alt=""
                    width={48}
                    height={48}
                  />
                  <span className={yourChildren.nickname}>
                    {child.nickname}
                  </span>
                  <span className={yourChildren.links}>
                    <Link
                      href={`/parent/children/${child._id}/recap`}
                      aria-label={`View recap for ${child.nickname}`}
                      prefetch={false}
                    >
                      View recap
                    </Link>
                    <Link
                      href={`/parent/children/${child._id}/shelf`}
                      aria-label={`Shelf of ${child.nickname}`}
                      prefetch={false}
                    >
                      Shelf
                    </Link>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p>
          <Link href="/parent/settings">Account settings</Link>
        </p>
        <p>
          <Link href={NEW_CHILD_PATH}>Add a Child</Link>
        </p>
        <p>
          <Link href="/parent/notifications">Notifications</Link>
        </p>
      </main>
    </>
  );
}
