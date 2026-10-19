import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { SectionCard } from '@/components/section-card';
import { GoogleClientIdRow } from '@/components/settings/google-client-id-row';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { signInWithGoogle } from '@/lib/auth/google-sign-in';
import { resolveGoogleClientId } from '@/lib/auth/google-client-id';
import { useTranslation } from '@/providers/language-provider';
import { useAuth } from '@/providers/auth-provider';
import type { TranslationKey } from '@nexus/shared';
import brandMark from '@/assets/icon.png';

export default function SignInScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { signIn } = useAuth();
  const [busy, setBusy] = useState(false);
  const [flashKey, setFlashKey] = useState<TranslationKey | null>(null);
  const [clientIdConfigured, setClientIdConfigured] = useState(false);

  useEffect(() => {
    void resolveGoogleClientId().then((id) => setClientIdConfigured(!!id));
  }, []);

  const handleSignIn = async () => {
    if (busy) return;
    setBusy(true);
    setFlashKey(null);
    const result = await signInWithGoogle();
    setBusy(false);
    switch (result.status) {
      case 'success':
        signIn(result.user);
        break;
      case 'not_configured':
        setFlashKey('settings.google.notConfigured');
        break;
      case 'dismissed':
        break;
      default:
        setFlashKey('auth.error');
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.logoContainer}>
        <Image
          source={brandMark}
          style={styles.logo}
          accessibilityLabel={t('app.name')}
        />
      </View>
      <View style={styles.content}>
        <ThemedText type="title" style={styles.title}>
          {t('app.name')}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={styles.tagline}>
          {t('app.tagline')}
        </ThemedText>
        <SectionCard title={t('settings.account')}>
          {!clientIdConfigured ? (
            <>
              <ThemedText type="small" themeColor="textSecondary" style={styles.warning}>
                {t('settings.google.notConfigured')}
              </ThemedText>
              <GoogleClientIdRow
                onSaved={() => {
                  void resolveGoogleClientId().then((id) => setClientIdConfigured(!!id));
                }}
              />
            </>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              {t('auth.signInRequired')}
            </ThemedText>
          )}
          <ActionButton
            label={busy ? t('auth.signingIn') : t('settings.google.signIn')}
            onPress={handleSignIn}
            disabled={busy || !clientIdConfigured}
          />
          {flashKey && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.flash}>
              {t(flashKey)}
            </ThemedText>
          )}
        </SectionCard>
        <ThemedText type="small" themeColor="textSecondary" style={styles.networkNotice}>
          {t('networkNotice')}
        </ThemedText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  logoContainer: {
    alignItems: 'center',
    marginTop: Spacing.five,
    marginBottom: Spacing.three,
  },
  logo: {
    width: 96,
    height: 96,
    borderRadius: 20,
  },
  content: {
    flex: 1,
    padding: Spacing.three,
    gap: Spacing.three,
    justifyContent: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
  },
  tagline: {
    textAlign: 'center',
    marginBottom: Spacing.two,
  },
  warning: {
    textAlign: 'center',
    marginBottom: Spacing.two,
  },
  signInButton: {
    marginTop: Spacing.two,
  },
  flash: {
    marginTop: Spacing.two,
    textAlign: 'center',
  },
  networkNotice: {
    textAlign: 'center',
    marginTop: Spacing.three,
    backgroundColor: 'rgba(255, 171, 0, 0.1)',
    borderWidth: 1,
    borderColor: '#ffab00',
    borderRadius: Spacing.two,
    padding: Spacing.two,
  },
});