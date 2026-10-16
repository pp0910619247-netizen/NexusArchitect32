import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import type { TranslationKey } from '@nexus/shared';

import { ActionButton } from '@/components/action-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  looksLikeGoogleWebClientId,
  resolveGoogleClientId,
  saveStoredGoogleClientId,
} from '@/lib/auth/google-client-id';
import { useTranslation } from '@/providers/language-provider';

/**
 * Lets the owner hand the app a Google OAuth web client ID at runtime.
 *
 * The value is a public identifier (no client secret exists in this app), so
 * it is stored in on-device SQLite and takes effect on the next Sign in tap —
 * no rebuild, no `.env` edit, nothing to commit.
 */
export function GoogleClientIdRow({ onSaved }: { onSaved?: () => void }) {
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
      <ThemedText type="smallBold">{t('settings.google.clientId')}</ThemedText>
      <TextInput
        style={[
          styles.input,
          { color: theme.text, borderColor: theme.backgroundSelected, backgroundColor: theme.background },
        ]}
        value={draft}
        onChangeText={setDraft}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={t('settings.google.clientId')}
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel={t('settings.google.clientId')}
      />
      <View style={styles.actions}>
        <ActionButton label={t('settings.google.clientIdSave')} onPress={save} tone="muted" />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {t('settings.google.clientIdHint')}
      </ThemedText>
      {current !== null ? (
        <ThemedText type="code">{current}</ThemedText>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          {t('settings.google.notConfigured')}
        </ThemedText>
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
  },
  input: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    flexWrap: 'wrap',
  },
});
