import type { ProviderId } from '../api-keys';

/**
 * Which model the user picked for each provider.
 *
 * Pure resolution logic only — persistence lives in `selection-store.ts` so
 * this module stays unit-testable in Node (no React Native imports).
 *
 * A model id is not a secret, so it lives in on-device SQLite next to the
 * language/voice preferences; the API key itself stays in SecureStore.
 */

/** SQLite `settings` key prefix, e.g. `ai.selectedModel.gemini`. */
export const SELECTED_MODEL_PREFIX = 'ai.selectedModel.';

export function selectedModelSettingKey(provider: ProviderId): string {
  return `${SELECTED_MODEL_PREFIX}${provider}`;
}

/** Normalises a stored/typed model id to `null` when it is not usable. */
export function normalizeModelId(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

/** Everything the Chat tab needs to decide whether it can send a message. */
export interface ProviderStatus {
  readonly provider: ProviderId;
  /** A key is present in SecureStore. */
  readonly hasKey: boolean;
  /** The model the user picked, if any. */
  readonly selectedModel: string | null;
}

/** Providers in display order — the first usable one wins. */
export function pickActiveProvider(statuses: readonly ProviderStatus[]): ProviderStatus | null {
  for (const status of statuses) {
    if (status.hasKey && normalizeModelId(status.selectedModel) !== null) {
      return status;
    }
  }
  return null;
}

/** True when at least one key is stored but no model has been chosen yet. */
export function hasKeyWithoutModel(statuses: readonly ProviderStatus[]): boolean {
  return statuses.some((status) => status.hasKey && normalizeModelId(status.selectedModel) === null);
}

/** True when nothing at all is configured — the Chat tab has no provider to call. */
export function needsSetup(statuses: readonly ProviderStatus[]): boolean {
  return pickActiveProvider(statuses) === null;
}
