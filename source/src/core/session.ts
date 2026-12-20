/**
 * 一局游戏的状态机。纯逻辑，不碰 IO —— CLI 是它的一个渲染器，以后的 DOM UI 也是。
 * 所有方法只返回"要显示的行"，不打印任何东西。
 *
 * 经济（DESIGN §7）：配额 8。问 1 次、查 1 次各花 1。
 * 重复问同一个人、重复查同一个地点**不扣配额**（不惩罚手滑）；
 * 真正的浪费是查错地点。判决书永远免费，配额耗尽也必须能结案。
 *
 * v1.2：加 B 型之后，一局可能在查完之后仍然"抓不到人"——这不是僵局，
 * 是"存疑"这个动作存在的理由。所以 traceLine 必须把"无痕迹"和"没人"说清楚。
 */
import { LOCS, NP, QUOTA, SLOTS } from './constants.ts';
import { ask as ruleAsk, survey as ruleSurvey, verdictIsRight } from './rules.ts';
import { PEOPLE, buildMeta, docketLines, epilogue, followUpLines, pronoun, sceneName } from './text.ts';
import type { Meta } from './text.ts';
import type { Case, Epilogue, Verdict } from './types.ts';

/** 按显示宽度补空格：全角算 2 列。推理板要看得清。 */
export function pad(s: string, width: number): string {
  let w = 0;
  for (const ch of s) w += ch.charCodeAt(0) > 0x2000 ? 2 : 1;
  return s + ' '.repeat(Math.max(0, width - w));
}

export interface StepResult {
  ok: boolean;
  spent: number;
  lines: string[];
}

/** 一个人被哪一件物证钉住：他声称的地点没有他，或者别处有他。 */
export interface Refutation {
  kind: 'absent' | 'elsewhere';
  loc: number;
}

export class Session {
  readonly c: Case;
  readonly meta: Meta;
  /** 当前调查的时段。T 变体从卷宗上的假时刻开始。 */
  slot: number;
  /** 本局配额上限（campaign 可以比默认 8 更紧）。 */
  readonly quotaMax: number;
  quota: number;
  /** 已问到的证词；null = 还没问。 */
  claims: (number | null)[] = new Array(NP).fill(null);
  /** 已盘查的物证；undefined = 没查过，null = 取不到样本。 */
  traces: (number[] | null | undefined)[] = new Array(LOCS.length).fill(undefined);
  confronted: boolean[] = new Array(NP).fill(false);
  /** 已经追问过的人。追问不花配额，也只能问一次。 */
  followed: boolean[] = new Array(NP).fill(false);
  /** 是否核对过自首。核对不花配额，但要把口供和验尸报告摆在一起。 */
  confessionChecked = false;
  /** 是否复检过尸体（T 变体）。 */
  timeChecked = false;
  verdict: Verdict | null = null;

  constructor(c: Case, quotaLimit = QUOTA) {
    this.c = c;
    this.meta = buildMeta(c);
    this.quotaMax = quotaLimit;
    this.quota = quotaLimit;
    this.slot = c.timeFaked ? c.reportedT : c.t;
  }

  get over(): boolean {
    return this.verdict !== null;
  }

  docket(): string[] {
    return docketLines(this.c, this.meta, this.slot);
  }

  askPerson(p: number): StepResult {
    if (this.over) return { ok: false, spent: 0, lines: ['案子已经结了。'] };
    if (this.claims[p] !== null) {
      return {
        ok: true,
        spent: 0,
        lines: [this.claimLine(p), `（${pronoun(p)}的说法没有变。这次不算次数。）`],
      };
    }
    if (this.quota <= 0) {
      return { ok: false, spent: 0, lines: ['配额用完了。你现在只能写判决书。'] };
    }
    this.quota -= 1;
    this.claims[p] = ruleAsk(this.c, p, this.slot);
    return {
      ok: true,
      spent: 1,
      lines: [`${PEOPLE[p].name}${PEOPLE[p].voice}`, this.claimLine(p)],
    };
  }

  surveyLoc(L: number): StepResult {
    if (this.over) return { ok: false, spent: 0, lines: ['案子已经结了。'] };
    if (this.traces[L] !== undefined) {
      return { ok: true, spent: 0, lines: [this.traceLine(L), '（这份记录你已经有过了。）'] };
    }
    if (this.quota <= 0) {
      return { ok: false, spent: 0, lines: ['配额用完了。你现在只能写判决书。'] };
    }
    this.quota -= 1;
    this.traces[L] = ruleSurvey(this.c, L, this.slot);
    return { ok: true, spent: 1, lines: [this.traceLine(L)] };
  }

  /** 核对自首：把认罪的话和验尸报告并排放在桌上。不花配额。 */
  examineConfession(): StepResult {
    if (this.over) return { ok: false, spent: 0, lines: ['案子已经结了。'] };
    const conf = this.meta.confession;
    if (!conf) return { ok: false, spent: 0, lines: ['这一案没有人自首。'] };
    if (this.confessionChecked) return { ok: true, spent: 0, lines: ['你已经核对过这份自首。'] };
    this.confessionChecked = true;
    return {
      ok: true,
      spent: 0,
      lines: [
        `${PEOPLE[conf.who].name}：“${conf.line}”`,
        `验尸报告写的是：${this.meta.cause}`,
        `两句话对不上。${PEOPLE[conf.who].name}不是凶手；${pronoun(conf.who)}在替人扛。`,
      ],
    };
  }

  /** 复检尸体：T 变体把调查时段从卷宗上的假时刻拨回真实时刻。花 1 次。 */
  checkTime(): StepResult {
    if (this.over) return { ok: false, spent: 0, lines: ['案子已经结了。'] };
    if (!this.c.timeFaked) return { ok: false, spent: 0, lines: ['这一案的死亡时刻没有疑问。'] };
    if (this.timeChecked) return { ok: true, spent: 0, lines: ['你已经复检过尸体。'] };
    if (this.quota <= 0) return { ok: false, spent: 0, lines: ['配额用完了，你只能按卷宗上的时刻结案。'] };
    this.quota -= 1;
    this.timeChecked = true;
    this.slot = this.c.t;
    this.claims.fill(null);
    this.traces.fill(undefined);
    this.followed.fill(false);
    this.confronted.fill(false);
    return {
      ok: true,
      spent: 1,
      lines: [
        `你重新验尸。尸温、胃内容、尸斑都对不上卷宗上的${SLOTS[this.c.reportedT]}。`,
        `实际死亡时刻是${SLOTS[this.c.t]}。之前的问话全部作废，要按这个时刻重问。`,
      ],
    };
  }

  /** 追问："你还看见谁？"不花配额，每次传唤只能追问一次。 */
  followUp(p: number): StepResult {
    if (this.over) return { ok: false, spent: 0, lines: ['案子已经结了。'] };
    if (this.claims[p] === null) {
      return { ok: false, spent: 0, lines: ['先传唤，再追问。'] };
    }
    if (this.followed[p]) {
      return { ok: true, spent: 0, lines: ['他不再多说。'] };
    }
    this.followed[p] = true;
    return { ok: true, spent: 0, lines: followUpLines(this.c, p, this.slot) };
  }

  /** 两个人被追问后说法对不上（只在 A 型、凶手与共犯之间）。 */
  conflicts(): [number, number][] {
    if (this.c.acc >= 0 && this.followed[this.c.culprit] && this.followed[this.c.acc]) {
      return [[this.c.culprit, this.c.acc]];
    }
    return [];
  }

  /**
   * 对质。只有在他已经被物证正面证伪之后才成立 —— 这不是免费线索，
   * 是你已经付过钱才拿到的收据。戳穿后他只说一句（DESIGN §6.3）。
   */
  confrontPerson(p: number): StepResult {
    if (this.over) return { ok: false, spent: 0, lines: ['案子已经结了。'] };
    if (!this.refuted(p)) {
      return { ok: false, spent: 0, lines: [`你手里没有能推翻${pronoun(p)}的东西。`] };
    }
    if (this.confronted[p]) {
      return { ok: true, spent: 0, lines: [`${pronoun(p)}不再说话了。`] };
    }
    this.confronted[p] = true;
    return {
      ok: true,
      spent: 0,
      lines: [
        `你把记录摊在${PEOPLE[p].name}面前。`,
        `${PEOPLE[p].name}：“${PEOPLE[p].confront}”`,
        `${pronoun(p)}没有再解释。你不必问下去。`,
      ],
    };
  }

  /** 他是不是已经被物证钉住了：说的地方没有他，或者别的地方有他。 */
  refutation(p: number): Refutation | null {
    const claim = this.claims[p];
    if (claim === null) return null;
    const tr = this.traces[claim];
    if (tr !== undefined && tr !== null && tr.indexOf(p) < 0) {
      return { kind: 'absent', loc: claim };
    }
    for (let L = 0; L < LOCS.length; L++) {
      if (L === claim) continue;
      const other = this.traces[L];
      if (other !== undefined && other !== null && other.indexOf(p) >= 0) {
        return { kind: 'elsewhere', loc: L };
      }
    }
    return null;
  }

  refuted(p: number): boolean {
    return this.refutation(p) !== null;
  }

  judge(v: Verdict): Epilogue | null {
    if (this.over) return null;
    this.verdict = v;
    return epilogue(this.c, this.meta, v);
  }

  /** 只在结案后调用：这一判对不对（复盘用，不是分数）。 */
  judgeWasRight(): boolean | null {
    if (this.verdict === null) return null;
    return verdictIsRight(this.c, this.verdict);
  }

  /**
   * 结案后给玩家的一句话。故意分三种，因为"抓对了人但没有证据"不是简单的判错 ——
   * 它是这一型最典型的一种错，必须单独说清楚。
   */
  judgeNote(): string {
    if (this.verdict === null) return '';
    const v = this.verdict;
    if (verdictIsRight(this.c, v)) return '你判对了。这一案允许你这样判。';
    if (v.kind === 'accuse' && v.target === this.c.culprit) {
      return '你抓对了人，可是纸面上这一判不成立 —— 它没有证据。';
    }
    return '你判错了。不扣分，也没有重来 —— 只是有人的人生已经变了。';
  }

  claimLine(p: number): string {
    const L = this.claims[p];
    const where = L === null ? '？' : LOCS[L];
    return `${PEOPLE[p].name}：${SLOTS[this.slot]}，我在${where}。`;
  }

  traceLine(L: number): string {
    const tr = this.traces[L];
    if (tr === undefined) return `${LOCS[L]}：还没查。`;
    if (tr === null) {
      return `${LOCS[L]}：取不到样本。没有鞋印，没有烟灰，地面上什么都没有。`;
    }
    if (tr.length === 0) return `${LOCS[L]}：痕迹很清楚，但当时那儿没有人。`;
    const who = tr.map((p) => PEOPLE[p].name).join('、');
    return `${LOCS[L]}：盘查名单里有${who}。`;
  }

  /** 推理板：把隐性推理外化成一张表（DESIGN §10 风险 3）。 */
  board(): string[] {
    const out: string[] = [];
    out.push(`　死亡时刻　${SLOTS[this.c.t]}`);
    out.push(`　尸体发现地　${sceneName(this.c)}　（现场被收拾过，查不出东西）`);
    out.push('');
    out.push(`　${pad('人', 8)}${pad('声称', 8)}盘查名单里的人`);
    for (let p = 0; p < NP; p++) {
      const claim = this.claims[p];
      const said = claim === null ? '（没问）' : LOCS[claim];
      let trace = '——';
      if (claim !== null) {
        const tr = this.traces[claim];
        if (tr === undefined) trace = '（没查）';
        else if (tr === null) trace = '（取不到）';
        else trace = tr.map((q) => PEOPLE[q].name).join('、');
      }
      const nail = this.refuted(p) ? `　← 名单里没有${pronoun(p)}` : '';
      out.push(`　${pad(PEOPLE[p].name, 8)}${pad(said, 8)}${trace}${nail}`);
    }
    out.push('');
    out.push('　· 取不到样本 = 查不出东西，**不代表当时没人**。');
    out.push(`　配额　剩 ${this.quota} 次`);
    return out;
  }
}
