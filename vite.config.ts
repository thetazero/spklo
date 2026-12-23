/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // `npm run dev` shows the real games.
  server: { proxy: { '/api': { target: 'https://spike.losha.dev', changeOrigin: true } } },
  test: {
    // `.claude/worktrees/` holds full checkouts of other branches; without this,
    // `vitest run src/eval/eval.test.ts` matches their copies too and prints a
    // second, stale eval report.
    exclude: ['**/node_modules/**', '**/dist/**', '.claude/**'],
  },
})
