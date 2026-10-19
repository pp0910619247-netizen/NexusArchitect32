import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { nativeGoogleRedirectUri, resolveGoogleClientId } from './google-client-id';
import { classifyAuthError, nativeAuthCode, webAccessToken } from './google-auth-response';
import { secureDelete, secureGet, secureSet } from '../secure-item';

/**
 * Google Sign-In via expo-auth-session: authorization-code + PKCE on native,
 * implicit token on web (see the flow comment inside `signInWithGoogle`).
 *
 * The client ID is a **public identifier**, not a secret: it is baked into
 * release builds at build time via `.env` / `eas.json` (see
 * `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`), and may be overridden on-device from
 * Settings. No client secret exists anywhere in this app.
 */

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_USER_STORAGE_KEY = 'nexus_google_user';

export interface GoogleUserInfo {
  id: string;
  email: string;
  name: string;
  picture?: string;
}

export type GoogleSignInOutcome =
  | { readonly status: 'success'; readonly user: GoogleUserInfo }
  /** User closed the browser or the popup was dismissed. */
  | { readonly status: 'dismissed' }
  /** No client ID configured yet (interface-first mode). */
  | { readonly status: 'not_configured' }
  /** Network failure, token exchange failure, or malformed payload. */
  | { readonly status: 'error' }
  /** Requires development build (not available in Expo Go). */
  | { readonly status: 'needs_dev_build' };

const DISCOVERY: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

const USERINFO_ENDPOINT = 'https://openidconnect.googleapis.com/v1/userinfo';

/** Reads the public OAuth client ID inlined by Expo at build time. */
export function getGoogleClientId(): string | undefined {
  const value = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  return value !== undefined && value.trim().length > 0 ? value.trim() : undefined;
}

interface UserinfoPayload {
  sub?: unknown;
  email?: unknown;
  name?: unknown;
  picture?: unknown;
}

/** Runs the Google OAuth browser flow and returns a typed outcome. */
export async function signInWithGoogle(): Promise<GoogleSignInOutcome> {
  // Stored Client ID from Settings wins over the build-time env value, so a
  // key pasted in the app works without rebuilding (see google-client-id.ts).
  const platform = Platform.OS === 'web' ? 'web' : 'native';
  const clientId = (await resolveGoogleClientId(platform)) ?? getGoogleClientId();
  if (clientId === undefined) {
    return { status: 'not_configured' };
  }
  try {
    // Web: the browser origin itself (Web application client). Native: the
    // reverse-client scheme Google accepts for installed apps — its prefix is
    // registered in app.json "scheme" so the OS routes the redirect back.
    const redirectUri =
      platform === 'web'
        ? AuthSession.makeRedirectUri({ scheme: 'nex32' })
        : nativeGoogleRedirectUri(clientId);
    const isWeb = platform === 'web';
    // Google's "Web application" clients are confidential clients: the token
    // endpoint rejects a secretless exchange ("client_secret is missing").
    // A static SPA cannot hold a secret, so the browser uses the implicit
    // grant and reads the access token from the redirect fragment. Native
    // keeps authorization-code + PKCE (Android client, no secret involved).
    const request = new AuthSession.AuthRequest({
      clientId,
      scopes: ['openid', 'profile', 'email'],
      redirectUri,
      responseType: isWeb ? AuthSession.ResponseType.Token : AuthSession.ResponseType.Code,
      usePKCE: !isWeb,
    });
    const result = await request.promptAsync(DISCOVERY);
    if (result.type === 'error') {
      return { status: classifyAuthError(result.errorCode ?? undefined) };
    }
    if (result.type !== 'success') {
      return { status: 'dismissed' };
    }
    let accessToken: string | null = isWeb ? webAccessToken(result.params) : null;
    if (!isWeb) {
      const code = nativeAuthCode(result.params);
      if (code === null) {
        return { status: 'error' };
      }
      const token = await AuthSession.exchangeCodeAsync(
        {
          clientId,
          code,
          redirectUri,
          extraParams: { code_verifier: request.codeVerifier ?? '' },
        },
        DISCOVERY,
      );
      accessToken = token.accessToken ?? null;
    }
    if (accessToken === null) {
      return { status: 'error' };
    }
    const response = await fetch(USERINFO_ENDPOINT, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) {
      return { status: 'error' };
    }
    const payload = (await response.json()) as UserinfoPayload;
    if (typeof payload.sub !== 'string' || typeof payload.email !== 'string') {
      return { status: 'error' };
    }
    const user: GoogleUserInfo = {
      id: payload.sub,
      email: payload.email,
      name: typeof payload.name === 'string' ? payload.name : payload.email,
      ...(typeof payload.picture === 'string' ? { picture: payload.picture } : {}),
    };
    await secureSet(GOOGLE_USER_STORAGE_KEY, JSON.stringify(user));
    return { status: 'success', user };
  } catch {
    return { status: 'error' };
  }
}

/** Restores the previously signed-in Google user from secure storage. */
export async function restoreGoogleUser(): Promise<GoogleUserInfo | null> {
  try {
    const stored = await secureGet(GOOGLE_USER_STORAGE_KEY);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

/** Signs out from Google by clearing stored user data. */
export async function signOutFromGoogle(): Promise<void> {
  await secureDelete(GOOGLE_USER_STORAGE_KEY);
}
