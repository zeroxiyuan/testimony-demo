/**
 * 上手曲线：不改规则，改发牌。
 *
 * 每一课是一个**形状谓词**，在种子里搜出第一颗满足它的案子。
 * 玩家前几局遇到的是被挑选过的形状，而不是"程序在让着我"。
 * 谓词全部用 core 的既有判定，不加任何新机制。
 *
 * 搜不到的课会被跳过（不报错）。原因见 DESIGN §12.3.1：
 * 5 人规模下"现场很挤"与"两处都像"结构性互斥。
 */
import { QUOTA } from './constants.ts';
import { generate } from './generate.ts';
import { claims, evaluate } from './rules.ts';
import { buildMeta } from './text.ts';
import type { Arch, Case } from './types.ts';

export function dupClaimLocs(c: Case): number[] {
  const said = claims(c);
  const cnt = new Map<number, number>();
  for (const L of said) cnt.set(L, (cnt.get(L) ?? 0) + 1);
  const out: number[] = [];
  for (const [L, n] of cnt) if (n >= 2 && L !== c.scene) out.push(L);
  return out;
}

export interface Lesson {
  title: string;
  /** 这一课教什么。只给开发者看，不显示给玩家。 */
  why: string;
  arch: Arch;
  /** 这一案的调查配额。前几案更紧，逼玩家按线索做判断。 */
  quota: number;
  /** 这一课只收伪造时刻的案子（T 变体）。 */
  timeFaked?: boolean;
  test: (c: Case) => boolean;
}

export const LESSONS: Lesson[] = [
  {
    title: '有人自首',
    why: '开局就有人把罪揽下来。可他的口供和验尸报告对不上 —— 自首不等于凶手。',
    arch: 'A',
    quota: 6,
    test: (c) =>
      buildMeta(c).confession !== null &&
      c.tier === 1 &&
      dupClaimLocs(c).length === 1 &&
      evaluate(c).nAtScene === 2 &&
      c.z >= 0,
  },
  {
    title: '尸体被搬过',
    why: 'S 型第一次出现：发现地不是第一现场。跟着拖痕去找真正死过人的地方。',
    arch: 'S',
    quota: 6,
    test: () => true,
  },
  {
    title: '两处都像',
    why: '两处都是两人声称。线索只够查一处；查错就没有第二次。',
    arch: 'A',
    quota: 6,
    test: (c) => c.tier === 1 && dupClaimLocs(c).length === 2,
  },
  {
    title: '没有人能被证伪',
    why: 'B 型：线索指向的地方取不到样本。查完所有可疑处，结论是"抓不到"。',
    arch: 'B',
    quota: 6,
    test: (c) => dupClaimLocs(c).length <= 1,
  },
  {
    title: '现场挤了',
    why: '现场三个人，但只有一处可疑。别去怀疑每一个在场的人。',
    arch: 'A',
    quota: 7,
    test: (c) => c.tier === 1 && dupClaimLocs(c).length === 1 && evaluate(c).nAtScene >= 3,
  },
  {
    title: '那间屋子本来是空的',
    why: '伪证地点本身是空的，人被搬了过去。"没人"也是一种信息。',
    arch: 'A',
    quota: 7,
    test: (c) => c.tier === 0,
  },
  {
    title: '替人扛',
      why: '凶手和自首的人都说自己在同一个地方。两个人都被同一份盘查名单钉住了。',
    arch: 'C',
    quota: 7,
    test: () => true,
  },
  {
    title: '旧账',
    why: '尸体又被搬过一次。拖痕的尽头，是一本少了七百四十块的账。',
    arch: 'S',
    quota: 7,
    test: () => true,
  },
  {
    title: '死亡时刻是假的',
    why: '卷宗上的时刻和尸检对不上。先复检尸体，再按真实时刻重问一遍。',
    arch: 'A',
    quota: 7,
    timeFaked: true,
    test: (c) => c.timeFaked,
  },
  {
    title: '柜子第三层',
    why: '这一案查不到人。你开始记不清柜子里有多少本卷宗。',
    arch: 'B',
    quota: 7,
    test: () => true,
  },
  {
    title: '最后一份证词',
    why: '最后一具被搬动过的尸体。你已经在卷宗上签过太多名字。',
    arch: 'S',
    quota: 7,
    test: () => true,
  },
  {
    title: '你的名字',
    why: '最后一案。判决书的第一行，是你自己的名字。',
    arch: 'A',
    quota: 8,
    test: (c) => buildMeta(c).confession !== null && dupClaimLocs(c).length === 1,
  },
];

export interface PickedCase {
  index: number;
  lesson: Lesson | null;
  c: Case;
  quota: number;
}

const SEARCH_LIMIT = 40000;

/** 排好一整条发牌顺序（确定性：同一个 startSeed 永远得到同一条）。 */
export function buildCampaign(count = 12, startSeed = 0): PickedCase[] {
  const used = new Set<number>();
  const out: PickedCase[] = [];
  let cursor = startSeed;

  for (let i = 0; i < count; i++) {
    const lesson = i < LESSONS.length ? LESSONS[i] : null;
    let chosen: Case | null = null;

    if (lesson) {
      for (let s = cursor; s < cursor + SEARCH_LIMIT; s++) {
        if (used.has(s)) continue;
        const c = generate(s, lesson.arch);
        if (c && lesson.test(c) && (lesson.timeFaked ? c.timeFaked : !c.timeFaked)) {
          chosen = c;
          cursor = s + 1;
          break;
        }
      }
    }

    if (!chosen) {
      for (let s = cursor; s < cursor + SEARCH_LIMIT; s++) {
        if (used.has(s)) continue;
        const c = generate(s);
        if (c) {
          chosen = c;
          cursor = s + 1;
          break;
        }
      }
    }

    if (!chosen) break;
    used.add(chosen.seed);
    out.push({ index: i + 1, lesson, c: chosen, quota: lesson?.quota ?? 7 });
  }
  return out;
}

export const caseLabel = (p: PickedCase): string =>
  `第 ${p.index} 案${p.lesson ? ' · ' + p.lesson.title : ''}`;

export const quotaLine = (quota = QUOTA): string =>
  `调查配额 ${quota} 次。问一个人花 1 次，查一个地点花 1 次。`;
