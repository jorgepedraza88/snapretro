import type { NextConfig } from 'next';

// TEMPORARY (until phase 3): Next.js only serves the AI summary endpoint in src/app/api
// (`pnpm dev:api`). The UI is the Vite SPA and data goes straight to Supabase.
// Remove Next.js entirely when the summary moves to a Supabase Edge Function.
const nextConfig: NextConfig = {
  reactStrictMode: false,
  typescript: {
    tsconfigPath: 'tsconfig.next.json'
  }
};

export default nextConfig;
