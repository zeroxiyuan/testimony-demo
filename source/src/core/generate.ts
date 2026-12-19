/**
 * 生成器 v1.3：5 人 x 4 时段，三种原型。与 m1/gen.py 逐行对应。
 *
 * A/B 的随机数消费顺序**是契约**（改顺序 = fixture 全废 + TS/Python 不再对得上）：
 *  1. 每人 4 时段随机游走：每段先 chance()，命中再 int()
 *  2. scene = int(NLOC), t = int(NSLOT), culprit = int(NP)
 *  3. others 洗牌；cands 洗牌
 *  4. 替罪羊 z：案发时刻在场的第一个非凶手（不抽随机数），没有就是 -1
 *  5. 找 F：按洗好的 cands 顺序，三档优先级 恰一人 > 空 > 多人
 *  6. 痕迹：slot 外层 loc 内层逐个 chance()；再强制 [t][scene]=false、[t][F]=(原型 A)
 *
 * S 型（移尸）走独立分支：M 是第一现场；凶手和两名证人都在 M；
 * 他声称的 F 是空房间；尸体发现地 scene 只有一个人（z）。S 型只影响 S 的种子。
 */
import { ARCH_STREAM, MAX_TRIES, NLOC, NP, NSLOT, P_B, P_C, P_S, P_TRACE, STICK } from './constants.ts';
import { Rng, makeRng } from './rng.ts';
import type { Arch, Case } from './types.ts';

export function pickArch(seed: number): Arch {
  const r = new Rng((seed ^ ARCH_STREAM) >>> 0);
  const x = r.next();
  if (x < P_B) return 'B';
  if (x < P_B + P_S) return 'S';
  if (x < P_B + P_S + P_C) return 'C';
  return 'A';
}

export function genAttempt(rng: Rng, seed: number, attempt: number, arch: Arch): Case {
  const paths: number[][] = [];
  for (let p = 0; p < NP; p++) {
    let loc = rng.int(NLOC);
    const row: number[] = [];
    for (let s = 0; s < NSLOT; s++) {
      if (!rng.chance(STICK)) loc = rng.int(NLOC);
      row.push(loc);
    }
    paths.push(row);
  }

  const scene = rng.int(NLOC);
  const t = rng.int(NSLOT);
  const culprit = rng.int(NP);

  if (arch === 'S') {
    const locs: number[] = [];
    for (let L = 0; L < NLOC; L++) if (L !== scene) locs.push(L);
    rng.shuffle(locs);
    const M = locs[0];
    const F = locs[1];
    const L4 = locs[2];

    const others: number[] = [];
    for (let p = 0; p < NP; p++) if (p !== culprit) others.push(p);
    rng.shuffle(others);
    const w1 = others[0];
    const w2 = others[1];
    const z = others[2];
    const last = others[3];

    paths[culprit][t] = M;
    paths[w1][t] = M;
    paths[w2][t] = M;
    paths[z][t] = scene;
    paths[last][t] = L4;

    const traces: boolean[][] = [];
    for (let s = 0; s < NSLOT; s++) {
      const row: boolean[] = [];
      for (let L = 0; L < NLOC; L++) row.push(rng.chance(P_TRACE));
      traces.push(row);
    }
    traces[t][scene] = false;
    traces[t][M] = true;
    traces[t][F] = false;

    return {
      seed,
      attempt,
      arch,
      paths,
      traces,
      scene,
      t,
      culprit,
      F,
      M,
      acc: -1,
      confessor: -1,
      timeFaked: false,
      reportedT: -1,
      z,
      tier: -1,
      forcedAcc: false,
    };
  }

  // C 顶罪型：凶手在 scene、谎称在 F；自首者在 Lc、也谎称在 F。
  // F 有物证但名单为空 —— 两个人都会被同一份物证钉住，只能靠自首与验尸报告分开。
  if (arch === 'C') {
    const others: number[] = [];
    for (let p = 0; p < NP; p++) if (p !== culprit) others.push(p);
    rng.shuffle(others);
    const q = others[0];

    const cands: number[] = [];
    for (let L = 0; L < NLOC; L++) if (L !== scene) cands.push(L);
    rng.shuffle(cands);
    const F = cands[0];
    const Lc = cands[1];

    paths[culprit][t] = scene;
    paths[q][t] = scene;
    for (let p = 0; p < NP; p++) {
      if (p === culprit || p === q) continue;
      if (paths[p][t] === F) paths[p][t] = scene;
    }

    let z = -1;
    for (let p = 0; p < NP; p++) {
      if (p !== culprit && paths[p][t] === scene) {
        z = p;
        break;
      }
    }

    const traces: boolean[][] = [];
    for (let s = 0; s < NSLOT; s++) {
      const row: boolean[] = [];
      for (let L = 0; L < NLOC; L++) row.push(rng.chance(P_TRACE));
      traces.push(row);
    }
    traces[t][scene] = false;
    traces[t][F] = true;

    return {
      seed,
      attempt,
      arch,
      paths,
      traces,
      scene,
      t,
      culprit,
      F,
      M: -1,
      acc: -1,
      confessor: q,
      timeFaked: false,
      reportedT: -1,
      z,
      tier: 0,
      forcedAcc: false,
    };
  }

  paths[culprit][t] = scene;

  const others: number[] = [];
  for (let p = 0; p < NP; p++) if (p !== culprit) others.push(p);
  rng.shuffle(others);

  const cands: number[] = [];
  for (let L = 0; L < NLOC; L++) if (L !== scene) cands.push(L);
  rng.shuffle(cands);

  // 替罪羊：自然存在才有
  let z = -1;
  for (const p of others) {
    if (paths[p][t] === scene) {
      z = p;
      break;
    }
  }

  const rest = others.filter((p) => p !== z);

  let F = -1;
  let acc = -1;
  let tier = -1;
  for (const want of [1, 0, 2]) {
    if (F >= 0) break;
    for (const L of cands) {
      const at = rest.filter((p) => paths[p][t] === L);
      const ok = want === 2 ? at.length >= 2 : at.length === want;
      if (ok) {
        F = L;
        tier = want;
        acc = at.length > 0 ? at[0] : rest[0];
        break;
      }
    }
  }

  let forcedAcc = false;
  if (paths[acc][t] !== F) {
    paths[acc][t] = F;
    forcedAcc = true;
  }

  const traces: boolean[][] = [];
  for (let s = 0; s < NSLOT; s++) {
    const row: boolean[] = [];
    for (let L = 0; L < NLOC; L++) row.push(rng.chance(P_TRACE));
    traces.push(row);
  }
  traces[t][scene] = false; // 现场被收拾过
  traces[t][F] = arch === 'A'; // 定律一在 A 型成立；B 型故意不成立

  const timeFaked = arch === 'A' && rng.chance(0.2);
  const reportedT = timeFaked ? (t + 1 + rng.int(NSLOT - 1)) % NSLOT : -1;
  return {
    seed,
    attempt,
    arch,
    paths,
    traces,
    scene,
    t,
    culprit,
    F,
    M: -1,
    acc,
    confessor: -1,
    timeFaked,
    reportedT,
    z,
    tier,
    forcedAcc,
  };
}

/** 生成一桩合格的案子。arch 不给就按种子取（campaign 里会显式指定）。 */
export function generate(seed: number, arch?: Arch): Case | null {
  const a: Arch = arch ?? pickArch(seed);
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const c = genAttempt(makeRng(seed, attempt), seed, attempt, a);
    if (c) return c;
  }
  return null;
}
