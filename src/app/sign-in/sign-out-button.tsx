"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CHILD_SIGN_IN_PATH } from "@/app/(child)/child/paths";
import { signOutChild } from "@/app/(child)/child/sign-in/actions";
import { SIGN_IN_PATH } from "@/app/(parent)/parent/onboarding/paths";
import type { Audience } from "@/app/_components/shell";
import type { ActionResult } from "@/server/lib/action-result";
import { signOutParent } from "./actions";

/**
 * The one Sign out button (OI-44, §8.2.12), in the header bar of every parent page
 * (`ParentHeader`), every admin page (`AdminHeader`, with `audience="admin"` and `signOutAdmin`) and the child
 * home (`ChildHeader`, with `audience="child"`). Each audience keeps its own server
 * action and lands on its own side of the shared sign-in page. `signOut` is the server
 * action for a parent or admin page; it defaults to the parent's.
 */
export function SignOutButton({
  audience = "parent",
  className,
  buttonClassName,
  signOut = signOutParent,
}: {
  /** A child's goes to the Kid side with a full load and words a child can follow. */
  audience?: Exclude<Audience, "public">;
  className?: string;
  /** The button's own style, where the page's bar does not style it. */
  buttonClassName?: string;
  signOut?: () => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const child = audience === "child";

  async function submit() {
    setBusy(true);
    setFailed(false);
    try {
      const result = await (child ? signOutChild() : signOut());
      if (result.ok || result.error.code === "NOT_SIGNED_IN") {
        if (child) {
          // A full load drops the router's cache, so Back cannot show a child page.
          window.location.replace(CHILD_SIGN_IN_PATH);
        } else {
          router.replace(SIGN_IN_PATH);
          router.refresh();
        }
        return;
      }
      setFailed(true);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <form
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <button type="submit" className={buttonClassName} disabled={busy}>
        {busy ? "Signing out…" : "Sign out"}
      </button>
      {failed && (
        <p role="alert">
          {child
            ? "That didn’t work. Try again or ask a grown-up."
            : "We couldn’t sign you out. Please try again."}
        </p>
      )}
    </form>
  );
}
