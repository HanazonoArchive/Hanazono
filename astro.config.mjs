// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://hanazono.pages.dev', // change to your real domain
  output: 'static',
  prefetch: { prefetchAll: true, defaultStrategy: 'hover' },
  build: { format: 'directory' },
});
