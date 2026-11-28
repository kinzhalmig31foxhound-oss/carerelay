/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // Absolute site URL for share previews (og:image must be absolute). Default: the judges' site;
  // a preview build sets VITE_SITE_URL in .env.local (git-ignored).
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const siteUrl = (env.VITE_SITE_URL || 'https://carerelay-hybrid-38729.web.app').replace(
    /\/+$/,
    '',
  );
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'carerelay-site-url',
        transformIndexHtml: (html: string) => html.replaceAll('%SITE_URL%', siteUrl),
      },
    ],
    build: {
      target: 'es2023',
      sourcemap: false,
    },
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.test.{ts,tsx}'],
      css: false,
      restoreMocks: true,
      // Headroom over the 5 s findBy ceiling (src/test/setup.ts) when the full suite runs in parallel.
      testTimeout: 15000,
    },
  };
});
