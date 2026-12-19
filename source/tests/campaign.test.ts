/**
 * 发牌：前几案必须是挑过的形状，配额要跟着难度走。
 * 这条测试保护的是"上手曲线"：
 *   1 有人自首（A，配额 6）→ 2 尸体被搬过（S，6）→ 3 两处都像（A，6）
 *   → 4 无痕（B，6）→ 5 现场挤（A，7）→ 6 空房间（A，7）
 * 并且：跟着"现场线索"走，每一案都能在配额内得出结论。
 */
import { describe, expect, it } from 'vitest';
import { buildCampaign, dupClaimLocs, LESSONS } from '../src/core/campaign.ts';
import { evaluate } from '../src/core/rules.ts';
import { buildLeads } from '../src/core/leads.ts';
import { Session } from '../src/core/session.ts';
import { buildMeta } from '../src/core/text.ts';
import { NP } from '../src/core/constants.ts';

const picked = buildCampaign(12);

describe('campaign: 前八案', () => {
  it('排得出来，种子不重复，配额是 6 / 7', () => {
    expect(picked.length).toBe(12);
    expect(new Set(picked.map((p) => p.c.seed)).size).toBe(12);
    expect(picked.slice(0, 4).map((p) => p.quota)).toEqual([6, 6, 6, 6]);
    expect(picked.slice(4, 11).every((p) => p.quota === 7)).toBe(true);
    expect(picked[11].quota).toBe(8);
  });

  it('第 1 案：有人自首，A 型，一处可疑', () => {
    const first = picked[0].c;
    expect(first.arch).toBe('A');
    expect(dupClaimLocs(first).length).toBe(1);
    expect(evaluate(first).nAtScene).toBe(2);
    expect(first.z).toBeGreaterThanOrEqual(0);
    expect(buildMeta(first).confession).not.toBeNull();
  });

  it('第 2 案：S 型，尸体被搬过', () => {
    expect(picked[1].c.arch).toBe('S');
    expect(picked[1].c.M).toBeGreaterThanOrEqual(0);
  });

  it('第 9 案：死亡时刻是假的', () => {
    expect(picked[8].c.arch).toBe('A');
    expect(picked[8].c.timeFaked).toBe(true);
    expect(picked[8].c.reportedT).not.toBe(picked[8].c.t);
  });

  it('第 3 案：两处都像；第 4 案：无痕 B 型', () => {
    expect(picked[2].c.arch).toBe('A');
    expect(dupClaimLocs(picked[2].c).length).toBe(2);
    expect(picked[3].c.arch).toBe('B');
  });

  it('每一课的谓词都被真正满足', () => {
    for (const p of picked) {
      if (!p.lesson) continue;
      expect(p.lesson.test(p.c), `第 ${p.index} 案 ${p.lesson.title}`).toBe(true);
    }
  });

  it('发牌是确定性的', () => {
    const again = buildCampaign(12);
    expect(again.map((p) => p.c.seed)).toEqual(picked.map((p) => p.c.seed));
    expect(again.map((p) => p.quota)).toEqual(picked.map((p) => p.quota));
  });

  it('课程表每一课都有标题、教学目的和配额', () => {
    for (const lesson of LESSONS) {
      expect(lesson.title.length).toBeGreaterThan(0);
      expect(lesson.why.length).toBeGreaterThan(0);
      expect(lesson.quota).toBeGreaterThanOrEqual(6);
      expect(lesson.quota).toBeLessThanOrEqual(8);
    }
  });

  it('跟着现场线索走，每一案都能在配额内得出结论', () => {
    for (const p of picked) {
      const s = new Session(p.c, p.quota);
      const lead = buildLeads(p.c, s.meta).find((l) => l.kind === 'physical');
      expect(lead).toBeDefined();
      if (!lead || lead.target.kind !== 'loc') continue;

      if (p.c.timeFaked) {
        expect(s.checkTime().ok).toBe(true);
        expect(s.slot).toBe(p.c.t);
      }
      for (let who = 0; who < NP; who++) {
        expect(s.askPerson(who).ok).toBe(true);
      }
      expect(s.quota).toBeGreaterThan(0);
      expect(s.surveyLoc(lead.target.index).ok).toBe(true);
      expect(s.quota).toBeGreaterThanOrEqual(0);

      const refuted = [];
      for (let who = 0; who < NP; who++) if (s.refuted(who)) refuted.push(who);
      if (p.c.arch === 'B') {
        expect(refuted).toEqual([]);
        expect(s.judge({ kind: 'suspend' })).not.toBeNull();
        expect(s.judgeWasRight()).toBe(true);
      } else if (p.c.arch === 'C') {
        expect(refuted).toContain(p.c.culprit);
        expect(refuted).toContain(p.c.confessor);
        expect(s.judge({ kind: 'accuse', target: p.c.culprit })).not.toBeNull();
        expect(s.judgeWasRight()).toBe(true);
      } else {
        expect(refuted).toEqual([p.c.culprit]);
        expect(s.judge({ kind: 'accuse', target: refuted[0] })).not.toBeNull();
        expect(s.judgeWasRight()).toBe(true);
      }
    }
  });
});
