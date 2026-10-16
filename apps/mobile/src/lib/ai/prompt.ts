import type { AiMessage } from './chat';

/**
 * Builds the system instruction for the personal AI agent ("Digital Twin")
 * out of the on-device Memory Book.
 *
 * Pure module: the caller loads the memories, this decides what the model
 * actually sees. Memory content never leaves the device except as part of the
 * request the user just triggered (AGENTS.md §5).
 */

export interface PromptMemory {
  readonly id: string;
  readonly tier: 'CORE' | 'ROLLING';
  readonly content: string;
  readonly pinned: boolean;
}

export interface SystemInstructionInput {
  /** Localised persona text — comes from the i18n dictionary, never hardcoded here. */
  readonly persona: string;
  readonly ownerName: string;
  readonly aiName: string;
  readonly memories: readonly PromptMemory[];
  /** Soft cap on the memory block so a huge Memory Book cannot blow up the request. */
  readonly maxMemoryChars?: number;
}

export const DEFAULT_MAX_MEMORY_CHARS = 4_000;

/** How many previous turns are replayed to the provider. */
export const HISTORY_TURN_LIMIT = 16;

/**
 * Core memory first, then pinned records, then the newest rolling records.
 * `memories` is expected in display order (pinned/newest first).
 */
function orderMemories(memories: readonly PromptMemory[]): PromptMemory[] {
  const core = memories.filter((memory) => memory.tier === 'CORE');
  const pinned = memories.filter((memory) => memory.tier !== 'CORE' && memory.pinned);
  const rest = memories.filter((memory) => memory.tier !== 'CORE' && !memory.pinned);
  return [...core, ...pinned, ...rest];
}

/**
 * Composes the system instruction.
 *
 * Identity anchors (who the user is, what the agent is called) come first
 * because AGENTS.md §5 treats them as permanent; memory lines follow, capped by
 * `maxMemoryChars` so the prompt stays a prompt and not a data dump.
 */
export function buildSystemInstruction(input: SystemInstructionInput): string {
  const { persona, ownerName, aiName, memories } = input;
  const maxChars = input.maxMemoryChars ?? DEFAULT_MAX_MEMORY_CHARS;
  const lines: string[] = [persona.trim()];

  const owner = ownerName.trim();
  const agent = aiName.trim();
  if (owner.length > 0) {
    lines.push(`Owner: ${owner}`);
  }
  if (agent.length > 0) {
    lines.push(`Agent name: ${agent}`);
  }

  const memoryBlock: string[] = [];
  let used = 0;
  for (const memory of orderMemories(memories)) {
    const content = memory.content.trim();
    if (content.length === 0) {
      continue;
    }
    const line = `- [${memory.tier}] ${content}`;
    if (used + line.length > maxChars) {
      break;
    }
    memoryBlock.push(line);
    used += line.length;
  }
  if (memoryBlock.length > 0) {
    lines.push('', 'Known memory records:', ...memoryBlock);
  }

  return lines.join('\n').trim();
}

/** Trims chat history to the last `limit` turns, oldest dropped first. */
export function toApiMessages(
  history: readonly { role: 'user' | 'assistant'; text: string }[],
  limit: number = HISTORY_TURN_LIMIT,
): AiMessage[] {
  const usable = history.filter((message) => message.text.trim().length > 0);
  return usable.slice(Math.max(0, usable.length - limit)).map((message) => ({
    role: message.role,
    text: message.text,
  }));
}

/**
 * Turns an on-chain quiz prompt into an instruction for the assistant.
 *
 * The assistant is asked to *reason*, and is explicitly told the answer is
 * not known locally — the node only reveals it when the block seals. This is
 * the human+AI collaboration path from the Mining tab.
 */
export function buildConsultPrompt(input: {
  /** Localised instruction line, e.g. "Answer this quiz question…". */
  readonly ask: string;
  readonly question: string;
  /** Localised label introducing the numbered choices. */
  readonly choicesLabel: string;
  readonly choices: readonly string[];
  readonly discipline?: string;
}): string {
  const parts: string[] = [input.ask.trim(), '', input.question.trim()];
  if (input.choices.length > 0) {
    parts.push('', input.choicesLabel.trim());
    input.choices.forEach((choice, index) => {
      parts.push(`${index + 1}. ${choice.trim()}`);
    });
  }
  if (input.discipline !== undefined && input.discipline.trim().length > 0) {
    parts.push('', `${input.discipline.trim()}`);
  }
  return parts.join('\n').trim();
}
