import Link from "next/link";
import { buttonClass } from "@/app/_components/buttons";
import { listBooksForAdmin, type AdminBookRow } from "@/server/catalog/books";
import { AdminHeader } from "../admin-header";
import { NEW_BOOK_PATH, requireAdminPage } from "../access";
import styles from "./catalog.module.css";

export const metadata = { title: "Catalog · BookBuddies" };

// UC-ADM-add-content step 7 (and step 1's Add Book button): every book, blocked ones
// included, newest first, with every stored field (design/adm.md).
const list = (values: string[] | undefined) => values?.join(", ") ?? "";
const COLUMNS: { label: string; cell: (book: AdminBookRow) => string }[] = [
  { label: "Title", cell: (b) => b.title },
  { label: "Author", cell: (b) => b.author },
  { label: "Year", cell: (b) => String(b.year) },
  { label: "ISBN", cell: (b) => b.isbn ?? "" },
  { label: "Genres", cell: (b) => list(b.genres) },
  { label: "Subjects", cell: (b) => list(b.subjects) },
  { label: "Moods", cell: (b) => list(b.moods) },
  { label: "Format", cell: (b) => b.format },
  { label: "Length", cell: (b) => b.length },
  { label: "Ages", cell: (b) => `${String(b.ageMin)}–${String(b.ageMax)}` },
  { label: "Reading challenge", cell: (b) => b.readingChallenge },
  { label: "Reading level", cell: (b) => b.readingLevel ?? "" },
  { label: "Custom tags", cell: (b) => list(b.customTags) },
  { label: "Match key", cell: (b) => b.matchKey },
  { label: "Status", cell: (b) => b.status },
  { label: "Added", cell: (b) => b.createdAt.toISOString().slice(0, 10) },
];
export default async function CatalogListPage({
  searchParams,
}: {
  searchParams: Promise<{ decision?: string }>;
}) {
  const admin = await requireAdminPage();
  const books = await listBooksForAdmin(admin);
  const { decision } = await searchParams;

  // The header after the admin check (§8.1, §8.2.12); the catalog is a starting page, so
  // it has no back link.
  const page = (
    <main className={styles.page}>
      <h1>Catalog</h1>
      {decision === "blocked" && <p role="status">Book blocked.</p>}
      <p>
        <Link className={buttonClass("primary")} href={NEW_BOOK_PATH}>
          Add Book
        </Link>
      </p>
      <p>
        <Link href="/admin/reports">Reported books</Link>
      </p>
      {books.length === 0 ? (
        <p>There are no books in the catalog yet.</p>
      ) : (
        <div className={styles.scroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                {COLUMNS.map((column) => (
                  <th key={column.label} scope="col">
                    {column.label}
                  </th>
                ))}
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {books.map((book) => (
                <tr key={book.id}>
                  {COLUMNS.map((column) => (
                    <td key={column.label}>{column.cell(book)}</td>
                  ))}
                  <td>
                    {book.status === "blocked" ? (
                      book.blockReason
                    ) : (
                      <Link href={`/admin/reports/${book.id}?from=catalog`}>
                        Block book
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
  return (
    <>
      <AdminHeader />
      {page}
    </>
  );
}
