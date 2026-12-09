"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { buttonClass } from "@/app/_components/buttons";
import { signOutCatalogAdmin } from "./actions";

export function CatalogSignOut() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function signOut() {
    setBusy(true);
    setMessage("");
    try {
      const result = await signOutCatalogAdmin();
      if (result.ok || result.error.code === "NOT_SIGNED_IN") {
        router.replace("/sign-in");
        router.refresh();
        return;
      }
      const { message, errorId } = result.error;
      setMessage(errorId ? `${message} (Error ID: ${errorId})` : message);
    } catch {
      setMessage("We couldn't sign you out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void signOut();
      }}
    >
      <button
        type="submit"
        className={buttonClass("secondary")}
        disabled={busy}
      >
        {busy ? "Signing out…" : "Sign out"}
      </button>
      {message && <p role="alert">{message}</p>}
    </form>
  );
}
