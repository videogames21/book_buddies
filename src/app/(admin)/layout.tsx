import type { ReactNode } from "react";
import { Shell } from "@/app/_components/shell";

// Every admin page, in the admin shell (§8.2.12). A layout is never the session check
// (§8.1), so it reads no session: each page checks the admin, then renders its own
// header (admin/admin-header.tsx).
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <Shell audience="admin">{children}</Shell>;
}
