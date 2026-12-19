/**
 * 存档：一局能不能原样读回来。规则改了，旧存档必须宁可不认，也不能认错。
 */
import { describe, expect, it } from 'vitest';
import { generate } from '../src/core/generate.ts';
import { Session } from '../src/core/session.ts';
import type { Arch, Case } from '../src/core/types.ts';
import { SNAPSHOT_VERSION, restoreSession, snapshotSession } from '../src/ui/save.ts';
import {
  archiveStats,
  currentSnapshot,
  freshSave,
  parseSave,
} from '../src/ui/storage.ts';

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

function playedSession(): Session {
  const s = new Session(cA);
  s.askPerson(0);
  s.askPerson(cA.culprit);
  s.surveyLoc(cA.F);
  s.confrontPerson(cA.culprit);
  s.surveyLoc(cA.scene);
  s.followUp(0);
  s.examineConfession();
  return s;
}

describe('一局存档', () => {
  it('JSON 往返之后，案情、配额、证词、物证、对质全部一致', () => {
    const s = playedSession();
    const raw = JSON.parse(JSON.stringify(snapshotSession(s))) as unknown;
    const r = restoreSession(raw);
    expect(r).not.toBeNull();
    if (!r) return;

    expect(r.c).toEqual(s.c);
    expect(r.quota).toBe(s.quota);
    expect(r.claims).toEqual(s.claims);
    expect(r.traces).toEqual(s.traces);
    expect(r.confronted).toEqual(s.confronted);
    expect(r.followed).toEqual(s.followed);
    expect(r.confessionChecked).toBe(s.confessionChecked);
    expect(r.verdict).toBeNull();
    expect(r.board()).toEqual(s.board());
    expect(r.refuted(cA.culprit)).toBe(true);
  });

  it('没查过的地点序列化成 -1，读回来仍是"没查过"', () => {
    const s = new Session(cA);
    const snap = snapshotSession(s);
    const untouched = snap.traces.findIndex((t) => t === -1);
    expect(untouched).toBeGreaterThanOrEqual(0);
    const round = JSON.parse(JSON.stringify(snap)) as { traces: number[] };
    expect(round.traces[untouched]).toBe(-1);
    const r = restoreSession(round);
    expect(r?.traces[untouched]).toBeUndefined();
  });

  it('移尸案与 6 次配额也能原样读回来', () => {
    const s = new Session(cS, 6);
    s.askPerson(cS.culprit);
    s.surveyLoc(cS.M);
    const r = restoreSession(JSON.parse(JSON.stringify(snapshotSession(s))));
    expect(r?.c.arch).toBe('S');
    expect(r?.c.M).toBe(cS.M);
    expect(r?.quotaMax).toBe(6);
    expect(r?.quota).toBe(4);
    expect(r?.refutation(cS.culprit)).toEqual({ kind: 'elsewhere', loc: cS.M });
  });

  it('判决结果也能存下来：读回来之后复盘仍说同一句话', () => {
    const s = new Session(cB);
    s.judge({ kind: 'suspend' });
    const r = restoreSession(JSON.parse(JSON.stringify(snapshotSession(s))));
    expect(r?.verdict).toEqual({ kind: 'suspend' });
    expect(r?.judgeWasRight()).toBe(true);
    expect(r?.judgeNote()).toBe(s.judgeNote());
  });

  it('快照不与运行中的 Session 共享数组', () => {
    const s = new Session(cA);
    s.surveyLoc(cA.F);
    const snap = snapshotSession(s);
    const trace = snap.traces[cA.F];
    if (Array.isArray(trace)) trace.push(999);
    expect(s.traces[cA.F]).not.toContain(999);
    s.claims[0] = 3;
    expect(snap.claims[0]).toBeNull();
  });

  it('坏存档一律不认：版本、字段、长度、越界', () => {
    const good = snapshotSession(playedSession());
    const copy = (): Record<string, unknown> => JSON.parse(JSON.stringify(good)) as Record<string, unknown>;

    expect(restoreSession(null)).toBeNull();
    expect(restoreSession(42)).toBeNull();
    expect(restoreSession({ ...copy(), v: SNAPSHOT_VERSION + 1 })).toBeNull();
    expect(restoreSession({ ...copy(), arch: 'X' })).toBeNull();
    expect(restoreSession({ ...copy(), quota: 99 })).toBeNull();

    const claims = copy();
    (claims.claims as unknown[]).pop();
    expect(restoreSession(claims)).toBeNull();

    const traces = copy();
    (traces.traces as unknown[])[0] = 'nope';
    expect(restoreSession(traces)).toBeNull();

    const verdict = copy();
    verdict.verdict = { kind: 'accuse', target: 99 };
    expect(restoreSession(verdict)).toBeNull();

    expect(restoreSession({ ...copy(), quotaMax: 0 })).toBeNull();
    expect(restoreSession({ ...copy(), quotaMax: 13 })).toBeNull();
    expect(restoreSession({ ...copy(), quota: 9, quotaMax: 6 })).toBeNull();
    expect(restoreSession({ ...copy(), arch: 'Q' })).toBeNull();
  });
});

describe('卷宗存档外壳', () => {
  it('带当前一局的存档能读回来，且字段不丢', () => {
    const s = new Session(cA);
    s.askPerson(1);
    const save = freshSave();
    save.nextIndex = 2;
    save.audio = false;
    save.archive.push({
      index: 0,
      seed: cA.seed,
      arch: 'A',
      lesson: '有人替你作证',
      verdict: 'accuse',
      target: cA.culprit,
      right: true,
      spent: 6,
    });
    save.current = currentSnapshot(s, 2, '两处都像');

    const parsed = parseSave(JSON.stringify(save));
    expect(parsed).not.toBeNull();
    expect(parsed?.nextIndex).toBe(2);
    expect(parsed?.audio).toBe(false);
    expect(parsed?.archive).toHaveLength(1);
    expect(parsed?.current?.index).toBe(2);
    expect(parsed?.current?.lesson).toBe('两处都像');
    expect(restoreSession(parsed?.current?.snap)?.claims[1]).toBe(s.claims[1]);
  });

  it('外壳坏了也不认：版本、案件号、当前局不合法', () => {
    expect(parseSave(null)).toBeNull();
    expect(parseSave('{')).toBeNull();
    expect(parseSave(JSON.stringify({ ...freshSave(), v: 99 }))).toBeNull();

    const save = freshSave();
    save.nextIndex = 13;
    expect(parseSave(JSON.stringify(save))).toBeNull();

    const badCurrent = freshSave();
    badCurrent.archive.push({
      index: 0,
      seed: cA.seed,
      arch: 'A',
      lesson: null,
      verdict: 'suspend',
      target: null,
      right: true,
      spent: 7,
    });
    badCurrent.current = {
      index: 0,
      lesson: null,
      snap: { v: SNAPSHOT_VERSION } as never,
    };
    const salvaged = parseSave(JSON.stringify(badCurrent));
    expect(salvaged).not.toBeNull();
    expect(salvaged?.current).toBeNull();
    expect(salvaged?.archive).toHaveLength(1);
  });

  it('档案统计按结论和判定分类', () => {
    const entries = [
      { index: 0, seed: 1, arch: 'A' as const, lesson: null, verdict: 'accuse' as const, target: 1, right: true, spent: 6 },
      { index: 1, seed: 2, arch: 'B' as const, lesson: null, verdict: 'suspend' as const, target: null, right: true, spent: 7 },
      { index: 2, seed: 3, arch: 'A' as const, lesson: null, verdict: 'bury' as const, target: null, right: false, spent: 5 },
    ];
    const stats = archiveStats(entries);
    expect(stats).toEqual({ total: 3, right: 2, accused: 1, suspended: 1, buried: 1 });
  });
});
