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
  // Discover lives at /clips: browsers still remember that /discover once led to Home for good.
  async redirects() {
    return [
      { source: '/discover', destination: '/clips' },
      { source: '/explore', destination: '/clips' },
      { source: '/photos', destination: '/collection' },
    ].map((r) => ({ ...r, permanent: false }));
  },
  allowedDevOrigins: ['192.168.0.100'],
};

export default nextConfig;
