import { defineConfig } from 'astro/config';

// Deployed as a GitHub Pages project site: https://mahmoudalbndkji.github.io/baraa-sharkatly/
export default defineConfig({
  site: 'https://mahmoudalbndkji.github.io',
  base: '/baraa-sharkatly',
  trailingSlash: 'always',
  build: { inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
});
