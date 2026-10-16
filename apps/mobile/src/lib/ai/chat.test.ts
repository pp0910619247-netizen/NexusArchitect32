import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  buildChatBody,
  chatCapableModels,
  chatEndpoint,
  chatErrorKey,
  chatHeaders,
  isChatCapableModel,
  parseChatReply,
  sendChat,
} from './chat';

const GEMINI_THOUGHTFUL_REPLY = {
  candidates: [
    {
      content: {
        parts: [
          { text: 'hidden reasoning', thought: true },
          { text: 'สวัสดี' },
          { text: 'ครับ' },
        ],
      },
      finishReason: 'STOP',
    },
  ],
};

describe('chatEndpoint / chatHeaders', () => {
  it('builds the Gemini generateContent URL with an encoded key (happy path)', () => {
    expect(chatEndpoint('gemini', 'gemini-3.6-flash', 'AIza/+=x')).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=AIza%2F%2B%3Dx',
    );
  });

  it('sends the key in the documented header per provider (happy path)', () => {
    expect(chatHeaders('openai', 'sk-1')).toMatchObject({ Authorization: 'Bearer sk-1' });
    expect(chatHeaders('claude', 'sk-ant-1')).toMatchObject({
      'x-api-key': 'sk-ant-1',
      'anthropic-version': '2023-06-01',
    });
    // Gemini must never leak the key into a header.
    expect(JSON.stringify(chatHeaders('gemini', 'secret'))).not.toContain('secret');
  });
});

describe('buildChatBody', () => {
  const messages = [
    { role: 'user' as const, text: 'hi' },
    { role: 'assistant' as const, text: 'hello' },
  ];

  it('maps the assistant role to Gemini\'s "model" role (happy path)', () => {
    const body = buildChatBody({ provider: 'gemini', model: 'gemini-3.6-flash', messages, systemInstruction: 'be kind' });
    expect(body).toMatchObject({
      contents: [
        { role: 'user', parts: [{ text: 'hi' }] },
        { role: 'model', parts: [{ text: 'hello' }] },
      ],
      systemInstruction: { parts: [{ text: 'be kind' }] },
    });
  });

  it('passes the system prompt through per provider (happy path)', () => {
    expect(buildChatBody({ provider: 'openai', model: 'gpt-4.1', messages, systemInstruction: 'be kind' })).toMatchObject({
      model: 'gpt-4.1',
      messages: [
        { role: 'system', content: 'be kind' },
        { role: 'user', content: 'hi' },
        { role: 'assistant', content: 'hello' },
      ],
    });
    const claude = buildChatBody({ provider: 'claude', model: 'claude-sonnet-4-5', messages, systemInstruction: 'be kind' });
    expect(claude).toMatchObject({ system: 'be kind', max_tokens: 4096 });
  });

  it('omits the system prompt entirely when it is blank (edge)', () => {
    const body = buildChatBody({ provider: 'gemini', model: 'm', messages, systemInstruction: '   ' });
    expect(body).not.toHaveProperty('systemInstruction');
    const openai = buildChatBody({ provider: 'openai', model: 'm', messages, systemInstruction: '' });
    expect((openai.messages as unknown[]).length).toBe(2);
  });
});

describe('parseChatReply', () => {
  it('joins the answer parts and hides Gemini thinking parts (happy path)', () => {
    expect(parseChatReply('gemini', GEMINI_THOUGHTFUL_REPLY)).toBe('สวัสดีครับ');
  });

  it('reads OpenAI string and array content shapes (happy path)', () => {
    expect(parseChatReply('openai', { choices: [{ message: { content: ' hey ' } }] })).toBe('hey');
    expect(
      parseChatReply('openai', { choices: [{ message: { content: [{ text: 'a' }, { text: 'b' }] } }] }),
    ).toBe('ab');
  });

  it('reads only text blocks from an Anthropic payload (happy path)', () => {
    expect(
      parseChatReply('claude', {
        content: [{ type: 'thinking', thinking: 'hmm' }, { type: 'text', text: 'answer' }],
      }),
    ).toBe('answer');
  });

  it('returns null when the payload has no usable answer (edge)', () => {
    expect(parseChatReply('gemini', { candidates: [{ content: { parts: [{ thought: true, text: 'only thinking' }] } }] })).toBeNull();
    expect(parseChatReply('gemini', { candidates: [] })).toBeNull();
    expect(parseChatReply('openai', { choices: [{ message: {} }] })).toBeNull();
    expect(parseChatReply('claude', { content: [{ type: 'text', text: '   ' }] })).toBeNull();
    expect(parseChatReply('claude', null)).toBeNull();
  });
});

describe('sendChat', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the reply text on success (happy path)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(JSON.stringify(GEMINI_THOUGHTFUL_REPLY), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    const result = await sendChat(
      { provider: 'gemini', model: 'gemini-3.6-flash', messages: [{ role: 'user', text: 'hi' }], systemInstruction: '' },
      'AIza-test',
    );
    expect(result).toEqual({ ok: true, text: 'สวัสดีครับ' });
  });

  it('classifies a bad key and reports an empty reply distinctly (edge)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"error":"API key not valid"}', { status: 400 })));
    expect(
      await sendChat({ provider: 'gemini', model: 'm', messages: [], systemInstruction: '' }, 'bad'),
    ).toEqual({ ok: false, kind: 'invalid_key' });

    vi.stubGlobal('fetch', vi.fn(async () => new Response('{"candidates":[]}', { status: 200 })));
    expect(
      await sendChat({ provider: 'gemini', model: 'm', messages: [], systemInstruction: '' }, 'k'),
    ).toEqual({ ok: false, kind: 'empty_reply' });
  });

  it('reports an offline device as a network error, never a bad key (edge)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Network request failed');
      }),
    );
    expect(
      await sendChat({ provider: 'claude', model: 'm', messages: [], systemInstruction: '' }, 'k'),
    ).toEqual({ ok: false, kind: 'network' });
  });

  it('maps every failure kind to a translation key (edge)', () => {
    expect(chatErrorKey('invalid_key')).toBe('settings.error.invalidKey');
    expect(chatErrorKey('quota_exceeded')).toBe('settings.error.quota');
    expect(chatErrorKey('network')).toBe('error.network');
    expect(chatErrorKey('empty_reply')).toBe('chat.errorEmpty');
  });
});

describe('chat-capable model filtering', () => {
  it('keeps chat models and drops the rest (happy path)', () => {
    expect(isChatCapableModel('gemini', 'gemini-3.6-flash')).toBe(true);
    expect(isChatCapableModel('gemini', 'text-embedding-004')).toBe(false);
    expect(isChatCapableModel('openai', 'gpt-4.1-mini')).toBe(true);
    expect(isChatCapableModel('openai', 'text-embedding-3-large')).toBe(false);
    expect(isChatCapableModel('openai', 'dall-e-3')).toBe(false);
    expect(isChatCapableModel('claude', 'claude-sonnet-4-5')).toBe(true);
  });

  it('never offers an empty model id and preserves order (edge)', () => {
    expect(isChatCapableModel('gemini', '   ')).toBe(false);
    expect(chatCapableModels('openai', ['gpt-4.1', 'tts-1', 'o4-mini'])).toEqual(['gpt-4.1', 'o4-mini']);
  });
});
