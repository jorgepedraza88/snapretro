import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Resolves the `@/*` alias declared in tsconfig.json
    tsconfigPaths: true
  },
  server: {
    port: 3000,
    strictPort: true,
    proxy: {
      // TEMPORARY (until phase 3): the AI summary endpoint (/api/summarize) is still a Next.js
      // route handler (`pnpm dev:api`). Data goes straight to Supabase; nothing else uses /api.
      '/api': 'http://localhost:3001'
    }
  }
});
