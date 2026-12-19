/**
 * 一万颗种子的法则校验。任何一条变红都不是"某个测试坏了"，是游戏变坏了。
 *
 * v1.3 起按原型分开断言：
 *   A 型：恰有一人可被正面证伪，且必为凶手，正解=起诉
 *   B 型：无人可被证伪（所以也不能误指任何人），正解=存疑
 *   S 型：移尸；物证在第一现场 M 找到凶手，正解=起诉
 */
import { describe, expect, it } from 'vitest';
import { LOCS, NP, QUOTA, SLOTS } from '../src/core/constants.ts';
import { generate } from '../src/core/generate.ts';
import { claims, correctVerdict, evaluate, falsified } from '../src/core/rules.ts';
import { play } from '../src/core/solver.ts';

const SEEDS = 10000;

interface Stats {
  failed: number;
  sound: Record<'A' | 'B' | 'S' | 'C', number>;
  grand: Record<'A' | 'B' | 'S' | 'C', number>;
  wrongRefute: number;
  sceneTrace: number;
  overQuota: number;
  bruteBlind: number;
  atScene: Map<number, number>;
  cost: Record<'A' | 'B' | 'S' | 'C', Map<number, number>>;
  wrongVerdict: number;
  wrongTarget: number;
}

function scan(): Stats {
  const s: Stats = {
    failed: 0,
    sound: { A: 0, B: 0, S: 0, C: 0 },
    grand: { A: 0, B: 0, S: 0, C: 0 },
    wrongRefute: 0,
    sceneTrace: 0,
    overQuota: 0,
    bruteBlind: 0,
    atScene: new Map(),
    cost: { A: new Map(), B: new Map(), S: new Map(), C: new Map() },
    wrongVerdict: 0,
    wrongTarget: 0,
  };
  for (let seed = 0; seed < SEEDS; seed++) {
    const c = generate(seed);
    if (!c) {
      s.failed += 1;
      continue;
    }
    const e = evaluate(c);
    s.grand[c.arch] += 1;
    if (!e.sound) s.sound[c.arch] += 1;
    if (c.arch === 'A') {
      s.atScene.set(e.nAtScene, (s.atScene.get(e.nAtScene) ?? 0) + 1);
    }
    // 定律三的机器版本：被证伪的人只能是凶手；C 型多一个自首者。
    const f = falsified(c);
    if (c.arch === 'C') {
      if (f.length !== 2 || !f.includes(c.culprit) || !f.includes(c.confessor)) s.wrongRefute += 1;
    } else {
      for (const p of f) if (p !== c.culprit) s.wrongRefute += 1;
    }
    if (c.traces[c.t][c.scene]) s.sceneTrace += 1;

    const r = play(c, 'thorough');
    s.cost[c.arch].set(r.cost, (s.cost[c.arch].get(r.cost) ?? 0) + 1);
    if (r.cost > QUOTA) s.overQuota += 1;
    const right = correctVerdict(c);
    if (r.verdict.kind !== right.kind) {
      s.wrongVerdict += 1;
    } else if (right.kind === 'accuse' && r.verdict.kind === 'accuse' && r.verdict.target !== right.target) {
      s.wrongTarget += 1;
    }
    const brute = play(c, 'brute');
    if (brute.exhausted === false && brute.found.length === 0) s.bruteBlind += 1;
  }
  return s;
}

describe(`fairness: ${SEEDS} 颗种子`, () => {
  const st = scan();

  it('每一颗种子都出案', () => {
    expect(st.failed).toBe(0);
  });

  it('四种原型都覆盖到了，且各自 100% 合格', () => {
    expect(st.grand.A).toBeGreaterThan(SEEDS * 0.4);
    expect(st.grand.B).toBeGreaterThan(SEEDS * 0.1);
    expect(st.grand.S).toBeGreaterThan(SEEDS * 0.1);
    expect(st.grand.C).toBeGreaterThan(SEEDS * 0.05);
    expect(st.sound).toEqual({ A: 0, B: 0, S: 0, C: 0 });
  });

  it('定律三：不会误指无辜者（被证伪者只能是凶手；C 型允许自首者）', () => {
    expect(st.wrongRefute).toBe(0);
  });

  it('尸体发现地在死亡时刻取不到痕迹（否则案子白送）', () => {
    expect(st.sceneTrace).toBe(0);
  });

  it('认真查可疑地点的玩家 100% 在配额内得出结论，且结论与目标都正确', () => {
    expect(st.overQuota).toBe(0);
    expect(st.wrongVerdict).toBe(0);
    expect(st.wrongTarget).toBe(0);
    for (const arch of ['A', 'B', 'S', 'C'] as const) {
      expect(Math.max(...st.cost[arch].keys())).toBeLessThanOrEqual(QUOTA);
    }
  });

  it('穷举玩家会被配额惩罚（配额必须是判断力，不是摆设）', () => {
    expect(st.bruteBlind / SEEDS).toBeGreaterThan(0.2);
  });

  it('替罪羊不再是硬约束，但仍然经常存在（干扰密度）', () => {
    const many = (st.atScene.get(2) ?? 0) + (st.atScene.get(3) ?? 0) + (st.atScene.get(4) ?? 0);
    const one = st.atScene.get(1) ?? 0;
    expect(one).toBeGreaterThan(0); //  有人独自死在现场
    expect(many).toBeGreaterThan(one * 0.5); // 但也常有人在现场
  });

  it('同一颗种子必须完全可复现（含原型）', () => {
    for (const seed of [0, 1, 7, 42, 999, 12345]) {
      const a = generate(seed);
      const b = generate(seed);
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    }
  });

  it('显式指定 A/B 时，行踪不变、只变物证', () => {
    const a = generate(5, 'A');
    const b = generate(5, 'B');
    expect(a).not.toBeNull();
    expect(b).not.toBeNull();
    if (!a || !b) return;
    expect(a.paths).toEqual(b.paths);
    expect(a.culprit).toBe(b.culprit);
    expect(a.traces[a.t][a.F]).toBe(true);
    expect(b.traces[b.t][b.F]).toBe(false);
  });

  it('S 型：第一现场有物证，凶手和两名证人都在 M，F 是空房间', () => {
    for (let seed = 0; seed < 2000; seed++) {
      const c = generate(seed, 'S');
      if (!c) continue;
      expect(c.arch).toBe('S');
      expect(c.M).toBeGreaterThanOrEqual(0);
      expect(c.M).not.toBe(c.scene);
      expect(c.traces[c.t][c.M]).toBe(true);
      expect(c.traces[c.t][c.F]).toBe(false);
      expect(c.paths[c.culprit][c.t]).toBe(c.M);
      const atM = [0, 1, 2, 3, 4].filter((p) => c.paths[p][c.t] === c.M);
      expect(atM.length).toBe(3);
    }
  });

  it('C 型：凶手与自首者都声称在 F，F 的物证名单为空，两个人都被钉住', () => {
    for (let seed = 0; seed < 2000; seed++) {
      const c = generate(seed, 'C');
      if (!c) continue;
      expect(c.arch).toBe('C');
      expect(c.confessor).toBeGreaterThanOrEqual(0);
      expect(c.confessor).not.toBe(c.culprit);
      expect(c.paths[c.culprit][c.t]).toBe(c.scene);
      expect(c.paths[c.confessor][c.t]).not.toBe(c.F);
      expect(c.traces[c.t][c.F]).toBe(true);
      expect([0, 1, 2, 3, 4].filter((p) => c.paths[p][c.t] === c.F)).toHaveLength(0);
      const f = falsified(c);
      expect(f).toContain(c.culprit);
      expect(f).toContain(c.confessor);
      expect(evaluate(c).sound).toBe(true);
    }
  });

  it('五个人的证词都是合法地点，规模仍是 5 x 4', () => {
    const c = generate(3);
    expect(c).not.toBeNull();
    if (!c) return;
    expect(SLOTS.length).toBe(4);
    expect(NP).toBe(5);
    const said = claims(c);
    expect(said.length).toBe(NP);
    for (const L of said) {
      expect(L).toBeGreaterThanOrEqual(0);
      expect(L).toBeLessThan(LOCS.length);
    }
  });
});
