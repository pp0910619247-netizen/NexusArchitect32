import { describe, expect, it } from 'vitest';

import {
  hasKeyWithoutModel,
  needsSetup,
  normalizeModelId,
  pickActiveProvider,
  selectedModelSettingKey,
} from './selection';
import type { ProviderStatus } from './selection';

function status(provider: ProviderStatus['provider'], hasKey: boolean, selectedModel: string | null): ProviderStatus {
  return { provider, hasKey, selectedModel };
}

describe('selectedModelSettingKey', () => {
  it('namespaces the pick per provider (happy path)', () => {
    expect(selectedModelSettingKey('gemini')).toBe('ai.selectedModel.gemini');
    expect(selectedModelSettingKey('claude')).toBe('ai.selectedModel.claude');
  });
});

describe('normalizeModelId', () => {
  it('trims a typed id and rejects blanks (edge)', () => {
    expect(normalizeModelId('  gemini-3.6-flash ')).toBe('gemini-3.6-flash');
    expect(normalizeModelId('')).toBeNull();
    expect(normalizeModelId('   ')).toBeNull();
    expect(normalizeModelId(null)).toBeNull();
    expect(normalizeModelId(undefined)).toBeNull();
  });
});

describe('pickActiveProvider', () => {
  it('returns the first provider that has both a key and a model (happy path)', () => {
    const picked = pickActiveProvider([
      status('gemini', false, null),
      status('openai', true, 'gpt-4.1'),
      status('claude', true, 'claude-sonnet-4-5'),
    ]);
    expect(picked?.provider).toBe('openai');
  });

  it('needs both a key and a model — either alone is not enough (edge)', () => {
    expect(pickActiveProvider([status('gemini', true, null)])).toBeNull();
    expect(pickActiveProvider([status('gemini', false, 'gemini-3.6-flash')])).toBeNull();
    expect(pickActiveProvider([])).toBeNull();
  });

  it('ignores a whitespace-only model id (edge)', () => {
    expect(pickActiveProvider([status('gemini', true, '   ')])).toBeNull();
  });
});

describe('hasKeyWithoutModel / needsSetup', () => {
  it('distinguishes "key stored, no model" from "nothing configured" (edge)', () => {
    expect(hasKeyWithoutModel([status('gemini', true, null)])).toBe(true);
    expect(hasKeyWithoutModel([status('gemini', true, 'gemini-3.6-flash')])).toBe(false);
    expect(needsSetup([status('gemini', true, null)])).toBe(true);
    expect(needsSetup([status('gemini', true, 'gemini-3.6-flash')])).toBe(false);
  });
});
