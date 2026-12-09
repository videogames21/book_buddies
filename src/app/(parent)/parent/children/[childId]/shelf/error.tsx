"use client";
import { buttonClass } from "@/app/_components/buttons";
import { ParentHeader } from "@/app/(parent)/parent-header";

// The shelf's error page. It replaces the page, header and all, so it draws its own header
// with the shelf's one back link, to home (§8.2.12; review of #223). The other child pages
// keep children/error.tsx.
export default function ParentShelfError({ reset }: { reset: () => void }) {
  return (
    <>
      <ParentHeader back={{ href: "/parent", page: "home" }} />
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
