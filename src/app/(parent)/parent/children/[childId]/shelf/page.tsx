import { notFound, redirect } from "next/navigation";
import { requireParent } from "@/server/identity-access/sessions";
import { getShelfForParent } from "@/server/shelf/parent-shelf";
import { finishRecordId } from "./[bookId]/finish/schema";
import { ParentHeader } from "@/app/(parent)/parent-header";
import { ShelfBrowser } from "./shelf-browser";

// UC-SHLF-parent-view-shelf. Read on every load: a cached shelf could show a book that a
// block or a removal has already taken off (design/shlf.md, Key decisions).
export const dynamic = "force-dynamic";

export default async function ParentShelfPage({
  params,
  searchParams,
}: {
  params: Promise<{ childId: string }>;
  searchParams?: Promise<{ finish?: string | string[] }>;
}) {
  const session = await requireParent();
  if (!session.ok) {
    if (session.error.code === "NOT_SIGNED_IN") redirect("/sign-in");
    notFound();
  }
  const { childId } = await params;
  // Another family's child, an unknown ID and a malformed ID all give the same 404 (2c).
  const view = await getShelfForParent(session.data.familyId, childId);
  if (!view) notFound();
  const finish = finishRecordId.safeParse((await searchParams)?.finish);
  return (
    <>
      <ParentHeader back={{ href: "/parent", page: "home" }} />
      <ShelfBrowser
        view={view}
        childId={childId}
        finishBookId={finish.success ? finish.data : undefined}
      />
    </>
  );
}
