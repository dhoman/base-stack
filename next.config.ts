import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  // Don't prerender API routes during build
  trailingSlash: false,
};

export default nextConfig;
