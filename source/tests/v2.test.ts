/**
 * v1.3 新玩法的核心断言：
 *  - S 移尸型：物证在 M 找到凶手，他声称在 F
 *  - 线索：现场线索必须指向能查出物证的地方；传闻不能和它重复
 *  - 自首：自首的人不是凶手，口供和验尸报告对不上
 *  - 每案配额可以是 6 / 7，而不是固定 8
 */
import { describe, expect, it } from 'vitest';
import { NP } from '../src/core/constants.ts';
import { generate } from '../src/core/generate.ts';
import { buildLeads } from '../src/core/leads.ts';
import { correctVerdict, evaluate, falsified } from '../src/core/rules.ts';
import { Session } from '../src/core/session.ts';
import { buildMeta } from '../src/core/text.ts';
import type { Arch, Case } from '../src/core/types.ts';

function findCase(arch: Arch): Case {
  for (let seed = 0; seed < 2000; seed++) {
    const c = generate(seed, arch);
    if (c && (arch !== 'A' || !c.timeFaked)) return c;
  }
  throw new Error(`找不到 ${arch} 型的案子`);
}

const cA = findCase('A');
const cS = findCase('S');
const cC = findCase('C');

function findFakeTime(): Case {
  for (let seed = 0; seed < 4000; seed++) {
    const c = generate(seed, 'A');
    if (c && c.timeFaked) return c;
  }
  throw new Error('找不到伪造时刻的案子');
}

const cT = findFakeTime();

function findNoConfession(): Case {
  for (let seed = 0; seed < 4000; seed++) {
    const c = generate(seed);
    if (c && buildMeta(c).confession === null) return c;
  }
  throw new Error('找不到没有自首的案子');
}

const cNoConfession = findNoConfession();

describe('S 移尸型', () => {
  it('凶手在 M 被物证找到，却声称在 F —— 这是另一条证伪路', () => {
    const s = new Session(cS);
    s.askPerson(cS.culprit);
    expect(s.refuted(cS.culprit)).toBe(false);
    s.surveyLoc(cS.M);
    const ref = s.refutation(cS.culprit);
    expect(ref).toEqual({ kind: 'elsewhere', loc: cS.M });
    expect(s.confrontPerson(cS.culprit).ok).toBe(true);
    expect(s.judge({ kind: 'accuse', target: cS.culprit })).not.toBeNull();
    expect(s.judgeWasRight()).toBe(true);
  });

  it('M 有物证、有三人；F 是空房间', () => {
    const s = new Session(cS);
    s.surveyLoc(cS.M);
    const at = s.traces[cS.M];
    expect(Array.isArray(at)).toBe(true);
    expect(at).toHaveLength(3);
    expect(at).toContain(cS.culprit);
    s.surveyLoc(cS.F);
    expect(s.traces[cS.F]).toBeNull();
    expect(correctVerdict(cS)).toEqual({ kind: 'accuse', target: cS.culprit });
  });

  it('复盘会说明尸体被移动过、第一现场是 M', () => {
    const s = new Session(cS);
    const ep = s.judge({ kind: 'accuse', target: cS.culprit });
    expect(ep?.truth.join('')).toContain('第一现场');
    expect(ep?.truth.join('')).toContain('盘查名单在');
    expect(ep?.truth.join('')).toContain('查到了');
  });
});

describe('线索', () => {
  it('现场线索永远指向能查出物证的地方：A= F，S= M，B= 发现地', () => {
    for (let seed = 0; seed < 400; seed++) {
      const c = generate(seed);
      if (!c) continue;
      const leads = buildLeads(c, buildMeta(c));
      const physical = leads.find((l) => l.kind === 'physical');
      expect(physical).toBeDefined();
      if (!physical || physical.target.kind !== 'loc') continue;
      const want = c.arch === 'S' ? c.M : c.arch === 'A' || c.arch === 'C' ? c.F : c.scene;
      expect(physical.target.index).toBe(want);
      expect(physical.reliability).toBe('solid');
    }
  });

  it('每案五条线索：三真两假，假线索也要能被验证', () => {
    for (let seed = 0; seed < 400; seed++) {
      const c = generate(seed);
      if (!c) continue;
      const leads = buildLeads(c, buildMeta(c));
      expect(leads).toHaveLength(5);
      expect(new Set(leads.map((l) => l.id)).size).toBe(5);
      const physical = leads.find((l) => l.kind === 'physical');
      const forensic = leads.find((l) => l.kind === 'forensic');
      const testimony = leads.find((l) => l.kind === 'testimony');
      const rumor = leads.find((l) => l.kind === 'rumor');
      const staged = leads.find((l) => l.kind === 'staged');
      expect(physical && forensic && testimony && rumor && staged).toBeTruthy();
      if (!physical || !forensic || !testimony || !rumor || !staged) continue;

      expect(leads.filter((l) => l.truth === 'true')).toHaveLength(3);
      expect(leads.filter((l) => l.truth !== 'true')).toHaveLength(2);

      expect(physical.target.kind).toBe('loc');
      expect(forensic.target.kind).toBe('loc');
      expect(testimony.target.kind).toBe('person');
      expect(rumor.target.kind).toBe('loc');
      expect(staged.target.kind).toBe('loc');

      if (forensic.target.kind === 'loc') {
        const ft = c.traces[c.t][forensic.target.index];
        // B 型有时全案只有发现地可写：物证员只能确认"这里被收拾过"。
        expect(ft || forensic.target.index === c.scene).toBe(true);
      }
      if (staged.target.kind === 'loc') {
        expect(c.traces[c.t][staged.target.index]).toBe(false);
      }
      if (testimony.target.kind === 'person') {
        expect(testimony.target.index).not.toBe(c.culprit);
      }
      expect(rumor.target.index).not.toBe(c.scene);
      expect(rumor.target.index).not.toBe(physical.target.index);

      for (const lead of leads) {
        if (lead.target.kind === 'person') {
          expect(lead.target.index).toBeGreaterThanOrEqual(0);
          expect(lead.target.index).toBeLessThan(NP);
        } else {
          expect(lead.target.index).toBeGreaterThanOrEqual(0);
          expect(lead.target.index).toBeLessThan(5);
        }
      }
    }
  });
});

describe('旧案线索', () => {
  it('有上一案时多一条旧案线索，指向上一案的人', () => {
    const history = [{ index: 0, verdict: 'accuse' as const, target: 1, right: true }];
    const leads = buildLeads(cA, buildMeta(cA), history);
    expect(leads).toHaveLength(6);
    const memory = leads.find((l) => l.kind === 'memory');
    expect(memory).toBeDefined();
    expect(memory?.target).toEqual({ kind: 'person', index: 1 });
    expect(memory?.source).toBe('旧案');
    expect(memory?.text).toContain('周素云');
  });
});

describe('T 伪造时刻', () => {
  it('卷宗上的时刻问不出东西；复检后按真实时刻重问才成立', () => {
    const s = new Session(cT, 8);
    expect(s.slot).toBe(cT.reportedT);
    expect(s.askPerson(0).ok).toBe(true);
    expect([0, 1, 2, 3, 4].some((p) => s.refuted(p))).toBe(false);
    const before = s.quota;
    const r = s.checkTime();
    expect(r.ok).toBe(true);
    expect(r.spent).toBe(1);
    expect(s.quota).toBe(before - 1);
    expect(s.slot).toBe(cT.t);
    expect(s.timeChecked).toBe(true);
    for (let p = 0; p < NP; p++) expect(s.askPerson(p).ok).toBe(true);
    expect(s.surveyLoc(cT.F).ok).toBe(true);
    expect(s.refuted(cT.culprit)).toBe(true);
    expect(s.judge({ kind: 'accuse', target: cT.culprit })).not.toBeNull();
    expect(s.judgeWasRight()).toBe(true);
  });
});

describe('C 顶罪型', () => {
  it('两个人都被 F 的物证钉住；自首的人不是凶手', () => {
    const s = new Session(cC);
    expect(buildMeta(cC).confession?.who).toBe(cC.confessor);
    for (let p = 0; p < NP; p++) expect(s.askPerson(p).ok).toBe(true);
    expect(s.surveyLoc(cC.F).ok).toBe(true);
    const refuted: number[] = [];
    for (let p = 0; p < NP; p++) if (s.refuted(p)) refuted.push(p);
    expect(refuted).toContain(cC.culprit);
    expect(refuted).toContain(cC.confessor);
    expect(refuted).toHaveLength(2);
    expect(s.examineConfession().ok).toBe(true);
    expect(s.judge({ kind: 'accuse', target: cC.culprit })).not.toBeNull();
    expect(s.judgeWasRight()).toBe(true);
  });

  it('抓自首的人算错', () => {
    const s = new Session(cC);
    for (let p = 0; p < NP; p++) s.askPerson(p);
    s.surveyLoc(cC.F);
    expect(s.judge({ kind: 'accuse', target: cC.confessor })).not.toBeNull();
    expect(s.judgeWasRight()).toBe(false);
  });
});

describe('核对自首', () => {
  it('核对不花配额，能看出自首对不上；重复核对不再变', () => {
    const s = new Session(cA);
    const before = s.quota;
    const r = s.examineConfession();
    expect(r.ok).toBe(true);
    expect(r.spent).toBe(0);
    expect(s.quota).toBe(before);
    expect(s.confessionChecked).toBe(true);
    expect(r.lines.join('')).toContain('不是凶手');
    expect(s.examineConfession().lines.join('')).toContain('已经核对');
  });

  it('没有人自首时不能核对', () => {
    const s = new Session(cNoConfession);
    expect(s.examineConfession().ok).toBe(false);
    expect(s.confessionChecked).toBe(false);
  });
});

describe('追问', () => {
  it('先传唤才能追问；追问不花配额，只能一次', () => {
    const s = new Session(cA);
    expect(s.followUp(0).ok).toBe(false);
    const before = s.quota;
    s.askPerson(0);
    const r = s.followUp(0);
    expect(r.ok).toBe(true);
    expect(r.spent).toBe(0);
    expect(s.quota).toBe(before - 1);
    expect(r.lines.length).toBeGreaterThan(0);
    expect(s.followUp(0).lines.join('')).toContain('不再多说');
  });

  it('A 型凶手与共犯的追问会对不上', () => {
    const s = new Session(cA);
    s.askPerson(cA.culprit);
    s.askPerson(cA.acc);
    s.followUp(cA.culprit);
    s.followUp(cA.acc);
    const conflicts = s.conflicts();
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].sort()).toEqual([cA.culprit, cA.acc].sort());
  });
});

describe('自首', () => {
  it('自首的人一定不是凶手；口供和验尸报告有出入', () => {
    let seen = 0;
    for (let seed = 0; seed < 1000; seed++) {
      const c = generate(seed);
      if (!c) continue;
      const meta = buildMeta(c);
      if (!meta.confession) continue;
      seen += 1;
      expect(meta.confession.who).not.toBe(c.culprit);
      expect(meta.confession.line.length).toBeGreaterThan(0);
      expect(meta.confession.flaw).toContain(meta.cause);
    }
    expect(seen).toBeGreaterThan(50);
  });

  it('抓自首的人 = 判错；复盘会点明"自首的不是凶手"', () => {
    for (let seed = 0; seed < 1000; seed++) {
      const c = generate(seed);
      if (!c) continue;
      const s = new Session(c);
      const conf = s.meta.confession;
      if (!conf) continue;
      const ep = s.judge({ kind: 'accuse', target: conf.who });
      expect(s.judgeWasRight()).toBe(false);
      expect(ep?.truth.join('')).toContain('自首');
      expect(ep?.aftermath.join('')).toContain('验尸报告');
      return;
    }
    throw new Error('找不到有自首的案子');
  });
});

describe('配额上限', () => {
  it('campaign 的 6 次配额：max 和剩余都按 6 算', () => {
    const s = new Session(cA, 6);
    expect(s.quotaMax).toBe(6);
    expect(s.quota).toBe(6);
    for (let p = 0; p < 5; p++) expect(s.askPerson(p).ok).toBe(true);
    expect(s.surveyLoc(cA.F).ok).toBe(true);
    expect(s.quota).toBe(0);
    expect(s.askPerson(0).ok).toBe(true); // 已经问过，不花次数
    expect(s.judge({ kind: 'suspend' })).not.toBeNull();
  });

  it('S 型 5 问 + 1 查即可在 6 次内结案', () => {
    const s = new Session(cS, 6);
    for (let p = 0; p < 5; p++) s.askPerson(p);
    s.surveyLoc(cS.M);
    expect(s.quota).toBe(0);
    expect(falsified(cS)).toEqual([cS.culprit]);
    expect(evaluate(cS).sound).toBe(true);
  });
});
