import { getSetting, setSetting } from '../db';

/**
 * Google OAuth **web client ID** resolution.
 *
 * The client ID is a public identifier, not a secret, so it lives in on-device
 * SQLite next to the other preferences. It used to come only from
 * `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`, which is inlined by Expo at build time —
 * meaning an installed APK could never be given a client ID and Google Sign-In
 * always reported "not configured". The owner can now paste it in Settings and
 * the running app picks it up immediately.
 */

export const GOOGLE_CLIENT_ID_SETTING = 'google.webClientId';

/** Trims and rejects blank values — an empty env var is the same as none. */
export function normalizeClientId(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

/** The client ID inlined by Expo at build time, if the build had one. */
export function envGoogleClientId(): string | null {
  return normalizeClientId(process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID);
}

/** Client ID stored from Settings, if any. */
export async function loadStoredGoogleClientId(): Promise<string | null> {
  try {
    return normalizeClientId(await getSetting(GOOGLE_CLIENT_ID_SETTING));
  } catch {
    return null;
  }
}

export async function saveStoredGoogleClientId(clientId: string): Promise<void> {
  const normalized = normalizeClientId(clientId);
  if (normalized === null) {
    throw new Error('Cannot store an empty Google client ID');
  }
  await setSetting(GOOGLE_CLIENT_ID_SETTING, normalized);
}

export async function clearStoredGoogleClientId(): Promise<void> {
  await setSetting(GOOGLE_CLIENT_ID_SETTING, '');
}

/**
 * How long `resolveGoogleClientId` waits for the on-device SQLite read before
 * falling back to the build-time value. Some web-dev setups leave the
 * expo-sqlite worker promise pending forever (missing worker asset), which used
 * to freeze callers; exported so tests can advance fake timers to it.
 */
export const STORED_CLIENT_ID_TIMEOUT_MS = 800;

/** Reads the stored value, giving up after `STORED_CLIENT_ID_TIMEOUT_MS`. */
async function loadStoredGoogleClientIdWithTimeout(): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      loadStoredGoogleClientId(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), STORED_CLIENT_ID_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

/**
 * Stored value wins over the build-time value when it resolves in time; a hung
 * read falls back to the env value instead of blocking sign-in forever.
 */
export async function resolveGoogleClientId(): Promise<string | null> {
  return (await loadStoredGoogleClientIdWithTimeout()) ?? envGoogleClientId();
}

/**
 * Splits a web client ID into the numeric project prefix Google puts before
 * the first dash (`1234567890-abc.apps.googleusercontent.com`), used for a
 * friendly confirmation line in Settings.
 */
export function clientIdProjectNumber(clientId: string): string | null {
  const match = /^(\d+)-/.exec(clientId.trim());
  return match?.[1] ?? null;
}

/** Google web client IDs always end with this — a cheap sanity check. */
export function looksLikeGoogleWebClientId(value: string): boolean {
  return /^\d+-[a-z0-9]+\.apps\.googleusercontent\.com$/i.test(value.trim());
}
