import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { TranslationKey } from '@nexus/shared';

import { ActionButton } from '@/components/action-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { restoreGoogleUser, signInWithGoogle, signOutFromGoogle } from '@/lib/auth/google-sign-in';
import type { GoogleUserInfo } from '@/lib/auth/google-sign-in';
import { useTranslation } from '@/providers/language-provider';

/**
 * Google Sign-In banner for the home screen.
 */
export function GoogleSignInBanner() {
  const { t } = useTranslation();
  const [user, setUser] = useState<GoogleUserInfo | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [flashKey, setFlashKey] = useState<TranslationKey | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const restored = await restoreGoogleUser();
      if (!cancelled) {
        if (restored !== null) {
          setUser(restored);
        }
        setChecked(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = () => {
    if (busy) return;
    setBusy(true);
    setFlashKey(null);
    void signInWithGoogle().then((outcome) => {
      setBusy(false);
      switch (outcome.status) {
        case 'success':
          setUser(outcome.user);
          break;
        case 'not_configured':
          setFlashKey('settings.google.notConfigured');
          break;
        case 'needs_dev_build':
          setFlashKey('settings.google.needsDevBuild');
          break;
        case 'error':
          setFlashKey('settings.google.failed');
          break;
        case 'dismissed':
          break;
      }
    });
  };

  const signOut = () => {
    setUser(null);
    setFlashKey(null);
    void signOutFromGoogle();
  };

  return (
    <View style={styles.root}>
      {user !== null ? (
        <View style={styles.row}>
          <View style={styles.grow}>
            <ThemedText type="smallBold">{t('home.googleSignedIn')}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {user.email ?? user.name}
            </ThemedText>
          </View>
          <ActionButton label={t('settings.google.signOut')} onPress={signOut} tone="muted" />
        </View>
      ) : (
        <>
          <ThemedText type="small" themeColor="textSecondary">
            {t('home.googleHint')}
          </ThemedText>
          <ActionButton
            label={busy || !checked ? t('common.loading') : t('settings.google.signIn')}
            onPress={signIn}
            disabled={busy || !checked}
          />
        </>
      )}
      {flashKey !== null ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t(flashKey)}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  grow: {
    flex: 1,
    gap: Spacing.half,
  },
});