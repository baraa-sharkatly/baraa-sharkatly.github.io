import { defineConfig } from 'astro/config';

// Deployed as the GitHub Pages user site: https://baraa-sharkatly.github.io/
export default defineConfig({
  site: 'https://baraa-sharkatly.github.io',
  base: '/',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
});
