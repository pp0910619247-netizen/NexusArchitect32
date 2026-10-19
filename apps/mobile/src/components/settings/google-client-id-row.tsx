import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import type { TranslationKey } from '@nexus/shared';

import { ActionButton } from '@/components/action-button';
import { ThemedText } from '@/components/themed-text';
import { NexusThemes, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  envGoogleClientId,
  looksLikeGoogleWebClientId,
  resolveGoogleClientId,
  saveStoredGoogleClientId,
} from '@/lib/auth/google-client-id';
import { useTranslation } from '@/providers/language-provider';

export type GoogleClientIdRowVariant = 'default' | 'onNavy';

/**
 * Recovery/dev builds only (docs/UI-BRAND-DESIGN.md §6): normal builds bake
 * the client ID in via `eas.json`, so end users never see this row. Still
 * visible in dev (`__DEV__`) to allow on-device overrides while developing.
 */
function shouldShowGoogleClientIdRow(): boolean {
  const isDev = typeof __DEV__ !== 'undefined' && __DEV__;
  return envGoogleClientId() === null || isDev;
}

/**
 * Lets the owner hand the app a Google OAuth web client ID at runtime.
 *
 * The value is a public identifier (no client secret exists in this app), so
 * it is stored in on-device SQLite and takes effect on the next Sign in tap —
 * no rebuild, no `.env` edit, nothing to commit.
 *
 * `variant="onNavy"` restyles the row for the always-navy sign-in screen; the
 * default variant follows the app light/dark theme.
 */
export function GoogleClientIdRow({
  onSaved,
  variant = 'default',
}: {
  onSaved?: () => void;
  variant?: GoogleClientIdRowVariant;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [draft, setDraft] = useState('');
  const [current, setCurrent] = useState<string | null>(null);
  const [flashKey, setFlashKey] = useState<TranslationKey | null>(null);

  const reload = useCallback(() => {
    void resolveGoogleClientId().then(setCurrent);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  if (!shouldShowGoogleClientIdRow()) {
    return null;
  }

  const navy = variant === 'onNavy';

  const save = () => {
    const value = draft.trim();
    if (!looksLikeGoogleWebClientId(value)) {
      setFlashKey('settings.google.clientIdInvalid');
      return;
    }
    void saveStoredGoogleClientId(value)
      .then(() => {
        setDraft('');
        setFlashKey('settings.google.clientIdSaved');
        reload();
        onSaved?.();
      })
      .catch(() => setFlashKey('error.generic'));
  };

  return (
    <View style={styles.root}>
      <ThemedText type="smallBold" style={navy ? styles.navyText : undefined}>
        {t('settings.google.clientId')}
      </ThemedText>
      <TextInput
        style={[
          styles.input,
          navy
            ? styles.navyInput
            : {
                color: theme.text,
                borderColor: theme.backgroundSelected,
                backgroundColor: theme.background,
              },
        ]}
        value={draft}
        onChangeText={setDraft}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={t('settings.google.clientId')}
        placeholderTextColor={navy ? NexusThemes.dark.textSecondary : theme.textSecondary}
        accessibilityLabel={t('settings.google.clientId')}
      />
      <View style={styles.actions}>
        <ActionButton
          label={t('settings.google.clientIdSave')}
          onPress={save}
          tone={navy ? 'primary' : 'muted'}
        />
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={navy ? styles.navySecondary : undefined}>
        {t('settings.google.clientIdHint')}
      </ThemedText>
      {current !== null ? (
        <ThemedText type="code" style={navy ? styles.navyText : undefined}>
          {current}
        </ThemedText>
      ) : (
        <ThemedText type="small" themeColor="textSecondary" style={navy ? styles.navySecondary : undefined}>
          {t('settings.google.notConfigured')}
        </ThemedText>
      )}
      {flashKey !== null ? (
        <ThemedText type="small" themeColor="textSecondary" style={navy ? styles.navySecondary : undefined}>
          {t(flashKey)}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.two,
  },
  input: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  navyInput: {
    color: NexusThemes.dark.text,
    borderColor: NexusThemes.dark.border,
    backgroundColor: NexusThemes.dark.surface,
  },
  navyText: {
    color: NexusThemes.dark.text,
  },
  navySecondary: {
    color: NexusThemes.dark.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
});
