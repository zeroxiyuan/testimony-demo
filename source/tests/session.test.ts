/**
 * 一局的状态机：配额、重复动作、对质门槛、定案、复盘。
 * 每条都从"玩家的动作"写起，因为这些是他真会踩到的地方。
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { LOCS, QUOTA } from '../src/core/constants.ts';
import { generate } from '../src/core/generate.ts';
import { Session } from '../src/core/session.ts';
import { PEOPLE } from '../src/core/text.ts';
import type { Arch, Case } from '../src/core/types.ts';

function findCase(arch: Arch): Case {
  for (let seed = 0; seed < 500; seed++) {
    const c = generate(seed, arch);
    if (c && (arch !== 'A' || !c.timeFaked)) return c;
  }
  throw new Error(`找不到 ${arch} 型的案子`);
}

let cA: Case;
let cB: Case;

beforeEach(() => {
  cA = findCase('A');
  cB = findCase('B');
});

describe('立案', () => {
  it('卷宗写明死因、死亡时刻，并交代现场查不出东西', () => {
    const s = new Session(cA);
    const lines = s.docket().join('\n');
    expect(lines).toContain('验尸');
    expect(lines).toContain('时刻');
    expect(lines).toContain('取不到任何痕迹');
    expect(s.quota).toBe(QUOTA);
    expect(QUOTA).toBe(8);
  });
});

describe('传唤与盘查', () => {
  it('第一次问花 1 次，重复问不花', () => {
    const s = new Session(cA);
    expect(s.askPerson(0).spent).toBe(1);
    expect(s.quota).toBe(QUOTA - 1);
    expect(s.askPerson(0).spent).toBe(0);
    expect(s.quota).toBe(QUOTA - 1);
  });

  it('第一次查花 1 次，重复查不花；现场永远查不出东西', () => {
    const s = new Session(cA);
    expect(s.surveyLoc(cA.F).spent).toBe(1);
    expect(s.surveyLoc(cA.F).spent).toBe(0);
    s.surveyLoc(cA.scene);
    expect(s.traces[cA.scene]).toBeNull();
  });

  it('查不到样本 ≠ 当时没人：措辞必须区分', () => {
    const s = new Session(cB);
    s.surveyLoc(cB.F);
    const line = s.traceLine(cB.F);
    expect(line).toContain('取不到样本');
    expect(line).not.toContain('没有人');
  });
});

describe('对质', () => {
  it('没有证据时对质不成立，也不扣配额', () => {
    const s = new Session(cA);
    const r = s.confrontPerson(cA.culprit);
    expect(r.ok).toBe(false);
    expect(r.spent).toBe(0);
  });

  it('先问凶手、再查他说的那个地点，他才被钉住', () => {
    const s = new Session(cA);
    s.askPerson(cA.culprit);
    expect(s.refuted(cA.culprit)).toBe(false);
    s.surveyLoc(s.claims[cA.culprit] as number);
    expect(s.refuted(cA.culprit)).toBe(true);
    const r = s.confrontPerson(cA.culprit);
    expect(r.ok).toBe(true);
    expect(r.lines.join('')).toContain('“');
  });

  it('B 型案子永远对质不起来（这正是它的问题所在）', () => {
    const s = new Session(cB);
    for (let p = 0; p < 5; p++) s.askPerson(p);
    s.surveyLoc(s.claims[cB.culprit] as number);
    expect(s.refuted(cB.culprit)).toBe(false);
    expect(s.confrontPerson(cB.culprit).ok).toBe(false);
  });
});

describe('配额耗尽', () => {
  it('8 次花完后不能再问，但判决书永远写得出来', () => {
    const s = new Session(cA);
    for (let p = 0; p < 4; p++) s.askPerson(p);
    for (let L = 0; L < 4; L++) s.surveyLoc(L);
    expect(s.quota).toBe(0);
    expect(s.askPerson(4).ok).toBe(false);
    expect(s.claims[4]).toBeNull();
    expect(s.judge({ kind: 'suspend' })).not.toBeNull();
    expect(s.over).toBe(true);
  });
});

describe('定案与复盘', () => {
  it('A 型抓对凶手：判对', () => {
    const s = new Session(cA);
    const ep = s.judge({ kind: 'accuse', target: cA.culprit });
    expect(ep).not.toBeNull();
    expect(s.judgeWasRight()).toBe(true);
    expect(ep?.aftermath.join('')).toContain('十二年');
    expect(ep?.truth.join('')).toContain('卷宗最后记下的是：起诉');
  });

  it('A 型抓错人：判错，真凶还在旁听席上', () => {
    const s = new Session(cA);
    const innocent = (cA.culprit + 1) % 5;
    const ep = s.judge({ kind: 'accuse', target: innocent });
    expect(s.judgeWasRight()).toBe(false);
    expect(ep?.aftermath.join('')).toContain('旁听席');
  });

  it('A 型存疑：判错，且要说清"你放走了一个能抓的人"', () => {
    const s = new Session(cA);
    const ep = s.judge({ kind: 'suspend' });
    expect(s.judgeWasRight()).toBe(false);
    expect(ep?.aftermath.join('')).toContain('放走');
  });

  it('B 型存疑：判对', () => {
    const s = new Session(cB);
    const ep = s.judge({ kind: 'suspend' });
    expect(s.judgeWasRight()).toBe(true);
    expect(ep?.aftermath.join('')).toContain('没有能抓住的人');
    expect(ep?.truth.join('')).toContain('存疑');
  });

  it('B 型硬要抓人：判错，判决书里没有一行字支撑它', () => {
    const s = new Session(cB);
    const ep = s.judge({ kind: 'accuse', target: cB.culprit });
    expect(s.judgeWasRight()).toBe(false);
    expect(ep?.aftermath.join('')).toContain('没有任何一行字');
  });

  it('每一案都有一句"被这件事毁掉的人"（不能是凶手）', () => {
    for (const c of [cA, cB]) {
      const s = new Session(c);
      const ep = s.judge({ kind: 'suspend' });
      const tail = ep?.aftermath.join('') ?? '';
      expect(tail).toMatch(/出现了四次|抄了三天/);
    }
  });

  it('结案后再动任何东西都被挡住', () => {
    const s = new Session(cA);
    s.judge({ kind: 'bury' });
    expect(s.askPerson(0).ok).toBe(false);
    expect(s.surveyLoc(0).ok).toBe(false);
    expect(s.judge({ kind: 'suspend' })).toBeNull();
  });
});

describe('推理板', () => {
  it('问过的那一行填上说法，别人仍标"（没问）"', () => {
    const s = new Session(cA);
    expect(s.board().join('\n')).toContain('（没问）');

    s.askPerson(0);
    const row = s.board().find((l) => l.indexOf(PEOPLE[0].name) === 1) ?? '';
    expect(row).not.toContain('（没问）');
    expect(row).toContain(LOCS[s.claims[0] as number]);

    const b = s.board().join('\n');
    expect(b).toContain('配额');
    expect(b).toContain('不代表当时没人');
  });
});
