"use client";
import { buttonClass } from "@/app/_components/buttons";
import { ParentHeader } from "@/app/(parent)/parent-header";
export default function ChildAccountError({ reset }: { reset: () => void }) {
  return (
    <>
      {/* The error replaces the page, header and all, so it draws its own (§8.2.12). */}
      <ParentHeader />
      <main>
        <h1>Something went wrong</h1>
        <p>Please try again in a moment.</p>
        <button
          type="button"
          className={buttonClass("primary")}
          onClick={() => {
            reset();
          }}
        >
          Try again
        </button>
      </main>
    </>
  );
}
