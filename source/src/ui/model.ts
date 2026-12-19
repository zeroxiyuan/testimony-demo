/**
 * 视图模型：把 Session 的状态翻译成"卡片上要写的东西"。
 *
 * 纯函数，不碰 DOM、不碰 localStorage —— 这样它可以在 node 里被测试。
 * 注意：这里只**转述** core 的判断（s.refuted），不新增规则。
 * 界面永远不自己决定"谁有罪"。
 */
import { LOCS, NP, QUOTA, SLOTS } from '../core/constants.ts';
import { PEOPLE, followUpLines } from '../core/text.ts';
import type { Session, Refutation } from '../core/session.ts';

export type SampleState = 'unknown' | 'none' | 'people';

export interface PersonView {
  index: number;
  name: string;
  role: string;
  she: boolean;
  secret: string;
  ruin: string;
  /** 还没传唤。 */
  asked: boolean;
  claimLoc: number | null;
  claimName: string | null;
  /** "夜里十一点，我在书房。"（不带人名，卡片上直接当引语用） */
  claimText: string | null;
  /** 他声称的那个地点，物证查到什么程度。 */
  sample: SampleState;
  sampleNames: string[];
  refutation: Refutation | null;
  refuted: boolean;
  confronted: boolean;
  confrontation: string;
  followed: boolean;
  followUpLines: string[];
  /** 他的追问说法和另一个人对不上。 */
  conflicted: boolean;
  /** 上一案之后没再来过。 */
  absent: boolean;
  canAsk: boolean;
  canConfront: boolean;
  canFollowUp: boolean;
}

export interface LocationView {
  index: number;
  name: string;
  isScene: boolean;
  /** 问过的人里，有谁说他当时在这里。 */
  claimedBy: number[];
  claimedNames: string[];
  /** 至少问过一个人。用来区分"没人说在这里"和"还没人开口"。 */
  anyAsked: boolean;
  surveyed: boolean;
  sample: SampleState;
  people: number[];
  peopleNames: string[];
  /** 声称在这里、物证名单里却没有的人。 */
  contradiction: number[];
  contradictionNames: string[];
  /** 物证里有、却声称在别处的人（S 移尸型的关键）。 */
  outsiders: number[];
  outsiderNames: string[];
  /** 每个 outsider 声称自己当时在哪。 */
  outsiderClaims: number[];
  canSurvey: boolean;
}

export interface BoardRow {
  index: number;
  name: string;
  claim: string;
  trace: string;
  refutation: Refutation | null;
  refuted: boolean;
  asked: boolean;
}

export type HintTone = 'info' | 'warn' | 'good';

export interface Hint {
  tone: HintTone;
  text: string;
}

export const quotaUsed = (s: Session): number => s.quotaMax - s.quota;

export const askedCount = (s: Session): number => s.claims.filter((c) => c !== null).length;

function sampleOf(tr: number[] | null | undefined): SampleState {
  if (tr === undefined) return 'unknown';
  if (tr === null) return 'none';
  return 'people';
}

export function personViews(s: Session, absent = -1): PersonView[] {
  const out: PersonView[] = [];
  for (let p = 0; p < NP; p++) {
    const claim = s.claims[p];
    const tr = claim === null ? undefined : s.traces[claim];
    const sample = claim === null ? 'unknown' : sampleOf(tr);
    const names = Array.isArray(tr) ? tr.map((q) => PEOPLE[q].name) : [];
    const refutation = s.refutation(p);
    const conflicts = s.conflicts();
    const conflicted = conflicts.some(([a, b]) => a === p || b === p);
    const gone = p === absent;
    out.push({
      index: p,
      name: PEOPLE[p].name,
      role: PEOPLE[p].role,
      she: PEOPLE[p].she,
      secret: PEOPLE[p].secret,
      ruin: PEOPLE[p].ruin,
      asked: claim !== null,
      claimLoc: claim,
      claimName: claim === null ? null : LOCS[claim],
      claimText: claim === null ? null : `“${SLOTS[s.c.t]}，我在${LOCS[claim]}。”`,
      sample,
      sampleNames: names,
      refutation,
      refuted: refutation !== null,
      confronted: s.confronted[p],
      confrontation: PEOPLE[p].confront,
      followed: s.followed[p],
      followUpLines: followUpLines(s.c, p),
      conflicted,
      absent: gone,
      canAsk: !gone && !s.over && claim === null && s.quota > 0,
      canConfront: !gone && !s.over && refutation !== null && !s.confronted[p],
      canFollowUp: !gone && !s.over && claim !== null && !s.followed[p],
    });
  }
  return out;
}

export function locationViews(s: Session): LocationView[] {
  const out: LocationView[] = [];
  const anyAsked = askedCount(s) > 0;
  for (let L = 0; L < LOCS.length; L++) {
    const claimedBy: number[] = [];
    for (let p = 0; p < NP; p++) if (s.claims[p] === L) claimedBy.push(p);
    const tr = s.traces[L];
    const sample = sampleOf(tr);
    const people = Array.isArray(tr) ? tr : [];
    const contradiction = sample === 'people' ? claimedBy.filter((p) => people.indexOf(p) < 0) : [];
    const outsiders =
      sample === 'people'
        ? people.filter((p) => s.claims[p] !== null && s.claims[p] !== L)
        : [];
    out.push({
      index: L,
      name: LOCS[L],
      isScene: L === s.c.scene,
      claimedBy,
      claimedNames: claimedBy.map((p) => PEOPLE[p].name),
      anyAsked,
      surveyed: tr !== undefined,
      sample,
      people,
      peopleNames: people.map((p) => PEOPLE[p].name),
      contradiction,
      contradictionNames: contradiction.map((p) => PEOPLE[p].name),
      outsiders,
      outsiderNames: outsiders.map((p) => PEOPLE[p].name),
      outsiderClaims: outsiders.map((p) => s.claims[p] as number),
      canSurvey: !s.over && tr === undefined && s.quota > 0,
    });
  }
  return out;
}

export function boardRows(s: Session): BoardRow[] {
  const out: BoardRow[] = [];
  for (let p = 0; p < NP; p++) {
    const claim = s.claims[p];
    let trace = '——';
    if (claim !== null) {
      const tr = s.traces[claim];
      if (tr === undefined) trace = '（没查）';
      else if (tr === null) trace = '（取不到样本）';
      else if (tr.length === 0) trace = '没有人';
      else trace = tr.map((q) => PEOPLE[q].name).join('、');
    }
    const refutation = s.refutation(p);
    if (refutation?.kind === 'elsewhere') {
      const other = s.traces[refutation.loc];
      trace =
        `（${LOCS[refutation.loc]}）` +
        (Array.isArray(other) && other.length > 0
          ? other.map((q) => PEOPLE[q].name).join('、')
          : '没有人');
    }
    out.push({
      index: p,
      name: PEOPLE[p].name,
      claim: claim === null ? '（没问）' : LOCS[claim],
      trace,
      refutation,
      refuted: refutation !== null,
      asked: claim !== null,
    });
  }
  return out;
}

/** 玩家还没有被任何一句话点破时，界面应该说什么。只提示规则，不揭示答案。 */
export function hintFor(s: Session): Hint | null {
  if (s.over) return null;

  if (s.c.timeFaked && !s.timeChecked) {
    return {
      tone: 'warn',
      text: '卷宗上的死亡时刻和尸检对不上。先复检尸体（花 1 次）—— 之前的问话可能全白问。',
    };
  }

  const refutedNow = [];
  for (let p = 0; p < NP; p++) if (s.refuted(p) && !s.confronted[p]) refutedNow.push(p);
  if (s.c.arch === 'C' && refutedNow.length >= 2) {
    return s.confessionChecked
      ? {
          tone: 'warn',
          text: '两个人都被物证钉住了。自首的人已经核对过 —— 另一个才是凶手。',
        }
      : {
          tone: 'warn',
          text: '两个人都被物证钉住了。先核对自首，分清谁在替人扛。',
        };
  }
  if (refutedNow.length > 0) {
    const who = refutedNow[0];
    const name = PEOPLE[who].name;
    const he = PEOPLE[who].she ? '她' : '他';
    const ref = s.refutation(who);
    const why =
      ref && ref.kind === 'elsewhere'
        ? `${LOCS[ref.loc]}的物证里有${name}，可${he}说自己当时在${LOCS[s.claims[who] as number]}。`
        : `物证名单里没有${name}。`;
    return {
      tone: 'good',
      text: `${why}把记录摊到${he}面前 —— 对质不花次数。`,
    };
  }
  if (s.quota <= 0) {
    return {
      tone: 'warn',
      text: '配额用尽。判决书永远免费写 —— 这一局必须有结局。',
    };
  }
  const conflict = s.conflicts();
  if (conflict.length > 0) {
    return {
      tone: 'info',
      text: '两个人的追问对不上。嘴上说的不算证据 —— 去查他们提到的那个地方。',
    };
  }
  if (s.meta.confession && !s.confessionChecked) {
    return {
      tone: 'warn',
      text: '卷宗里有人自首。先核对自首 —— 口供和验尸报告对不上，别急着信。',
    };
  }
  if (askedCount(s) === 0) {
    return {
      tone: 'info',
      text: '卷宗里的调查方向，真假都有。先看「现场勘查」那条，再传唤你觉得最可疑的人。',
    };
  }

  // 玩家已经知道的"重复声称"地点，还没查的
  const cnt = new Map<number, number>();
  for (const c of s.claims) if (c !== null) cnt.set(c, (cnt.get(c) ?? 0) + 1);
  let dupUnsurveyed = 0;
  let dupTotal = 0;
  for (const [L, n] of cnt) {
    if (n >= 2 && L !== s.c.scene) {
      dupTotal += 1;
      if (s.traces[L] === undefined) dupUnsurveyed += 1;
    }
  }
  if (dupUnsurveyed > 0) {
    return { tone: 'info', text: '有人说了同一个地方。那里的物证还没查。' };
  }
  if (askedCount(s) < NP) {
    return { tone: 'info', text: `还有 ${NP - askedCount(s)} 个人没有开口。` };
  }
  if (dupTotal > 0) {
    return {
      tone: 'info',
      text: '可疑的地方查完了，没有人的说法被推翻。这个结论也可以写进判决书。',
    };
  }
  if (s.quota <= 2) {
    return { tone: 'warn', text: `只剩 ${s.quota} 次。签字之前，想清楚你要拿什么下注。` };
  }
  return { tone: 'info', text: '查一个地点花 1 次。查不出痕迹，和"当时没人"不是一回事。' };
}

export interface VerdictOptionView {
  kind: 'accuse' | 'suspend' | 'bury';
  label: string;
  sub: string;
  detail: string;
}

export const VERDICT_OPTIONS: VerdictOptionView[] = [
  {
    kind: 'accuse',
    label: '起诉',
    sub: '把名字写进判决书',
    detail: '指认一个人。判决书不要求你附上证据 —— 但它会决定一个人接下来十二年怎么过。',
  },
  {
    kind: 'suspend',
    label: '存疑',
    sub: '不予起诉',
    detail: '案卷编号 076-041，归入柜子第三层。死者家属会每月来问一次。',
  },
  {
    kind: 'bury',
    label: '压下',
    sub: '改记为夜里失足',
    detail: '不写凶手，不写疑问。你签的字很稳，稳得像这件事没有发生过。',
  },
];
