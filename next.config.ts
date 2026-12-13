import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The API routes read the CSV/JSON data files at run time; ship them with the functions.
  outputFileTracingIncludes: {
    "/api/**": ["./data/**"],
    "/": ["./data/**"],
  },
};

export default nextConfig;
