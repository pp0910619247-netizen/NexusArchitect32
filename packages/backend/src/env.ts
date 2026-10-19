import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Minimal `.env` loader (no new dependencies).
 *
 * Node does not read `.env` by itself, so `PORT`, `NEXUS_*`, `POLYGON_*` and the
 * admin credentials were silently ignored when running `node dist/*.js`
 * directly (the server fell back to port 3000 and crashed into Next.js).
 * This parses `KEY=VALUE` lines (ignores blanks/`#` comments, strips matching
 * quotes) and never overrides variables already present in the environment.
 */
export function loadEnvFile(filename = '.env'): void {
  let text: string;
  try {
    const here = path.dirname(fileURLToPath(import.meta.url));
    text = readFileSync(path.resolve(here, '..', filename), 'utf8');
  } catch {
    return;
  }
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) {
      continue;
    }
    const index = trimmed.indexOf('=');
    if (index <= 0) {
      continue;
    }
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1);
    } else if (value.length >= 2 && value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1);
    }
    if (key !== '' && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}
