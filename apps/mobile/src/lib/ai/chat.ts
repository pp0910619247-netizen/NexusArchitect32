import type { TranslationKey } from '@nexus/shared';

import { classifyVerifyFailure } from '../api-keys';
import type { ProviderId, VerifyErrorKind } from '../api-keys';

/**
 * Provider-agnostic AI chat client (Gemini / OpenAI / Claude).
 *
 * Pure module — every request shape, reply parser and error mapping is a
 * plain function so it can be unit-tested in Node without React Native, and
 * the Chat tab only has to deal with the typed `ChatOutcome`:
 *
 *   const result = await sendChat({ provider, model, messages, systemInstruction }, key);
 *   if (result.ok) render(result.text); else flash(chatErrorKey(result.kind));
 *
 * The key itself is only ever passed in memory: `sendChat` never stores,
 * logs, or returns it (AGENTS.md §6).
 */

/** One turn of the conversation. `model` is Gemini's name for the assistant role. */
export interface AiMessage {
  readonly role: 'user' | 'assistant';
  readonly text: string;
}

export interface ChatRequest {
  readonly provider: ProviderId;
  readonly model: string;
  readonly messages: readonly AiMessage[];
  /** Persona / Core-Memory preamble. Empty string means "no system prompt". */
  readonly systemInstruction: string;
}

/**
 * `VerifyErrorKind` already covers the three required failures
 * (invalid key / exhausted quota / no network); chat adds one more: the
 * provider answered 200 with nothing usable in it.
 */
export type ChatErrorKind = VerifyErrorKind | 'empty_reply';

export type ChatOutcome =
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly kind: ChatErrorKind };

/** Reuses the existing dictionary entries — no duplicate copy to translate. */
const ERROR_KEYS: Readonly<Record<ChatErrorKind, TranslationKey>> = {
  invalid_key: 'settings.error.invalidKey',
  quota_exceeded: 'settings.error.quota',
  network: 'error.network',
  empty_reply: 'chat.errorEmpty',
  unknown: 'error.generic',
};

/** i18n key for a failed chat turn. */
export function chatErrorKey(kind: ChatErrorKind): TranslationKey {
  return ERROR_KEYS[kind];
}

const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions';
const CLAUDE_MESSAGES_URL = 'https://api.anthropic.com/v1/messages';

/** Claude requires an explicit output budget; this one covers normal replies. */
export const CLAUDE_MAX_TOKENS = 4_096;

/**
 * Endpoint URL for one chat turn. No credential travels inside a URL —
 * provider keys are sent as headers (see `chatHeaders`).
 */
export function chatEndpoint(provider: ProviderId, model: string): string {
  switch (provider) {
    case 'gemini':
      return `${GEMINI_BASE}/models/${encodeURIComponent(model)}:generateContent`;
    case 'openai':
      return OPENAI_CHAT_URL;
    case 'claude':
      return CLAUDE_MESSAGES_URL;
  }
}

export function chatHeaders(provider: ProviderId, apiKey: string): Record<string, string> {
  switch (provider) {
    case 'gemini':
      // Documented API-key header — keeps the key out of URLs and logs.
      return { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey };
    case 'openai':
      return {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      };
    case 'claude':
      return {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      };
  }
}

/** Builds the provider-specific JSON body for one chat turn. */
export function buildChatBody(request: ChatRequest): Record<string, unknown> {
  const { provider, model, messages, systemInstruction } = request;
  switch (provider) {
    case 'gemini': {
      const system = systemInstruction.trim();
      return {
        contents: messages.map((message) => ({
          role: message.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: message.text }],
        })),
        ...(system.length > 0 ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      };
    }
    case 'openai': {
      const system = systemInstruction.trim();
      return {
        model,
        messages: [
          ...(system.length > 0 ? [{ role: 'system', content: system }] : []),
          ...messages.map((message) => ({ role: message.role, content: message.text })),
        ],
      };
    }
    case 'claude': {
      const system = systemInstruction.trim();
      return {
        model,
        max_tokens: CLAUDE_MAX_TOKENS,
        ...(system.length > 0 ? { system } : {}),
        messages: messages.map((message) => ({ role: message.role, content: message.text })),
      };
    }
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

/**
 * Joins the text parts of a Gemini candidate.
 *
 * Gemini 2.5+/3.x answer with *thinking* parts mixed into the same array
 * (`{ text, thought: true }`). Those are the model's private reasoning and are
 * skipped here — otherwise the user would see the chain of thought, not the reply.
 */
function parseGeminiReply(json: unknown): string | null {
  const root = asRecord(json);
  const candidates = Array.isArray(root?.candidates) ? root.candidates : [];
  const first = asRecord(candidates[0]);
  const content = asRecord(first?.content);
  const parts = Array.isArray(content?.parts) ? content.parts : [];
  const chunks: string[] = [];
  for (const part of parts) {
    const record = asRecord(part);
    if (!record || record.thought === true) {
      continue;
    }
    if (typeof record.text === 'string' && record.text.length > 0) {
      chunks.push(record.text);
    }
  }
  const text = chunks.join('').trim();
  return text.length > 0 ? text : null;
}

/** OpenAI `message.content` is a string, or an array of content parts on newer models. */
function parseOpenAiReply(json: unknown): string | null {
  const root = asRecord(json);
  const choices = Array.isArray(root?.choices) ? root.choices : [];
  const first = asRecord(choices[0]);
  const message = asRecord(first?.message);
  const content = message?.content;
  if (typeof content === 'string') {
    const text = content.trim();
    return text.length > 0 ? text : null;
  }
  if (Array.isArray(content)) {
    const chunks: string[] = [];
    for (const part of content) {
      const record = asRecord(part);
      if (record && typeof record.text === 'string') {
        chunks.push(record.text);
      }
    }
    const text = chunks.join('').trim();
    return text.length > 0 ? text : null;
  }
  return null;
}

/** Anthropic returns `content: [{ type: 'text', text }]` (thinking blocks are typed separately). */
function parseClaudeReply(json: unknown): string | null {
  const root = asRecord(json);
  const content = Array.isArray(root?.content) ? root.content : [];
  const chunks: string[] = [];
  for (const part of content) {
    const record = asRecord(part);
    if (record && record.type === 'text' && typeof record.text === 'string') {
      chunks.push(record.text);
    }
  }
  const text = chunks.join('').trim();
  return text.length > 0 ? text : null;
}

/** Extracts the assistant text, or `null` when the payload carries no usable answer. */
export function parseChatReply(provider: ProviderId, json: unknown): string | null {
  switch (provider) {
    case 'gemini':
      return parseGeminiReply(json);
    case 'openai':
      return parseOpenAiReply(json);
    case 'claude':
      return parseClaudeReply(json);
  }
}

/** Longest a single chat turn may take before we treat it as a network failure. */
export const CHAT_TIMEOUT_MS = 60_000;

/**
 * Sends one chat turn to the selected provider and returns either the reply
 * text or a classified failure. Never throws.
 */
export async function sendChat(
  request: ChatRequest,
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): Promise<ChatOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetchImpl(chatEndpoint(request.provider, request.model), {
      method: 'POST',
      headers: chatHeaders(request.provider, apiKey),
      body: JSON.stringify(buildChatBody(request)),
      signal: controller.signal,
    });
  } catch {
    return { ok: false, kind: 'network' };
  } finally {
    clearTimeout(timer);
  }

  const bodyText = await response.text().catch(() => '');
  if (!response.ok) {
    return { ok: false, kind: classifyVerifyFailure(response.status, bodyText) };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(bodyText);
  } catch {
    return { ok: false, kind: 'empty_reply' };
  }
  const text = parseChatReply(request.provider, parsed);
  return text === null ? { ok: false, kind: 'empty_reply' } : { ok: true, text };
}

/* ------------------------------- model catalog ------------------------------- */

const OPENAI_NON_CHAT = /embedding|whisper|tts|dall-e|moderation|audio|realtime|image|sora/i;
const CLAUDE_NON_CHAT = /embedding/i;
const GEMINI_NON_CHAT = /embedding|aqa|imagen|veo|image-generation/i;

/**
 * True when a listed model can actually hold a chat conversation.
 *
 * List-models endpoints also return embedding, image, TTS and moderation
 * models. Offering those as "pick a model" choices is exactly what made the
 * old screen unusable, so the picker filters them out.
 */
export function isChatCapableModel(provider: ProviderId, model: string): boolean {
  const id = model.trim();
  if (id.length === 0) {
    return false;
  }
  switch (provider) {
    case 'gemini':
      return !GEMINI_NON_CHAT.test(id);
    case 'openai':
      return !OPENAI_NON_CHAT.test(id);
    case 'claude':
      return !CLAUDE_NON_CHAT.test(id);
  }
}

/** Filters a provider's model list down to chat-capable ids (order preserved). */
export function chatCapableModels(provider: ProviderId, models: readonly string[]): string[] {
  return models.filter((model) => isChatCapableModel(provider, model));
}
