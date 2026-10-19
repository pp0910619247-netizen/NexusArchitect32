import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile } from './env.js';
import { buildProblemApi } from './problem-bank/app.js';
import { ProblemBank } from './problem-bank/ProblemBank.js';
import { buildChainApiPlugin } from './chain/server.js';
import { QuizChain } from './chain/quiz-chain.js';
import { AdminConsole } from './chain/admin.js';
import { QuestionFactory } from './chain/question-factory.js';
import { createDefaultRateLimiterRegistry } from './chain/rate-limiter.js';

loadEnvFile();

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bank = new ProblemBank({ rootDir: root });
const currentHeight = async (): Promise<number> => {
  const value = process.env.NEXUS_CURRENT_BLOCK_HEIGHT;
  if (value && /^\d+$/.test(value)) return Number(value);
  const heights = await bank.heights(); return heights.at(-1) ?? 0;
};
const isRevealed = (height: number): boolean => process.env.NEXUS_REVEALED_THROUGH !== undefined && height <= Number(process.env.NEXUS_REVEALED_THROUGH);

// Admin credentials are mandatory: never fall back to a shipped default on
// mainnet (node.ts enforces the same rule).
const adminUsername = process.env.ADMIN_USERNAME;
const adminPassword = process.env.ADMIN_PASSWORD;
if (!adminUsername || !adminPassword) {
  throw new Error('ADMIN_USERNAME and ADMIN_PASSWORD must be set (see .env.example)');
}

// Create chain components
const chain = new QuizChain({ baseDifficultyBits: 16 });
const admin = new AdminConsole({
  username: adminUsername,
  password: adminPassword,
  dataDir: path.join(root, 'data'),
});
await admin.initialize();
const questionFactory = new QuestionFactory();

// Create rate limiter registry with default configs
const rateLimiterRegistry = createDefaultRateLimiterRegistry();

// Build problem bank API (includes its own global rate limit)
const problemApp = await buildProblemApi({ bank, currentHeight, isRevealed });

// Register chain API routes as a plugin. The plugin installs the token-bucket
// hooks BEFORE registering routes, so /api/answer and /api/admin/login are
// limited while unrelated routes never drain those buckets.
await problemApp.register(buildChainApiPlugin, {
  chain,
  admin,
  questionFactory,
  rateLimiterRegistry,
  sealAndAdvance: async () => {
    if (chain.openQuestion === null) throw new Error('NO_OPEN_BLOCK');
    const sealed = chain.sealCurrentBlock();
    chain.startNextBlock('scheduled');
    return { sealedHeight: sealed.height, nextHeight: chain.openHeight };
  },
});

const app = problemApp;
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) });