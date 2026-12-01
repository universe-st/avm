import { describe, expect, it } from 'vitest';
import { formatInteractHint } from '../src/ui/interaction-hint';

describe('interaction hint', () => {
  it('keeps the [E] key hint on desktop', () => {
    expect(formatInteractHint('翻找自己的床', false)).toBe('[E] 翻找自己的床');
  });

  it('drops the key hint on touch devices', () => {
    expect(formatInteractHint('翻找自己的床', true)).toBe('翻找自己的床');
  });
});
