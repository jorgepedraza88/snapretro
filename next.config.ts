import type { NextConfig } from 'next';

// TEMPORARY (phase 1): Next.js only serves the REST API in src/app/api (`pnpm dev:api`).
// The UI is the Vite SPA. Remove Next.js entirely in phase 2.
const nextConfig: NextConfig = {
  reactStrictMode: false,
  typescript: {
    tsconfigPath: 'tsconfig.next.json'
  }
};

export default nextConfig;
