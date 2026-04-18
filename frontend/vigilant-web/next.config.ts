import type { NextConfig } from "next";

const GATEWAY_URL = process.env.NEXT_PUBLIC_API_GATEWAY_URL || "http://localhost:8100";

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        // Single catch-all: every /api/* call is proxied to the Gateway.
        // New microservices added behind the Gateway need ZERO frontend changes.
        source: "/api/:path*",
        destination: `${GATEWAY_URL}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
