import type { NextConfig } from "next";

const backendUrl = (
  process.env.BACKEND_URL || "http://127.0.0.1:8000"
).replace(/\/+$/, "");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,

  async rewrites() {
    return [
      {
        source: "/backend/auth/:action",
        destination: `${backendUrl}/api/auth/:action/`,
      },
    ];
  },
};

export default nextConfig;