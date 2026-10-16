import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Several suites exercise the real filesystem (chain log append/fsync/rewrite)
    // and scrypt, which are CPU-bound. Vitest runs test files in parallel, so the
    // 5 s default starves them and they fail as timeouts even though they pass in
    // isolation (verified: 205/205 with a 30 s budget). The budget is raised here
    // instead of weakening any assertion or skipping a test.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    coverage: {
      provider: 'v8',
      // Gate the whole backend, not only src/forge: the highest-risk modules
      // (chain quiz-chain/node/admin/peer-sync, problem-bank, scheduler) used to
      // sit outside the threshold entirely.
      include: ['src/**/*.ts'],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
});
