import { describe, expect, it } from 'vitest';
import { V2Game } from '../src/v2/state.ts';

describe('two-day demo campaign', () => {
  it('limits the campaign to two cases and twenty hours', () => {
    const g = new V2Game(1, 2, 2);
    expect(g.isDemo).toBe(true);
    expect(g.cases.length).toBe(2);
    expect(g.cases.map((c) => c.startDay)).toEqual([1, 2]);
    expect(g.timeLeft).toBe(20);
    expect(g.ending).toBeNull();
  });

  it('ends after the second day with the demo ending', () => {
    const g = new V2Game(1, 2, 2);
    g.spend(20);
    expect(g.over).toBe(true);
    expect(g.ending).toBe('demo');
    expect(g.endingLines[0]).toContain('试玩');
    expect(g.endingLines.join('')).toContain('完整版');
  });

  it('keeps the full campaign at six days and six cases', () => {
    const g = new V2Game(1);
    expect(g.isDemo).toBe(false);
    expect(g.cases.length).toBe(6);
    expect(g.cases.map((c) => c.startDay)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(g.cases[5]!.title).toBe('最后一页');
    expect(g.timeLeft).toBe(60);
  });
});
