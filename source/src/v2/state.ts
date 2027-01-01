import { LOCS, NP, SLOTS } from '../core/constants.ts';
import { buildCampaign } from '../core/campaign.ts';
import type { PickedCase } from '../core/campaign.ts';
import { Session } from '../core/session.ts';
import { buildLeads } from '../core/leads.ts';
import type { Lead } from '../core/leads.ts';
import { PEOPLE, caseNarrative, victimName } from '../core/text.ts';
import type { Epilogue, Verdict } from '../core/types.ts';
import { CASE_SCRIPTS, LORE, TOWN } from './data.ts';
import type { CaseEvent, CaseScript, TownProfile } from './data.ts';
import { CASE_DIALOGUE } from './case-dialogues.ts';

declare global {
  interface Window {
    v2Record?: {
      load(): Promise<V2Record | null>;
      save(record: V2Record): Promise<{ ok: boolean; path?: string; error?: string }>;
    };
  }
}

export type CaseStatus = 'active' | 'solved' | 'archived' | 'failed';
export type Effect = 'none' | 'clue' | 'time' | 'death' | 'archive';

/** Clock label for a slot value. Slots are hours after 08:00 and may be fractional (0.5h = 30min). */
export function clockText(slot: number): string {
  const total = Math.round((8 + slot) * 60);
  const hh = Math.floor(total / 60) % 24;
  const mm = total % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** Human duration label: 0.5 → 30 分钟, 1.5 → 1 小时 30 分钟. */
export function durationText(hours: number): string {
  const mins = Math.round(hours * 60);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h && m) return `${h} 小时 ${m} 分钟`;
  if (h) return `${h} 小时`;
  return `${m} 分钟`;
}

export interface DialogueTurn {
  who: 'you' | 'them' | 'stage';
  text: string;
}

export interface PendingEvent {
  caseId: number;
  event: CaseEvent;
}

export interface CaseRecord {
  id: number;
  title: string;
  status: CaseStatus;
  verdict: Verdict | null;
  right: boolean;
  timeSpent: number;
  hintUses?: number;
  deductionRatio?: number;
  reopened?: boolean;
  postInsight?: number;
}

export interface V2Record {
  loop: number;
  endings: string[];
  achievements: string[];
  lastRun: {
    at: string;
    ending: string;
    cases: CaseRecord[];
    /** 本局玩家操作汇总：结案数、判对数、提示次数、判后深究次数。 */
    totalTime?: number;
    hints?: number;
    postInsights?: number;
  } | null;
  slots?: (unknown | null)[];
}

export interface V2Case {
  id: number;
  title: string;
  chapter: string;
  picked: PickedCase;
  session: Session;
  cast: number[];
  startDay: number;
  status: CaseStatus;
  verdict?: Verdict;
  deductionCorrect?: boolean;
  started: boolean;
  introSeen: boolean;
  timeSpent: number;
  hintUses?: number;
  reopened?: boolean;
  deductionRatio?: number;
  deductionCommitted?: boolean;
  epilogue?: Epilogue;
  postInsight: number;
  evidence: string[];
  extraLeads: Lead[];
  eventsSeen: string[];
  known: number[];
  spoken: number[];
  flavored: number[];
  whyAsked: number[];
  secondhandAsked: number[];
  detailStage: Record<number, number>;
  followed: number[];
  confronted: number[];
  looked: number[];
  bystanderAsked: string[];
  bystanderDialogue: Record<string, { q: string; a: string }[]>;
  advocateAsked: string[];
  knowledge: Record<number, { text: string; by: string; kind: 'talk' | 'street' }>;
  dialogue: Record<number, DialogueTurn[]>;
  archivedAt: number | null;
  history: number[];
  /** 每件物证本局随机落在哪个地点、由“看”还是“盘查”取得。 */
  evidencePlace?: Record<string, { loc: number; mode: 'look' | 'survey' }>;
  /** 因前案被判而换人后，旧姓名 -> 新姓名；供案情/证物文本统一替换。 */
  castAliases?: Record<string, string>;
}

const CAST_ROLES = [false, true, false, true, false];
const START_DAYS = [1, 2, 3, 4, 5, 6];
const CASTS: number[][] = [
  [0, 1, 2, 3, 4],
  [0, 10, 5, 9, 6],
  [5, 9, 7, 12, 8],
  [7, 3, 14, 15, 17],
  [14, 16, 0, 10, 2],
  [12, 17, 15, 6, 16],
];

function hash(n: number): number {
  let x = n | 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  x ^= x >>> 16;
  return x >>> 0;
}

function uniquePick(pool: number[], r: { n: number }): number {
  return pool[r.n % pool.length]!;
}

export function castForCase(index: number, seed: number, prev: number[] | null, seen: Set<number>): number[] {
  const male = TOWN.map((p) => p.id).filter((id) => !TOWN.find((p) => p.id === id)!.she);
  const female = TOWN.map((p) => p.id).filter((id) => TOWN.find((p) => p.id === id)!.she);
  const out: number[] = [];
  const used = new Set<number>();
  const r = { n: hash(seed ^ Math.imul(index + 1, 0x9e3779b1)) };
  for (let role = 0; role < NP; role++) {
    const poolIds = CAST_ROLES[role] ? female : male;
    const pool = poolIds.map((id) => TOWN.findIndex((p) => p.id === id));
    let chosen = -1;
    const carry = index === 4 ? 1 : 2;
    if (prev && role < carry && prev[role] >= 0 && !used.has(prev[role])) {
      chosen = prev[role]!;
    } else {
      const available = pool.filter((i) => !used.has(i));
      const fresh = available.filter((i) => !seen.has(i));
      const pickFrom = fresh.length ? fresh : available;
      chosen = pickFrom.length ? uniquePick(pickFrom, r) : pool[0]!;
    }
    used.add(chosen);
    out.push(chosen);
    r.n = hash(r.n + 17);
  }
  return out;
}

export function personName(c: V2Case, p: number): string {
  return TOWN[c.cast[p]!]?.name ?? PEOPLE[p]!.name;
}

export type CaseProfile = TownProfile & { postTail?: string };

/** 本案的说话人资料：本案专属对白覆盖原版人物资料；被替上场的人沿用该案该位置的本案对白。 */
export function person(c: V2Case, p: number): CaseProfile {
  const base = TOWN[c.cast[p]!] ?? TOWN[0]!;
  const ov = CASE_DIALOGUE[c.id]?.[p];
  if (!ov) return base;
  // 本案版本必须完整覆盖“会透露信息”的对话字段，避免未改的细节/旧动机从原版资料漏出来。
  return {
    ...base,
    hello: '你来了。',
    tell: '“我没什么可说的。”',
    answer: '',
    follow: '“我什么也没看见。”',
    pressure: '“……”',
    confront: '“……”',
    confrontKnown: '',
    refuse: false,
    whyQuestion: '为什么？',
    why: '“有些事，说不清。”',
    secondhandQuestion: '',
    secondhand: '',
    detailQuestion: '',
    detail: '',
    detail2Question: '',
    detail2: '',
    detail3Question: '',
    detail3: '',
    postTail: '',
    ...ov,
  } as CaseProfile;
}

export function castify(c: V2Case, text: string): string {
  let out = text;
  for (let p = 0; p < NP; p++) out = out.split(PEOPLE[p]!.name).join(personName(c, p));
  // 被判换人后的旧姓名一律换成新姓名（可连续换人，最多迭代数次）。
  const aliases = Object.entries(c.castAliases ?? {}).sort((a, b) => b[0].length - a[0].length);
  for (let round = 0; round < 4 && aliases.length; round++) {
    let changed = false;
    for (const [from, to] of aliases) {
      if (!from || from === to || !out.includes(from)) continue;
      out = out.split(from).join(to);
      changed = true;
    }
    if (!changed) break;
  }
  out = out.replace(/\{CAST_NAMES\}/g, c.cast.map((_, p) => personName(c, p)).join('、'));
  out = out.replace(/\{CAST_ROLES\}/g, c.cast.map((_, p) => person(c, p).role).join('、'));
  return out;
}

export const THREADS: Record<number, { label: string; line: string }> = {
  0: { label: '井台白灰', line: '井台边那只棉鞋的鞋底，有石场的白灰。' },
  1: { label: '被搬动的人', line: '车库不是第一现场。尸体是被搬过去的。' },
  2: { label: '两份自首', line: '两个人抢着认罪。真正的那个人坐在旁边听。' },
  3: { label: '第七个名字', line: '救济粮表上第七个名字被涂掉了，纸背压痕还在。' },
  4: { label: '柜子第三层', line: '柜子第三层的夹层里，有一本没有编号的卷宗。' },
  5: { label: '最后一页', line: '韩素梅死前想交出的那一页，写着孩子真正的名字。' },
};

export interface Advocate {
  who: TownProfile;
  target: TownProfile;
  line: string;
}

export class V2Game {
  day = 1;
  slot = 0;
  activeId = 0;
  totalDays = 6;
  caseLimit = 6;
  isDemo = false;
  cases: V2Case[] = [];
  over = false;
  ending: string | null = null;
  endingLines: string[] = [];
  achievements = new Set<string>();
  pending: PendingEvent[] = [];
  log: string[] = [];
  tutorial = true;
  tutorialStep = 0;
  seenLore = new Set<string>();
  loop = 1;
  threads: number[] = [];
  advocates: Advocate[] = [];
  missing: TownProfile | null = null;
  submitted = false;
  pausedStack: number[] = [];
  quiet = false;
  /** 已被判刑（起诉并判决有罪）的镇民 TOWN 下标；后续案件与镇民名册不再出现。 */
  convicted: number[] = [];

  constructor(loop = 1, totalDays = 6, caseLimit = 6, quiet = false) {
    this.loop = loop;
    this.totalDays = totalDays;
    this.caseLimit = caseLimit;
    this.quiet = quiet;
    this.isDemo = totalDays < 6 || caseLimit < 6;
    const campaign = buildCampaign(12);
    const source = [campaign[0]!, campaign[1]!, campaign[6]!, campaign[2]!, campaign[3]!, campaign[4]!];
    let prev: number[] | null = null;
    const seen = new Set<number>();
    source.forEach((picked, i) => {
      const cast = CASTS[i] ?? castForCase(i, picked.c.seed, prev, seen);
      cast.forEach((id) => seen.add(id));
      prev = cast;
      this.cases.push({
        id: i,
        title: CASE_SCRIPTS[i]!.title,
        chapter: CASE_SCRIPTS[i]!.chapter,
        picked,
        session: new Session(picked.c, 99),
        cast: [...cast],
        startDay: START_DAYS[i]!,
        status: 'active',
        started: i === 0,
        introSeen: false,
        timeSpent: 0,
        hintUses: 0,
        reopened: false,
        postInsight: 0,
        evidence: [],
        extraLeads: [],
        eventsSeen: [],
        known: [],
        spoken: [],
        flavored: [],
        whyAsked: [],
        secondhandAsked: [],
        detailStage: {},
        followed: [],
        confronted: [],
        looked: [],
        bystanderAsked: [],
        bystanderDialogue: {},
        advocateAsked: [],
        knowledge: {},
        dialogue: {},
        archivedAt: null,
        history: [],
      });
    });
    this.cases = this.cases.slice(0, this.caseLimit);
    this.setupArcs();
  }

  private setupArcs(): void {
    const fourth = this.cases[3];
    const fifth = this.cases[4];
    if (!fourth || !fifth) return;
    const target = TOWN[fourth.cast[0]!]!;
    const sixth = this.cases[5];
    const pool = TOWN.filter((p, i) => !fourth.cast.includes(i) && !fifth.cast.includes(i) && !(sixth?.cast.includes(i)) && !this.convicted.includes(i));
    const who = pool.find((p) => p.bond === target.id) ?? pool[0];
    if (!who) return;
    this.advocates = [];
    this.advocates.push({
      who,
      target,
      line: `${who.name}替${target.name}说了句话：“那几天他不对劲，可他不是会杀人的人。”`,
    });
    this.missing = who;
  }

  /** 换人或判刑后，重新安排“替人说话的街坊/第五天不见的人”，并保证他们不是已判刑或其后的案件当事人。 */
  private refreshArcs(): void {
    const fourth = this.cases[3];
    const fifth = this.cases[4];
    if (!fourth || !fifth) return;
    const target = TOWN[fourth.cast[0]!]!;
    const sixth = this.cases[5];
    const pool = TOWN.filter((p, i) => !fourth.cast.includes(i) && !fifth.cast.includes(i) && !(sixth?.cast.includes(i)) && !this.convicted.includes(i));
    const who = pool.find((p) => p.bond === target.id) ?? pool[0] ?? null;
    if (!who) { this.advocates = []; this.missing = null; return; }
    this.advocates = [{
      who,
      target,
      line: `${who.name}替${target.name}说了句话：“那几天他不对劲，可他不是会杀人的人。”`,
    }];
    this.missing = who;
  }

  get current(): V2Case {
    return this.cases[this.activeId]!;
  }

  get timeLeft(): number {
    return (this.totalDays - this.day) * 10 + (10 - this.slot);
  }

  timeLabel(): string {
    return `第 ${this.day} 天 · ${clockText(this.slot)}`;
  }

  slotsOfDay(): boolean[] {
    return Array.from({ length: 10 }, (_, i) => i < this.slot);
  }

  unlock(id: number): void {
    this.activeId = id;
  }

  script(c: V2Case): CaseScript {
    return CASE_SCRIPTS[c.id]!;
  }

  leads(c: V2Case): Lead[] {
    const base = buildLeads(c.picked.c, c.session.meta);
    if (this.loop > 1) {
      base.push({
        id: 'ng-memory',
        kind: 'memory',
        source: '二周目记忆',
        text: '你记得上一周目有人提过石场后山的砖缝。这次，那个地方从一开始就在你脑子里。',
        target: { kind: 'loc', index: 4 },
        reliability: 'unverified',
        truth: 'true',
      } as Lead);
    }
    return [...base, ...c.extraLeads].map((l) => ({ ...l, text: castify(c, l.text) }));
  }

  reason(c: V2Case, p: number): string | null {
    const raw = c.session.meta.reasons[p];
    return raw ? castify(c, raw) : null;
  }

  claim(c: V2Case, p: number): number | null {
    return c.session.claims[p] ?? null;
  }

  discover(c: V2Case, p: number, source: 'talk' | 'street', by: string, text: string): void {
    if (!c.known.includes(p)) c.known.push(p);
    if (source === 'talk' || !c.knowledge[p]) c.knowledge[p] = { text, by, kind: source };
  }

  markSpoken(c: V2Case, p: number): void {
    if (!c.spoken.includes(p)) c.spoken.push(p);
  }

  ensureTalk(c: V2Case, p: number): void {
    if (c.dialogue[p]?.length) return;
    const prof = person(c, p);
    // case-dialogues 里有些 hello 自带一对引号；这里统一去掉再包一层，避免““……””双引号。
    const hello = String(prof.hello ?? '你来了。').trim().replace(/^[“”"]+/, '').replace(/[“”"]+$/, '');
    c.dialogue[p] = [
      { who: 'stage', text: `（${prof.voice}）` },
      { who: 'them', text: `“${hello}”` },
    ];
  }

  addTurn(c: V2Case, p: number, who: DialogueTurn['who'], text: string): void {
    this.ensureTalk(c, p);
    c.dialogue[p]!.push({ who, text });
  }

  talkAround(c: V2Case, p: number): boolean {
    if (this.over || c.status !== 'active') return false;
    if (c.flavored.includes(p)) return false;
    const prof = person(c, p);
    this.discover(c, p, 'talk', prof.name, prof.tell ?? '“我没什么可说的。”');
    c.flavored.push(p);
    this.markSpoken(c, p);
    c.timeSpent += 1;
    this.log.push(`你旁敲侧击地问了${personName(c, p)}。`);
    this.spend(1);
    this.afterAction(c);
    return true;
  }

  bystanders(c: V2Case): TownProfile[] {
    return TOWN.filter((p, i) => !c.cast.includes(i) && p.id !== this.missing?.id && !this.convicted.includes(i)).slice(0, 6);
  }

  askBystander(c: V2Case, b: TownProfile, direct: boolean, free = false): { text: string; target: number } {
    const active = c.cast.map((id) => TOWN[id]!);
    const target = (b.age + c.id * 3) % active.length;
    const t = active[target]!;
    const ta = t.she ? '她' : '他';
    const text = direct
      ? `“${t.name}？${ta}最近总往${LOCS[(b.age + target) % 5]}跑，是有点不对劲。你要问，别说是从我这儿听的。”`
      : `“${t.name}啊……${ta}最近见了人先笑，笑完就低头。前些年${ta}不是这样。”`;
    this.discover(c, target, 'street', b.name, text);
    if (!free) {
      c.timeSpent += 1;
      this.spend(1);
    }
    c.extraLeads.push({
      id: `street-${c.id}-${c.extraLeads.length}`,
      kind: 'rumor',
      source: '街谈',
      text: `${b.name}说：${text}`,
      target: { kind: 'person', index: target },
      reliability: 'unverified',
      truth: 'false',
    } as Lead);
    this.log.push(`你在街上和${b.name}聊了一会儿。`);
    if (!free) this.afterAction(c);
    return { text, target };
  }

  ask(c: V2Case, p: number): boolean {
    if (this.over || c.status !== 'active') return false;
    const r = c.session.askPerson(p);
    if (!r.ok) return false;
    this.markSpoken(c, p);
    c.timeSpent += 1;
    this.log.push(`${personName(c, p)}开口了。`);
    this.spend(1);
    this.afterAction(c);
    return true;
  }

  survey(c: V2Case, L: number): boolean {
    if (this.over || c.status !== 'active') return false;
    const r = c.session.surveyLoc(L);
    if (!r.ok) return false;
    c.timeSpent += 1;
    this.log.push(`你查了${LOCS[L]}。`);
    this.spend(1);
    this.afterAction(c);
    return true;
  }

  follow(c: V2Case, p: number): string[] {
    const r = c.session.followUp(p);
    if (r.ok) this.log.push(...r.lines.map((l) => castify(c, l)));
    return r.lines.map((l) => castify(c, l));
  }

  confront(c: V2Case, p: number): string[] {
    const r = c.session.confrontPerson(p);
    if (r.ok) this.log.push(...r.lines.map((l) => castify(c, l)));
    return r.lines.map((l) => castify(c, l));
  }

  examine(c: V2Case): string[] {
    const r = c.session.examineConfession();
    return r.lines.map((l) => castify(c, l));
  }

  /**
   * 玩家在某一案起诉并判了一个人：从所有后续案件里撤下这个人，换一位未被判刑的同性别镇民，
   * 并记下旧姓名→新姓名的替换，让案情、证物、事件与对白都跟着换人。
   */
  private recordConviction(from: V2Case, targetPos: number): void {
    const tid = from.cast[targetPos];
    if (tid === undefined) return;
    if (!this.convicted.includes(tid)) this.convicted.push(tid);
    const oldName = TOWN[tid]!.name;
    // 祝小满、韩素梅是后续案件的死者，不能拿来当替补。
    const futureVictims = new Set([TOWN.findIndex((p) => p.id === 'zhu'), TOWN.findIndex((p) => p.id === 'han')]);
    for (const c2 of this.cases) {
      if (c2.id <= from.id) continue;
      for (let p = 0; p < NP; p++) {
        if (c2.cast[p] !== tid) continue;
        const oldProf = TOWN[tid]!;
        const used = new Set(c2.cast);
        let pool = TOWN.map((_, i) => i).filter((i) =>
          !used.has(i) && !this.convicted.includes(i) && !futureVictims.has(i) && TOWN[i]!.she === oldProf.she && TOWN[i]!.id !== this.missing?.id);
        const earlier = new Set(this.cases.slice(0, c2.id).reduce<number[]>((all, x) => all.concat(x.cast), []));
        const fresh = pool.filter((i) => !earlier.has(i));
        if (fresh.length) pool = fresh;
        if (!pool.length) {
          pool = TOWN.map((_, i) => i).filter((i) => !used.has(i) && !this.convicted.includes(i) && !futureVictims.has(i) && TOWN[i]!.she === oldProf.she);
        }
        if (!pool.length) pool = TOWN.map((_, i) => i).filter((i) => !used.has(i) && !this.convicted.includes(i));
        if (!pool.length) continue;
        const rid = pool[hash(c2.id * 131 + p * 17 + tid * 7) % pool.length]!;
        const newName = TOWN[rid]!.name;
        c2.cast[p] = rid;
        const aliases = { ...(c2.castAliases ?? {}) };
        for (const k of Object.keys(aliases)) if (aliases[k] === oldName) aliases[k] = newName;
        aliases[oldName] = newName;
        c2.castAliases = aliases;
      }
    }
    this.refreshArcs();
  }

  judge(c: V2Case, v: Verdict): Epilogue | null {
    if (this.over || c.status !== 'active') return null;
    const ep = c.session.judge(v);
    if (!ep) return null;
    c.epilogue = ep;
    c.status = 'solved';
    c.verdict = v;
    const right = c.session.judgeWasRight() === true;
    c.history.push(right ? 1 : 0);
    this.achievements.add('first');
    this.achievements.add('archive');
    if (right) this.achievements.add('right');
    else this.achievements.add('wrong');
    if (v.kind === 'suspend') this.achievements.add('suspend');
    if (v.kind === 'bury') this.achievements.add('bury');
    if (this.cases.every((x) => x.status === 'solved')) this.achievements.add('all');
    if (this.cases.filter((x) => x.status === 'solved').length >= 2) this.achievements.add('two');
    if (c.id === 0) {
      this.tutorial = false;
      this.tutorialStep = 4;
    }
    if (!this.threads.includes(c.id)) this.threads.push(c.id);
    if (c.id === 3 && c.advocateAsked.length > 0) this.achievements.add('witness');
    if (c.id === 4 && this.missing !== null && !this.convicted.includes(TOWN.indexOf(this.missing))) this.achievements.add('missing');
    if (!this.isDemo && this.threads.length === this.cases.length) this.achievements.add('truth');
    if (c.id === 5) this.achievements.add('lastpage');
    if (v.kind === 'accuse' && v.target !== null) this.recordConviction(c, v.target);
    if (this.cases.every((x) => x.status === 'solved') && this.cases.every((x) => x.session.judgeWasRight() === true)) {
      this.achievements.add('order');
    }
    this.log.push(`你在第 ${this.day} 天写下了判决。`);
    if (this.cases.every((x) => x.status === 'solved' || x.status === 'archived')) {
      // 涓嶈嚜鍔ㄧ粨妗堬紝璁╃帺瀹惰繕鑳界炕鏃ф
    }
    return ep;
  }

  advocateFor(c: V2Case): Advocate | null {
    return this.advocates.find((a) => c.id === 3 && a.target.id !== '') ?? null;
  }

  askAdvocate(c: V2Case, a: Advocate, direct: boolean): string {
    this.discover(c, c.cast.indexOf(TOWN.indexOf(a.target)), 'street', a.who.name, a.line);
    c.timeSpent += 1;
    this.spend(1);
    c.extraLeads.push({
      id: `advocate-${c.id}-${c.extraLeads.length}`,
      kind: 'rumor',
      source: '街坊',
      text: a.line,
      target: { kind: 'person', index: Math.max(0, c.cast.indexOf(TOWN.indexOf(a.target))) },
      reliability: 'unverified',
      truth: 'false',
    } as Lead);
    this.log.push(`${a.who.name}替${a.target.name}说了句话。`);
    this.afterAction(c);
    return direct ? `“你要抓就抓我。${a.target.she ? '她' : '他'}那天晚上在我这儿。”` : a.line;
  }

  threadLine(c: V2Case): string | null {
    const t = THREADS[c.id];
    return t ? `石场线 · ${t.label}：${t.line}` : null;
  }

  priorFor(c: V2Case, p: number): string | null {
    const id = c.cast[p];
    if (id === undefined) return null;
    const prior = this.cases.find((x) => x.id < c.id && x.status === 'solved' && x.cast.includes(id));
    return prior ? prior.title : null;
  }

  missCase(c: V2Case): void {
    if (c.status !== 'active') return;
    c.status = 'failed';
    c.verdict = { kind: 'suspend' };
    this.log.push(`${c.title}超时未结，按存疑归档。`);
  }

  nextCase(): boolean {
    const next = this.activeId + 1;
    if (next >= this.cases.length) return false;
    if (this.timeLeft <= 0) {
      this.finishTime();
      return false;
    }
    if (this.day < this.cases[next]!.startDay) return false;
    const prev = this.cases[this.activeId]!;
    this.activeId = next;
    this.cases[next]!.started = true;
    if (prev.postInsight >= 3) {
      const cur = this.cases[next]!;
      cur.extraLeads.push({
        id: `post-carry-${prev.id}`,
        kind: 'memory',
        source: '判决之后',
        text: `上一案判决之后，你听人提起：${LOCS[cur.picked.c.scene]}那边，有一件东西和这一案对得上。`,
        target: { kind: 'loc', index: cur.picked.c.scene },
        reliability: 'unverified',
        truth: 'true',
      } as Lead);
    }
    this.cases[next]!.introSeen = false;
    return true;
  }

  archive(c: V2Case): void {
    if (c.status !== 'active') return;
    c.status = 'archived';
    c.archivedAt = this.day * 10 + this.slot;
    this.achievements.add('archive');
    this.log.push(`你把「${c.title}」暂时归档。`);
    this.spend(1);
  }

  reopen(c: V2Case): void {
    if (c.status !== 'archived') return;
    c.status = 'active';
    c.archivedAt = null;
    this.log.push(`你重新打开「${c.title}」。`);
  }

  /**
   * Timed-out cases may be reopened once: on the day after the case day it
   * costs 5 hours; on the second day after, 3 hours. A reopened case never
   * times out again, and further actions cost time as usual.
   */
  reopenInfo(c: V2Case): { cost: number; reason: string } {
    if (c.status !== 'failed') return { cost: 0, reason: '这一案没有超时归档。' };
    if (c.reopened) return { cost: 0, reason: '这一案已经重新开启过。' };
    const cost = this.day === c.startDay + 1 ? 5 : this.day === c.startDay + 2 ? 3 : 0;
    if (!cost) return { cost: 0, reason: '重开期限已过：只能在案后第一天或第二天重开。' };
    if (this.timeLeft <= cost) return { cost, reason: `剩余时间不足（重开需要 ${cost} 小时）。` };
    return { cost, reason: '' };
  }

  reopenTimedOut(c: V2Case): { ok: boolean; cost: number; reason: string } {
    const info = this.reopenInfo(c);
    if (info.reason) return { ok: false, cost: info.cost, reason: info.reason };
    const prev = this.current;
    if (prev && prev.id !== c.id && prev.status === 'active') this.pausedStack.push(prev.id);
    this.activeId = c.id;
    c.status = 'active';
    c.reopened = true;
    c.verdict = undefined;
    c.archivedAt = null;
    c.started = true;
    c.introSeen = true;
    c.deductionCommitted = false;
    c.deductionCorrect = undefined;
    c.deductionRatio = undefined;
    c.epilogue = undefined;
    this.spend(info.cost);
    this.log.push(`你花了 ${info.cost} 小时重新开启「${c.title}」。`);
    return { ok: true, cost: info.cost, reason: '' };
  }

  resumePaused(): V2Case | null {
    const id = this.pausedStack.pop();
    if (id === undefined) return null;
    const c = this.cases[id];
    if (!c) return null;
    this.activeId = id;
    c.started = true;
    // Time spent on the reopened case must not silently kill the paused case.
    if (c.status === 'active' && this.day > c.startDay) c.reopened = true;
    return c;
  }

  spend(n: number): void {
    if (this.over) return;
    let left = n;
    let guard = 0;
    while (left > 0.0001 && !this.over && guard++ < 100) {
      const step = Math.min(left, 10 - this.slot);
      this.slot = Math.round((this.slot + step) * 100) / 100;
      left = Math.round((left - step) * 100) / 100;
      if (this.slot >= 10 - 0.0001) {
        this.slot = 0;
        this.day += 1;
        this.onNewDay();
      }
      if (this.day > this.totalDays) {
        this.finishTime();
        return;
      }
    }
  }

  afterAction(c: V2Case): void {
    if (this.over) return;
    if (this.tutorial) {
      this.tutorialStep = Math.min(4, this.tutorialStep + 1);
      if (c.session.claims.filter((x) => x !== null).length >= 1) this.tutorialStep = Math.max(this.tutorialStep, 2);
      if (c.session.traces.some((x) => x !== undefined)) this.tutorialStep = Math.max(this.tutorialStep, 3);
    }
    if (this.timeLeft <= 0) this.finishTime();
  }

  onNewDay(): void {
    if (this.day > this.totalDays) return;
    if (this.day > 1) this.tutorial = false;
    if (this.day > 1) {
      // 如果天一亮当前案就已经超时、马上要归档，就不再给这一案生成新的意外事件；
      // 先把玩家当前对话/盘查看完，关闭后再进入下一案。
      const cur = this.cases[this.activeId];
      const willMiss = Boolean(cur && cur.status === 'active' && !cur.reopened && this.day > cur.startDay);
      if (!willMiss) this.rollEvents();
    }
    if (this.day > this.totalDays) this.finishTime();
  }

  private makeClue(c: V2Case, text: string): Lead | null {
    const found = c.session.claims.findIndex((x) => x !== null);
    const target = found >= 0 ? found : (c.picked.c.culprit % 5);
    return {
      id: `event-${c.id}-${c.extraLeads.length}`,
      kind: 'rumor',
      source: '褰掓。绾跨储',
      text,
      target: { kind: 'person', index: target },
      reliability: 'unverified',
      truth: 'false',
    } as Lead;
  }

  rollEvents(): void {
    if (this.quiet || this.tutorial || this.day === 1) return;
    const active = this.cases.filter((c) => c.id === this.activeId && c.status === 'active' && c.started);
    if (!active.length) return;
    const roll = Math.random();
    let count = 0;
    if (roll < 0.001) count = 5;
    else if (roll < 0.061) count = 4;
    else if (roll < 0.151) count = 3;
    else if (roll < 0.331) count = 2;
    else if (roll < 0.531) count = 1;
    for (let i = 0; i < count; i++) {
      const c = active[Math.floor(Math.random() * active.length)]!;
      const unseen = this.script(c).events.filter((e) => !c.eventsSeen.includes(e.id));
      if (!unseen.length) continue;
      const e = unseen[Math.floor(Math.random() * unseen.length)]!;
      c.eventsSeen.push(e.id);
      this.pending.push({ caseId: c.id, event: e });
    }
  }

  chooseEvent(choiceIndex: number): string[] {
    const p = this.pending[0];
    if (!p) return [];
    const c = this.cases[p.caseId]!;
    const choice = p.event.choices[choiceIndex];
    if (!choice) return [];
    this.pending.shift();
    const lines = [choice.outcome];
    if (choice.effect === 'clue' && choice.clue) {
      const clue = this.makeClue(c, choice.clue);
      if (clue) {
        c.extraLeads.push(clue);
        this.achievements.add('clue');
        lines.push('你把这条也记进了卷宗。');
      }
    }
    if (choice.effect === 'time' && choice.amount) {
      this.spend(choice.amount);
      lines.push(`你花了 ${choice.amount} 个小时。`);
    }
    if (choice.deathRisk && Math.random() < choice.deathRisk) {
      this.die(choice.outcome);
      lines.push('你没能走出那个地方。');
      return lines;
    }
    if (choice.effect === 'death') {
      const risk = choice.deathRisk ?? 0.02;
      if (Math.random() < risk) {
        this.die(choice.outcome);
        lines.push('你没能走出那个地方。');
      } else {
        lines.push('你活下来了，但手心全是汗。');
      }
    }
    this.log.push(...lines);
    return lines;
  }

  die(reason: string): void {
    this.over = true;
    this.ending = 'death';
    this.endingLines = [
      '你死在城关镇。',
      reason,
      '卷宗还在柜子里，没有人来收。',
      '几天后，地区法院又派了一个人。',
    ];
    this.achievements.add('death');
    this.saveRecord();
  }

  finishTime(): void {
    if (this.over) return;
    this.over = true;
    if (this.isDemo) {
      const solved = this.cases.filter((c) => c.status === 'solved');
      const right = solved.filter((c) => c.session.judgeWasRight() === true);
      this.ending = 'demo';
      this.endingLines = [
        '两天的试玩到此结束。',
        `你交出了 ${solved.length} 份判决，其中 ${right.length} 份站得住。`,
        right.length === 2
          ? '地区法院的人把卷宗收进包里，说：后面还有四本，等正式卷宗到了再办。'
          : '地区法院的人翻了两页，没有多问。后面还有四本卷宗，在等正式权限。',
        '城关镇的故事还没完。井台边的人还在等一个把话说完的人。',
        '《证词》完整版包含六天、六案、判决之后的人物追问与石场旧案。',
      ];
      this.achievements.add('finish');
      this.saveRecord();
      return;
    }
    const solved = this.cases.filter((c) => c.status === 'solved');
    const right = solved.filter((c) => c.session.judgeWasRight() === true);
    const total = this.cases.length;
    const cn = total === 6 ? '六' : total === 5 ? '五' : String(total);
    if (right.length === total && this.threads.length === total) {
      this.ending = 'truth';
      this.endingLines = [
        `${cn}天到了。${cn}本案卷交上去。你另外留了一本，没有编号。`,
        '十二年前，石场死了七个人；名单上只有六个。第七个是前任书记员的儿子，被送出了镇。',
        '韩素梅改的最后一页，把那个孩子改成了另一个人；她死前想把它改回来。',
        `你签了${cn}份判决，也签了一份对十二年前的重新立案。`,
        '地区法院会怎么处理，你不知道。你只知道，井台边终于有人把那双棉鞋收走了。',
      ];
    } else if (right.length === total) {
      this.ending = 'order';
      this.endingLines = [
        `${cn}天到了。你交上去${cn}本案卷，${cn}份判决都站得住。`,
        '地区法院把你留下，问你愿不愿意再待一年。',
        '你看着柜子第三层，想起十二年前那本不在清单上的卷宗。',
        '你说：先把柜子打开。',
      ];
    } else if (solved.length === total) {
      this.ending = 'mixed';
      this.endingLines = [
        `${cn}天到了。${cn}本案卷都结了，但其中几份判决，你自己知道不对。`,
        '地区法院收下卷宗，没有多问。城关镇的人也没有多问。',
        '你走的那天，井台边有人在洗衣服。水很凉。',
      ];
    } else if (solved.length > 0) {
      this.ending = 'unfinished';
      this.endingLines = [
        `${cn}天到了。你只交上去几本案卷，剩下的还在柜子里。`,
        '地区法院的人说，积案可以以后再查。你知道“以后”是什么意思。',
        '你上车时，看见法院门口站着一个人，手里拿着一本没有封面的卷宗。',
      ];
    } else {
      this.ending = 'empty';
      this.endingLines = [
        `${cn}天到了。你一本都没结。`,
        '地区法院把你调走。城关镇的案子，被归进“待查”。',
        '你走的时候，井台边还是那几个人，还是那几句话。',
      ];
    }
    this.achievements.add('finish');
    if (this.cases.filter((c) => c.status === 'solved' && c.session.judgeWasRight() === true).length === total) this.achievements.add('order');
    this.saveRecord();
  }

  waitDay(): void {
    if (this.over) return;
    this.spend(10 - this.slot);
    if (this.day > this.totalDays) this.finishTime();
  }

  submit(): void {
    if (this.over) return;
    this.submitted = true;
    this.finishTime();
  }

  async saveRecord(): Promise<void> {
    try {
      const bridge = window.v2Record;
      if (!bridge) {
        localStorage.setItem('testimony.v2.record', JSON.stringify(this.record()));
        return;
      }
      await bridge.save(this.record());
    } catch {
      /* 瀛樻。澶辫触涓嶈鎵撴柇缁撳眬 */
    }
  }

  record(): V2Record {
    return {
      loop: this.loop,
      endings: this.ending ? [this.ending] : [],
      achievements: [...this.achievements],
      lastRun: {
        at: new Date().toISOString(),
        ending: this.ending ?? '',
        cases: this.cases.map((c) => ({
          id: c.id,
          title: c.title,
          status: c.status,
          verdict: c.session.verdict,
          right: c.session.judgeWasRight() === true,
          timeSpent: c.timeSpent,
          hintUses: c.hintUses ?? 0,
          deductionRatio: c.deductionRatio,
          reopened: c.reopened === true,
          postInsight: c.postInsight,
        })),
        totalTime: this.cases.reduce((sum, c) => sum + c.timeSpent, 0),
        hints: this.cases.reduce((sum, c) => sum + (c.hintUses ?? 0), 0),
        postInsights: this.cases.reduce((sum, c) => sum + c.postInsight, 0),
      },
    };
  }

  visitLore(id: string): void {
    this.seenLore.add(id);
    if (this.seenLore.size >= 3) this.achievements.add('lore');
  }

  nGLine(): string | null {
    return this.loop > 1 ? '我看你好眼熟，是不是在哪见过你？' : null;
  }
}
