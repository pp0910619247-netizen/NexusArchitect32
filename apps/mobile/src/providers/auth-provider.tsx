import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import * as SecureStore from 'expo-secure-store';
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
    void SecureStore.getItemAsync(AUTH_STORAGE_KEY)
      .then((stored) => {
        if (!cancelled && stored) {
          try {
            setUser(JSON.parse(stored));
          } catch {
            // Invalid stored data, ignore
          }
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (newUser: GoogleUserInfo) => {
    await SecureStore.setItemAsync(AUTH_STORAGE_KEY, JSON.stringify(newUser));
    setUser(newUser);
  }, []);

  const signOut = useCallback(async () => {
    await SecureStore.deleteItemAsync(AUTH_STORAGE_KEY);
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