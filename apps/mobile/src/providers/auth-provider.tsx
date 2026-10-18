import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import { secureDelete, secureGet, secureSet } from '@/lib/secure-item';
import { restoreGoogleUser, signOutFromGoogle } from '@/lib/auth/google-sign-in';
import type { GoogleUserInfo } from '@/lib/auth/google-sign-in';

const AUTH_STORAGE_KEY = 'nexus_auth_user';

interface AuthContextValue {
  user: GoogleUserInfo | null;
  isLoading: boolean;
  signIn: (user: GoogleUserInfo) => Promise<void>;
  signOut: () => Promise<void>;
  isSignedIn: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<GoogleUserInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = await secureGet(AUTH_STORAGE_KEY);
      let restored: GoogleUserInfo | null = null;
      if (stored) {
        try {
          restored = JSON.parse(stored) as GoogleUserInfo;
        } catch {
          // Invalid stored data — try the Google key below.
        }
      }
      // Migration: installs that signed in before this provider existed only
      // have the Google key — adopt it and mirror it into the auth key.
      if (restored === null) {
        restored = await restoreGoogleUser();
        if (restored !== null) {
          await secureSet(AUTH_STORAGE_KEY, JSON.stringify(restored));
        }
      }
      if (!cancelled && restored !== null) {
        setUser(restored);
      }
    })().finally(() => {
      if (!cancelled) setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (newUser: GoogleUserInfo) => {
    await secureSet(AUTH_STORAGE_KEY, JSON.stringify(newUser));
    setUser(newUser);
  }, []);

  const signOut = useCallback(async () => {
    // Clear BOTH stores: the gate reads this provider, while the banner and
    // settings section read the Google key — a partial clear would resurrect
    // the session on the next start.
    await signOutFromGoogle();
    await secureDelete(AUTH_STORAGE_KEY);
    setUser(null);
  }, []);

  const value: AuthContextValue = {
    user,
    isLoading,
    signIn,
    signOut,
    isSignedIn: !!user,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === null) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}