import type { NextConfig } from 'next';

// TEMPORARY (until phase 3): Next.js only serves the AI endpoints in src/app/api (summary and
// card sorting, `pnpm dev:api`). The UI is the Vite SPA and data goes straight to Supabase.
// Remove Next.js entirely when they move to Supabase Edge Functions.
const nextConfig: NextConfig = {
  reactStrictMode: false,
  typescript: {
    tsconfigPath: 'tsconfig.next.json'
  }
};

export default nextConfig;
