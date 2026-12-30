// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';

const base = process.env.BASE_PATH || '/';

export default defineConfig({
  site: 'https://jdebenit.github.io',
  base,
  integrations: [react()],
  server: {
    port: 4322,
  },
  vite: {
    server: {
      fs: {
        allow: ['..'],
      },
    },
  },
});
