import { describe, expect, it } from 'vitest';

import { classifyAuthError, nativeAuthCode, webAccessToken } from './google-auth-response';

describe('webAccessToken', () => {
  it('returns the access token from an implicit redirect', () => {
    expect(webAccessToken({ access_token: 'ya29.token' })).toBe('ya29.token');
  });

  it('returns null when the token is missing or empty', () => {
    expect(webAccessToken({})).toBeNull();
    expect(webAccessToken({ access_token: '' })).toBeNull();
  });
});

describe('nativeAuthCode', () => {
  it('returns the authorization code from a code redirect', () => {
    expect(nativeAuthCode({ code: '4/abc' })).toBe('4/abc');
  });

  it('returns null when the code is missing or empty', () => {
    expect(nativeAuthCode({})).toBeNull();
    expect(nativeAuthCode({ code: '' })).toBeNull();
  });
});

describe('classifyAuthError', () => {
  it('treats access_denied as a normal cancellation', () => {
    expect(classifyAuthError('access_denied')).toBe('dismissed');
  });

  it('treats other errors as failures', () => {
    expect(classifyAuthError('state_mismatch')).toBe('error');
    expect(classifyAuthError(undefined)).toBe('error');
  });
});
