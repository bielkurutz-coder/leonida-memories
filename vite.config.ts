import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  build: { assetsInlineLimit: 100_000 },
  server: { allowedHosts: ['.chatgpt.com', '.chatgpt-team.site', '.oaiusercontent.com'] },
})
