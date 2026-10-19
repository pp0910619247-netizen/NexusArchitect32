import { useEffect, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useAiChat } from '@/lib/ai/use-ai-chat';
import { useTranslation } from '@/providers/language-provider';

/**
 * Chat tab: real provider-backed conversation via `useAiChat`.
 * Persona + Memory Book context are assembled on-device; the API key never
 * leaves SecureStore except inside the HTTPS request. When nothing is
 * configured the screen says so instead of faking replies.
 */
export default function ChatScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const chat = useAiChat();
  const [draft, setDraft] = useState('');
  const refreshChat = chat.refresh;

  useEffect(() => {
    refreshChat();
  }, [refreshChat]);

  const canSend = draft.trim().length > 0 && !chat.sending && chat.ready;

  const send = () => {
    if (!canSend) {
      return;
    }
    const text = draft.trim();
    setDraft('');
    void chat.send(text);
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {!chat.ready ? (
        <View style={styles.notice}>
          <ThemedText type="small" themeColor="textSecondary">
            {chat.needsModel ? t('settings.model.verifyFirst') : t('chat.notConfigured')}
          </ThemedText>
        </View>
      ) : null}
      <FlatList
        data={[...chat.turns]}
        keyExtractor={(message) => message.id}
        contentContainerStyle={[styles.list, chat.turns.length === 0 && styles.listEmpty]}
        ListEmptyComponent={
          <ThemedText type="small" themeColor="textSecondary">
            {t('chat.empty')}
          </ThemedText>
        }
        renderItem={({ item }) => (
          <ThemedView
            type="backgroundElement"
            style={[styles.bubble, item.role === 'user' ? styles.userBubble : styles.aiBubble]}
          >
            <ThemedText type="smallBold">
              {item.role === 'user' ? t('chat.you') : t('chat.persona')}
            </ThemedText>
            <ThemedText type="small">{item.text}</ThemedText>
          </ThemedView>
        )}
      />
      {chat.errorKey !== null ? (
        <View style={styles.notice}>
          <ThemedText type="small" themeColor="textSecondary">
            {t(chat.errorKey)}
          </ThemedText>
        </View>
      ) : null}
      <View style={styles.composer}>
        <TextInput
          style={[
            styles.input,
            {
              color: theme.text,
              borderColor: theme.backgroundSelected,
              backgroundColor: theme.backgroundElement,
            },
          ]}
          value={draft}
          onChangeText={setDraft}
          placeholder={t('chat.inputPlaceholder')}
          placeholderTextColor={theme.textSecondary}
          accessibilityLabel={t('chat.inputPlaceholder')}
          onSubmitEditing={send}
          returnKeyType="send"
          editable={chat.ready && !chat.sending}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('chat.send')}
          onPress={send}
          disabled={!canSend}
          style={[styles.sendButton, { backgroundColor: theme.accentSolid }, !canSend && styles.disabled]}
        >
          <ThemedText type="smallBold" themeColor="accentSolidText">
            {chat.sending ? '…' : t('chat.send')}
          </ThemedText>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  list: {
    padding: Spacing.three,
    gap: Spacing.two,
  },
  listEmpty: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    borderRadius: Spacing.three,
    padding: Spacing.two,
    paddingHorizontal: Spacing.three,
    gap: Spacing.half,
    maxWidth: '90%',
  },
  userBubble: {
    alignSelf: 'flex-start',
  },
  aiBubble: {
    alignSelf: 'flex-end',
  },
  composer: {
    flexDirection: 'row',
    gap: Spacing.two,
    padding: Spacing.three,
    alignItems: 'center',
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
  },
  sendButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two + 2,
    borderRadius: Spacing.two,
  },
  disabled: {
    opacity: 0.5,
  },
  notice: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
});
