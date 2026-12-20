/**
 * Bug-report regression at the model level:
 *  - half-hour clock granularity (30min minimum post-verdict deep-dive cost),
 *  - timed-out case reopening: 5h on day+1, 3h on day+2, no further deadline, pause/resume,
 *  - judge stores the epilogue for the ending's combined story,
 *  - test-mode quiet suppresses random events for deterministic browser runs.
 */
import { describe, expect, it } from 'vitest';
import { clockText, durationText, V2Game } from '../src/v2/state.ts';

describe('30 分钟时间粒度', () => {
  it('clockText formats half-hour slots', () => {
    expect(clockText(0)).toBe('08:00');
    expect(clockText(0.5)).toBe('08:30');
    expect(clockText(9.5)).toBe('17:30');
    expect(clockText(10)).toBe('18:00');
  });
  it('durationText formats 30 minutes / mixed durations', () => {
    expect(durationText(0.5)).toBe('30 分钟');
    expect(durationText(1)).toBe('1 小时');
    expect(durationText(1.5)).toBe('1 小时 30 分钟');
    expect(durationText(2)).toBe('2 小时');
  });
  it('spend(0.5) advances half an hour and carries to the next day', () => {
    const g = new V2Game(1, 6, 6, true);
    expect(g.timeLeft).toBe(60);
    g.spend(0.5);
    expect(g.slot).toBe(0.5);
    expect(g.timeLeft).toBe(59.5);
    expect(g.timeLabel()).toBe('第 1 天 · 08:30');
    g.spend(9.5);
    expect(g.day).toBe(2);
    expect(g.slot).toBe(0);
    expect(g.timeLeft).toBe(50);
    expect(g.timeLabel()).toBe('第 2 天 · 08:00');
  });
});

describe('超时归档案件重开', () => {
  it('day 2 costs 5h; reopened stays active; judges and resumes the paused current case', () => {
    const g = new V2Game(1, 6, 6, true);
    const c0 = g.cases[0]!;
    const c1 = g.cases[1]!;
    g.day = 2; g.slot = 0;
    g.missCase(c0);
    expect(c0.status).toBe('failed');
    expect(g.reopenInfo(c0)).toEqual({ cost: 5, reason: '' });
    expect(g.nextCase()).toBe(true);
    expect(g.current.id).toBe(1);
    const r = g.reopenTimedOut(c0);
    expect(r).toMatchObject({ ok: true, cost: 5 });
    expect(c0.status).toBe('active');
    expect(c0.reopened).toBe(true);
    expect(c0.verdict).toBeUndefined();
    expect(g.current.id).toBe(0);
    expect(g.pausedStack).toEqual([1]);
    expect(g.timeLeft).toBe(45);
    expect(g.timeLabel()).toBe('第 2 天 · 13:00');
    // Reopened case keeps taking ordinary time.
    g.spend(3);
    expect(g.timeLeft).toBe(42);
    expect(g.timeLabel()).toBe('第 2 天 · 16:00');
    const paused = g.resumePaused();
    expect(paused?.id).toBe(1);
    expect(g.current.id).toBe(1);
    expect(g.pausedStack).toEqual([]);
    // Day 2 is still c1's start day, so its deadline is untouched.
    expect(c1.reopened).toBe(false);
  });

  it('day 3 (second day after) costs 3h', () => {
    const g = new V2Game(1, 6, 6, true);
    const c0 = g.cases[0]!;
    g.day = 2; g.slot = 0;
    g.missCase(c0);
    g.nextCase(); // case 2 active
    g.day = 3; g.slot = 0;
    g.missCase(g.current); // case 2 fails
    g.nextCase(); // case 3 active
    expect(g.current.id).toBe(2);
    expect(g.reopenInfo(c0)).toEqual({ cost: 3, reason: '' });
    expect(g.reopenInfo(g.cases[1]!)).toEqual({ cost: 5, reason: '' });
    const r = g.reopenTimedOut(c0);
    expect(r).toMatchObject({ ok: true, cost: 3 });
    expect(g.timeLeft).toBe(37); // day3 08:00 = 40h left; -3h
    expect(g.timeLabel()).toBe('第 3 天 · 11:00');
    expect(g.pausedStack).toEqual([2]);
  });

  it('outside the two-day window there is no reopen; insufficient time is refused', () => {
    const g = new V2Game(1, 6, 6, true);
    const c0 = g.cases[0]!;
    g.day = 2; g.missCase(c0);
    g.day = 4;
    expect(g.reopenInfo(c0).cost).toBe(0);
    expect(g.reopenInfo(c0).reason).toContain('重开期限已过');
    const g2 = new V2Game(1, 2, 2, true);
    const d0 = g2.cases[0]!;
    g2.day = 2; g2.slot = 6; // 14:00, only 4h left
    g2.missCase(d0);
    expect(g2.reopenInfo(d0).reason).toContain('剩余时间不足');
    const before = g2.timeLeft;
    expect(g2.reopenTimedOut(d0).ok).toBe(false);
    expect(g2.timeLeft).toBe(before);
    expect(d0.status).toBe('failed');
  });

  it('a paused case that has become overdue is granted no-deadline grace on resume', () => {
    const g = new V2Game(1, 6, 6, true);
    const c0 = g.cases[0]!;
    const c1 = g.cases[1]!;
    g.day = 2; g.slot = 0;
    g.missCase(c0); g.nextCase();
    g.reopenTimedOut(c0);
    g.spend(10); // reopen continues across the day boundary -> day 3
    expect(g.day).toBe(3);
    expect(g.pausedStack).toEqual([1]);
    g.resumePaused();
    expect(g.activeId).toBe(1);
    expect(c1.reopened).toBe(true);
  });
});

describe('模型配套', () => {
  it('judge stores the epilogue on the case for the ending story', () => {
    const g = new V2Game(1, 6, 6, true);
    const c0 = g.cases[0]!;
    const ep = g.judge(c0, { kind: 'suspend' });
    expect(ep).not.toBeNull();
    expect(c0.epilogue).toBe(ep);
    expect(c0.status).toBe('solved');
  });
  it('quiet test games do not roll random events', () => {
    const g = new V2Game(1, 6, 6, true);
    g.spend(10);
    expect(g.day).toBe(2);
    expect(g.pending).toEqual([]);
    expect(g.quiet).toBe(true);
  });
});
