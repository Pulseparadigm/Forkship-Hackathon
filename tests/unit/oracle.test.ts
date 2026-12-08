import { describe, expect, it } from 'vitest';
import { buildPrompt, sanitizeLines } from '@/ai/oracle';

describe('Oracle dialogue guard', () => {
  it('returns null for missing or empty replies (offline fallback)', () => {
    expect(sanitizeLines(null)).toBeNull();
    expect(sanitizeLines([])).toBeNull();
    expect(sanitizeLines(['  ', '""'])).toBeNull();
  });

  it('strips quotes and markdown, drops chatty preambles, keeps 3 lines', () => {
    const lines = sanitizeLines([
      'Sure! Here are three lines:',
      '"The static hums your name."',
      '**Shift**, little decoder.',
      'Two shards left, over.',
      'A fourth line that should be dropped.',
    ]);
    expect(lines).toEqual([
      'The static hums your name.',
      'Shift, little decoder.',
      'Two shards left, over.',
    ]);
  });

  it('truncates overly long lines', () => {
    const [line] = sanitizeLines(['x'.repeat(200)]) ?? [];
    expect(line?.length).toBeLessThanOrEqual(90);
    expect(line?.endsWith('…')).toBe(true);
  });

  it('describes the player situation in the prompt', () => {
    const prompt = buildPrompt({
      levelId: '2-1',
      levelName: 'Signal Lost',
      deaths: 4,
      shards: 1,
      shardTotal: 3,
    });
    expect(prompt).toContain('Signal Lost');
    expect(prompt).toContain('died 4 times');
    expect(prompt).toContain('1 of 3');
  });
});
