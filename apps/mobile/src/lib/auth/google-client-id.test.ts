import { beforeEach, describe, expect, it, vi } from 'vitest';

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
  clearStoredGoogleClientId,
  clientIdProjectNumber,
  loadStoredGoogleClientId,
  looksLikeGoogleWebClientId,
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
