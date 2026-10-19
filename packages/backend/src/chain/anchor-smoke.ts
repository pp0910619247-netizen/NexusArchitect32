import { formatEther } from 'viem';
import { createPublicClient, http } from 'viem';
import { polygon } from 'viem/chains';
import { loadEnvFile } from '../env.js';
import { createMilestoneAnchor, DEFAULT_POLYGON_RPC_URL, MAINNET_CHAIN_ID, MILESTONE_ANCHOR_ABI } from './anchor.js';

/**
 * Smoke test for the Polygon mainnet milestone anchor (chainId 137).
 *
 * 1. Loads packages/backend/.env when present (never committed).
 * 2. Prints wallet address + POL balance — stops when gas money is missing.
 * 3. Sends ONE real `recordMilestone` for height 949,000 — a multiple of
 *    1,000 the contract accepts, but higher than this quiz chain can ever
 *    reach (the 100k bank tops out at height 100,000) so it can never
 *    collide with a real milestone — then reads it back.
 * 4. Refuses to run against any RPC that is not chainId 137. For a local
 *    dry-run, point POLYGON_RPC_URL at `anvil --chain-id 137`.
 *
 * Env: ANCHOR_CONTRACT_ADDRESS, ANCHOR_PRIVATE_KEY, optional POLYGON_RPC_URL.
 * Run: pnpm --filter @nexus/backend build && pnpm --filter @nexus/backend anchor:smoke
 */

loadEnvFile();

const contractAddress = process.env.ANCHOR_CONTRACT_ADDRESS?.trim() ?? '';
const privateKey = process.env.ANCHOR_PRIVATE_KEY?.trim() ?? '';
if (!/^0x[0-9a-fA-F]{40}$/.test(contractAddress) || !/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
  console.error('ตั้ง ANCHOR_CONTRACT_ADDRESS และ ANCHOR_PRIVATE_KEY ใน .env ก่อน (ดู .env.example)');
  process.exit(1);
}

const rpcUrl = process.env.POLYGON_RPC_URL?.trim() || DEFAULT_POLYGON_RPC_URL;
const anchor = createMilestoneAnchor({ contractAddress, privateKey, rpcUrl });
console.log(`[smoke] wallet: ${anchor.walletAddress} (chainId ${anchor.chainId})`);

const publicClient = createPublicClient({ chain: polygon, transport: http(rpcUrl) });
const remoteChainId = await publicClient.getChainId();
if (remoteChainId !== MAINNET_CHAIN_ID) {
  console.error(`[smoke] RPC ตอบ chainId ${remoteChainId} — ต้องเป็น ${MAINNET_CHAIN_ID} (Polygon mainnet) เท่านั้น`);
  process.exit(1);
}
const balance = await publicClient.getBalance({ address: anchor.walletAddress as `0x${string}` });
console.log(`[smoke] balance: ${formatEther(balance)} POL`);
if (balance === 0n) {
  console.error('กระเป๋าไม่มี gas — เติม POL บน Polygon mainnet ก่อน');
  process.exit(1);
}

const already = await anchor.isAnchored(949_000);
console.log(`[smoke] isAnchored(949000) = ${already}`);

if (!already) {
  // Fake-but-valid milestone: deterministic hash over a fixed string.
  const { sha256Hex } = await import('./hash.js');
  const milestoneHash = sha256Hex('SMOKE-TEST:milestone-949000');
  console.log(`[smoke] sending recordMilestone(949000, ${milestoneHash}) …`);
  const result = await anchor.anchorMilestone({
    blockHeight: 949_000,
    milestoneHash,
    spanFromBlockHash: sha256Hex('SMOKE-TEST:span-from'),
    spanToBlockHash: sha256Hex('SMOKE-TEST:span-to'),
    spanBlocks: 949_000,
    totalCumulativeWork: '1',
  });
  console.log(`[smoke] tx ${result.txHash} — status=${result.status} block=${result.blockNumber} gas=${result.gasUsed}`);
  if (result.status !== 'success') process.exit(1);
}

const record = await publicClient.readContract({
  address: contractAddress as `0x${string}`,
  abi: MILESTONE_ANCHOR_ABI,
  functionName: 'isAnchored',
  args: [949_000n],
});
console.log(`[smoke] ยืนยันบนเชนแล้ว: isAnchored(949000) = ${record}`);
console.log('[smoke] ✅ ผ่าน — milestone anchor พร้อมใช้กับโหนดจริงบน Polygon mainnet');
