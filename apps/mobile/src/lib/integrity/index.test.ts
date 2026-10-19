import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  platform: { OS: 'android' as string },
  playVerify: vi.fn(),
  attestVerify: vi.fn(),
}));

vi.mock('react-native', () => ({ Platform: mocks.platform }));
vi.mock('./play-integrity', () => ({
  getPlayIntegrityProvider: vi.fn(),
  verifyPlayIntegrity: mocks.playVerify,
}));
vi.mock('./app-attest', () => ({ verifyAppAttest: mocks.attestVerify }));

const { REQUIRE_DEVICE_INTEGRITY_ENV, verifyDeviceIntegrity } = await import('./index');

const TRUSTED = { verdict: 'TRUSTED' } as const;
const UNTRUSTED = { verdict: 'UNTRUSTED' } as const;
const ERROR = { verdict: 'ERROR', error: 'network down' } as const;

beforeEach(() => {
  delete process.env[REQUIRE_DEVICE_INTEGRITY_ENV];
  mocks.platform.OS = 'android';
  mocks.playVerify.mockReset();
  mocks.attestVerify.mockReset();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('verifyDeviceIntegrity — flag off (default)', () => {
  it('allows mining when the flag is unset and never calls a provider', async () => {
    await expect(verifyDeviceIntegrity()).resolves.toBe(true);
    expect(mocks.playVerify).not.toHaveBeenCalled();
    expect(mocks.attestVerify).not.toHaveBeenCalled();
  });

  it.each(['', '0', 'true', 'yes'])('treats %j as off and never calls a provider', async (value) => {
    process.env[REQUIRE_DEVICE_INTEGRITY_ENV] = value;
    await expect(verifyDeviceIntegrity()).resolves.toBe(true);
    expect(mocks.playVerify).not.toHaveBeenCalled();
    expect(mocks.attestVerify).not.toHaveBeenCalled();
  });
});

describe('verifyDeviceIntegrity — flag on', () => {
  beforeEach(() => {
    process.env[REQUIRE_DEVICE_INTEGRITY_ENV] = '1';
  });

  it('Android + TRUSTED → true with a 48-char nonce', async () => {
    mocks.playVerify.mockResolvedValue(TRUSTED);
    await expect(verifyDeviceIntegrity()).resolves.toBe(true);
    expect(mocks.playVerify).toHaveBeenCalledTimes(1);
    expect(mocks.playVerify.mock.calls[0]?.[0]).toMatch(/^[0-9a-f]{48}$/);
    expect(mocks.attestVerify).not.toHaveBeenCalled();
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('iOS + TRUSTED → true and dispatches to App Attest', async () => {
    mocks.platform.OS = 'ios';
    mocks.attestVerify.mockResolvedValue(TRUSTED);
    await expect(verifyDeviceIntegrity()).resolves.toBe(true);
    expect(mocks.attestVerify).toHaveBeenCalledTimes(1);
    expect(mocks.playVerify).not.toHaveBeenCalled();
  });

  it('UNTRUSTED → false and warns', async () => {
    mocks.playVerify.mockResolvedValue(UNTRUSTED);
    await expect(verifyDeviceIntegrity()).resolves.toBe(false);
    expect(vi.mocked(console.warn)).toHaveBeenCalledWith(
      '[Integrity] Device integrity check failed — root/jailbreak detected',
    );
  });

  it('ERROR → true (graceful degradation) and warns', async () => {
    mocks.playVerify.mockResolvedValue(ERROR);
    await expect(verifyDeviceIntegrity()).resolves.toBe(true);
    expect(vi.mocked(console.warn)).toHaveBeenCalledWith(
      '[Integrity] Verification error:',
      'network down',
    );
  });
});
