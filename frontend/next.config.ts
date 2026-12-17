import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ['192.168.1.4', '192.168.1.4:3000'],
  async rewrites() {
    const apiOrigin = process.env.NODE_ENV === "development"
      ? "http://localhost:8000"
      : "http://backend:8000";

    return [{
      source: "/backend/:path*",
      destination: `${apiOrigin}/:path*`,
    }];
  },
};

export default nextConfig;
