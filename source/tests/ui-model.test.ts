/**
 * 视图模型：卡片上写的东西必须和 Session 的状态一致。
 * 这些断言保护的是"界面不自己发明规则"这条纪律。
 */
import { describe, expect, it } from 'vitest';
import { LOCS, NP, QUOTA, SLOTS } from '../src/core/constants.ts';
import { generate } from '../src/core/generate.ts';
import { Session } from '../src/core/session.ts';
import { PEOPLE } from '../src/core/text.ts';
import {
  askedCount,
  boardRows,
  hintFor,
  locationViews,
  personViews,
  quotaUsed,
} from '../src/ui/model.ts';
import type { Arch, Case } from '../src/core/types.ts';

function findCase(arch: Arch): Case {
  for (let seed = 0; seed < 500; seed++) {
    const c = generate(seed, arch);
    if (c && (arch !== 'A' || !c.timeFaked)) return c;
  }
  throw new Error(`找不到 ${arch} 型的案子`);
}

const cA = findCase('A');
const cB = findCase('B');
const cS = findCase('S');
const cC = findCase('C');

describe('人物卡片', () => {
  it('没问过的人：未传唤、没有证词、可以问', () => {
    const s = new Session(cA);
    const p = personViews(s)[0];
    expect(p.asked).toBe(false);
    expect(p.claimLoc).toBeNull();
    expect(p.claimText).toBeNull();
    expect(p.canAsk).toBe(true);
    expect(p.canConfront).toBe(false);
    expect(p.sample).toBe('unknown');
  });

  it('问过之后：证词与 core 一致，且不重复花钱', () => {
    const s = new Session(cA);
    s.askPerson(2);
    const p = personViews(s)[2];
    expect(p.asked).toBe(true);
    expect(p.claimLoc).toBe(s.claims[2]);
    expect(p.claimName).toBe(LOCS[s.claims[2] as number]);
    expect(p.claimText).toContain(SLOTS[s.c.t]);
    expect(p.claimText).toContain(LOCS[s.claims[2] as number]);
    expect(p.canAsk).toBe(false);
  });

  it('查过伪证地点之后：凶手被推翻、对质可用', () => {
    const s = new Session(cA);
    s.askPerson(cA.culprit);
    const before = personViews(s)[cA.culprit];
    expect(before.refuted).toBe(false);
    s.surveyLoc(s.claims[cA.culprit] as number);
    const after = personViews(s)[cA.culprit];
    expect(after.refuted).toBe(true);
    expect(after.canConfront).toBe(true);
    expect(after.sample).toBe('people');
  });

  it('C 型：两个人的卡都红；核对自首后提示另一个才是凶手', () => {
    const s = new Session(cC);
    for (let p = 0; p < NP; p++) s.askPerson(p);
    s.surveyLoc(cC.F);
    const views = personViews(s);
    expect(views.filter((v) => v.refuted).length).toBe(2);
    s.examineConfession();
    expect(hintFor(s)?.text).toContain('另一个才是凶手');
  });

  it('追问：先问，再追问；追问不花配额，且会标出说法冲突', () => {
    const s = new Session(cA);
    s.askPerson(0);
    const p = personViews(s)[0];
    expect(p.canFollowUp).toBe(true);
    const before = s.quota;
    s.followUp(0);
    expect(s.quota).toBe(before);
    expect(personViews(s)[0].followed).toBe(true);
    expect(personViews(s)[0].canFollowUp).toBe(false);

    s.askPerson(cA.culprit);
    s.askPerson(cA.acc);
    s.followUp(cA.culprit);
    s.followUp(cA.acc);
    expect(personViews(s).filter((q) => q.conflicted).length).toBe(2);
    expect(hintFor(s)?.text).toContain('对不上');
  });

  it('配额为 0 之后不能再问', () => {
    const s = new Session(cA);
    s.quota = 0;
    expect(personViews(s).every((p) => !p.canAsk)).toBe(true);
    expect(locationViews(s).every((p) => !p.canSurvey)).toBe(true);
  });
});

describe('地点卡片', () => {
  it('一开始所有地点都写"还没有人开口"，问过一个人之后才变成"没人说在这里"', () => {
    const s = new Session(cA);
    expect(locationViews(s).every((r) => !r.anyAsked)).toBe(true);
    s.askPerson(0);
    expect(locationViews(s).every((r) => r.anyAsked)).toBe(true);
  });

  it('声称名单只来自问过的人，重复声称能被看见', () => {
    const s = new Session(cA);
    s.askPerson(cA.culprit);
    s.askPerson(cA.acc);
    const rows = locationViews(s);
    const at = rows[s.claims[cA.culprit] as number];
    expect(at.claimedBy).toContain(cA.culprit);
    expect(at.claimedNames).toContain(PEOPLE[cA.acc].name);
    expect(rows[cA.scene].isScene).toBe(true);
  });

  it('物证名单里没有的人，会被地点卡片标成矛盾', () => {
    const s = new Session(cA);
    s.askPerson(cA.culprit);
    const L = s.claims[cA.culprit] as number;
    s.surveyLoc(L);
    const row = locationViews(s)[L];
    expect(row.sample).toBe('people');
    expect(row.contradiction).toContain(cA.culprit);
    expect(row.contradictionNames.length).toBe(1);
  });

  it('取不到样本 ≠ 没人：地点卡片只写"取不到样本"', () => {
    const s = new Session(cB);
    s.surveyLoc(cB.F);
    const row = locationViews(s)[cB.F];
    expect(row.sample).toBe('none');
    expect(row.people).toEqual([]);
    expect(row.contradiction).toEqual([]);
  });
});

describe('推理板与提示', () => {
  it('推理板逐行转述 core：没问、没查、名单、推翻', () => {
    const s = new Session(cA);
    expect(boardRows(s).every((r) => r.claim === '（没问）')).toBe(true);
    s.askPerson(cA.culprit);
    const L = s.claims[cA.culprit] as number;
    let row = boardRows(s)[cA.culprit];
    expect(row.claim).toBe(LOCS[L]);
    expect(row.trace).toBe('（没查）');
    s.surveyLoc(L);
    row = boardRows(s)[cA.culprit];
    expect(row.trace.length).toBeGreaterThan(0);
    expect(row.trace).not.toContain(PEOPLE[cA.culprit].name);
    expect(row.refuted).toBe(true);
  });

  it('刚开局提示"从传唤开始"；查完可疑处提示"这个结论"', () => {
    const s = new Session(cB);
    s.examineConfession();
    expect(hintFor(s)?.text).toContain('调查方向');
    for (let p = 0; p < NP; p++) s.askPerson(p);
    // 把所有"两人声称"的地点查完
    const cnt = new Map<number, number>();
    for (const c of s.claims) if (c !== null) cnt.set(c, (cnt.get(c) ?? 0) + 1);
    for (const [L, n] of cnt) if (n >= 2) s.surveyLoc(L);
    expect(hintFor(s)?.text).toContain('这个结论');
  });

  it('有可对质的人时，提示先讲对质', () => {
    const s = new Session(cA);
    s.askPerson(cA.culprit);
    s.surveyLoc(s.claims[cA.culprit] as number);
    expect(hintFor(s)?.tone).toBe('good');
    expect(hintFor(s)?.text).toContain('对质');
  });
});

describe('配额', () => {
  it('已用配额 = 上限 - 剩余；问了几个就是几个', () => {
    const s = new Session(cA);
    expect(quotaUsed(s)).toBe(0);
    s.askPerson(0);
    s.askPerson(1);
    expect(quotaUsed(s)).toBe(2);
    expect(askedCount(s)).toBe(2);
    expect(s.quota).toBe(QUOTA - 2);
  });

  it('campaign 的 6 次配额会传到卡片上', () => {
    const s = new Session(cA, 6);
    expect(s.quotaMax).toBe(6);
    s.askPerson(0);
    expect(quotaUsed(s)).toBe(1);
    expect(personViews(s)[1].canAsk).toBe(true);
  });
});

describe('移尸案的视图', () => {
  it('人物卡写"物证在别处"：M 的名单里有他，他说在 F', () => {
    const s = new Session(cS);
    s.askPerson(cS.culprit);
    s.surveyLoc(cS.M);
    const p = personViews(s)[cS.culprit];
    expect(p.refutation).toEqual({ kind: 'elsewhere', loc: cS.M });
    expect(p.refuted).toBe(true);
    expect(p.canConfront).toBe(true);
    const row = boardRows(s)[cS.culprit];
    expect(row.trace).toContain(LOCS[cS.M]);
    expect(row.trace).toContain(PEOPLE[cS.culprit].name);
    expect(hintFor(s)?.text).toContain('物证');
    expect(hintFor(s)?.text).toContain('对质');
  });

  it('地点卡标出"物证里有他，可他说在别处"', () => {
    const s = new Session(cS);
    s.askPerson(cS.culprit);
    s.surveyLoc(cS.M);
    const row = locationViews(s)[cS.M];
    expect(row.outsiders).toContain(cS.culprit);
    expect(row.outsiderClaims).toEqual([s.claims[cS.culprit]]);
    expect(row.outsiderNames).toContain(PEOPLE[cS.culprit].name);
  });
});
