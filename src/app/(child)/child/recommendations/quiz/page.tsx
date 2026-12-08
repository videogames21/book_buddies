import { randomUUID } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { requireChild } from "@/server/identity-access/sessions";
import { readRulesQuiz } from "@/server/recommendation/quiz-submission";
import { QUIZ_RECEIVED } from "@/shared/recommendation/quiz";
import styles from "../../child.module.css";
import { CHILD_HOME_PATH, CHILD_SIGN_IN_PATH } from "../../paths";
import { ChildHeader } from "../../../child-header";
import { readChildHeader } from "../../../read-child-header";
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
    readChildHeader(session.data.childId),
  ]);
  return (
    <>
      {/* Only shown: with no child, or a failed read, it shows the app name alone. */}
      <ChildHeader
        child={child}
        back={{ href: CHILD_HOME_PATH, page: "home" }}
      />
      <main className={styles.page}>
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
