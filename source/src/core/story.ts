/**
 * 卷宗之外的故事：十二案不是十二个独立谜题，而是一条线。
 *
 * 这一层只写故事，不参与判定。它读的是"你已经结掉的案子"，所以同一局里
 * 你判错的人、你压下的案子，会在后面几案的文字里留下痕迹。
 */
import { PEOPLE } from './text.ts';

export type FinaleChoice = 'submit' | 'burn' | 'keep';

export interface StoryRecord {
  index: number;
  verdict: 'accuse' | 'suspend' | 'bury';
  target: number | null;
  right: boolean;
  /** 这一案被写进判决书/代价里的人；family = 家人。 */
  costWho?: number | null;
  costKind?: 'person' | 'family';
  confessionWho?: number | null;
}

export interface Chapter {
  from: number;
  to: number;
  title: string;
  subtitle: string;
}

export const CHAPTERS: Chapter[] = [
  {
    from: 1,
    to: 2,
    title: '第一章 · 第一场雪',
    subtitle: '一九七六年的冬天来得早。你接手的第一具尸体，和一个没有结论的冬天。',
  },
  {
    from: 3,
    to: 5,
    title: '第二章 · 账',
    subtitle: '供销社的账上少了七百四十块。那本账下个月要过审计。',
  },
  {
    from: 6,
    to: 8,
    title: '第三章 · 顶职',
    subtitle: '死者的侄子说，那名额本来是他的。名单在一天里改了两次。',
  },
  {
    from: 9,
    to: 10,
    title: '第四章 · 柜子第三层',
    subtitle: '县里来人调阅卷宗。你把柜子第三层锁上，钥匙放进抽屉。',
  },
  {
    from: 11,
    to: 12,
    title: '第五章 · 你的名字',
    subtitle: '最后一本案卷上，写着你的名字。这一次，你要查的是自己。',
  },
];

const OPENINGS: string[][] = [
  [
    '一九七六年的第一场雪，落在城关镇。',
    '法院的炉子生得晚，走廊里总有一股没烧透的煤味。',
    '你接手的第一具尸体，是供销社的人。没有人哭，只有人问你什么时候结案。',
    '那天下午，死者的家属在门口坐了很久，最后把一双沾泥的棉鞋留在台阶上。',
  ],
  [
    '第二具尸体被抬走时，担架在门槛上磕了一下。',
    '抬尸的人说，尸体比昨晚沉；法医没接话，只把白布重新掖好。',
    '你开始习惯在半夜被人叫醒。妻子把你的大衣放在门口，不再问你几点回来。',
    '街上的人见了你，话说到一半就停住，像在等你先开口。',
  ],
  [
    '账本上少了一页。',
    '供销社的人开始躲着你。你走到哪儿，哪儿的算盘声就停下来。',
    '那本账下个月要过审计；死者生前说过，谁改的数字，谁心里清楚。',
    '你在柜台边站了一会儿，闻见煤油、酱油和旧纸混在一起的味道。',
  ],
  [
    '这一案没有人能被证伪。',
    '你第一次在判决书上写下“存疑”。柜子第三层有了一本没有结论的卷宗。',
    '死者的邻居说，那天夜里安静得反常，连狗都没有叫。',
    '你合上卷宗时，窗外正好有一列货车经过，桌上的搪瓷缸轻轻响了一下。',
  ],
  [
    '县里来了一封信。',
    '信封上没有署名，邮戳模糊，像是从很远的公社转来的。',
    '信里只有一句话：那七百四十块，不是他拿的。',
    '你把信纸对着灯看，纸纤维里有一道很细的蓝线。',
  ],
  [
    '那间屋子本来是空的。',
    '你站在门口，闻见一股煤油味。屋子里的东西被人搬走了，地板上还剩四只脚印。',
    '邻居说，前一天还看见门锁着；也有人说，夜里听见里面有动静，但没敢起来。',
    '窗台上有一只搪瓷缸，缸里的水结了薄冰，冰面下压着一根头发。',
  ],
  [
    '第二个人自首了。',
    '这次你不再相信认罪的人。你把他的口供和验尸报告并排放在桌上，看了一夜。',
    '他说得很顺，顺得像背过；只有说到“她”时，停了一下。',
    '天快亮时，走廊尽头的灯灭了。你没有起身去换。',
  ],
  [
    '顶职的名额定了别人。',
    '死者的侄子把字据拍在桌上。纸角磨得起毛，像是被摸过很多次。',
    '名单在一天里改过两遍；经办的人说，是笔误，也可能是电话里听错了。',
    '你看着那个被划掉的名字，想起死者生前最后一次来法院，也是站在这个窗口。',
  ],
  [
    '上级要调阅你的卷宗。',
    '你把柜子第三层锁上。钥匙在抽屉里，抽屉没有锁。',
    '来的人在办公室里坐了一下午，没问案子，只问你这些年签过多少个字。',
    '傍晚他走的时候，顺手把窗台上那盆枯了的文竹扶正了。',
  ],
  [
    '你在一本旧卷宗里看见自己的字。',
    '那是三年前的一案。你记得那个人的脸，也记得你当时为什么没有写下去。',
    '纸页已经发黄，边角被老鼠咬过；可你的签名还很清楚，墨迹没有褪。',
    '你把卷宗合上，又打开，最后把它放回原处，位置比原来偏了一寸。',
  ],
  [
    '法院后院的雪化了。',
    '有人在墙根下挖出一只铁盒。盒子里是一张十二年前的判决书，签名是你。',
    '铁盒生了锈，盒盖上的漆一碰就掉；里面还有半张车票，日期被水泡花了。',
    '你把判决书摊在膝盖上，风从后院吹进来，纸角一直抖。',
  ],
  [
    '最后一本案卷上，写着你的名字。',
    '这一次，你要查的是自己。',
    '窗外有人在扫雪，扫帚一下一下，刮过青石板。',
    '你把笔帽拧开，又拧回去，墨水瓶里的倒影比你先低下头。',
  ],
];

export function chapterFor(caseIndex: number): Chapter {
  const index = Math.min(Math.max(1, caseIndex), 12);
  return CHAPTERS.find((c) => index >= c.from && index <= c.to) ?? CHAPTERS[CHAPTERS.length - 1];
}

export interface StoryOpening {
  chapter: Chapter;
  lines: string[];
}

export function storyOpening(caseIndex: number, history: StoryRecord[] = []): StoryOpening {
  const index = Math.min(Math.max(1, caseIndex), 12);
  const lines = [...OPENINGS[index - 1]];
  const last = history[history.length - 1];
  if (last) {
    const who = last.target ?? last.costWho;
    const name = who != null ? PEOPLE[who].name : '那个人';
    if (last.verdict === 'accuse') {
      lines.unshift(
        last.right
          ? `上一案你起诉了${name}，判对了。街上的人开始愿意跟你说话。`
          : `上一案你写错了${name}。这一案，${name}的名字还在卷宗里。`,
      );
    } else if (last.verdict === 'suspend') {
      lines.unshift('上一案你放了人。家属今天又来了，坐在走廊尽头。');
    } else {
      lines.unshift('上一案被你压下了。卷宗上多了一层灰，可有人记得。');
    }
  }
  return { chapter: chapterFor(index), lines };
}

function verdictLine(record: StoryRecord | null): string {
  if (!record) return '';
  const who = record.target !== null ? PEOPLE[record.target].name : null;
  const cost = record.costWho != null ? PEOPLE[record.costWho].name : null;
  if (record.verdict === 'accuse' && who) {
    return record.right
      ? `你起诉了${who}。这一判在纸面上成立。`
      : `你起诉了${who}。这一判在纸面上不成立，可名字已经写下去了。`;
  }
  if (record.verdict === 'suspend') {
    return cost ? `你放走了能抓的人。${cost}的名字留在卷宗里，没人再提。` : '你放走了能抓的人。';
  }
  return cost ? `你把这一案压下了。${cost}的命运也一起被压进柜子第三层。` : '你把这一案压下了。';
}

const CHAPTER_CLOSERS: Record<number, string> = {
  1: '那本账上的七百四十块，第一次出现在你眼前。',
  2: '那本账上的七百四十块，第一次出现在你眼前。',
  3: '账本少了一页。你知道是谁撕的，但你没有证据。',
  4: '账本少了一页。你知道是谁撕的，但你没有证据。',
  5: '账本少了一页。你知道是谁撕的，但你没有证据。',
  6: '顶职的名单又改了一次。这次没有人来问你。',
  7: '顶职的名单又改了一次。这次没有人来问你。',
  8: '顶职的名单又改了一次。这次没有人来问你。',
  9: '上级没有再提调阅卷宗的事。你也没有问为什么。',
  10: '上级没有再提调阅卷宗的事。你也没有问为什么。',
  11: '铁盒里那张判决书上的签名，和你今天写下的字一模一样。',
  12: '你合上最后一本卷宗。窗外开始化雪。',
};

export function storyOutro(
  caseIndex: number,
  record: StoryRecord | null,
  history: StoryRecord[],
): string[] {
  const index = Math.min(Math.max(1, caseIndex), 12);
  const lines: string[] = [];
  const line = verdictLine(record);
  if (line) lines.push(line);

  if (record && !record.right) {
    const wrong = history.filter((r) => !r.right).length;
    if (wrong >= 3) lines.push('你已经记不清这是第几个被你写错的名字。');
    else if (wrong === 1) lines.push('第一个被你写错的名字，你还会在半夜想起来。');
  }

  const closer = CHAPTER_CLOSERS[index];
  if (closer) lines.push(closer);

  if (index === 12) {
    lines.push('十二本卷宗。十二个名字。现在轮到你了。');
  }
  return lines;
}

export interface FinaleOption {
  kind: FinaleChoice;
  label: string;
  sub: string;
}

export const FINALE_OPTIONS: FinaleOption[] = [
  { kind: 'submit', label: '交上去', sub: '把十二本卷宗交到县里' },
  { kind: 'burn', label: '烧掉', sub: '在后院点一把火' },
  { kind: 'keep', label: '锁进柜子', sub: '让柜子第三层永远满着' },
];

export function finaleText(choice: FinaleChoice, history: StoryRecord[]): string[] {
  const wrong = history.filter((r) => !r.right).length;
  const lines: string[] = [];
  if (choice === 'submit') {
    lines.push('县里来了两个人，把十二本卷宗装进麻袋。');
    lines.push('他们问你，有没有哪一本需要重审。你没有回答。');
    lines.push(
      wrong === 0
        ? '雪停了。你第一次觉得，自己也许适合当这个法官。'
        : `雪停了。你知道那${wrong}个名字，不会因为卷宗交上去就回来。`,
    );
  } else if (choice === 'burn') {
    lines.push('你在后院点了一堆火。十二本卷宗堆在雪地里。');
    lines.push('纸灰落在雪上，像另一场雪。');
    lines.push(
      wrong === 0
        ? '你烧掉了自己判对的每一案。没有人知道为什么。'
        : `你烧掉了自己判错的${wrong}案。火很旺，烟很小。`,
    );
  } else {
    lines.push('你把十二本卷宗锁进柜子第三层。');
    lines.push('钥匙放进抽屉。抽屉没有锁。');
    lines.push('你决定明天再想。明天又有一具尸体。');
  }
  return lines;
}
