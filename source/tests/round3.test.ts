/**
 * Round-3 fixes:
 *  - a convicted person is removed from every later case (cast, mentions) and town lists;
 *  - each case has its own character dialogue (no info repeated across cases);
 *  - cast/brief lists are consistent with the current cast;
 *  - achievements only unlock for actual actions and accumulate in the record.
 */
import { describe, expect, it } from 'vitest';
import { castify, person, personName, V2Game } from '../src/v2/state.ts';
import { CASE_BRIEFS, CASE_SCRIPTS, TOWN } from '../src/v2/data.ts';
import { correctVerdict } from '../src/core/rules.ts';

function allBriefAndEventText(g: V2Game, caseId: number): string {
  const c = g.cases[caseId]!;
  const sc = CASE_SCRIPTS[c.id]!;
  const b = CASE_BRIEFS[sc.id]!;
  return [...b.before, ...b.during, ...b.after, ...sc.events.flatMap((e) => [e.title, e.text, ...e.choices.flatMap((ch) => [ch.label, ch.outcome, ch.clue ?? ''])])]
    .map((x) => castify(c, x)).join('\n');
}

describe('被判人物不再出现在后续案件/名册', () => {
  it('correctly convicting 林伯川 removes him from case 2 and 5, replacing text names too', () => {
    const g = new V2Game(1, 6, 6, true);
    expect(g.judge(g.cases[0]!, { kind: 'accuse', target: 0 })).not.toBeNull();
    expect(g.convicted.map((i) => TOWN[i]!.name)).toContain('林伯川');
    for (const id of [1, 4]) {
      const c = g.cases[id]!;
      expect(c.cast.map((_, p) => personName(c, p))).not.toContain('林伯川');
      expect(new Set(c.cast).size).toBe(5);
      expect(allBriefAndEventText(g, id)).not.toContain('林伯川');
      expect(allBriefAndEventText(g, id)).toContain(personName(c, id === 1 ? 0 : 2));
    }
    // The substitute on case2 pos0 also uses that case's own dialogue, not the original's case1 content.
    expect(person(g.cases[1]!, 0).tell).not.toBe(person(g.cases[0]!, 0).tell);
  });

  it('convicting 郝秀英 in case 2 removes her from case 5 (cast + brief + events)', () => {
    const g = new V2Game(1, 6, 6, true);
    g.judge(g.cases[0]!, { kind: 'accuse', target: 0 });
    expect(g.judge(g.cases[1]!, { kind: 'accuse', target: 1 })).not.toBeNull();
    const c5 = g.cases[4]!;
    expect(c5.cast.map((_, p) => personName(c5, p))).not.toContain('郝秀英');
    expect(allBriefAndEventText(g, 4)).not.toContain('郝秀英');
    expect(allBriefAndEventText(g, 3)).not.toContain('郝秀英');
  });

  it('convicting 罗秀英 in case 5 removes her from case 6 (cast + brief + events + truth names)', () => {
    const g = new V2Game(1, 6, 6, true);
    // case5 is a B-type (correct verdict is suspend); this is a deliberate wrong conviction of 罗秀英.
    g.activeId = 4;
    expect(g.judge(g.cases[4]!, { kind: 'accuse', target: 1 })).not.toBeNull();
    const c6 = g.cases[5]!;
    expect(g.convicted.map((i) => TOWN[i]!.name)).toContain('罗秀英');
    expect(c6.cast.map((_, p) => personName(c6, p))).not.toContain('罗秀英');
    expect(allBriefAndEventText(g, 5)).not.toContain('罗秀英');
    expect(person(c6, 4).tell).not.toBe(person(g.cases[4]!, 1).tell);
  });

  it('bystanders/missing/advocate are never convicted people', () => {
    const g = new V2Game(1, 6, 6, true);
    g.judge(g.cases[0]!, { kind: 'accuse', target: 0 });
    // Convict the current missing person (宋怀仁) in case 2; another person must take over.
    g.activeId = 1;
    g.judge(g.cases[1]!, { kind: 'accuse', target: 2 });
    expect(g.convicted.map((i) => TOWN[i]!.name)).toContain('宋怀仁');
    expect(g.missing).not.toBeNull();
    expect(g.convicted).not.toContain(TOWN.findIndex((p) => p.id === g.missing!.id));
    expect(g.advocates[0]!.who.id).not.toBe('song');
    for (let id = 0; id < 6; id++) {
      for (const b of g.bystanders(g.cases[id]!)) expect(g.convicted).not.toContain(TOWN.indexOf(b));
    }
  });

  it('missing/witness achievements reflect real actions', () => {
    const a = new V2Game(1, 6, 6, true);
    a.judge(a.cases[3]!, { kind: 'suspend' });
    expect(a.achievements.has('witness')).toBe(false);
    const b = new V2Game(1, 6, 6, true);
    b.cases[3]!.advocateAsked.push('0');
    b.judge(b.cases[3]!, { kind: 'suspend' });
    expect(b.achievements.has('witness')).toBe(true);
    const c = new V2Game(1, 6, 6, true);
    c.judge(c.cases[4]!, { kind: 'suspend' });
    expect(c.achievements.has('missing')).toBe(c.missing !== null);
  });
});

describe('每一案人物对话信息都不同', () => {
  const fields = ['hello', 'tell', 'answer', 'follow', 'pressure', 'confront', 'whyQuestion', 'why', 'detailQuestion', 'detail', 'detail2Question', 'detail2', 'postTail'] as const;

  it('repeated characters have a distinct, non-empty dialogue set in each case', () => {
    const g = new V2Game(1, 6, 6, true);
    const by = new Map<string, { caseId: number; p: number; prof: ReturnType<typeof person> }[]>();
    for (const c of g.cases) for (let p = 0; p < 5; p++) {
      const prof = person(c, p);
      if (!by.has(prof.id)) by.set(prof.id, []);
      by.get(prof.id)!.push({ caseId: c.id + 1, p, prof });
    }
    let repeated = 0;
    for (const [, arr] of by) {
      if (arr.length < 2) continue;
      repeated++;
      for (const f of fields) {
        const nonEmpty = arr.map((x) => String(x.prof[f] ?? '')).filter(Boolean);
        expect(new Set(nonEmpty).size, `${arr[0]!.prof.name} field ${f} repeats: ${JSON.stringify(arr.map((x) => [x.caseId, x.prof[f]]))}`).toBe(nonEmpty.length);
      }
      for (const x of arr) {
        for (const f of ['hello', 'tell', 'answer', 'follow', 'pressure', 'confront', 'whyQuestion', 'why', 'detailQuestion', 'detail', 'detail2Question', 'detail2'] as const) {
          expect(String(x.prof[f] ?? '').trim(), `${x.prof.name} case${x.caseId} missing ${f}`).not.toBe('');
        }
      }
    }
    expect(repeated).toBeGreaterThanOrEqual(10);
  });

  it('a substitute at a replaced slot still gets that case/position-specific dialogue (not the original case)', () => {
    const g = new V2Game(1, 6, 6, true);
    const c1 = g.cases[0]!;
    g.judge(c1, { kind: 'accuse', target: 0 });
    const c2 = g.cases[1]!;
    const sub = person(c2, 0);
    expect(sub.tell).not.toBe(person(c1, 0).tell);
    expect(sub.tell).not.toBe(person(c1, 1).tell);
    expect(allBriefAndEventText(g, 1)).toContain(sub.name);
  });
});

describe('人物表与案情文本一致', () => {
  it('uses dynamic cast names/roles and no stale 5-person lists', () => {
    const g = new V2Game(1, 6, 6, true);
    for (let id = 1; id < 6; id++) {
      const txt = allBriefAndEventText(g, id);
      expect(txt, `case${id + 1} unexpanded placeholder`).not.toMatch(/\{CAST_/);
      const c = g.cases[id]!;
      for (let p = 0; p < 5; p++) expect(txt).toContain(personName(c, p));
    }
    expect(allBriefAndEventText(g, 1)).not.toContain('韩素梅');
    expect(allBriefAndEventText(g, 2)).not.toContain('郝秀英');
    expect(allBriefAndEventText(g, 2)).not.toContain('韩素梅');
    expect(allBriefAndEventText(g, 3)).not.toContain('柳月娥');
    // future victims are no longer suspects, so they cannot be wrongly convicted before dying
    expect(g.cases[2]!.cast.map((_, p) => personName(g.cases[2]!, p))).not.toContain('祝小满');
    expect(g.cases[3]!.cast.map((_, p) => personName(g.cases[3]!, p))).not.toContain('韩素梅');
  });

  it('no trace wording calls a people-list "物证"', () => {
    const g = new V2Game(1, 6, 6, true);
    for (let id = 0; id < 6; id++) {
      const t = allBriefAndEventText(g, id);
      expect(t).not.toMatch(/物证里(有|没)/);
      expect(t).not.toMatch(/物证名单/);
    }
    const s = g.cases[1]!.session;
    s.askPerson(0); s.surveyLoc(s.claims[0] as number);
    expect(s.traceLine(s.claims[0] as number)).toContain('盘查名单');
    expect(s.traceLine(s.claims[0] as number)).not.toContain('物证里');
    expect(s.board().join('\n')).toContain('盘查名单里的人');
  });
});

describe('成就与操作记录', () => {
  it('awards only actual-action achievements and accumulates correct-run achievements/record data', () => {
    const g = new V2Game(1, 6, 6, true);
    g.cases[3]!.advocateAsked.push('0'); // 第四案（数组下标 3）实际听了街坊
    for (const c of g.cases) {
      expect(g.judge(c, correctVerdict(c.picked.c))).not.toBeNull();
    }
    const a = g.achievements;
    for (const id of ['first', 'right', 'archive', 'two', 'all', 'order', 'truth', 'lastpage', 'witness', 'missing']) expect(a.has(id), `missing achievement ${id}`).toBe(true);
    expect(a.has('wrong')).toBe(false);
    expect(a.has('suspend')).toBe(true); // case 5 is a B-type, correctly closed as 存疑
    expect(a.has('finish')).toBe(false);
    g.finishTime();
    expect(g.achievements.has('finish')).toBe(true);
    const rec = g.record();
    expect(rec.achievements).toEqual(expect.arrayContaining(['finish', 'order', 'truth', 'lastpage']));
    expect(rec.lastRun?.hints).toBe(0);
    expect(rec.lastRun?.cases.length).toBe(6);
    expect(rec.lastRun?.cases[0]?.deductionRatio).toBeUndefined(); // model judge does not run deduction; set separately
    expect(rec.lastRun?.cases[0]?.timeSpent).toBe(0);
  });

  it('finish is part of the achievement list so stats and the panel use the same set', async () => {
    const fs = await import('node:fs');
    const src = fs.readFileSync('src/v2/main.ts', 'utf8');
    expect(src).toContain("id: 'finish'");
    expect(src).not.toContain('record.achievements?.length ?? 0} / ${ACH.length}');
    expect(src).toContain('成就 ${achievedCount()} / ${visibleAch().length}');
  });
});
