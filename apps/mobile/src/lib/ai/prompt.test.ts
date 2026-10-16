import { describe, expect, it } from 'vitest';

import {
  DEFAULT_MAX_MEMORY_CHARS,
  HISTORY_TURN_LIMIT,
  buildConsultPrompt,
  buildSystemInstruction,
  toApiMessages,
} from './prompt';
import type { PromptMemory } from './prompt';

function memory(partial: Partial<PromptMemory> & { id: string; content: string }): PromptMemory {
  return { tier: 'ROLLING', pinned: false, ...partial };
}

describe('buildSystemInstruction', () => {
  it('leads with the persona and the identity anchors (happy path)', () => {
    const instruction = buildSystemInstruction({
      persona: 'You are a helpful twin.',
      ownerName: 'Tanay',
      aiName: 'Nexus',
      memories: [],
    });
    expect(instruction).toBe('You are a helpful twin.\nOwner: Tanay\nAgent name: Nexus');
  });

  it('puts Core memory before pinned and rolling records (edge)', () => {
    const instruction = buildSystemInstruction({
      persona: 'p',
      ownerName: '',
      aiName: '',
      memories: [
        memory({ id: 'r1', content: 'rolling newest' }),
        memory({ id: 'p1', content: 'pinned fact', tier: 'ROLLING', pinned: true }),
        memory({ id: 'c1', content: 'core fact', tier: 'CORE' }),
      ],
    });
    const coreAt = instruction.indexOf('core fact');
    const pinnedAt = instruction.indexOf('pinned fact');
    const rollingAt = instruction.indexOf('rolling newest');
    expect(coreAt).toBeGreaterThan(-1);
    expect(coreAt).toBeLessThan(pinnedAt);
    expect(pinnedAt).toBeLessThan(rollingAt);
  });

  it('drops blank memories and stops at the character cap (edge)', () => {
    const instruction = buildSystemInstruction({
      persona: 'p',
      ownerName: '',
      aiName: '',
      maxMemoryChars: 20,
      memories: [memory({ id: 'a', content: 'kept' }), memory({ id: 'b', content: 'x'.repeat(100) }), memory({ id: 'c', content: '   ' })],
    });
    expect(instruction).toContain('kept');
    expect(instruction).not.toContain('xxxxx');
  });

  it('uses the documented default cap when none is given (edge)', () => {
    const huge = 'y'.repeat(DEFAULT_MAX_MEMORY_CHARS * 2);
    const instruction = buildSystemInstruction({
      persona: 'p',
      ownerName: '',
      aiName: '',
      memories: [memory({ id: 'a', content: huge })],
    });
    expect(instruction.length).toBeLessThan(DEFAULT_MAX_MEMORY_CHARS);
  });
});

describe('toApiMessages', () => {
  it('keeps the tail of a long conversation (edge)', () => {
    const history = Array.from({ length: HISTORY_TURN_LIMIT + 5 }, (_, index) => ({
      role: (index % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
      text: `m${index}`,
    }));
    const trimmed = toApiMessages(history);
    expect(trimmed).toHaveLength(HISTORY_TURN_LIMIT);
    expect(trimmed[0]?.text).toBe('m5');
    expect(trimmed[trimmed.length - 1]?.text).toBe(`m${HISTORY_TURN_LIMIT + 4}`);
  });

  it('drops empty turns and honours a custom limit (edge)', () => {
    const trimmed = toApiMessages(
      [
        { role: 'user', text: 'a' },
        { role: 'assistant', text: '   ' },
        { role: 'user', text: 'b' },
      ],
      1,
    );
    expect(trimmed).toEqual([{ role: 'user', text: 'b' }]);
  });
});

describe('buildConsultPrompt', () => {
  it('numbers the choices so the model can point at one (happy path)', () => {
    const prompt = buildConsultPrompt({
      ask: 'Answer this quiz question and explain your reasoning.',
      question: 'What is 2+2?',
      choicesLabel: 'Choices:',
      choices: ['3', '4'],
      discipline: 'Mathematics',
    });
    expect(prompt).toContain('1. 3');
    expect(prompt).toContain('2. 4');
    expect(prompt).toContain('Mathematics');
  });

  it('omits the choice block when the node sent no options (edge)', () => {
    const prompt = buildConsultPrompt({
      ask: 'Answer.',
      question: 'Open question',
      choicesLabel: 'Choices:',
      choices: [],
    });
    expect(prompt).not.toContain('Choices:');
    expect(prompt).toContain('Open question');
  });
});
