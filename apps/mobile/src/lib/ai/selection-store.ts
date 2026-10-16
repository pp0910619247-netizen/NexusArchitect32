import type { ProviderId } from '../api-keys';
import { PROVIDERS } from '../api-keys';
import { getSetting, setSetting } from '../db';
import { normalizeModelId, selectedModelSettingKey } from './selection';
import type { ProviderStatus } from './selection';

/**
 * On-device persistence for the chosen chat model (AGENTS.md §5: preferences
 * never leave the device). The key itself stays in SecureStore — only the
 * model id is written to SQLite.
 */

/** Reads the chosen model id, or `null` when the user has not picked one yet. */
export async function loadSelectedModel(provider: ProviderId): Promise<string | null> {
  try {
    return normalizeModelId(await getSetting(selectedModelSettingKey(provider)));
  } catch {
    return null;
  }
}

export async function saveSelectedModel(provider: ProviderId, model: string): Promise<void> {
  const normalized = normalizeModelId(model);
  if (normalized === null) {
    throw new Error('Cannot store an empty model id');
  }
  await setSetting(selectedModelSettingKey(provider), normalized);
}

export async function clearSelectedModel(provider: ProviderId): Promise<void> {
  await setSetting(selectedModelSettingKey(provider), '');
}

/**
 * Loads the model pick for every provider.
 *
 * `hasKey` is supplied by the caller (SecureStore is the only source of truth
 * for keys) so this helper stays free of key material.
 */
export async function loadProviderStatuses(
  hasKey: (provider: ProviderId) => Promise<boolean>,
): Promise<ProviderStatus[]> {
  return Promise.all(
    PROVIDERS.map(async (provider) => ({
      provider,
      hasKey: await hasKey(provider),
      selectedModel: await loadSelectedModel(provider),
    })),
  );
}
