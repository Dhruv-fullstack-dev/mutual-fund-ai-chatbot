import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  css: { postcss: { plugins: [] } },
  test: {
    globals: false,
    include: ['tests/**/*.test.{ts,tsx}'],
    environmentMatchGlobs: [['tests/ui/**/*.test.tsx', 'happy-dom']],
    environment: 'node',
    setupFiles: ['./tests/setup.ts', './tests/ui/setup.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.ts'],
      exclude: ['src/lib/types/**', 'src/app/**'],
      thresholds: {
        lines: 80,
        functions: 80,
        branches: 80,
        statements: 80,
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
})
