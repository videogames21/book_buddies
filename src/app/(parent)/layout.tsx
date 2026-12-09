import type { ReactNode } from "react";
import { Shell } from "@/app/_components/shell";

// Every parent page, in the parent shell (§8.2.12). A layout is never the session check
// (§8.1), so it reads no session: each page checks it, then renders its own header with
// Sign out (parent-header.tsx), so a signed-in parent can sign out from anywhere in the
// parent area, including the child form a newly confirmed parent is sent to (OI-44, 8a).
export default function ParentLayout({ children }: { children: ReactNode }) {
  return <Shell audience="parent">{children}</Shell>;
}
