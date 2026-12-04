import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ObjectId } from "mongodb";
import { avatarSrc } from "@/server/accounts-family/avatars";
import { requireParent } from "@/server/identity-access/sessions";
import { getFinishState } from "@/server/shelf/finish";
import { FinishForm } from "./finish-form";
import { FinishNoteForm } from "./note-form";
import { finishRecordId } from "./schema";
import styles from "./finish.module.css";

export const dynamic = "force-dynamic";
export const metadata = { title: "Confirm finished · BookBuddies" };

const CATEGORY_NAMES = {
  readingNow: "Reading Now",
  wantToRead: "Want to Read",
  maybeLater: "Maybe Later",
  finished: "Finished",
} as const;

export default async function FinishPage({
  params,
}: {
  params: Promise<{ childId: string; bookId: string }>;
}) {
  const session = await requireParent();
  if (!session.ok) {
    if (session.error.code === "NOT_SIGNED_IN") redirect("/sign-in");
    notFound();
  }
  const { childId, bookId: segment } = await params;
  let bookId: string;
  try {
    bookId = decodeURIComponent(segment);
  } catch {
    notFound();
  }
  if (
    !finishRecordId.safeParse(childId).success ||
    !finishRecordId.safeParse(bookId).success
  )
    notFound();
  const state = await getFinishState(session.data.familyId, childId, bookId);
  if (!state) notFound();
  const back = `/parent/children/${encodeURIComponent(childId)}/shelf`;

  return (
    <main className={styles.page}>
      <h1>Confirm finished</h1>
      {state.kind === "not-waiting" && (
        <>
          <p>This book isn't waiting for a decision any more.</p>
          <p>
            {state.category
              ? `It's in ${CATEGORY_NAMES[state.category]}.`
              : "It's no longer on the shelf."}
          </p>
        </>
      )}
      {state.kind === "unavailable" && (
        <p>This book isn't available right now.</p>
      )}
      {(state.kind === "awaiting" || state.kind === "confirmed") && (
        <>
          <h2>{state.title}</h2>
          <p>
            <Image
              src={avatarSrc(state.avatar)}
              alt=""
              width={48}
              height={48}
            />{" "}
            {state.nickname}
          </p>
          {state.kind === "confirmed" && (
            <>
              <p>This book's finish is confirmed.</p>
              <FinishNoteForm
                childId={childId}
                bookId={bookId}
                note={state.note}
              />
            </>
          )}
        </>
      )}
      <FinishForm
        fields={
          state.kind === "awaiting"
            ? {
                childId,
                bookId,
                expectedEntryId: state.expectedEntryId,
                expectedWriteVersion: state.expectedWriteVersion,
                attemptId: new ObjectId().toHexString(),
              }
            : null
        }
      />
      <p>
        <Link href={back}>Back to shelf</Link>
      </p>
    </main>
  );
}
