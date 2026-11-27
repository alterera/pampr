import type { NextConfig } from "next";

// Landing site only (givoraworld.com / pampr.io). The dashboard lives in ../frontend.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
