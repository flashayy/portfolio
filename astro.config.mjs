// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';

export default defineConfig({
  site: 'https://portfolio-beta-self-68.vercel.app',
  trailingSlash: 'ignore',

  prefetch: { prefetchAll: true, defaultStrategy: 'viewport' },

  build: { format: 'directory' },
  integrations: [react()],
});