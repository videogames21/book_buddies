import { createHash } from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { getChildDisplay } from "@/server/accounts-family/child-accounts";
import { requireChild } from "@/server/identity-access/sessions";
import { getShelfForChild } from "@/server/shelf/child-shelf";
import { ChildHeader } from "../../child-header";
import { CHILD_HOME_PATH, CHILD_SIGN_IN_PATH } from "../paths";
import { ShelfBrowser } from "./shelf-browser";

export const metadata = { title: "My Shelf · BookBuddies" };

// UC-SHLF-kid-view-shelf. Read on every load, so a removed or blocked book is gone at
// once. It changes nothing. A failed read goes to the child area's retry screen (2b).
export const dynamic = "force-dynamic";

export default async function ChildShelfPage() {
  const session = await requireChild();
  if (!session.ok) {
    if (session.error.code === "NOT_SIGNED_IN") redirect(CHILD_SIGN_IN_PATH);
    notFound();
  }
  // The child is the session's: no child ID is ever in the address or the request.
  const [view, child] = await Promise.all([
    getShelfForChild(session.data.childId),
    getChildDisplay(session.data.childId),
  ]);
  if (!child) notFound();
  // Each child of a shared browser keeps their own order. A digest, so no ID is sent.
  const digest = createHash("sha256")
    .update(session.data.childId)
    .digest("hex");
  return (
    <>
      <ChildHeader
        child={child}
        back={{ href: CHILD_HOME_PATH, page: "home" }}
      />
      <ShelfBrowser
        view={view}
        nickname={child.nickname}
        sortKey={`shelf-sort:${digest.slice(0, 16)}`}
      />
    </>
  );
}
