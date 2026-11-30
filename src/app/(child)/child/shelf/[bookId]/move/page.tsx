import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireChild } from "@/server/identity-access/sessions";
import { getMovableBook } from "@/server/shelf/move-book";
import { CHILD_SIGN_IN_PATH } from "../../../paths";
import shelfStyles from "../../shelf.module.css";
import { MoveForm } from "./move-form";
import { moveBookSchema } from "./schema";

export const metadata: Metadata = {
  title: "Move a book · BookBuddies",
  referrer: "no-referrer",
};

export const dynamic = "force-dynamic";

function BackToShelf({ consentRefusal = false }: { consentRefusal?: boolean }) {
  return (
    <main>
      <h1>Move a book</h1>
      <div className={shelfStyles.panel}>
        <p>
          {consentRefusal
            ? "Something went wrong. Please ask a grown-up."
            : "This book isn’t available to move right now."}
        </p>
        <Link href="/child/shelf">Back to shelf</Link>
      </div>
    </main>
  );
}

export default async function ChildMoveBookPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const session = await requireChild();
  if (!session.ok) {
    if (session.error.code === "NOT_SIGNED_IN") redirect(CHILD_SIGN_IN_PATH);
    notFound();
  }

  const { bookId: segment } = await params;
  let bookId: string;
  try {
    bookId = decodeURIComponent(segment);
  } catch {
    return <BackToShelf />;
  }
  const parsed = moveBookSchema.shape.bookId.safeParse(bookId);
  if (!parsed.success) return <BackToShelf />;

  const result = await getMovableBook(session.data, parsed.data);
  if (!result.ok) {
    return (
      <BackToShelf
        consentRefusal={
          result.error.code === "CONSENT_NOT_CONFIRMED" ||
          result.error.code === "CHILD_NOT_FOUND"
        }
      />
    );
  }

  const book = result.data;
  return (
    <main>
      <h1>Move a book</h1>
      <MoveForm
        bookId={book.bookId}
        title={book.title}
        category={book.category}
        awaitingConfirmation={book.awaitingConfirmation}
      />
    </main>
  );
}
