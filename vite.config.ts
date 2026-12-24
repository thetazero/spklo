/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // `npm run dev` shows the real games; SPIKE_URL=http://localhost:8080 those of a server of your own.
  server: { proxy: { '/api': { target: process.env.SPIKE_URL ?? 'https://spike.losha.dev', changeOrigin: true } } },
  test: {
    // `.claude/worktrees/` holds full checkouts of other branches, with tests of their own.
    exclude: ['**/node_modules/**', '**/dist/**', '.claude/**'],
  },
})
