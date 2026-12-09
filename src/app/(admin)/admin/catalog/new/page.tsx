import { listCustomTags } from "@/server/catalog/books";
import { AdminHeader } from "../../admin-header";
import { CATALOG_PATH, requireAdminPage } from "../../access";
import { NewBookForm } from "./new-book-form";
import styles from "./new-book.module.css";

export const metadata = { title: "Add a book · BookBuddies" };

// UC-ADM-add-content steps 1 to 3. The page checks the admin itself (§8.1); the action
// checks again, because an action can be called without the page. Its one back link goes
// to the Catalog (§8.2.12).
export default async function NewBookPage() {
  const admin = await requireAdminPage();
  const existingCustomTags = await listCustomTags(admin);

  return (
    <>
      <AdminHeader back={{ href: CATALOG_PATH, page: "Catalog" }} />
      <main className={styles.page}>
        <NewBookForm existingCustomTags={existingCustomTags} />
      </main>
    </>
  );
}
