import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // This independently installed dashboard has its own npm lock and deployment.
  turbopack: { root: process.cwd() },
  outputFileTracingRoot: process.cwd(),
};

export default nextConfig;
