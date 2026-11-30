import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Resolves the `@/*` alias declared in tsconfig.json
    tsconfigPaths: true
  },
  server: {
    port: 3000,
    strictPort: true,
    proxy: {
      // TEMPORARY (phase 1): the REST API is still served by Next.js route handlers
      // (`pnpm dev:api`). Removed in phase 2 when the data layer talks to Supabase directly.
      '/api': 'http://localhost:3001'
    }
  }
});
