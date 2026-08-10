import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  allowedDevOrigins: ['192.168.1.4', '192.168.1.4:3000'],
};

export default nextConfig;
