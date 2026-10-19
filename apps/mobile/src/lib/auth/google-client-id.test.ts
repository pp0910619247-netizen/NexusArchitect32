import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  runAsync: vi.fn(),
  getFirstAsync: vi.fn(),
  execAsync: vi.fn(),
}));

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(async () => ({
    execAsync: mocks.execAsync,
    runAsync: mocks.runAsync,
    getFirstAsync: mocks.getFirstAsync,
  })),
  deleteDatabaseAsync: vi.fn(),
}));

const {
  GOOGLE_CLIENT_ID_SETTING,
  STORED_CLIENT_ID_TIMEOUT_MS,
  clearStoredGoogleClientId,
  clientIdProjectNumber,
  envGoogleClientId,
  loadStoredGoogleClientId,
  looksLikeGoogleWebClientId,
  nativeGoogleRedirectUri,
  normalizeClientId,
  resolveGoogleClientId,
  saveStoredGoogleClientId,
} = await import('./google-client-id');

const VALID = '1234567890-abcdefg.apps.googleusercontent.com';

beforeEach(() => {
  mocks.runAsync.mockReset();
  mocks.getFirstAsync.mockReset();
});

describe('normalizeClientId', () => {
  it('trims a real client ID and rejects blanks (happy path + edge)', () => {
    expect(normalizeClientId(`  ${VALID} `)).toBe(VALID);
    expect(normalizeClientId('')).toBeNull();
    expect(normalizeClientId('   ')).toBeNull();
    expect(normalizeClientId(undefined)).toBeNull();
  });
});

describe('looksLikeGoogleWebClientId', () => {
  it('accepts the documented web client ID shape (happy path)', () => {
    expect(looksLikeGoogleWebClientId(VALID)).toBe(true);
  });

  it('rejects an API key or a malformed value (edge)', () => {
    expect(looksLikeGoogleWebClientId('AIzaSyExampleKey')).toBe(false);
    expect(looksLikeGoogleWebClientId('123-abc.example.com')).toBe(false);
    expect(looksLikeGoogleWebClientId(' -abcdefg.apps.googleusercontent.com')).toBe(false);
  });
});

describe('clientIdProjectNumber', () => {
  it('reads the numeric project prefix (happy path)', () => {
    expect(clientIdProjectNumber(VALID)).toBe('1234567890');
  });

  it('returns null when there is no numeric prefix (edge)', () => {
    expect(clientIdProjectNumber('abc-def.apps.googleusercontent.com')).toBeNull();
  });
});

describe('on-device store', () => {
  it('writes under the documented settings key (happy path)', async () => {
    mocks.runAsync.mockResolvedValue(undefined);
    await saveStoredGoogleClientId(VALID);
    expect(mocks.runAsync).toHaveBeenCalledTimes(1);
    expect(mocks.runAsync.mock.calls[0]?.[1]).toBe(GOOGLE_CLIENT_ID_SETTING);
    expect(mocks.runAsync.mock.calls[0]?.[2]).toBe(VALID);
  });

  it('refuses to store an empty value (edge)', async () => {
    await expect(saveStoredGoogleClientId('   ')).rejects.toThrow('empty Google client ID');
    expect(mocks.runAsync).not.toHaveBeenCalled();
  });

  it('reads back a trimmed value and treats a blank row as unset (edge)', async () => {
    mocks.getFirstAsync.mockResolvedValueOnce({ value: ` ${VALID} ` });
    expect(await loadStoredGoogleClientId()).toBe(VALID);

    mocks.getFirstAsync.mockResolvedValueOnce({ value: '  ' });
    expect(await loadStoredGoogleClientId()).toBeNull();

    mocks.getFirstAsync.mockResolvedValueOnce(undefined);
    expect(await loadStoredGoogleClientId()).toBeNull();
  });

  it('prefers the stored client ID over the build-time one (edge)', async () => {
    delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    mocks.getFirstAsync.mockResolvedValueOnce({ value: VALID });
    expect(await resolveGoogleClientId()).toBe(VALID);
  });

  it('clears the stored value by writing an empty string (edge)', async () => {
    mocks.runAsync.mockResolvedValue(undefined);
    await clearStoredGoogleClientId();
    expect(mocks.runAsync.mock.calls[0]?.[2]).toBe('');
  });
});

describe('resolveGoogleClientId', () => {
  const previousEnv = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;

  afterEach(() => {
    if (previousEnv === undefined) {
      delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    } else {
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = previousEnv;
    }
  });

  it('keeps the stored value when it resolves before the timeout (happy path)', async () => {
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = '9999999999-baked.apps.googleusercontent.com';
    mocks.getFirstAsync.mockResolvedValueOnce({ value: VALID });
    await expect(resolveGoogleClientId()).resolves.toBe(VALID);
  });

  it('falls back to the build-time value when the stored read never settles (edge)', async () => {
    vi.useFakeTimers();
    try {
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = VALID;
      mocks.getFirstAsync.mockReturnValue(new Promise(() => undefined)); // hangs forever
      const pending = resolveGoogleClientId();
      await vi.advanceTimersByTimeAsync(STORED_CLIENT_ID_TIMEOUT_MS);
      await expect(pending).resolves.toBe(VALID);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('envGoogleClientId', () => {
  const previousWeb = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  const previousAndroid = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;

  afterEach(() => {
    if (previousWeb === undefined) {
      delete process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
    } else {
      process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = previousWeb;
    }
    if (previousAndroid === undefined) {
      delete process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
    } else {
      process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = previousAndroid;
    }
  });

  it('prefers the Android client on native and falls back to the web value (happy path + edge)', () => {
    process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID = '1111111111-android.apps.googleusercontent.com';
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID = '2222222222-web.apps.googleusercontent.com';
    expect(envGoogleClientId('native')).toBe('1111111111-android.apps.googleusercontent.com');
    expect(envGoogleClientId('web')).toBe('2222222222-web.apps.googleusercontent.com');
    delete process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
    expect(envGoogleClientId('native')).toBe('2222222222-web.apps.googleusercontent.com');
  });
});

describe('nativeGoogleRedirectUri', () => {
  it('reverses a Google client ID into the installed-app redirect (happy path)', () => {
    expect(nativeGoogleRedirectUri('1234567890-abcdefg.apps.googleusercontent.com')).toBe(
      'com.googleusercontent.apps.1234567890-abcdefg:/oauth2redirect',
    );
  });

  it('still produces the scheme for unexpected input (edge)', () => {
    expect(nativeGoogleRedirectUri('not-a-google-id')).toBe(
      'com.googleusercontent.apps.not-a-google-id:/oauth2redirect',
    );
  });
});
