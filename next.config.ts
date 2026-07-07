import type { NextConfig } from "next";

// Static export for GitHub Pages. `basePath` is set only in the Pages build
// (via env) so local dev still serves at root.
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
  basePath: process.env.PAGES_BASE_PATH || undefined,
  allowedDevOrigins: [
    "nbg2.tail431a46.ts.net",
    "*.tail431a46.ts.net",
    "localhost",
    "127.0.0.1",
  ],
};

export default nextConfig;
