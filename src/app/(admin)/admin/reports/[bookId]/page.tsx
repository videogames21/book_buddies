import { notFound } from "next/navigation";
import { z } from "zod";
import { listOpenBookReports } from "@/server/accounts-family/admin-book-reports";
import { loadBookBlockPreview } from "@/server/administration/book-decisions";
import { AdminHeader } from "../../admin-header";
import { CATALOG_PATH, requireAdminPage } from "../../access";
import { DecisionForm } from "../decision-form";

type Props = {
  params: Promise<{ bookId: string }>;
  searchParams: Promise<{ from?: string; decision?: string }>;
};

export default async function ReportedBookPage({
  params,
  searchParams,
}: Props) {
  await requireAdminPage();
  const { bookId } = await params;
  if (!z.uuid().safeParse(bookId).success) notFound();
  const { from, decision } = await searchParams;
  const entry = from === "catalog" ? "catalog" : "reports";
  const preview = await loadBookBlockPreview(bookId);
  if (!preview) notFound();
  const reports = entry === "reports" ? await listOpenBookReports(bookId) : [];
  const canDecide = entry === "catalog" || reports.length > 0;
  // One back link (§8.2.12): blocking from the Catalog and reviewing a reported book are
  // two screens of UC-ADM-block-content, and each goes back to the page it starts from.
  const back =
    entry === "catalog"
      ? { href: CATALOG_PATH, page: "Catalog" }
      : { href: "/admin/reports", page: "reported books" };
  const page = (
    <main>
      <h1>{preview.title}</h1>
      {decision === "warned" && <p role="status">Warning sent.</p>}
      <p>
        Status: {preview.status}
        {preview.reason && ` (${preview.reason})`}
      </p>
      {entry === "reports" && (
        <section>
          <h2>Open reports</h2>
          {reports.length ? (
            <ul>
              {reports.map((report) => (
                <li key={report.id}>
                  {report.reason} · Account {report.accountRef}
                  <DecisionForm
                    bookId={bookId}
                    entry="reports"
                    kind="warn"
                    reportId={report.id}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <p>There are no open reports for this book.</p>
          )}
        </section>
      )}
      {canDecide && preview.status !== "blocked" && (
        <>
          <p>
            Blocking removes this book from recommendations and {preview.count}{" "}
            shelf entries.
          </p>
          <DecisionForm bookId={bookId} entry={entry} kind="block" />
        </>
      )}
      {entry === "reports" && canDecide && (
        <DecisionForm
          bookId={bookId}
          entry={entry}
          kind={preview.status === "blocked" ? "close" : "discard"}
        />
      )}
    </main>
  );
  return (
    <>
      <AdminHeader back={back} />
      {page}
    </>
  );
}
