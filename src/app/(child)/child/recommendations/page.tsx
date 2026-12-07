import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/app/_components/back-link";
import { getChildDisplay } from "@/server/accounts-family/child-accounts";
import { requireChild } from "@/server/identity-access/sessions";
import { isRulesQuizAvailable } from "@/server/recommendation/quiz-submission";
import { getRecommendationListForChild } from "@/server/recommendation/reactions";
import styles from "../child.module.css";
import { CHILD_HOME_PATH, CHILD_SIGN_IN_PATH } from "../paths";
import { ChildHeader } from "../../child-header";
import { RecommendationList } from "./recommendation-list";

export const metadata = { title: "My recommendations · BookBuddies" };

// UC-REC-kid-review steps 1–2 (design/rec.md, Components). Read on every load, so an
// answered, reported or blocked book is gone at once. A failed read throws to the
// retry screen (error.tsx), so no partial list is shown.
export const dynamic = "force-dynamic";

export default async function ChildRecommendationsPage() {
  const session = await requireChild();
  if (!session.ok) {
    if (session.error.code === "NOT_SIGNED_IN") redirect(CHILD_SIGN_IN_PATH);
    notFound();
  }
  // The child is the session's: no child ID is ever in the address or the request.
  const [items, child] = await Promise.all([
    getRecommendationListForChild(session.data),
    getChildDisplay(session.data.childId),
  ]);
  return (
    <>
      {/* Only shown: a page with no child to show still renders as before. */}
      <ChildHeader child={child ?? undefined} />
      <main className={styles.page}>
        <BackLink href={CHILD_HOME_PATH} page="home" />
        <h1>My recommendations</h1>
        <RecommendationList
          items={items}
          quizAvailable={isRulesQuizAvailable()}
        />
      </main>
    </>
  );
}
