import type { NextConfig } from "next";

// Landing site only (givoraworld.com / pampr.io). The dashboard lives in ../web.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // AVIF first: roughly a third smaller than WebP for photos.
  images: { formats: ['image/avif', 'image/webp'] },
  // The addresses that were submitted to Google's branding form.
  async redirects() {
    return [
      { source: "/privacy-policy", destination: "/privacy", permanent: false },
      { source: "/terms-of-service", destination: "/terms", permanent: false },
    ];
  },
};

export default nextConfig;
