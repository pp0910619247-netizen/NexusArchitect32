import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminConsole } from '../src/chain/admin.js';

/**
 * Admin hardening checks: credential comparison must not leak via length or
 * content (scrypt + timingSafeEqual with a length guard), sessions must expire
 * and must not be resurrected from disk, and each login must mint a fresh
 * token. Login brute-force throttling lives in the rate limiter
 * (test/rateLimiter.test.ts).
 */

const PASSWORD = 'pw-admin-hardening';

const cleanups: (() => Promise<void>)[] = [];

afterEach(async () => {
  while (cleanups.length > 0) {
    await cleanups.pop()!();
  }
  vi.useRealTimers();
});

async function makeAdmin(sessionTtlMs?: number): Promise<{ admin: AdminConsole; dir: string }> {
  const dir = await mkdtemp(path.join(tmpdir(), 'admin-hardening-'));
  cleanups.push(() => rm(dir, { recursive: true, force: true }));
  const admin = new AdminConsole({ username: 'admin', password: PASSWORD, dataDir: dir }, sessionTtlMs);
  await admin.initialize();
  return { admin, dir };
}

describe('AdminConsole credential comparison', () => {
  it('rejects a wrong password of the same length and a wrong username with the same error', async () => {
    const { admin } = await makeAdmin();
    const sameLengthWrong = 'X'.repeat(PASSWORD.length);
    await expect(admin.login('admin', sameLengthWrong)).rejects.toThrow('INVALID_CREDENTIALS');
    await expect(admin.login('not-admin', PASSWORD)).rejects.toThrow('INVALID_CREDENTIALS');
    await expect(admin.login('admin', PASSWORD)).resolves.toMatchObject({ username: 'admin' });
  });

  it('mints a unique token per successful login', async () => {
    const { admin } = await makeAdmin();
    const first = await admin.login('admin', PASSWORD);
    const second = await admin.login('admin', PASSWORD);
    expect(first.token).not.toBe(second.token);
    expect(first.token).toMatch(/^0x[0-9a-f]{64}$/);
  });
});

describe('AdminConsole sessions', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_700_000_000_000);
  });

  it('expires a session after its TTL and deletes it on the next check', async () => {
    const { admin } = await makeAdmin(1_000);
    const session = await admin.login('admin', PASSWORD);
    expect(admin.requireSession(session.token).username).toBe('admin');

    vi.setSystemTime(1_700_000_001_001);
    expect(() => admin.requireSession(session.token)).toThrow('UNAUTHORIZED');
    // The expired token stays dead even if the clock moves on.
    vi.setSystemTime(1_700_000_000_000);
    expect(() => admin.requireSession(session.token)).toThrow('UNAUTHORIZED');
  });

  it('does not restore expired sessions from disk on restart', async () => {
    const { admin, dir } = await makeAdmin(1_000);
    const stale = await admin.login('admin', PASSWORD);
    vi.setSystemTime(1_700_000_002_000);

    const restarted = new AdminConsole({ username: 'admin', password: PASSWORD, dataDir: dir });
    await restarted.initialize();
    expect(() => restarted.requireSession(stale.token)).toThrow('UNAUTHORIZED');
  });

  it('restores a still-valid session from disk on restart', async () => {
    const { admin, dir } = await makeAdmin(60 * 60 * 1000);
    const live = await admin.login('admin', PASSWORD);

    vi.setSystemTime(1_700_000_030_000);
    const restarted = new AdminConsole({ username: 'admin', password: PASSWORD, dataDir: dir });
    await restarted.initialize();
    expect(restarted.requireSession(live.token).username).toBe('admin');
  });

  it('logout invalidates the token', async () => {
    const { admin } = await makeAdmin();
    const session = await admin.login('admin', PASSWORD);
    await admin.logout(session.token);
    expect(() => admin.requireSession(session.token)).toThrow('UNAUTHORIZED');
  });
});
