/**
 * Contracts this project deploys to Polygon PoS mainnet (chain 137).
 *
 * Public data by construction — an address is visible to anyone watching the
 * chain, so nothing here is a secret. The authoritative record, including
 * deploy tx hashes and the setup calls that followed them, lives in
 * `packages/contracts/deployments/mainnet.json`; keep the two in step whenever
 * a new deployment happens.
 *
 * The list is intentionally EMPTY until the owner-approved mainnet broadcast
 * (MAINNET-LAUNCH-PLAN P5) has happened and the addresses are verified on
 * PolygonScan. Never paste a testnet address or a placeholder here: while
 * {@link isDeployed} is false every address surface must show the honest
 * "pending deployment" state instead of a link.
 */

/** Polygon PoS mainnet — the only network this project deploys to. */
export const MAINNET_CHAIN_ID = 137;

/** PolygonScan block explorer base URL (mainnet, chain 137). */
export const POLYGONSCAN_URL = 'https://polygonscan.com';

export interface MainnetDeployment {
  /** Contract name as it appears in the Solidity source. */
  readonly name: string;
  /** Lowercase address — case carries no meaning here. */
  readonly address: string;
  /** Hash of the contract-creation transaction. */
  readonly deployTx: string;
}

/**
 * Deployed mainnet contracts. Empty until P5 broadcasts and verifies the real
 * deployment — there is nothing to list yet, and a pending state is the
 * truthful one.
 */
export const MAINNET_DEPLOYMENTS: readonly MainnetDeployment[] = [];

/**
 * True only once at least one real mainnet deployment is recorded.
 * UI must render a "pending deployment" state while this is false.
 */
export function isDeployed(deployments: readonly MainnetDeployment[] = MAINNET_DEPLOYMENTS): boolean {
  return deployments.length > 0;
}

/** PolygonScan URL for an address on mainnet. */
export function addressUrl(address: string): string {
  return `${POLYGONSCAN_URL}/address/${address}`;
}

/** PolygonScan URL for a transaction on mainnet. */
export function txUrl(hash: string): string {
  return `${POLYGONSCAN_URL}/tx/${hash}`;
}
