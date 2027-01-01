/**
 * 《证词》完整剧本 · 结构化导出
 * 运行：npx tsx tools/export-script.ts   （输出到 ../script-build/script-data.json）
 *
 * 说明：
 *  - 以游戏当前 v2 数据为准：TOWN / CASE_BRIEFS / CASE_SCRIPTS / LORE / case-dialogues / CASE_* 表。
 *  - 每案都用“新开的独立一局”取文本，避免上一案正确判决触发的换人影响本案。
 *  - 阅读版会做少量编辑整理（见 export 说明）：统一“声称地点 + 回答”的衔接、修正自动生成判决
 *    文本里的重复模板/人称，并按各案线索写“动机”与“判决余波”；不改真凶、时间、物证与事实。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { V2Game, person, personName } from '../src/v2/state.ts';
import { CASE_BRIEFS, CASE_SCRIPTS, LORE, TOWN } from '../src/v2/data.ts';
import { PEOPLE } from '../src/core/text.ts';
import { correctVerdict } from '../src/core/rules.ts';
import { LOCS, SLOTS } from '../src/core/constants.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.resolve(root, '..', 'script-build');
fs.mkdirSync(outDir, { recursive: true });

const mainSrc = fs.readFileSync(path.join(root, 'src/v2/main.ts'), 'utf8');
function table<T = unknown>(name: string): T {
  const m = mainSrc.match(new RegExp(`const ${name}(?::[^=]+)? = (\\{[\\s\\S]*?\\n\\});`));
  if (!m) throw new Error(`cannot parse ${name} from main.ts`);
  return Function(`"use strict"; return (${m[1]});`)() as T;
}
const CASE_EVIDENCE = table<Record<string, { id: string; name: string; desc: string; key?: boolean }[]>>('CASE_EVIDENCE');
const CASE_METHODS = table<Record<string, string>>('CASE_METHODS');
const CASE_METHOD_QUIZ = table<Record<string, { question: string; options: string[]; answer: number }>>('CASE_METHOD_QUIZ');
const CASE_RECON = table<Record<string, string[]>>('CASE_RECON');
const CASE_TIMELINE = table<Record<string, string[]>>('CASE_TIMELINE');
const POST_TAILS = table<Record<string, string>>('POST_TAILS');

/** 阅读版：把“声称地点”与后续活动描述对齐（游戏内回答会直接拼在“地点。”之后）。 */
const FIX_ANSWER: Record<string, string> = {
  'two:1': '我在车库替药铺清点送来的药，前门一直关着；天亮才发现门闩被人动过。',
  'seventh:2': '我在车库收拾送夜饭的家什。送完夜饭，我从后山那条路回来。',
  'seventh:3': '我在书房替信用社结账。那笔赔偿款是白天转的，不是我经手。',
  'seventh:4': '我在书房修后窗。后院柜子的第三层底板，是我留的夹层。',
  'cabinet:1': '我在花园收晾着的布，顺手缝棉袄里衬。那件棉袄是石场发的，我认得。',
};

const ARCH: Record<string, { label: string; note: string }> = {
  A: { label: '证伪型', note: '凶手的行踪说法被盘查名单正面推翻。' },
  S: { label: '移尸型', note: '尸体被发现的地方不是第一现场。' },
  C: { label: '自首 / 替罪型', note: '两个人争着认罪；一封自首信是抄的，验尸报告认得出谁在替人扛。' },
  B: { label: '无痕型', note: '没有任何人的说法能被正面证伪；法律上能写下的只有“存疑”。' },
};

const FIRST_SCENE: Record<string, string> = {
  well: '客厅', moved: '花园', two: '客厅', seventh: '车库', cabinet: '后院', lastpage: '客厅',
};

/** 阅读版 · 各案动机（依据各案线索、对话与真凶交代整理；不采用自动模板的通用句）。 */
const MOTIVES: Record<string, string> = {
  well: '那本账下个月要过审计。账上少的七百四十块，是最后一趟车的油钱和车号；贾文渊说他不改。林伯川怕账被坐实成贪污，先撕了账页，又把乌头碱下进了贾文渊的碗里。',
  moved: '救济粮表少了一页，上面是七个后来补写的名字——第七个是郝秀英的表妹。陈敬和查到粮站，要把粮表报上去；郝秀英想在他把事情捅开之前把账补平。她在花园对陈敬和下了手，事后把尸体搬进车库，从外面带上门，让现场看起来像一场煤气意外。',
  two: '她改过一张药方；孙聘之在查十二年前那晚谁上的车，也拿这张旧药方逼她。他放话：“那晚谁上的车，账上有数。”闻素秋怕药铺和旧事一起被翻出来，先在客厅动了手；事后她写下第一封自首信，罗长庚照抄了第二封。',
  seventh: '他压了十二年寄往地区检察院的信，信里写着第七个名字。祝小满查到粮表，也找到他这里；他怕信一交出去，收信的人先死，也怕自己等了一辈子的回信落空。那晚，祝小满在车库找到了他。',
  cabinet: '罗秀英的儿子十二年前上了石场，没回来。她在给祝小满做的棉袄里衬缝过一句“不要上去”——那是她儿子的笔迹。祝小满查到第七个名字，也查到了这件棉袄；罗秀英怕连儿子最后留下的字也被翻出来。卷宗没有留下她动手的完整口供——这一案，本来就没有人能把她钉死。',
  lastpage: '十二年前那笔“善后款”的取款签名，是邵明远代签的；钱汇去县里，收款人写着那个被送走的孩子的新名字。韩素梅要把“最后一页”交回法院——旧存单、假名、孩子，都会一起翻出来。他提着保温壶进了客厅，在茶里下了乌头碱。',
};

const CASE_NOTES: Record<string, string> = {
  well: '贾文渊死在客厅，发现地也是客厅。井台是镇上人发现尸体的地方，也是那双棉鞋沾上白灰的地方。',
  moved: '车库不是第一现场：拖痕从花园一路过来，车门是从外面带上的。煤气与反锁，是凶手布置的假象。',
  two: '两封自首信只有一个笔迹：真正动手的人写了第一封，第二封是替罪的人照抄的。半截麻绳与门口的脚印，对不上。',
  seventh: '祝小满因查第七个名字而死。她死在车库里，万长顺说自己在花园——花园的名单里没有他。',
  cabinet: '祝小满已在第四天死在车库；第五天被烧的是她的遗体。这一案查的是谁动了她的遗体、烧了后院和柜子第三层夹层，不是第二次死亡。卷宗真相栏写的“真凶”是罗秀英；但没有任何证据能在法庭上钉住她，能写下的只有“存疑”。',
  lastpage: '韩素梅等的是邵明远：十二年前代签旧存单的人。茶里的乌头碱不是她自己放的；她死前想改回来的“最后一页”，最终被撕走。',
};

function q(text: string | undefined): string {
  let s = String(text ?? '').trim();
  if (!s) return '';
  if (s.startsWith('“') && s.endsWith('”')) return s;
  return `“${s}”`;
}

/** 法官问句：去掉游戏数据里偶尔自带的引号，保持全场记格式统一。 */
function uq(text: string | undefined): string {
  return String(text ?? '').trim().replace(/^“|”$/g, '');
}

/**
 * 第三案闻素秋的原始对白里混入了“乌头 / 药铺窗闩”这组属于上一案药铺线的旧线索，
 * 与本案“勒死、两道印、派车单缺页”的案情不符。阅读版按本案线索改写她的这几句，
 * 保留“她改过药方”的隐情；人物、时间、真凶、物证均不变。
 */
const TWO_WEN_FIX: Record<string, string> = {
  tell: '孙聘之来抓过安神的药。他还要我把一张旧药方改个名字——他说，那晚谁上的车，账上有数。',
  whyQuestion: '孙聘之手里那本派车单，跟你有什么关系？',
  why: '他拿十二年前的旧药方逼我。那方子是我签的字，改了它，药铺就完了；他说晚上来拿。我就在客厅等他。',
  detailQuestion: '桌上的两只茶碗，为什么一只是干的？',
  detail: '我从小就喝不惯凉茶。另一只是给孙聘之倒的；他一口没动。',
  detail2Question: '客厅那晚还来过谁？',
  detail2: '万长顺来过，站在门口没进来。他说他等了一晚上，没敢敲门。',
  pressure: '药方是我签的字。可签那张方子的人，不止我一个。',
  postTail: '药铺后来关了门，那张旧药方一直没找到。',
};

/** 与 game 的 castify 同义，但使用并行占位替换：避免 cast 里出现 core 人物名时的链式重名。 */
function castifyClean(c: V2Game['cases'][number], text: string): string {
  let out = text;
  const slots: [string, string][] = [];
  for (let p = 0; p < 5; p++) {
    const core = PEOPLE[p]!.name;
    const repl = personName(c, p);
    if (core === repl) continue;
    if (out.includes(core)) {
      const token = `\u0000c${p}\u0000`;
      out = out.split(core).join(token);
      slots.push([token, repl]);
    }
  }
  for (const [token, repl] of slots) out = out.split(token).join(repl);
  out = out.replace(/\{CAST_NAMES\}/g, c.cast.map((_, p) => personName(c, p)).join('、'));
  out = out.replace(/\{CAST_ROLES\}/g, c.cast.map((_, p) => person(c, p).role).join('、'));
  return out;
}

type Beat = { who: 'you' | 'them' | 'stage'; text: string };
type Block = { label: string; beats: Beat[] };

const cases: unknown[] = [];
let trueEnding: { ending: string; lines: string[]; note: string } | null = null;

for (let i = 0; i < 6; i++) {
  const g = new V2Game(1, 6, 6, true);
  const c = g.cases[i]!;
  const script = CASE_SCRIPTS[c.id]!;
  const sid = script.id;
  const k = c.picked.c;
  for (let p = 0; p < 5; p++) c.session.askPerson(p);
  const verdict = correctVerdict(k);
  const ep = g.judge(c, verdict)!;
  const st = (x: string): string => castifyClean(c, x);
  const cast = c.cast.map((_, p) => person(c, p));

  const claims = c.session.claims.map((L) => (L === null ? '' : LOCS[L]));
  const culpritPos = k.culprit;
  const culprit = cast[culpritPos]!;
  const culpritName = personName(c, culpritPos);
  const claimAt = (p: number): string => claims[p] ?? LOCS[c.session.claims[p] ?? 0] ?? '';

  // 真实去向：从正解复盘里取“　名字　地点（说明）”行
  const epTruth = (ep.truth ?? []).map(st);
  const whereabouts = epTruth
    .filter((l) => l.startsWith('\u3000'))
    .map((l) => {
      const m = l.replace(/^\u3000+/, '').split(/\u3000+/);
      return { name: m[0] ?? '', detail: m.slice(1).join('　') };
    });
  const actualLoc = whereabouts.find((w) => w.name === culpritName)?.detail.replace(/（.*?）/g, '') ?? '';

  const confessionRaw = c.session.meta.confession as { who: number; line: string; flaw: string } | null;
  const confession = confessionRaw
    ? (() => {
        const who = confessionRaw.who;
        const w = cast[who]!;
        return {
          name: personName(c, who),
          she: w.she,
          isCulprit: who === culpritPos,
          line: q(st(confessionRaw.line).replace(/捅了他一刀/, '捅了她一刀')),
          flaw: st(confessionRaw.flaw),
          note: who === culpritPos ? '自首者就是真凶。' : `${w.she ? '她' : '他'}不是凶手，是在替人扛。`,
        };
      })()
    : null;

  const z = k.z;
  const scenePerson = z >= 0
    ? (() => {
        const pr = cast[z]!;
        return { name: pr.name, she: pr.she, text: `在现场的是${pr.name}，${pr.she ? '她' : '他'}没能自证。${pr.she ? '她' : '他'}没杀人。` };
      })()
    : null;

  // 判决余波：去掉“名字在卷宗里出现了四次……”这类不贴角色的自动模板句；修正自首句的人称。
  const confShe = confession ? confession.she : false;
  let aftermath = (ep.aftermath ?? []).map(st).filter((l) => !l.includes('名字在卷宗里出现了四次'));
  aftermath = aftermath.map((l) => l.replace(/被带了回去。[他她]替谁扛的/, `被带了回去。${confShe ? '她' : '他'}替谁扛的`));
  const ruling = (ep.ruling ?? []).map(st);

  const motive = MOTIVES[sid] ?? '';
  const archived = (ep.truth ?? []).some((l) => l.includes('卷宗最后记下的是'));
  const trueWhere = epTruth.find((l) => l.startsWith('卷宗最后记下的是')) ?? '';

  // 人物台词
  const castOut = cast.map((pr, p) => {
    const fixed = sid === 'two' && p === 1 ? { ...pr, ...TWO_WEN_FIX } : pr;
    const blocks: Block[] = [];
    if (fixed.hello) blocks.push({ label: '初见', beats: [{ who: 'them', text: q(fixed.hello) }] });
    const ans = FIX_ANSWER[`${sid}:${p}`] ?? fixed.answer ?? '';
    blocks.push({ label: '行踪', beats: [
      { who: 'you', text: '那天夜里，你在哪？' },
      { who: 'them', text: q(`${claimAt(p)}。${ans}`) },
    ] });
    if (fixed.follow) blocks.push({ label: '追问', beats: [
      { who: 'you', text: '那晚你还看见谁？' },
      { who: 'them', text: q(fixed.follow) },
    ] });
    if (fixed.tell) blocks.push({ label: '私下交底', beats: [
      { who: 'you', text: '镇上今年收成不太好。你家里还好吧？最近在忙什么？' },
      { who: 'them', text: q(fixed.tell) },
    ] });
    if (fixed.whyQuestion && fixed.why) blocks.push({ label: '动机', beats: [
      { who: 'you', text: uq(fixed.whyQuestion) },
      { who: 'them', text: q(fixed.why) },
    ] });
    const details: [string | undefined, string | undefined][] = [
      [fixed.detailQuestion, fixed.detail], [fixed.detail2Question, fixed.detail2], [fixed.detail3Question, fixed.detail3],
    ];
    details.forEach(([dq, da], n) => {
      if (dq && da) blocks.push({ label: `细节${['一', '二', '三'][n]}`, beats: [
        { who: 'you', text: uq(dq) }, { who: 'them', text: q(da) },
      ] });
    });
    if (fixed.pressure || fixed.confront) {
      const beats: Beat[] = [
        { who: 'you', text: '你的说法和盘查名单对不上。' },
        { who: 'them', text: q(fixed.pressure ?? '“……”') },
        { who: 'them', text: q(fixed.confront ?? '') },
      ];
      if (fixed.confrontKnown) beats.push({ who: 'stage', text: '（若已问过动机或细节）' }, { who: 'them', text: q(fixed.confrontKnown) });
      blocks.push({ label: '对质', beats });
    }
    if (fixed.secondhandQuestion && fixed.secondhand) {
      blocks.push({ label: '他人转述', beats: [
        { who: 'you', text: uq(fixed.secondhandQuestion) },
        { who: 'them', text: q(fixed.secondhand) },
      ] });
    }
    // 判后：按“正解”结案时，这个人会说的话（游戏中由判决分支自动拼出）
    let base: string;
    if (verdict.kind === 'accuse') {
      const culpritShe = cast[culpritPos]!.she;
      base = p === culpritPos ? '你抓对了。判决书上的名字是我。' : `你抓了${culpritShe ? '她' : '他'}。镇上的事没完。`;
    } else {
      base = '你谁也没抓。纸上只写了‘存疑’。';
    }
    const tail = String((fixed as { postTail?: string }).postTail ?? POST_TAILS[pr.id] ?? '').replace(/^“|”$/g, '');
    blocks.push({ label: '判后', beats: [{ who: 'stage', text: '（按正解结案之后）' }, { who: 'them', text: q(`${base}${tail}`) }] });

    const tags: string[] = [];
    if (p === culpritPos) tags.push(sid === 'cabinet' ? '真凶（毁尸）' : '真凶');
    if (confession && personName(c, p) === confession.name) tags.push('顶罪自首者');
    if (z === p) tags.push('现场未能自证者');
    if (k.arch === 'A' && k.acc === p) tags.push('盘查名单中的在场者');
    return {
      p, name: pr.name, role: pr.role, age: pr.age, she: pr.she, tags,
      bio: pr.bio ?? '', secret: pr.secret ?? '', tie: pr.tie ?? '', voice: pr.voice ?? '',
      claim: claimAt(p), arc: pr.arcs?.[c.id] ?? '', blocks,
    };
  });

  const evidence = (CASE_EVIDENCE[sid] ?? []).map((e) => ({ name: e.name, desc: e.desc, key: Boolean(e.key) }));
  const events = script.events.map((e) => ({
    title: st(e.title), text: st(e.text),
    choices: e.choices.map((ch) => ({
      label: st(ch.label), outcome: st(ch.outcome), effect: ch.effect,
      amount: ch.amount ?? null, deathRisk: ch.deathRisk ?? null, clue: ch.clue ? st(ch.clue) : '',
    })),
  }));
  const quiz = CASE_METHOD_QUIZ[sid] ?? null;
  const castNames = c.cast.map((_, p) => personName(c, p));

  cases.push({
    no: i + 1, day: i + 1, id: sid, title: c.title, chapter: script.chapter, art: `docs/screenshots/3d-case-${sid}.png`,
    type: k.arch, typeLabel: ARCH[k.arch]!.label, typeNote: ARCH[k.arch]!.note,
    time: SLOTS[k.t]!, scene: LOCS[k.scene]!, firstScene: FIRST_SCENE[sid]!, victim: c.session.meta.victim,
    cause: c.session.meta.cause.replace('他的肺里没有烟', '她的肺里没有烟'),
    method: CASE_METHODS[sid] ?? '', quiz,
    verdictLabel: verdict.kind === 'accuse' ? `起诉 ${culpritName}` : '存疑，不予起诉',
    culpritName: `${culpritName}（${culprit.role}）`, culpritClaim: claimAt(culpritPos), culpritActual: actualLoc,
    intro: script.intro.map(st),
    brief: {
      before: CASE_BRIEFS[sid]!.before.map(st), during: CASE_BRIEFS[sid]!.during.map(st), after: CASE_BRIEFS[sid]!.after.map(st),
    },
    cast: castOut,
    evidence, events,
    timeline: (CASE_TIMELINE[sid] ?? []).map(st),
    recon: (CASE_RECON[sid] ?? []).map(st),
    motive, note: CASE_NOTES[sid] ?? '',
    confession, scenePerson, whereabouts,
    ruling, aftermath, trueWhere,
    castNames,
  });
}

// 真结局：同一局六案全部正解，触发 truth 结局
{
  const g = new V2Game(1, 6, 6, true);
  for (const c of g.cases) g.judge(c, correctVerdict(c.picked.c));
  g.finishTime();
  trueEnding = { ending: g.ending ?? 'truth', lines: [...g.endingLines], note: '每一份判决都站得住，所有卷宗连成了一条线。井台边的人终于等到了把话说完的那一天。' };
}

const characters = TOWN.map((p) => {
  const appearances: string[] = [];
  for (const c of cases as { castNames: string[]; title: string; no: number; victim: string }[]) {
    if (c.castNames.includes(p.name)) appearances.push(`第${c.no}案·${c.title}`);
    else if (c.victim.startsWith(p.name)) appearances.push(`第${c.no}案·${c.title}（死者）`);
  }
  return { name: p.name, role: p.role, age: p.age, she: p.she, bio: p.bio ?? '', secret: p.secret ?? '', tie: p.tie ?? '', appearances };
});

const otherEndings = [
  { key: 'truth', title: '石场线 · 真相', note: '每一份判决都站得住，所有卷宗连成了一条线。井台边的人终于等到了把话说完的那一天。', lines: trueEnding.lines },
  { key: 'order', title: '铁面 · 全部判对', note: '判决都对了，但旧案的线还没接上。柜子第三层仍有一页没有翻开。', lines: ['六天到了。你交上去六本案卷，六份判决都站得住。', '地区法院把你留下，问你愿不愿意再待一年。', '你看着柜子第三层，想起十二年前那本不在清单上的卷宗。', '你说：先把柜子打开。'] },
  { key: 'mixed', title: '混杂 · 有几份不对', note: '有几份判决站得住，也有几份写错了名字。卷宗已经交上去，来不及改了。', lines: ['六天到了。六本案卷都结了，但其中几份判决，你自己知道不对。', '地区法院收下卷宗，没有多问。城关镇的人也没有多问。', '你走的那天，井台边有人在洗衣服。水很凉。'] },
  { key: 'unfinished', title: '未竟 · 卷宗没交齐', note: '还有卷宗没有结；你知道“以后”是什么意思。', lines: ['六天到了。你只交上去几本案卷，剩下的还在柜子里。', '地区法院的人说，积案可以以后再查。你知道“以后”是什么意思。', '你上车时，看见法院门口站着一个人，手里拿着一本没有封面的卷宗。'] },
  { key: 'empty', title: '空白 · 一本未结', note: '这些天里，你没有写下任何一份判决。', lines: ['六天到了。你一本都没结。', '地区法院把你调走。城关镇的案子，被归进“待查”。', '你走的时候，井台边还是那几个人，还是那几句话。'] },
  { key: 'death', title: '未能走出', note: '你倒在城关镇。卷宗还在柜子里，没有人来收。', lines: ['你死在城关镇。', '你没能走出那个地方。', '卷宗还在柜子里，没有人来收。', '几天后，地区法院又派了一个人。'] },
  { key: 'demo', title: '试玩结束', note: '试玩两天到此结束。完整版还有更多卷宗，以及判决之后的人物追问。', lines: ['两天的试玩到此结束。', '你交出了两份判决；站得住的那几份，会有人记得。', '地区法院的人把卷宗收进包里，说：后面还有四本，等正式卷宗到了再办。', '城关镇的故事还没完。井台边的人还在等一个把话说完的人。'] },
];

const data = {
  meta: {
    title: '证词', en: 'TESTIMONY OF A TOWN', subtitle: '完整剧本 · 六日六案', tagline: '一九七六 · 城关镇 · 人民法院',
    epigraph: '你只有六天。六天之后，卷宗要交上去，名字要留在纸上。',
    version: '据 v2.0.4 游戏文本整理 · 2026 年 12 月', spoiler: '本剧本含完整剧透：真凶、人物秘密、判决与结局。',
    coverArt: 'docs/screenshots/3d-menu-town.png',
  },
  readingNote: [
    '这是《证词》的阅读版完整剧本，按“序章—旧事—人物表—六案—结局—附录”排列。每一案包含案卷信息、故事梗概、案发之前/当时/之后、人物小传、人物对白、意外事件、物证、案件时间线、真相还原、判决余波与人物支线。',
    '人物对白按“本案初始选角”整理：同一角色在不同案件有不同版本，第一案用原版对白，后续案用本案专属对白。游戏里玩家错判后触发“同性别替补/换人”的玩法分支，不在本剧本正文展开。',
    '阅读版对游戏自动生成的少量文字做了编辑整理：统一“声称地点＋回答”的衔接；修正判决余波中人称与角色身份不符的模板句；按各案线索重写“动机”与“真相还原”；并让自动生成文本中的人名与人物表一致。真凶、案发时刻、第一现场、证据与人物关系均未改动。',
    '对白、案发前后、事件、物证、人物支线与序章/结局主体为游戏原文；【】内为阅读版场记或提示，不是游戏界面文字。第三案闻素秋的原始对白混入了不属于本案的“乌头 / 药铺窗闩”旧线索，阅读版已按本案的勒死、旧药方与派车单线索改写她的几句（见附录三）；其余对白保持原文。',
  ],
  synopsis: [
    '一九七六年冬，地区法院派来一名调查法官，到城关镇处理积案，任期六天。',
    '十二年前，城关镇南边的石场塌方，死了七个人。县里的调查组住了三天，走时带走了两箱纸，最后只公布“违规作业”。石场封了，赔偿款发了，七个名字被写进一张救济粮发放表——后来，表上只剩六个名字。镇上的人不说“石场”，说“那边”。',
    '法官到任的第一天清晨，法院后头的门房贾文渊死在客厅，碗里的乌头碱；第二天，供销社副主任陈敬和死在车库，尸体却是从别处搬来的；第三天，运输站调度孙聘之被勒死，两个人几乎同时到案，都说是自己干的；第四天，供销社售货员祝小满死在车库——她查到过救济粮表上的第七个名字。第五天，她的遗体被烧，法院后院柜子第三层的夹层被撬空；第六天清晨，小学教员韩素梅在准备把“最后一页”交上去的前夜，死在客厅的茶碗旁。',
    '六本案卷，六天。每一桩都往回通向十二年前的那个晚上：通向两本账、一个被改掉年龄送走的孩子、一封没有寄出的信，和一张不在清单上的最后一页。',
    '第六天结束，法官在卷宗上写下最后一个名字，也签下了对十二年前的重新立案。井台边终于有人把那双棉鞋收走了。',
  ],
  prologue: {
    eyebrow: '一九七六 · 地区法院 · 城关镇', seal: '任', title: '你到了城关镇',
    paragraphs: [
      '你是地区法院派来的调查法官。来之前，上级只说了三句话：城关镇积案多，地方上不太平，这次任期六天。',
      '你下了长途车，沿着河走。法院在供销社斜对面，三间平房，一间审案，一间放卷宗，最里面那间是你的。窗台上有一盆枯了的文竹。',
      '你还没坐稳，井台边就围了人。有人死了。',
      '你不知道这个镇子十二年前发生过什么，也不知道井台、石场、法院后院那只柜子之间有什么关系。你只知道，六天之后你要交上去的，不只是几本案卷。',
    ],
    linkNote: '序章可先翻的三页旧事：城关镇 / 十二年前的石场 / 前任书记员（均见“旧事六页”）。',
  },
  lore: LORE.map((l) => ({ id: l.id, title: l.title, lines: l.lines })),
  characters,
  cases,
  ending: trueEnding,
  otherEndings,
  appendix: {
    quick: (cases as { no: number; title: string; victim: string; time: string; firstScene: string; scene: string; culpritName: string; verdictLabel: string; typeLabel: string; method: string }[]).map((c) => ({
      no: c.no, title: c.title, victim: c.victim.split('，')[0], time: c.time, scene: c.scene, firstScene: c.firstScene,
      culprit: c.culpritName.split('（')[0], verdict: c.verdictLabel, type: c.typeLabel, method: c.method,
    })),
    sources: [
      '人物与旧事：src/v2/data.ts（TOWN、LORE）',
      '案情简介与人物生平：src/v2/data.ts（CASE_BRIEFS）',
      '案件引言 / 意外事件：src/v2/data.ts（CASE_SCRIPTS）',
      '人物对白：src/v2/data.ts（原版）+ src/v2/case-dialogues.ts（各案专属版本）；阅读版导出于 src/v2/state.ts 的 person()/castify() 规则',
      '物证、破法、复盘、判后语：src/v2/main.ts（CASE_EVIDENCE、CASE_METHODS、CASE_RECON、CASE_TIMELINE、POST_TAILS）',
      '真相与判决余波：由 Session / 正解 epilogue 生成（本导出对自动模板做了前述编辑整理）',
      '结局：src/v2/state.ts 的 finishTime() / endingLines',
      '七张插图：docs/screenshots/3d-case-*.png / 3d-menu-town.png（v2.0.3 插图重做）',
    ],
    notes: [
      '本剧本以“正解”为主线：前四案与第六案起诉真凶；第五案为无痕案（B 型），正解是“存疑，不予起诉”。第五案真相栏里的“真凶”是卷宗事实，不等于法庭上的定罪。',
      '第四天与第五天都出现了祝小满的名字：第四天她死在车库；第五天被烧的是她的遗体。第五案查的是毁尸、后院火光与柜子第三层夹层被撬，不是第二次死亡。',
      '游戏中的随机物证来源、推演提示、盘查/看门窗分配、玩家操作分数与成就系统属于玩法层，本剧本不逐项收录；“意外事件”五则/案按原文收录，供改编取舍。',
      '同一人物跨案台词不同；若需要游戏中“错判换人”的分支文本，可由 tools/export-script.ts 以 V2Game 的 recast 流程另导出。',
      '第三案闻素秋的原始对白带有“乌头、药铺窗闩”等上一案药铺线的残留线索，与本案“勒死、两道印、派车单缺页”不符；阅读版以本案线索重写了她的“私下交底 / 动机 / 两则细节 / 对质首句 / 判后补句”，并保留“她改过药方”的隐情。真凶、时间、物证与判决均未改动。',
    ],
  },
};

fs.writeFileSync(path.join(outDir, 'script-data.json'), JSON.stringify(data, null, 2), 'utf8');
console.log(`wrote ${path.join(outDir, 'script-data.json')}`);
console.log(`cases=${cases.length}, castBlocks=${(cases as {cast: unknown[]}[]).reduce((n, c) => n + c.cast.length, 0)}, chars=${JSON.stringify(data).length}`);
