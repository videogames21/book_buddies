import type { ReactNode } from "react";
import { Shell } from "@/app/_components/shell";
import { getConfig, getPrivacyNoticeUrl } from "@/server/lib/config";
import { KeepAlive } from "./keep-alive";
import { PrivacyFooter } from "./privacy-footer";

// Every child page, in the child shell (§8.2.12). The privacy notice is linked from the
// child's home screen and from every place information is collected from a child
// (BR-coppa-notice, 16 CFR 312.4(d)). A layout is never the session check (§8.1), so it
// reads no session: each page checks it, then renders its own header (child-header.tsx).
// Dynamic, so a build needs no configuration.
export const dynamic = "force-dynamic";

export default function ChildLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Shell
        audience="child"
        footer={<PrivacyFooter href={getPrivacyNoticeUrl()} />}
      >
        {children}
      </Shell>
      <KeepAlive seconds={getConfig().CHILD_KEEPALIVE_SECONDS} />
    </>
  );
}
