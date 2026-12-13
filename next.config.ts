import type { NextConfig } from "next";

// Static export for GitHub Pages. The site lives under /PairLink there, so the deploy
// workflow sets PAGES_BASE_PATH; locally it is empty.
const basePath = process.env.PAGES_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
};

export default nextConfig;
