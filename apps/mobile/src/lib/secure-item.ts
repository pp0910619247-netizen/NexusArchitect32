import * as SecureStore from 'expo-secure-store';

/**
 * Crash-proof key/value storage.
 *
 * Native (iOS/Android): `expo-secure-store` (Keychain/Keystore) — the only
 * place API keys, sessions and the DB key may live (AGENTS.md §6).
 *
 * Web: SecureStore has no usable implementation in this SDK build (it throws
 * `getValueWithKeyAsync is not a function` and crashes the app on launch),
 * and SQLCipher is unavailable, so values fall back to `localStorage`.
 * This is explicitly WEB-ONLY and never weakens native behavior.
 *
 * No `react-native` import here on purpose: `Platform` cannot resolve under
 * the Node vitest environment, while `window.localStorage` cleanly
 * distinguishes web from Hermes.
 */

const IS_WEB = typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

function webStore(): Storage | null {
  if (!IS_WEB) {
    return null;
  }
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** Reads a value; `null` when absent (native store failures also yield `null`). */
export async function secureGet(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return webStore()?.getItem(key) ?? null;
  }
}

/** Persists a value; throws on native failure, falls back to localStorage on web. */
export async function secureSet(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value);
    return;
  } catch {
    const store = webStore();
    if (store === null) {
      throw new Error(`secure storage unavailable for ${key}`);
    }
    // Web-only fallback (localStorage has no OS-level protection). Native
    // builds — the shipped targets — always use Keychain/Keystore and never
    // reach this path; keep the warning loud for local web debugging.
    console.warn(`secure-item: falling back to localStorage for "${key}" (web only)`);
    store.setItem(key, value);
  }
}

/** Removes a value; failures are silent (sign-out must never crash). */
export async function secureDelete(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    try {
      webStore()?.removeItem(key);
    } catch {
      // best effort only
    }
  }
}
