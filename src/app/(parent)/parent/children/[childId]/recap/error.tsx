"use client";
import { buttonClass } from "@/app/_components/buttons";
import { ParentHeader } from "@/app/(parent)/parent-header";
import styles from "./recap.module.css";

// UC-PAR-view-growth-report 3b (design/par.md, Parent Dashboard screens): any failed
// read replaces the whole recap with one retry message, never partial data, and no
// detail of the error (§8.2.1). An error carries no child data, so the heading names no
// child, as in 2b. retry() asks the server again and keeps the period; reset() would
// only re-render what already failed.
export default function RecapError({ retry }: { retry: () => void }) {
  return (
    <>
      {/* The error replaces the page, header and all, so it draws its own (§8.2.12). */}
      <ParentHeader back={{ href: "/parent", page: "home" }} />
      <main className={styles.page}>
        <h1>Recap</h1>
        <p>We couldn&rsquo;t load this recap just now.</p>
        <button
          type="button"
          className={buttonClass("primary")}
          onClick={() => {
            retry();
          }}
        >
          Try again
        </button>
      </main>
    </>
  );
}
