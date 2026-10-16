import { describe, expect, it } from 'vitest';

import { nextWalletSaveStep, resolveConfirmedWallet } from './wallet-flow';

describe('nextWalletSaveStep — two-confirm overwrite rule', () => {
  const saved = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';
  const different = '0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359';

  it('writes directly when no wallet is saved yet (happy path)', () => {
    expect(nextWalletSaveStep(null, saved)).toBe('write');
  });

  it('requires confirmation when replacing a different address (happy path)', () => {
    expect(nextWalletSaveStep(saved, different)).toBe('confirm1');
  });

  it('treats a re-entered identical address as a no-op write (edge)', () => {
    expect(nextWalletSaveStep(saved, saved)).toBe('write');
    expect(nextWalletSaveStep(saved, saved.toLowerCase())).toBe('write');
  });
});

describe('resolveConfirmedWallet — confirm2 re-validation', () => {
  const saved = '0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed';

  it('canonicalizes a valid draft at the final confirm (happy path)', () => {
    expect(resolveConfirmedWallet(saved.toLowerCase(), null)).toEqual({
      kind: 'write',
      canonical: saved,
    });
  });

  it('keeps the stored address when the draft is empty (happy path)', () => {
    expect(resolveConfirmedWallet('   ', saved)).toEqual({ kind: 'write', canonical: saved });
  });

  it('rejects garbage input instead of throwing (edge)', () => {
    expect(resolveConfirmedWallet('not-an-address', saved)).toEqual({ kind: 'invalid' });
  });

  it('rejects a mixed-case address with a broken checksum (edge)', () => {
    const broken = `0x5AAeb6053F3E94C9b9A09f33669435E7Ef1BeAed`;
    expect(resolveConfirmedWallet(broken, saved)).toEqual({ kind: 'invalid' });
  });

  it('rejects when both draft and stored value are empty (edge)', () => {
    expect(resolveConfirmedWallet('', null)).toEqual({ kind: 'invalid' });
  });
});
