/**
 * 金标一致性：TS core 必须逐案复现 m1/oracle.py 的结果。
 *
 * fixture 由 `npm run fixture`（m1/make_fixture.py）生成，禁止手改。
 * 这是"容器里没有 Node"时唯一的防线：报错会直接告诉你是哪颗种子、哪个字段。
 *
 * 排查表：
 *  - paths 第一段就不对   -> rng.ts 的 mulberry32 写错了
 *  - paths 前段对、后段错 -> generate.ts 的随机数消费顺序被改了
 *  - 只有 arch 不对       -> pickArch 的独立流/常量写错了
 *  - 只差 tier/acc/z      -> 构造 F 与替罪羊的顺序被调换了
 *  - eval 差 provable     -> 原型 A/B 的合格条件写反了
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generate } from '../src/core/generate.ts';
import { evaluate } from '../src/core/rules.ts';
import { play } from '../src/core/solver.ts';
import type { Case } from '../src/core/types.ts';

interface PlayExpect {
  cost: number;
  found: number[];
  exhausted: boolean;
  verdictKind: string;
  verdictTarget: number | null;
}

interface FixtureCase {
  seed: number;
  attempt: number;
  arch: 'A' | 'B' | 'S' | 'C';
  paths: number[][];
  traces: boolean[][];
  scene: number;
  t: number;
  culprit: number;
  F: number;
  M: number;
  acc: number;
  confessor: number;
  timeFaked: boolean;
  reportedT: number;
  z: number;
  tier: number;
  forcedAcc: boolean;
  eval: {
    falsified: number[];
    nFalsified: number;
    provable: boolean;
    traceAtF: boolean;
    traceAtM: boolean;
    atScene: number[];
    sound: boolean;
  };
  thorough: PlayExpect;
  brute: PlayExpect;
  correctVerdict: { kind: string; target: number | null };
}

interface Fixture {
  ruleVersion: string;
  count: number;
  cases: FixtureCase[];
}

// 用 fs 读而不是 import JSON：tsc / vitest / tsx 三条路都不会踩
// "ESM 里 import JSON 需要 import attribute" 那个坑。
const doc = JSON.parse(
  readFileSync(new URL('./fixtures/m1-cases.json', import.meta.url), 'utf8'),
) as Fixture;

function flatVerdict(c: Case, mode: 'thorough' | 'brute') {
  const r = play(c, mode);
  const target = r.verdict.kind === 'accuse' ? r.verdict.target : null;
  return {
    cost: r.cost,
    found: r.found,
    exhausted: r.exhausted,
    verdictKind: r.verdict.kind,
    verdictTarget: target,
  };
}

describe('parity: TS core 与 python oracle', () => {
  it('fixture 版本标注正确（改过规则就要重新生成）', () => {
    expect(doc.ruleVersion).toBe('m1-v1.7');
    expect(doc.cases.length).toBe(doc.count);
  });

  it('覆盖三种原型', () => {
    const arches = new Set(doc.cases.map((c) => c.arch));
    expect(arches.has('A')).toBe(true);
    expect(arches.has('B')).toBe(true);
    expect(arches.has('S')).toBe(true);
    expect(arches.has('C')).toBe(true);
  });

  for (const fc of doc.cases) {
    it(`seed ${fc.seed} (${fc.arch})`, () => {
      const c = generate(fc.seed);
      expect(c).not.toBeNull();
      if (!c) return;

      expect(c.arch).toBe(fc.arch);
      expect(c.attempt).toBe(fc.attempt);
      expect(c.scene).toBe(fc.scene);
      expect(c.t).toBe(fc.t);
      expect(c.culprit).toBe(fc.culprit);
      expect(c.F).toBe(fc.F);
      expect(c.M).toBe(fc.M);
      expect(c.acc).toBe(fc.acc);
      expect(c.confessor).toBe(fc.confessor);
      expect(c.timeFaked).toBe(fc.timeFaked);
      expect(c.reportedT).toBe(fc.reportedT);
      expect(c.z).toBe(fc.z);
      expect(c.tier).toBe(fc.tier);
      expect(c.forcedAcc).toBe(fc.forcedAcc);
      expect(c.paths).toEqual(fc.paths);
      expect(c.traces).toEqual(fc.traces);

      const e = evaluate(c);
      expect(e.falsified).toEqual(fc.eval.falsified);
      expect(e.nFalsified).toBe(fc.eval.nFalsified);
      expect(e.provable).toBe(fc.eval.provable);
      expect(e.traceAtF).toBe(fc.eval.traceAtF);
      expect(e.traceAtM).toBe(fc.eval.traceAtM);
      expect(e.atScene).toEqual(fc.eval.atScene);
      expect(e.sound).toBe(fc.eval.sound);

      expect(flatVerdict(c, 'thorough')).toEqual(fc.thorough);
      expect(flatVerdict(c, 'brute')).toEqual(fc.brute);
    });
  }
});
