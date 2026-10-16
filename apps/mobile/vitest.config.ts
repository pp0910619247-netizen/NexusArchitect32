import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['src/lib/auth/google-sign-in.test.ts'],
    coverage: {
      provider: 'v8',
      // Ratchet over the device-side logic that runs without a native runtime:
      // AI chat, memory policy/expiry, retrieval ranking, wallet validation.
      // `.tsx` screens and hooks (`use-ai-chat`, `use-mining`) and the SQLite
      // layer (`db.ts`) are not gated yet — they need a React/SQLite harness.
      // Target for the next pass is to bring this block to the 80% used by the
      // backend/shared/indexer gates.
      include: ['src/lib/**/*.ts', 'src/memory/**/*.ts'],
      exclude: ['**/*.test.ts'],
      // Measured 59.7–62.3% statements / 57.8–60.3% functions depending on which
      // of the in-flight memory/AI files are checked out, so the ratchet sits
      // just under the low end to stay green either way.
      thresholds: { lines: 58, functions: 56, branches: 58, statements: 58 },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@/lib': path.resolve(__dirname, 'src/lib'),
      '@/lib/*': path.resolve(__dirname, 'src/lib/*'),
      '@/memory': path.resolve(__dirname, 'src/memory'),
      '@/memory/*': path.resolve(__dirname, 'src/memory/*'),
      '@/providers': path.resolve(__dirname, 'src/providers'),
      '@/providers/*': path.resolve(__dirname, 'src/providers/*'),
      '@/components': path.resolve(__dirname, 'src/components'),
      '@/components/*': path.resolve(__dirname, 'src/components/*'),
      '@/hooks': path.resolve(__dirname, 'src/hooks'),
      '@/hooks/*': path.resolve(__dirname, 'src/hooks/*'),
      '@/constants': path.resolve(__dirname, 'src/constants'),
      '@/constants/*': path.resolve(__dirname, 'src/constants/*'),
    },
  },
});