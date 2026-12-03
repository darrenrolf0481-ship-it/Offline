import { describe, expect, it } from 'vitest';

import { toolResultError } from '../../lib/tool-result';

const mcp = (payload: unknown) => ({
  content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
});

describe('toolResultError', () => {
  it('reads a vendored tool failure out of the MCP text content', () => {
    expect(toolResultError(mcp({ success: false, error: 'ENOENT: no such file' }))).toBe(
      'ENOENT: no such file'
    );
  });

  it('gives a generic message when a failure carries no detail', () => {
    expect(toolResultError(mcp({ success: false }))).toBe('The tool reported a failure.');
  });

  it('treats GitHub MCP isError results as failures', () => {
    const result = { isError: true, content: [{ type: 'text', text: 'Bad credentials' }] };
    expect(toolResultError(result)).toBe('Bad credentials');
    expect(toolResultError({ isError: true })).toBe('The tool reported an error.');
  });

  it('treats a plain object with success: false as a failure', () => {
    expect(toolResultError({ success: false, message: 'nope' })).toBe('nope');
  });

  it('passes successes and non-JSON text through', () => {
    expect(toolResultError(mcp({ success: true, entries: [] }))).toBeNull();
    expect(toolResultError({ content: [{ type: 'text', text: 'plain output' }] })).toBeNull();
    expect(toolResultError({ received: {} })).toBeNull();
    expect(toolResultError(null)).toBeNull();
    expect(toolResultError('text')).toBeNull();
  });

  it('caps very long messages', () => {
    expect(toolResultError(mcp({ success: false, error: 'x'.repeat(5000) }))?.length).toBe(500);
  });
});
