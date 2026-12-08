import Link from "next/link";
import { loadReportedBookQueue } from "@/server/administration/book-decisions";
import { AdminHeader } from "../admin-header";
import { CATALOG_PATH, requireAdminPage } from "../access";

export const metadata = { title: "Reported books · BookBuddies" };

export default async function ReportQueuePage({
  searchParams,
}: {
  searchParams: Promise<{ decision?: string }>;
}) {
  await requireAdminPage();
  const queue = await loadReportedBookQueue();
  const { decision } = await searchParams;
  // The header after the admin check (§8.1, §8.2.12). Its one back link goes to the Catalog.
  const page = (
    <main>
      <h1>Reported books</h1>
      {decision === "blocked" && <p role="status">Book blocked.</p>}
      {decision === "discarded" && <p role="status">Reports discarded.</p>}
      {queue.length === 0 ? (
        <p>There are no open book reports.</p>
      ) : (
        <ul>
          {queue.map(({ bookId, title, count, reasons }) => (
            <li key={bookId}>
              <Link href={`/admin/reports/${bookId}`}>{title}</Link>
              {" — "}
              {count} {count === 1 ? "report" : "reports"} ({reasons.join(", ")}
              )
            </li>
          ))}
        </ul>
      )}
    </main>
  );
  return (
    <>
      <AdminHeader back={{ href: CATALOG_PATH, page: "Catalog" }} />
      {page}
    </>
  );
}
