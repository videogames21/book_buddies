"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SIGN_IN_PATH } from "@/app/(parent)/parent/onboarding/paths";
import type { ActionResult } from "@/server/lib/action-result";
import { signOutParent } from "./actions";

/**
 * Sign-out (OI-44), shown at the top of every parent page by the (parent) layout and, with
 * `signOutAdmin`, on every admin page through `AdminHeader` (§8.2.12; review of #218).
 * `signOut` is the server action for the page's audience; it defaults to the parent's.
 */
export function SignOutButton({
  className,
  buttonClassName,
  signOut: endSession = signOutParent,
}: {
  className?: string;
  /** The button's own style, where the page's bar does not style it (the admin header). */
  buttonClassName?: string;
  signOut?: () => Promise<ActionResult<null, string>>;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setBusy(true);
    setFailed(false);
    try {
      const result = await endSession();
      if (result.ok || result.error.code === "NOT_SIGNED_IN") {
        router.replace(SIGN_IN_PATH);
        router.refresh();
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
        void signOut();
      }}
    >
      <button type="submit" className={buttonClassName} disabled={busy}>
        {busy ? "Signing out..." : "Sign out"}
      </button>
      {failed && (
        <p role="alert">We couldn&apos;t sign you out. Please try again.</p>
      )}
    </form>
  );
}
