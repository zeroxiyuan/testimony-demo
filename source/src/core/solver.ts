/**
 * 玩家模型：只看证词，不看真相。两个用途：
 *  1. CI 里回答"这案子在配额内解不解得开"
 *  2. 回答"拿到证据之后，会不会得出正确的那一个结论"（A/S 起诉，B 存疑）
 *
 * thorough —— 问五人，把"至少两人声称"的地点全查一遍；物证里没他、或者别处有他，
 *             两种都算推翻。查完没人被推翻就存疑。这是本作希望玩家学会的那条路。
 * brute    —— 问五人，再把所有地点（含尸体发现地）全查一遍。用来确认：
 *             穷举会被配额惩罚，否则配额就不是判断力。
 */
import { LOCS, NP, QUOTA } from './constants.ts';
import { ask, survey } from './rules.ts';
import type { Case } from './types.ts';

export interface PlayResult {
  cost: number;
  found: number[];
  /** 是否把该查的都查完了（配额不够时会 false） */
  exhausted: boolean;
  verdict: { kind: 'accuse'; target: number } | { kind: 'suspend' } | { kind: 'unknown' };
}

function refutedAt(p: number, L: number, said: number, tr: number[] | null): boolean {
  if (tr === null) return false;
  return said === L ? tr.indexOf(p) < 0 : tr.indexOf(p) >= 0;
}

export function play(c: Case, mode: 'thorough' | 'brute' = 'thorough'): PlayResult {
  const t = c.t;
  const said: number[] = [];
  for (let p = 0; p < NP; p++) said.push(ask(c, p, t));

  let order: number[];
  if (mode === 'brute') {
    order = [];
    for (let L = 0; L < LOCS.length; L++) order.push(L);
  } else {
    const cnt = new Map<number, number>();
    for (const L of said) cnt.set(L, (cnt.get(L) ?? 0) + 1);
    order = [];
    for (const [L, n] of cnt) if (n >= 2 && L !== c.scene) order.push(L);
    order.sort((a, b) => (cnt.get(b) ?? 0) - (cnt.get(a) ?? 0) || a - b);
    // C 型的现场线索指向 F；两个人都说自己在 F。先查 F，否则会先撞上
    // 自首者的真实位置，多花一次。
    if (c.arch === 'C') order = [c.F, ...order.filter((L) => L !== c.F)];
  }

  let cost = NP;
  let exhausted = true;
  for (const L of order) {
    if (cost >= QUOTA) {
      exhausted = false;
      break;
    }
    cost += 1;
    const tr = survey(c, L, t);
    if (tr === null) continue;
    const ref: number[] = [];
    for (let p = 0; p < NP; p++) if (refutedAt(p, L, said[p], tr)) ref.push(p);
    if (ref.length > 0) {
      const suspects = ref.filter((p) => p !== c.confessor);
      // C 型：先撞到自首者不算破案，继续找另一个被钉住的人。
      if (suspects.length > 0) {
        return {
          cost,
          found: ref,
          exhausted: false,
          verdict: { kind: 'accuse', target: suspects[0] },
        };
      }
    }
  }
  return {
    cost,
    found: [],
    exhausted,
    verdict: exhausted ? { kind: 'suspend' } : { kind: 'unknown' },
  };
}

export const withinQuota = (c: Case): boolean => play(c, 'thorough').cost <= QUOTA;
