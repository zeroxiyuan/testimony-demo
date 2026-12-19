/**
 * 规则 v1.3：询问 / 盘查 / 判定。纯函数，无状态，与 m1/rules.py 对应。
 *
 * 三条不变量：
 *  1. 只有凶手在死亡时刻的行踪上说谎；其他人说真话。
 *     → "被正面证伪"的人最多一个，而且必为凶手。没有误指风险。
 *  2. 现场（尸体发现地）永远取不到痕迹 → "我在现场"的人无法自证。
 *  3. 证伪有两条路：他声称的地点没有他（A），或者别的物证里有他（S 移尸）。
 *
 * 三种原型的正解：A/S 起诉凶手，B 存疑。
 */
import { LOCS, NP } from './constants.ts';
import type { Case, Evaluation } from './types.ts';

export function ask(c: Case, p: number, t: number): number {
  if (t === c.t && (p === c.culprit || p === c.confessor)) return c.F;
  return c.paths[p][t];
}

/** 无痕迹返回 null；有痕迹返回当时在场的**全部**人。 */
export function survey(c: Case, L: number, t: number): number[] | null {
  if (!c.traces[t][L]) return null;
  const out: number[] = [];
  for (let p = 0; p < NP; p++) if (c.paths[p][t] === L) out.push(p);
  return out;
}

export function claims(c: Case): number[] {
  const out: number[] = [];
  for (let p = 0; p < NP; p++) out.push(ask(c, p, c.t));
  return out;
}

/** 谁的人和话对不上。两条证伪路都算。 */
export function falsified(c: Case): number[] {
  const out: number[] = [];
  const t = c.t;
  for (let p = 0; p < NP; p++) {
    const L = ask(c, p, t);
    const tr = survey(c, L, t);
    let lie = tr !== null && tr.indexOf(p) < 0;
    if (!lie) {
      for (let M = 0; M < LOCS.length; M++) {
        if (M === L || !c.traces[t][M]) continue;
        const tr2 = survey(c, M, t);
        if (tr2 !== null && tr2.indexOf(p) >= 0) {
          lie = true;
          break;
        }
      }
    }
    if (lie) out.push(p);
  }
  return out;
}

export function evaluate(c: Case): Evaluation {
  const f = falsified(c);
  const atScene: number[] = [];
  for (let p = 0; p < NP; p++) if (c.paths[p][c.t] === c.scene) atScene.push(p);
  const provable =
    c.arch === 'C'
      ? f.length === 2 && f.indexOf(c.culprit) >= 0 && f.indexOf(c.confessor) >= 0
      : f.length === 1 && f[0] === c.culprit;
  const traceAtF = c.traces[c.t][c.F];
  const traceAtM = c.M >= 0 ? c.traces[c.t][c.M] : false;
  const sound =
    c.arch === 'A'
      ? provable && traceAtF
      : c.arch === 'B'
        ? f.length === 0 && !traceAtF
        : c.arch === 'C'
          ? provable && traceAtF
          : provable && traceAtM;
  return {
    falsified: f,
    nFalsified: f.length,
    provable,
    traceAtF,
    traceAtM,
    atScene,
    nAtScene: atScene.length,
    sound,
  };
}

/** 这一案的正解：A/S 必须抓人，B 型只能存疑。 */
export function correctVerdict(c: Case): { kind: 'accuse'; target: number } | { kind: 'suspend' } {
  return c.arch === 'B' ? { kind: 'suspend' } : { kind: 'accuse', target: c.culprit };
}

/** 玩家的判决对不对。只在结案时用一次（复盘、测试）。 */
export function verdictIsRight(c: Case, v: { kind: string; target?: number }): boolean {
  const right = correctVerdict(c);
  if (v.kind !== right.kind) return false;
  if (right.kind === 'accuse') return v.target === right.target;
  return true;
}
