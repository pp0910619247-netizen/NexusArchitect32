/**
 * Pure helpers for the two Google OAuth response shapes.
 *
 * Web uses the implicit grant (`response_type=token`) because Google's
 * "Web application" client is confidential and its code exchange requires a
 * client_secret — something a static SPA must never carry. Native keeps the
 * authorization-code + PKCE flow against the Android client, which needs no
 * secret.
 */

export interface GoogleAuthParams {
  readonly [key: string]: string | undefined;
}

/** Access token from a `response_type=token` redirect fragment (web). */
export function webAccessToken(params: GoogleAuthParams): string | null {
  const token = params.access_token;
  return typeof token === 'string' && token.length > 0 ? token : null;
}

/** Authorization code from a `response_type=code` redirect (native). */
export function nativeAuthCode(params: GoogleAuthParams): string | null {
  const code = params.code;
  return typeof code === 'string' && code.length > 0 ? code : null;
}

/**
 * Maps Google's `errorCode` to a user-facing outcome. Closing the consent
 * screen returns `access_denied`, which is a normal cancellation — anything
 * else (state mismatch, invalid request) is a real failure.
 */
export function classifyAuthError(errorCode: string | undefined): 'dismissed' | 'error' {
  return errorCode === 'access_denied' ? 'dismissed' : 'error';
}
