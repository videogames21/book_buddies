import { notFound, redirect } from "next/navigation";
import styles from "../../../child.module.css";
import { BackToMyShelf, RemoveConfirm } from "./remove-confirm";
import { removeBookViewForChild } from "./view";

export const metadata = { title: "Remove a book · BookBuddies" };

// UC-SHLF-kid-remove-book from the shelf (UC-SHLF-kid-view-shelf's "Remove" link). Read
// on every load, so a book removed since the shelf loaded shows as 1a. Opening the page
// writes nothing.
export const dynamic = "force-dynamic";

export default async function ChildRemoveBookPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const view = await removeBookViewForChild((await params).bookId);
  if ("redirect" in view) redirect(view.redirect);
  if ("notFound" in view) notFound();

  if (view.state === "offShelf") {
    // 1a: the message, then a large button back. No form.
    return (
      <main className={styles.page}>
        <h1>This book is already off your shelf.</h1>
        <BackToMyShelf />
      </main>
    );
  }
  return <RemoveConfirm bookId={view.bookId} title={view.title} />;
}
