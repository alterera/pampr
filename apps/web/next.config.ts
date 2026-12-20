import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  // Old links: Discover and Explore are now the home page.
  async redirects() {
    return ['/discover', '/explore'].map((source) => ({ source, destination: '/', permanent: true }));
  },
  allowedDevOrigins: ['192.168.0.100'],
};

export default nextConfig;
