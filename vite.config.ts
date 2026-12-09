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
    strictPort: true
  }
});
