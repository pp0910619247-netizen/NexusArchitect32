import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GoogleClientIdRow } from '@/components/settings/google-client-id-row';
import { NexusThemes, Spacing } from '@/constants/theme';
import { envGoogleClientId, resolveGoogleClientId } from '@/lib/auth/google-client-id';
import { signInWithGoogle } from '@/lib/auth/google-sign-in';
import { useAuth } from '@/providers/auth-provider';
import { useTranslation } from '@/providers/language-provider';
import type { Lang, TranslationKey } from '@nexus/shared';
import signInBackground from '@/assets/images/signin-bg.png';
import logoMark from '@/assets/mark.png';

/**
 * Permanent first screen (docs/UI-BRAND-DESIGN.md §3) — always navy, the
 * brand moment of the app, so it ignores the system light/dark theme. The
 * backdrop (`signin-bg.png`) is a navy plate with a soft gold glow, and the
 * brand mark renders as a real `<Image>` above the title — crisper than a
 * cropped `ImageBackground` watermark that used to vanish on wide windows.
 */
const PALETTE = NexusThemes.dark;

const LANG_CHIPS: readonly { readonly value: Lang; readonly labelKey: TranslationKey }[] = [
  { value: 'th', labelKey: 'settings.language.th' },
  { value: 'en', labelKey: 'settings.language.en' },
];

export default function SignInScreen() {
  const { t, lang, setLang } = useTranslation();
  const { signIn } = useAuth();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [flashKey, setFlashKey] = useState<TranslationKey | null>(null);
  // Start from the build-time value synchronously so a baked client ID never
  // shows the "not configured" recovery UI for a frame; refine from storage.
  const [clientIdConfigured, setClientIdConfigured] = useState(
    () => envGoogleClientId() !== null,
  );

  const refreshClientId = useCallback(() => {
    void resolveGoogleClientId().then((id) => setClientIdConfigured(id !== null));
  }, []);

  useEffect(() => {
    refreshClientId();
  }, [refreshClientId]);

  const handleSignIn = async () => {
    if (busy) return;
    setBusy(true);
    setFlashKey(null);
    const result = await signInWithGoogle();
    setBusy(false);
    switch (result.status) {
      case 'success':
        await signIn(result.user);
        break;
      case 'dismissed':
        break;
      case 'not_configured':
        setClientIdConfigured(false);
        break;
      case 'needs_dev_build':
        setFlashKey('settings.google.needsDevBuild');
        break;
      default:
        setFlashKey('settings.google.failed');
    }
  };

  return (
    <View style={styles.background}>
      <Image source={signInBackground} resizeMode="cover" style={styles.backdrop} />
      <View style={styles.container}>
        <View style={[styles.langToggle, { top: insets.top + Spacing.two }]}>
          {LANG_CHIPS.map(({ value, labelKey }) => {
            const active = lang === value;
            return (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityLabel={`${t('settings.language')}: ${t(labelKey)}`}
                accessibilityState={{ selected: active }}
                hitSlop={Spacing.two}
                onPress={() => setLang(value)}
                style={[styles.langChip, active && styles.langChipActive]}
              >
                <Text style={[styles.langChipLabel, active && styles.langChipLabelActive]}>
                  {t(labelKey)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.spacerTop} />

        <View style={styles.content}>
          <Image source={logoMark} style={styles.logo} />
          <Text style={styles.title}>{t('app.name')}</Text>
          <Text style={styles.tagline}>{t('app.tagline')}</Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={busy ? t('auth.signingIn') : t('auth.continueWithGoogle')}
            accessibilityState={{ busy, disabled: busy || !clientIdConfigured }}
            onPress={handleSignIn}
            disabled={busy || !clientIdConfigured}
            style={({ pressed }) => [
              styles.cta,
              (pressed || busy || !clientIdConfigured) && styles.ctaDimmed,
            ]}
          >
            {busy ? (
              <ActivityIndicator size="small" color={PALETTE.accentSolidText} />
            ) : (
              <Ionicons name="logo-google" size={20} color={PALETTE.accentSolidText} />
            )}
            <Text style={styles.ctaLabel}>
              {busy ? t('auth.signingIn') : t('auth.continueWithGoogle')}
            </Text>
          </Pressable>

          {flashKey !== null ? <Text style={styles.flash}>{t(flashKey)}</Text> : null}

          {!clientIdConfigured ? (
            <View style={styles.recovery}>
              <GoogleClientIdRow variant="onNavy" onSaved={refreshClientId} />
            </View>
          ) : null}
        </View>

        <View style={styles.spacerBottom} />

        <Text style={[styles.networkNotice, { bottom: insets.bottom + Spacing.two }]}>
          {t('networkNotice')}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  background: {
    flex: 1,
    backgroundColor: PALETTE.background,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  container: {
    flex: 1,
    alignItems: 'center',
  },
  langToggle: {
    position: 'absolute',
    right: Spacing.three,
    flexDirection: 'row',
    gap: 6,
    zIndex: 2,
  },
  langChip: {
    paddingHorizontal: 10,
    paddingVertical: Spacing.one,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#2A3550',
  },
  langChipActive: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderColor: 'rgba(245, 158, 11, 0.55)',
  },
  langChipLabel: {
    fontSize: 12,
    color: PALETTE.textSecondary,
  },
  langChipLabelActive: {
    color: '#FFDC82',
    fontWeight: '600',
  },
  spacerTop: {
    flex: 1.5,
  },
  spacerBottom: {
    flex: 1,
  },
  content: {
    width: '100%',
    maxWidth: 520,
    paddingHorizontal: 26,
    alignItems: 'center',
  },
  logo: {
    width: 120,
    height: 120,
    marginBottom: Spacing.two,
  },
  title: {
    color: PALETTE.text,
    fontSize: 24,
    fontWeight: '700',
    textAlign: 'center',
  },
  tagline: {
    color: PALETTE.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    marginTop: Spacing.two,
  },
  cta: {
    marginTop: Spacing.four,
    width: '100%',
    height: 52,
    borderRadius: 13,
    backgroundColor: PALETTE.accentSolid,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  ctaDimmed: {
    opacity: 0.6,
  },
  ctaLabel: {
    color: PALETTE.accentSolidText,
    fontSize: 15,
    fontWeight: '700',
  },
  flash: {
    color: PALETTE.danger,
    fontSize: 13,
    marginTop: Spacing.three,
    textAlign: 'center',
  },
  recovery: {
    width: '100%',
    marginTop: Spacing.four,
    gap: Spacing.two,
  },
  networkNotice: {
    position: 'absolute',
    left: Spacing.three,
    right: Spacing.three,
    textAlign: 'center',
    color: PALETTE.textSecondary,
    fontSize: 11,
    lineHeight: 16,
  },
});
