import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep `next dev` and `next build` artifacts isolated so validation builds
  // cannot invalidate a running development server's chunks.
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  output:
    process.env.NEXT_OUTPUT_MODE === "standalone" ? "standalone" : undefined,
  transpilePackages: [
    "@popapost/adapter-whatsapp",
    "@popapost/core",
    "@popapost/ui",
  ],
};

export default nextConfig;
