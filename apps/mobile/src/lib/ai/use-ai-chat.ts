import { useCallback, useEffect, useRef, useState } from 'react';

import type { TranslationKey } from '@nexus/shared';

import { useTranslation } from '@/providers/language-provider';

import { listMemoryRecords } from '../db';
import { loadIdentityNames } from '../core-memory';
import { rankDocuments } from '../retrieval/rank';
import { readApiKey } from '../secure-storage';
import type { ProviderId } from '../api-keys';
import { chatErrorKey, sendChat } from './chat';
import { buildSystemInstruction, toApiMessages } from './prompt';
import type { PromptMemory } from './prompt';
import { hasKeyWithoutModel, pickActiveProvider } from './selection';
import type { ProviderStatus } from './selection';
import { loadProviderStatuses } from './selection-store';

/**
 * The Chat tab's brain: it resolves which provider to call (a stored key *and*
 * a picked model), assembles the prompt from the on-device Memory Book, and
 * streams turns through `sendChat`.
 *
 * Everything real — no canned replies. When nothing is configured the hook
 * says so (`ready === false`) instead of pretending to answer (AGENTS.md §8).
 */

export interface ChatTurn {
  readonly id: string;
  readonly role: 'user' | 'assistant';
  readonly text: string;
  readonly sentAt: number;
}

export interface ActiveModel {
  readonly provider: ProviderId;
  readonly model: string;
}

/** Result of a single provider call, with the failure already translated to a key. */
export type AskResult =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly errorKey: TranslationKey };

export interface UseAiChatResult {
  readonly turns: readonly ChatTurn[];
  readonly statuses: readonly ProviderStatus[];
  readonly active: ActiveModel | null;
  /** A provider with key + model is ready to send. */
  readonly ready: boolean;
  /** A key is stored but no model was picked yet. */
  readonly needsModel: boolean;
  readonly sending: boolean;
  /** Why the last turn failed, or `null`. */
  readonly errorKey: TranslationKey | null;
  /** Re-reads SecureStore + SQLite (call after changing settings). */
  refresh(): void;
  /** Sends a message and appends the reply. Returns the reply text on success. */
  send(text: string): Promise<string | null>;
  /**
   * One-shot consultation that does not touch the visible transcript — used by
   * the Mining tab so a human and the AI can think about the same block.
   */
  askOnce(prompt: string): Promise<AskResult>;
}

let turnCounter = 0;

function nextTurnId(): string {
  turnCounter += 1;
  return `turn-${Date.now()}-${turnCounter}`;
}

export function useAiChat(): UseAiChatResult {
  const { t } = useTranslation();
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [statuses, setStatuses] = useState<ProviderStatus[]>([]);
  const [sending, setSending] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadProviderStatuses(async (provider) => (await readApiKey(provider)) !== null)
      .then((loaded) => {
        if (!cancelled) {
          setStatuses(loaded);
        }
      })
      .catch(() => {
        // A storage failure must not crash the tab; the empty state stands in.
      });
    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  const refresh = useCallback(() => {
    setRefreshTick((tick) => tick + 1);
  }, []);

  const activeSource = pickActiveProvider(statuses);

  /**
   * Loads the persona + Memory Book context for the provider call.
   *
   * The memories are ranked against what the user just asked, so a long Memory
   * Book surfaces the relevant records instead of only the newest ones. With no
   * on-device model wired yet this ranking is the lexical one, and a blank query
   * (or no match) keeps the original "pinned/newest first" order (AGENTS.md §5).
   */
  const buildSystem = useCallback(async (query: string): Promise<string> => {
    const [identity, memories] = await Promise.all([
      loadIdentityNames().catch(() => ({ ownerName: '', aiName: '' })),
      listMemoryRecords().catch(() => []),
    ]);
    const promptMemories: PromptMemory[] = memories.map((record) => ({
      id: record.id,
      tier: record.tier,
      content: record.content,
      pinned: record.pinned,
    }));
    const ranked = await rankDocuments({
      query,
      documents: promptMemories.map((memory) => ({ id: memory.id, content: memory.content })),
    });
    const byId = new Map(promptMemories.map((memory) => [memory.id, memory]));
    return buildSystemInstruction({
      persona: t('chat.persona'),
      ownerName: identity.ownerName,
      aiName: identity.aiName,
      memories: ranked
        .map((document) => byId.get(document.id))
        .filter((memory): memory is PromptMemory => memory !== undefined),
    });
  }, [t]);

  const runTurn = useCallback(
    async (history: readonly ChatTurn[], text: string): Promise<AskResult> => {
      const source = pickActiveProvider(statuses);
      if (source === null || source.selectedModel === null) {
        setErrorKey('chat.notConfigured');
        return { ok: false, errorKey: 'chat.notConfigured' };
      }
      const apiKey = await readApiKey(source.provider);
      if (apiKey === null) {
        setErrorKey('settings.apiKey.required');
        refresh();
        return { ok: false, errorKey: 'settings.apiKey.required' };
      }
      const systemInstruction = await buildSystem(text);
      const outcome = await sendChat(
        {
          provider: source.provider,
          model: source.selectedModel,
          messages: toApiMessages([...history, { id: 'pending', role: 'user', text, sentAt: 0 }]),
          systemInstruction,
        },
        apiKey,
      );
      if (!outcome.ok) {
        const key = chatErrorKey(outcome.kind);
        if (mountedRef.current) {
          setErrorKey(key);
        }
        return { ok: false, errorKey: key };
      }
      if (mountedRef.current) {
        setErrorKey(null);
      }
      return { ok: true, text: outcome.text };
    },
    [buildSystem, refresh, statuses],
  );

  const send = useCallback(
    async (text: string): Promise<string | null> => {
      const message = text.trim();
      if (message.length === 0 || sending) {
        return null;
      }
      const mine: ChatTurn = { id: nextTurnId(), role: 'user', text: message, sentAt: Date.now() };
      setSending(true);
      setErrorKey(null);
      setTurns((previous) => [...previous, mine]);
      const outcome = await runTurn(turns, message);
      if (mountedRef.current) {
        setSending(false);
        if (outcome.ok) {
          setTurns((previous) => [
            ...previous,
            { id: nextTurnId(), role: 'assistant', text: outcome.text, sentAt: Date.now() },
          ]);
        }
      }
      return outcome.ok ? outcome.text : null;
    },
    [runTurn, sending, turns],
  );

  const askOnce = useCallback(
    async (prompt: string): Promise<AskResult> => {
      return runTurn([], prompt);
    },
    [runTurn],
  );

  return {
    turns,
    statuses,
    active: activeSource !== null ? { provider: activeSource.provider, model: activeSource.selectedModel ?? '' } : null,
    ready: activeSource !== null,
    needsModel: hasKeyWithoutModel(statuses),
    sending,
    errorKey,
    refresh,
    send,
    askOnce,
  };
}
