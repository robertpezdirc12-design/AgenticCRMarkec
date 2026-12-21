import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
  // Lint during build is fine; typecheck happens separately via `npm run typecheck`.
};

export default nextConfig;
