import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ActionButton } from '@/components/action-button';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useTranslation } from '@/providers/language-provider';
import type { ProviderId } from '@/lib/api-keys';
import { chatCapableModels } from '@/lib/ai/chat';
import { saveSelectedModel } from '@/lib/ai/selection-store';
import { normalizeModelId } from '@/lib/ai/selection';

/**
 * Lets the owner pick which model the Chat tab actually talks to.
 *
 * The old screen only *printed* the model list — nothing was selectable, so
 * the app could never send a message. Here the chat-capable models become
 * tappable chips (non-chat models such as embeddings are filtered out) and a
 * free-text field accepts a model id that the list-models endpoint did not
 * return (brand-new or preview models).
 */
export function ModelPicker({
  provider,
  models,
  selected,
  onSelected,
}: {
  provider: ProviderId;
  models: readonly string[];
  selected: string | null;
  onSelected: (model: string) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [draft, setDraft] = useState('');

  const options = chatCapableModels(provider, models);

  const choose = (model: string) => {
    void saveSelectedModel(provider, model)
      .then(() => onSelected(model))
      .catch(() => undefined);
  };

  const useManual = () => {
    const id = normalizeModelId(draft);
    if (id === null) {
      return;
    }
    choose(id);
    setDraft('');
  };

  return (
    <View style={styles.root}>
      <ThemedText type="smallBold">{t('settings.model.pick')}</ThemedText>
      {options.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('settings.model.verifyFirst')}
        </ThemedText>
      ) : (
        <View style={styles.chips}>
          {options.map((model) => {
            const isSelected = model === selected;
            return (
              <Pressable
                key={model}
                accessibilityRole="button"
                accessibilityLabel={model}
                accessibilityState={{ selected: isSelected }}
                onPress={() => choose(model)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: isSelected ? theme.accentSolid : theme.background,
                    borderColor: isSelected ? theme.accentSolid : theme.border,
                  },
                ]}
              >
                <ThemedText type="code" themeColor={isSelected ? 'accentSolidText' : 'text'}>
                  {model}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      )}
      <TextInput
        style={[
          styles.input,
          { color: theme.text, borderColor: theme.backgroundSelected, backgroundColor: theme.background },
        ]}
        value={draft}
        onChangeText={setDraft}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder={t('settings.model.manual')}
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel={t('settings.model.manual')}
      />
      <View style={styles.actions}>
        <ActionButton
          label={t('settings.model.use')}
          onPress={useManual}
          disabled={normalizeModelId(draft) === null}
          tone="muted"
        />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {selected === null ? t('settings.model.none') : `${t('settings.model.selected')}: ${selected}`}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: Spacing.two,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.one,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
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
