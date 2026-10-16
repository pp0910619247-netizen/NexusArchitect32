/**
 * CLI: `pnpm --filter @nexus/backend forge:random -- --tier ALPHA --count 2500 --seed 7`
 *
 * Samples the deterministic world bank and writes ProblemBank-compatible
 * public/private YAML plus a manifest. Tiers that map world-v2 ids (QUANT →
 * `v2-physics`) also sample the pure-compute world-v2 bank, so the OMEGA pack
 * carries physics & quantum items; output stays deterministic for a fixed
 * (tier, count, seed). Drafts only — every item still needs the acceptance
 * gate and (for expert-gated disciplines) human review.
 */
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import type { ForgeTierId } from '@nexus/shared';
import { ProblemBank } from '../problem-bank/ProblemBank.js';
import { buildBank } from '../worldbank/generate.js';
import { buildBank2 } from '../worldbank/v2/generate.js';
import { sampleTier, savePack, tierBankIds, tierOf, v2BankItems, verifyPack } from './randomizer.js';

function flag(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] !== undefined ? process.argv[index + 1]! : fallback;
}

const tier = flag('tier', 'ALPHA') as ForgeTierId;
const count = Number(flag('count', '100'));
const seed = Number(flag('seed', '7'));
const startHeight = Number(flag('start-height', '1'));
const outDir = flag('out', path.join(tmpdir(), 'nexus-forge-pack'));

if (!Number.isSafeInteger(count) || count <= 0) throw new Error(`Bad --count: ${flag('count', '')}`);
if (!Number.isSafeInteger(seed)) throw new Error(`Bad --seed: ${flag('seed', '')}`);

const v1Bank = buildBank().map((question, index) => ({ index, question }));
// World-v2 bridge (QUANT → `v2-physics`): built only when the tier maps a
// `v2-` bank id, so every other tier keeps byte-identical v1-only output.
const needsV2 = [...tierBankIds(tierOf(tier))].some((id) => id.startsWith('v2-'));
const bank = needsV2 ? [...v1Bank, ...v2BankItems(buildBank2(), v1Bank.length)] : v1Bank;
const pack = sampleTier(bank, tier, count, seed);
const issues = verifyPack(pack);
if (issues.length > 0) throw new Error(`Pack failed self-check:\n${issues.join('\n')}`);

const store = new ProblemBank({ rootDir: outDir });
const { heights, explanations } = await savePack(pack, store, startHeight);
const verdicts = { true: 0, false: 0 };
const subjects: Record<number, number> = {};
const sources = { v1: 0, v2: 0 };
for (const draft of pack.drafts) {
  if (draft.verdict) verdicts.true += 1;
  else verdicts.false += 1;
  subjects[draft.subjectCount] = (subjects[draft.subjectCount] ?? 0) + 1;
  if (draft.sourceId.startsWith('w2-')) sources.v2 += 1;
  else sources.v1 += 1;
}
// Post-reveal sidecar: verdict + reasoning per item, kept out of public YAML.
const sidecar = path.join(outDir, 'private', 'explanations.json');
await mkdir(path.dirname(sidecar), { recursive: true });
await writeFile(sidecar, JSON.stringify(explanations, null, 2), { encoding: 'utf8', mode: 0o600 });
const manifest = {
  tier: pack.tier,
  seed: pack.seed,
  requested: pack.requested,
  made: pack.drafts.length,
  shortfall: pack.shortfall,
  verdicts,
  subjects,
  sources,
  heights: { from: heights[0] ?? null, to: heights[heights.length - 1] ?? null },
  outDir,
};
console.log(JSON.stringify(manifest));
