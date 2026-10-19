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

// Create chain components
const chain = new QuizChain({ baseDifficultyBits: 16 });
const admin = new AdminConsole({
  username: 'admin',
  password: process.env.ADMIN_PASSWORD ?? 'changeme',
  dataDir: path.join(root, 'data'),
});
await admin.initialize();
const questionFactory = new QuestionFactory();

// Create rate limiter registry with default configs
const rateLimiterRegistry = createDefaultRateLimiterRegistry();

// Build problem bank API (includes its own global rate limit)
const problemApp = await buildProblemApi({ bank, currentHeight, isRevealed });

// Apply rate limiting hooks to the main app BEFORE registering chain routes
// The hooks will check the path and apply appropriate rate limiting
problemApp.addHook('onRequest', rateLimiterRegistry.createHook('/api/answer'));
problemApp.addHook('onRequest', rateLimiterRegistry.createHook('/api/blocks'));
problemApp.addHook('onRequest', rateLimiterRegistry.createHook('/api/blocks/:height'));
problemApp.addHook('onRequest', rateLimiterRegistry.createHook('/api/status'));

// Register chain API routes as a plugin
await problemApp.register(buildChainApiPlugin, {
  chain,
  admin,
  questionFactory,
  sealAndAdvance: async () => {
    if (chain.openQuestion === null) throw new Error('NO_OPEN_BLOCK');
    const sealed = chain.sealCurrentBlock();
    chain.startNextBlock('scheduled');
    return { sealedHeight: sealed.height, nextHeight: chain.openHeight };
  },
});

const app = problemApp;
await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) });