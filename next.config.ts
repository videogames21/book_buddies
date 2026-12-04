import type { NextConfig } from "next";
import { AVATAR_ASSET_QUERY } from "./src/server/accounts-family/avatars";

const nextConfig: NextConfig = {
  images: {
    localPatterns: [
      { pathname: "/**", search: "" },
      { pathname: "/avatars/*.png", search: AVATAR_ASSET_QUERY },
    ],
  },
  experimental: {
    agentUpgrade: "security",
    // Lets admin pages end with HTTP 403 through forbidden() (design/adm.md, Components).
    authInterrupts: true,
  },
};

export default nextConfig;
