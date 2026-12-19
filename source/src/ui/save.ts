/**
 * 存档：把一局 Session 摊平成 JSON，再从 JSON 还原。
 *
 * 纯逻辑（不碰 localStorage），因为"存了能不能原样读回来"必须能被测试。
 * 案子的身份用 (seed, attempt, arch) 三元组重建 —— 生成器是确定性的，
 * 所以读回来的案情与存的时候逐位相同（由 parity 测试保证）。
 */
import { LOCS, NP, QUOTA } from '../core/constants.ts';
import { genAttempt } from '../core/generate.ts';
import { makeRng } from '../core/rng.ts';
import { Session } from '../core/session.ts';
import type { Arch, Verdict } from '../core/types.ts';

export const SNAPSHOT_VERSION = 2;

/** traces 的序列化：-1 = 没查过，null = 取不到样本，数组 = 物证名单。 */
export type TraceSnap = number[] | null | -1;

export interface SessionSnapshot {
  v: number;
  seed: number;
  attempt: number;
  arch: Arch;
  /** 这一局的配额上限（campaign 可以是 6/7）。 */
  quotaMax: number;
  quota: number;
  claims: (number | null)[];
  traces: TraceSnap[];
  confronted: boolean[];
  followed: boolean[];
  confessionChecked: boolean;
  slot: number;
  timeChecked: boolean;
  verdict: Verdict | null;
}

export function snapshotSession(s: Session): SessionSnapshot {
  return {
    v: SNAPSHOT_VERSION,
    seed: s.c.seed,
    attempt: s.c.attempt,
    arch: s.c.arch,
    quotaMax: s.quotaMax,
    quota: s.quota,
    claims: s.claims.slice(),
    traces: s.traces.map((tr) => (tr === undefined ? -1 : tr === null ? null : tr.slice())),
    confronted: s.confronted.slice(),
    followed: s.followed.slice(),
    confessionChecked: s.confessionChecked,
    slot: s.slot,
    timeChecked: s.timeChecked,
    verdict: s.verdict === null ? null : { ...s.verdict },
  };
}

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

function isIndexArray(v: unknown, max: number): v is number[] {
  return Array.isArray(v) && v.every((x) => isInt(x, 0, max));
}

function isClaimArray(v: unknown): v is (number | null)[] {
  return (
    Array.isArray(v) && v.length === NP && v.every((x) => x === null || isInt(x, 0, LOCS.length - 1))
  );
}

function isTraceArray(v: unknown): v is TraceSnap[] {
  return (
    Array.isArray(v) &&
    v.length === LOCS.length &&
    v.every((x) => x === -1 || x === null || isIndexArray(x, NP - 1))
  );
}

function isConfrontedArray(v: unknown): v is boolean[] {
  return Array.isArray(v) && v.length === NP && v.every((x) => typeof x === 'boolean');
}

function isVerdict(v: unknown): v is Verdict | null {
  if (v === null) return true;
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  if (o.kind === 'suspend' || o.kind === 'bury') return true;
  return o.kind === 'accuse' && isInt(o.target, 0, NP - 1);
}

/** 校验并还原。存档损坏、规则改动、字段缺一 —— 一律返回 null，宁可重开也不装懂。 */
export function restoreSession(raw: unknown): Session | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const x = raw as Record<string, unknown>;
  if (x.v !== SNAPSHOT_VERSION) return null;
  if (x.arch !== 'A' && x.arch !== 'B' && x.arch !== 'S' && x.arch !== 'C') return null;
  if (!isInt(x.seed, 0, 0xffffffff) || !isInt(x.attempt, 0, 64)) return null;
  if (!isInt(x.quotaMax, 1, 12)) return null;
  if (!isInt(x.quota, 0, x.quotaMax)) return null;
  if (!isClaimArray(x.claims) || !isTraceArray(x.traces)) return null;
  if (!isConfrontedArray(x.confronted) || !isVerdict(x.verdict)) return null;
  if (x.followed !== undefined && !isConfrontedArray(x.followed)) return null;
  if (x.confessionChecked !== undefined && typeof x.confessionChecked !== 'boolean') return null;
  if (x.slot !== undefined && !isInt(x.slot, 0, 3)) return null;
  if (x.timeChecked !== undefined && typeof x.timeChecked !== 'boolean') return null;

  const c = genAttempt(makeRng(x.seed, x.attempt), x.seed, x.attempt, x.arch);
  const s = new Session(c, x.quotaMax);
  s.quota = x.quota;
  s.claims = x.claims.slice();
  s.traces = x.traces.map((tr) => (tr === -1 ? undefined : tr === null ? null : tr.slice()));
  s.confronted = x.confronted.slice();
  s.followed = (x.followed as boolean[] | undefined)?.slice() ?? new Array(NP).fill(false);
  s.confessionChecked = x.confessionChecked === true;
  s.slot = x.slot ?? (c.timeFaked ? c.reportedT : c.t);
  s.timeChecked = x.timeChecked === true;
  s.verdict = x.verdict === null ? null : { ...x.verdict };
  return s;
}
