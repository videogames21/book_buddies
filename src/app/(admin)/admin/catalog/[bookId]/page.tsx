import { notFound } from "next/navigation";
import { AppHeader } from "@/app/_components/app-header";
import { BackLink } from "@/app/_components/back-link";
import { buttonClass } from "@/app/_components/buttons";
import { Shell } from "@/app/_components/shell";
import { listCustomTags, readBookForAdmin } from "@/server/catalog/books";
import { CATALOG_PATH, requireAdminPage } from "../../access";
import styles from "../new/new-book.module.css";
import { signOutCatalogAdmin } from "./actions";
import { CatalogEditor } from "./catalog-editor";

export const metadata = { title: "Edit a catalog book · BookBuddies" };

export default async function EditCatalogPage({
  params,
}: {
  params: Promise<{ bookId: string }>;
}) {
  const admin = await requireAdminPage();
  const { bookId } = await params;
  const book = await readBookForAdmin(admin, bookId);
  if (!book) notFound();
  const tags = await listCustomTags(admin);

  return (
    <Shell
      audience="admin"
      header={
        <AppHeader
          signOut={
            <form action={signOutCatalogAdmin}>
              <button type="submit" className={buttonClass("secondary")}>
                Sign out
              </button>
            </form>
          }
        />
      }
    >
      <main className={styles.page}>
        <BackLink href={CATALOG_PATH} page="Catalog" />
        <CatalogEditor initial={book} existingCustomTags={tags} />
      </main>
    </Shell>
  );
}
