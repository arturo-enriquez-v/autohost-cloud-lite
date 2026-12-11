import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  cacheMaxMemorySize: 0,
  async headers() {
    // Pages where one click grants access (OAuth consent, CLI authorization) must not be framed by
    // another site (clickjacking).
    const noFraming = [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
    ];
    return [
      { source: "/oauth/:path*", headers: noFraming },
      { source: "/cli-auth", headers: noFraming },
    ];
  },
};

export default nextConfig;
