import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  EXECUTION_TOOLS,
  isToolExposed,
  parseToolParams,
  validateToolParams,
} from '../../lib/tool-policy';

const env = (vars: Record<string, string> = {}) => vars as NodeJS.ProcessEnv;

describe('isToolExposed', () => {
  it('denies execution tools by default', () => {
    for (const tool of EXECUTION_TOOLS) {
      expect(isToolExposed(tool, env())).toBe(false);
    }
  });

  it('allows execution tools only when explicitly enabled', () => {
    expect(isToolExposed('shell', env({ HUB_ENABLE_EXEC_TOOLS: '1' }))).toBe(true);
    expect(isToolExposed('shell', env({ HUB_ENABLE_EXEC_TOOLS: 'no' }))).toBe(false);
  });

  it('leaves read-only tools available', () => {
    expect(isToolExposed('filesystem', env())).toBe(true);
    expect(isToolExposed('rag', env())).toBe(true);
  });
});

describe('parseToolParams', () => {
  it('accepts objects and json strings', () => {
    expect(parseToolParams({ action: 'list' })).toEqual({ ok: true, value: { action: 'list' } });
    expect(parseToolParams('{"action":"list"}')).toEqual({ ok: true, value: { action: 'list' } });
    expect(parseToolParams('')).toEqual({ ok: true, value: {} });
  });

  it('rejects malformed payloads', () => {
    expect(parseToolParams('{not json').ok).toBe(false);
    expect(parseToolParams('[1,2,3]').ok).toBe(false);
    expect(parseToolParams('"a string"').ok).toBe(false);
    expect(parseToolParams(42).ok).toBe(false);
  });
});

describe('validateToolParams', () => {
  const schema = z.object({ action: z.enum(['list', 'read']), path: z.string().optional() });

  it('accepts parameters that match the tool schema', () => {
    const result = validateToolParams(schema, { action: 'list', path: '.' });
    expect(result.ok).toBe(true);
  });

  it('rejects parameters that do not match', () => {
    const result = validateToolParams(schema, { action: 'rm -rf /' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('action');
  });

  it('passes through tools without a schema', () => {
    expect(validateToolParams(undefined, { anything: true })).toEqual({
      ok: true,
      value: { anything: true },
    });
  });
});
