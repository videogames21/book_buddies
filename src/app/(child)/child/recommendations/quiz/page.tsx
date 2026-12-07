import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { BackLink } from "@/app/_components/back-link";
import { getChildDisplay } from "@/server/accounts-family/child-accounts";
import { requireChild } from "@/server/identity-access/sessions";
import { readRulesQuiz } from "@/server/recommendation/quiz-submission";
import { QUIZ_RECEIVED } from "@/shared/recommendation/quiz";
import styles from "../../child.module.css";
import { CHILD_HOME_PATH, CHILD_SIGN_IN_PATH } from "../../paths";
import { ChildHeader } from "../../../child-header";
import { submitRecommendationQuiz } from "./actions";
import { QuizForm } from "./quiz-form";

export default async function RecommendationQuizPage() {
  const session = await requireChild({ countsAsActivity: false });
  if (!session.ok) {
    if (session.error.code === "NOT_SIGNED_IN") redirect(CHILD_SIGN_IN_PATH);
    notFound();
  }
  const [status, child] = await Promise.all([
    readRulesQuiz(session.data.childId),
    getChildDisplay(session.data.childId),
  ]);
  return (
    <>
      {/* Only shown: a page with no child to show still renders as before. */}
      <ChildHeader child={child ?? undefined} />
      <main className={styles.page}>
        <BackLink href={CHILD_HOME_PATH} page="home" />
        <h1>Get recommendations</h1>
        {status.ok ? (
          status.data === "received" ? (
            <p>{QUIZ_RECEIVED}</p>
          ) : (
            <QuizForm
              initialRequestId={randomUUID()}
              submitAction={submitRecommendationQuiz}
            />
          )
        ) : (
          <p role="status">{status.error.message}</p>
        )}
      </main>
    </>
  );
}
