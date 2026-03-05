import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'standalone',
  // Don't prerender API routes during build
  trailingSlash: false,
  // Skip page data collection during build
  experimental: {
    cacheComponents: false,
  },
};

export default nextConfig;
