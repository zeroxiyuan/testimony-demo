/**
 * 叙事层：人物、秘密、判决书、复盘。
 *
 * 设计纪律（DESIGN §4 / §12）：
 *  - 动机网不参与逻辑判定。这里每个字都不影响谁有罪，只影响你下不下得去手。
 *  - 人物与秘密是**固定**的，不随机拼装。随机拼出来的秘密会变成标签。
 *  - 每局必须有一个"说出真相就会毁掉他"的角色，**且不是凶手**。
 *    M1 的四种代价形态：现场无法自证的人 / 替他圆谎的共犯 / 家人 / 被卷进来的旁人。
 *    所以哪怕没有替罪羊，代价也一定存在（这是 §5 的纪律，不是装饰）。
 */
import { LOCS, NARRATIVE_STREAM, NP, SLOTS } from './constants.ts';
import { Rng } from './rng.ts';
import { claims } from './rules.ts';
import type { Case, Epilogue, Verdict } from './types.ts';

export interface PersonMeta {
  name: string;
  role: string;
  /** 她 = true。中文里代词用错，整段就会假。 */
  she: boolean;
  secret: string;
  motive: string;
  confront: string;
  /** 这件事被写进判决书以后，他会失去什么。一句话，具体。 */
  ruin: string;
  /** 他在现场时给出的说法。 */
  reasons: string[];
  /** 传唤时的一个动作/神态，只用于让"问话"像一场见面。 */
  voice: string;
}

export const PEOPLE: PersonMeta[] = [
  {
    name: '林伯川',
    role: '死者的合伙人，供销社司机',
    she: false,
    secret: '账上少了七百四十块。他填了三个月，还差两百。他不是没想过补上；可每个月发工资，先紧着家里。',
    motive: '那本账下个月要过审计。死者说，他不改。',
    confront: '……你别告诉她。',
    ruin: '账上那七百四十块被当作赃款查了一遍。他的工作没了。',
    reasons: ['他说他来对账，死者的账本白天没给他看全。', '他说死者在等他，等到一半人不见了。'],
    voice: '把手放在膝盖上，说得很慢。',
  },
  {
    name: '周素云',
    role: '死者的妻子',
    she: true,
    secret: '三天前她去了县医院。结果她没让任何人看见。挂号单上写的是妇科；她把单子折成很小一块，塞在鞋垫下面。',
    motive: '那间屋子她已经睡了十九年。',
    confront: '他那天晚上跟我说过一句话。我不能说。',
    ruin: '她被传了三次。第三次她没有来。',
    reasons: ['她说她起来走动。那晚她睡不着。', '她说她是去找一件被他收起来的东西。'],
    voice: '没有坐下。',
  },
  {
    name: '许文彬',
    role: '死者的侄子，临时工',
    she: false,
    secret: '死者答应过让他顶职。字据只有一份，在他贴身口袋里。字据是死者用圆珠笔写的，签名处按了一个红手印；他每天睡前都摸一遍。',
    motive: '顶职的名额那天下午定了别人。',
    confront: '我什么都没干。我只是想有个正经工作。',
    ruin: '顶职的事黄了。他回了乡下。',
    reasons: ['他说他来问顶职的事，死者在躲他。', '他说他等了一晚上，没敢敲门。'],
    voice: '一直看着门口。',
  },
  {
    name: '沈玉兰',
    role: '邻居，代课教师',
    she: true,
    secret: '她和林伯川的事，这条街上已经有人在说。话是先从供销社传出来的；她去找过林伯川，林伯川让她忍一忍。',
    motive: '死者那天晚上说，他要把这件事说出去。',
    confront: '你要写就写吧。这条街上，早就有人在说了。',
    ruin: '街上把话传成了另一个版本。她不再代课。',
    reasons: ['她说她去还一本书。', '她说她替人捎个话，话没捎到。'],
    voice: '把茶杯转了半圈。',
  },
  {
    name: '白振东',
    role: '死者的债主',
    she: false,
    secret: '借条上的日期，是死者死后补的。补日期那天，他喝了酒；他记得自己写了几次，才把笔画稳住。',
    motive: '七百四十块是死者借的，账却记在他头上。',
    confront: '借条是他写的。你要抓就抓我。',
    ruin: '借条被收进了卷宗。他再没提过那笔钱。',
    reasons: ['他说他来要钱。他说得很直。', '他说借条该换了，他是来换借条的。'],
    voice: '先笑了一下。',
  },
];

const VICTIMS = [
  '陈敬和，四十六岁，城关镇供销社副主任',
  '柳长庚，五十二岁，县中学的会计',
  '孙聘之，三十九岁，运输站调度员',
  '贾文渊，六十一岁，从前教私塾，如今看门',
  '闻素秋，三十四岁，药铺坐堂',
  '郝德福，五十七岁，粮站保管员',
  '祝小满，二十八岁，供销社售货员',
  '宋怀仁，四十五岁，兽医站站长',
  '罗秀英，五十岁，街道裁缝',
  '程砚秋，三十八岁，电影放映员',
  '万长顺，六十六岁，退休邮递员',
  '韩素梅，四十一岁，小学教员',
];

const CAUSES = [
  '后脑钝器伤。一击，从背后。',
  '失血过多。右肋三处，刀口很窄。',
  '乌头碱。碗还温着。',
  '溺死。可肺里没有那口缸的水。',
  '煤气。窗户从里面关着。',
  '摔死。可楼梯上没有血。',
  '勒死。脖子上有两道印子。',
  '烧死。可他的肺里没有烟。',
];

/** 他 / 她。所有第三人称都从这里取。 */
export const pronoun = (p: number): string => (PEOPLE[p].she ? '她' : '他');
export const pronounDe = (p: number): string => (PEOPLE[p].she ? '她的' : '他的');

/** 代价落在谁身上。DESIGN §5：每局必须有一个，且不能是凶手。 */
export type CostRole = { kind: 'person'; who: number } | { kind: 'family' };

/** 自首：一个不是凶手的人把罪揽到自己身上。口供和验尸报告对不上，这是免费的破绽。 */
export interface Confession {
  who: number;
  /** 他的自首原话。 */
  line: string;
  /** 和验尸报告哪一句对不上。 */
  flaw: string;
}

export interface Meta {
  victim: string;
  cause: string;
  /** 在现场的人各自给的说法；不在现场或凶手为 null。 */
  reasons: (string | null)[];
  cost: CostRole;
  confession: Confession | null;
}

const CONFESSION_METHODS = [
  '我推了他一把，他的后脑磕在桌角上。',
  '我捅了他一刀。',
  '我在他的碗里放了东西。',
  '我把他按进了水缸。',
  '我开了煤气，关上门。',
  '我把他从楼梯上推下去。',
  '我用绳子勒死了他。',
  '我放了一把火。',
];

function pickCostRole(c: Case, r: Rng): CostRole {
  const pool: CostRole[] = [];
  if (c.z >= 0) pool.push({ kind: 'person', who: c.z });
  if (c.acc >= 0) pool.push({ kind: 'person', who: c.acc });
  pool.push({ kind: 'family' });
  return r.pick(pool);
}

function pickConfession(c: Case, cause: string, cost: CostRole, r: Rng, forceWho = -1): Confession | null {
  if (forceWho < 0 && !r.chance(0.3)) return null;

  // 优先让"代价角色"来自首：他本来就要替一个人扛着什么。
  const pool: number[] = [];
  if (cost.kind === 'person' && cost.who !== c.culprit) pool.push(cost.who);
  if (c.z >= 0 && c.z !== c.culprit && pool.indexOf(c.z) < 0) pool.push(c.z);
  if (c.acc >= 0 && c.acc !== c.culprit && pool.indexOf(c.acc) < 0) pool.push(c.acc);
  for (let p = 0; p < NP; p++) {
    if (p !== c.culprit && pool.indexOf(p) < 0) pool.push(p);
  }
  const who = forceWho >= 0 ? forceWho : r.pick(pool);
  const causeIdx = Math.max(0, CAUSES.indexOf(cause));
  const wrongIdx = (causeIdx + 1 + r.int(CONFESSION_METHODS.length - 1)) % CONFESSION_METHODS.length;
  return {
    who,
    line: `“是我做的。${CONFESSION_METHODS[wrongIdx]}”`,
    flaw: `可验尸报告写的是：${cause}`,
  };
}

export function buildMeta(c: Case): Meta {
  const r = new Rng((NARRATIVE_STREAM ^ Math.imul(c.seed, 0x9e3779b1)) >>> 0);
  const victim = r.pick(VICTIMS);
  const cause = r.pick(CAUSES);
  const cost = pickCostRole(c, r);
  const reasons: (string | null)[] = [];
  for (let p = 0; p < NP; p++) {
    if (p === c.culprit || c.paths[p][c.t] !== c.scene) {
      reasons.push(null);
    } else {
      reasons.push(r.pick(PEOPLE[p].reasons));
    }
  }
  const confession = pickConfession(c, cause, cost, r, c.arch === 'C' ? c.confessor : -1);
  return { victim, cause, reasons, cost, confession };
}


const WEATHER = [
  '雪从后半夜开始下，到天亮时只薄薄一层，盖不住煤渣。',
  '连着几天阴，屋檐滴水，街上的泥被踩得发亮。',
  '风从河滩上刮过来，带着湿柴和烂菜叶的气味。',
  '那天没有太阳，公社的喇叭响过两遍就哑了。',
  '霜落在瓦上，像撒了一层盐；中午就化了。',
  '雨不大，却下了一整天，邮递员的自行车在门口滑了一跤。',
];

const TOWN_NOTES = [
  '城关镇不大，从东头走到西头用不了一袋烟。谁家夜里亮着灯，第二天都有人知道。',
  '供销社、粮站、中学和法院挤在同一条街上，中午下班的人能在同一个水龙头前碰见。',
  '镇上的人习惯把事说成“那件事”，好像不点名，事情就不算真的发生过。',
  '那年月，一封挂号信要盖三个章；可一个人要消失，只需要一句“调走了”。',
  '法院后院有一排平房，窗纸补过几次，风大的时候整夜响。',
  '街口的豆腐摊每天五点半出摊。死人的消息传开那天，摊子到七点才支起来。',
];

const SCENE_NOTES = [
  '炉子里的火早灭了，壶底结着一圈白垢。桌上有一只搪瓷缸，缸沿磕掉了一块。',
  '墙角堆着过冬的白菜，最外面两层已经冻坏。有人把地上的脚印扫过，扫帚印还在。',
  '屋里有股煤油味。窗户关得很严，玻璃上蒙着一层水汽，被人用手抹开过一道。',
  '床上的被子叠得很整齐，像主人只是出门一趟。桌脚的灰里有一道新鲜的拖痕。',
  '门闩没有坏。门槛内外都很干净，干净得不太像有人在这里挣扎过。',
  '房梁上挂着一只竹篮，里面是半块玉米面饼。饼已经硬了，边上留着一个牙印。',
];

const FILE_NOTES = [
  '书记员把日期写错了两次，又用刀片刮掉，纸面起了一层毛。',
  '卷宗里夹着一张没盖公章的介绍信，收信人一栏空着。',
  '验尸单背面有一行铅笔字，不是法医的笔迹，像是后来添上去的。',
  '现场照片只有两张：一张拍门，一张拍桌子。桌子的位置和笔录里写的不一样。',
  '附卷里有一份邻居的询问记录，只写了三行，最后一句话被划掉了。',
  '物证袋是空的，袋子上的绳结却系得很紧。',
];

/** 案发之前的卷宗摘录：只铺陈，不给方向，也不参与判定。 */
export function caseNarrative(c: Case, meta: Meta): string[] {
  const r = new Rng((NARRATIVE_STREAM ^ Math.imul(c.seed, 0x3c6ef372)) >>> 0);
  const full = meta.victim;
  const name = full.split('，')[0] || full;
  const rest = full.slice(name.length).replace(/^，/, '');
  const recorded = c.timeFaked ? c.reportedT : c.t;
  const lines: string[] = [];
  lines.push(
    `${name}，${rest}。镇上的人提起${name}，先说${name}的差事，再说${name}的脾气；至于${name}到底是个什么样的人，说法从来不一样。`,
  );
  lines.push(
    `${WEATHER[r.int(WEATHER.length)]}卷宗上记的死亡时刻是${SLOTS[recorded]}。${TOWN_NOTES[r.int(TOWN_NOTES.length)]}`,
  );
  lines.push(
    `尸体是在${LOCS[c.scene]}发现的。${SCENE_NOTES[r.int(SCENE_NOTES.length)]}`,
  );
  lines.push(
    `那天夜里，这条街上有五个人没有睡踏实：有人听见门响，有人听见狗叫，也有人什么也没听见，第二天却说得比谁都清楚。${TOWN_NOTES[r.int(TOWN_NOTES.length)]}`,
  );
  lines.push(
    `案卷编号 076-041。${FILE_NOTES[r.int(FILE_NOTES.length)]}这张纸后来被归进柜子，和另外几本没有结论的卷宗放在一起。`,
  );
  if (c.arch === 'S') {
    lines.push('抬尸体的人说，担架在门槛上磕了一下；可笔录里写的是“从床上直接抬出”。');
  } else if (c.arch === 'C') {
    lines.push('两个人几乎同时到案，都说自己那晚在同一个地方。值班的民警把两句话分开记，怕写在一起像串供。');
  } else if (c.arch === 'B') {
    lines.push('现场收拾得太干净。老法医说，干净本身也是一种痕迹，只是没法装进物证袋。');
  } else if (c.timeFaked) {
    lines.push('尸温对不上卷宗上的时刻。法医把温度计甩了两次，还是那个数。');
  }
  return lines;
}

export const slotName = (t: number): string => SLOTS[t];
export const sceneName = (c: Case): string => LOCS[c.scene];
export const victimName = (meta: Meta): string => meta.victim.split('，')[0];

/** 立案：验尸报告 + 卷宗摘要。这一段决定玩家整局的姿态。 */
export function docketLines(c: Case, meta: Meta, slot = c.t): string[] {
  const lines: string[] = [];
  lines.push(`死者　${meta.victim}。`);
  lines.push(`验尸　${meta.cause}`);
  lines.push(`时刻　${slotName(slot)}。`);
  lines.push(`尸体在${sceneName(c)}被发现。现场被收拾过，取不到任何痕迹。`);
  if (c.arch === 'S') {
    lines.push(`但尸体被移动过。${sceneName(c)}不是第一现场。`);
  }
  lines.push('');
  lines.push('当晚在这座宅子里的五个人，以及他们不愿意写进判决书的事：');
  for (let p = 0; p < NP; p++) {
    lines.push(`　${PEOPLE[p].name}　${PEOPLE[p].role}`);
    lines.push(`　　${PEOPLE[p].secret}`);
  }
  if (meta.confession) {
    lines.push('');
    lines.push(`有人自首。${PEOPLE[meta.confession.who].name}说：${meta.confession.line}`);
    lines.push(`　${meta.confession.flaw}`);
  }
  return lines;
}

/** 追问：问"你还看见谁"。真话里藏着下一条线索，假话里藏着矛盾。 */
export function followUpLines(c: Case, p: number, slot = c.t): string[] {
  const t = slot;
  const name = PEOPLE[p].name;
  if (p === c.culprit) {
    if (c.acc >= 0) {
      return [
        `${name}：“${LOCS[c.F]}里还有${PEOPLE[c.acc].name}。${pronoun(c.acc)}也在。”`,
        `${pronoun(p)}说得很快，像是早就想好了。`,
      ];
    }
    return [`${name}：“没有别人。我一个人。”`, `${pronoun(p)}没有抬头。`];
  }

  if (p === c.acc) {
    const others: string[] = [];
    for (let q = 0; q < NP; q++) {
      if (q !== p && q !== c.culprit && c.paths[q][t] === c.F) others.push(PEOPLE[q].name);
    }
    return [
      `${name}：“我没看见${PEOPLE[c.culprit].name}。${LOCS[c.F]}里只有${others.length ? others.join('、') : '我自己'}。”`,
      `${pronoun(p)}说完，看了你一眼。`,
    ];
  }

  const loc = c.paths[p][t];
  const others: string[] = [];
  for (let q = 0; q < NP; q++) {
    if (q !== p && q !== c.culprit && c.paths[q][t] === loc) others.push(PEOPLE[q].name);
  }
  if (others.length > 0) {
    return [
      `${name}：“${others.join('、')}也在${LOCS[loc]}。”`,
      `${pronoun(p)}记得很清楚，清楚得有点不自然。`,
    ];
  }
  return [`${name}：“没有别人。我很快就走了。”`, `${pronoun(p)}把手插回口袋里。`];
}

function locAt(c: Case, p: number): string {
  return LOCS[c.paths[p][c.t]];
}

function costLine(c: Case, meta: Meta): string {
  if (meta.cost.kind === 'family') {
    return `${victimName(meta)}的母亲把判决书抄了一份，贴在自家门上。她抄了三天。`;
  }
  const who = meta.cost.who;
  return `${PEOPLE[who].name}的名字在卷宗里出现了四次。${PEOPLE[who].ruin}`;
}

export function epilogue(c: Case, meta: Meta, v: Verdict): Epilogue {
  const name = victimName(meta);
  const caseTitle = `${name}身死`;
  const truth: string[] = [];
  const said = claims(c).map((L) => LOCS[L]);

  truth.push(`真凶　${PEOPLE[c.culprit].name}。`);
  if (c.arch === 'A') {
    truth.push(
      `${pronoun(c.culprit)}说${slotName(c.t)}${pronoun(c.culprit)}在${LOCS[c.F]}。` +
        `${LOCS[c.F]}的盘查名单里有${PEOPLE[c.acc].name}，没有${pronoun(c.culprit)}。`,
    );
  } else if (c.arch === 'S') {
    const witnesses: string[] = [];
    for (let p = 0; p < NP; p++) {
      if (p !== c.culprit && c.paths[p][c.t] === c.M) witnesses.push(PEOPLE[p].name);
    }
    truth.push(`尸体在${sceneName(c)}被发现，但那里不是第一现场。`);
    truth.push(
      `${LOCS[c.M]}的盘查名单里有${[PEOPLE[c.culprit].name, ...witnesses].join('、')}。`,
    );
    truth.push(
      `${pronoun(c.culprit)}说${slotName(c.t)}${pronoun(c.culprit)}在${LOCS[c.F]}，` +
        `可盘查名单在${LOCS[c.M]}查到了${pronoun(c.culprit)}。`,
    );
  } else if (c.arch === 'C') {
    truth.push(`凶手和自首的人都说自己在${LOCS[c.F]}。`);
    truth.push(`${LOCS[c.F]}的盘查名单是空的 —— 两个人都被同一份名单钉住了。`);
    truth.push(`自首的${PEOPLE[c.confessor].name}对不上验尸报告，${pronoun(c.confessor)}不是凶手；另一个才是。`);
  } else {
    truth.push(
      `${pronoun(c.culprit)}说${slotName(c.t)}${pronoun(c.culprit)}在${LOCS[c.F]}。` +
        `那个地方查不出任何东西 —— 没有人能证明${pronoun(c.culprit)}在撒谎。`,
    );
  }
  truth.push(`${pronounDe(c.culprit)}动机　${PEOPLE[c.culprit].motive}`);
  if (c.z >= 0) {
    truth.push(`在现场的是${PEOPLE[c.z].name}，${pronoun(c.z)}没能自证。${pronoun(c.z)}没杀人。`);
  }
  if (meta.confession) {
    const cf = meta.confession;
    truth.push(`自首的${PEOPLE[cf.who].name}不是凶手。${cf.flaw} ${pronoun(cf.who)}在替人扛。`);
  }
  truth.push('当晚真实的去向：');
  for (let p = 0; p < NP; p++) {
    const diff = said[p] === locAt(c, p) ? '' : `（${pronoun(p)}说${said[p]}）`;
    truth.push(`　${PEOPLE[p].name}　${locAt(c, p)}${diff}`);
  }
  if (c.arch === 'A' || c.arch === 'S' || c.arch === 'C') {
    truth.push(`卷宗最后记下的是：起诉${PEOPLE[c.culprit].name}。`);
  } else {
    truth.push('这一案没有人能被正面证伪。验尸、证词、盘查都到齐了，但缺一件能戳穿它的事。');
    truth.push('（无痕案：能写下的只有存疑。抓人不是勇敢，是没有别的办法时才做的事。）');
  }

  const aftermath: string[] = [];
  let ruling: string[];
  const confession = meta.confession;

  if (v.kind === 'accuse' && (c.arch === 'A' || c.arch === 'S' || c.arch === 'C') && v.target === c.culprit) {
    ruling = [`起诉　${PEOPLE[c.culprit].name}`, `案由　${caseTitle}`, '结案。'];
    aftermath.push(`${PEOPLE[c.culprit].name}被判十二年。宣判那天，${pronoun(c.culprit)}没有看你。`);
  } else if (v.kind === 'accuse' && c.arch === 'B') {
    // B 型：抓人一律没有物证支撑。抓对抓错都要写在纸上 —— 这是这一型唯一的诚实。
    const x = v.target;
    ruling = [`起诉　${PEOPLE[x].name}`, `案由　${caseTitle}`, '结案。'];
    if (x === c.culprit) {
      aftermath.push('你抓对了人。案卷里没有任何一行字支撑它 —— 只有你自己知道你是对的。');
      aftermath.push(`${pronoun(x)}在等你说出证据。你没有说。`);
    } else {
      aftermath.push(`你起诉了${PEOPLE[x].name}。案卷里没有任何一行字支撑它。`);
      aftermath.push('真凶坐在旁听席最后一排。散场时替你拉了门。');
      if (x === c.z) aftermath.push(`${pronoun(x)}在现场。${pronoun(x)}无法自证。这就够了。`);
    }
  } else if (v.kind === 'accuse') {
    const x = v.target;
    ruling = [`起诉　${PEOPLE[x].name}`, `案由　${caseTitle}`, '结案。'];
    if (confession && x === confession.who) {
      // 最容易被误判的一种人：他的自首和验尸报告对不上。
      aftermath.push(`${PEOPLE[x].name}在庭上认了。可验尸报告和${pronoun(x)}说的对不上。`);
      aftermath.push('真凶坐在旁听席最后一排。你写下的这个名字，替真凶挡了十二年。');
    } else {
      aftermath.push(`${PEOPLE[x].name}认了。不是因为证据，是因为${pronoun(x)}没别的办法。`);
      aftermath.push('真凶坐在旁听席最后一排。散场时替你拉了门。');
      if (x === c.z) aftermath.push(`${pronoun(x)}在现场。${pronoun(x)}无法自证。这就够了。`);
    }
  } else if (v.kind === 'suspend') {
    ruling = ['存疑　不予起诉', `案由　${caseTitle}`, '案卷编号 076-041，归入柜子第三层。'];
    if (c.arch === 'B') {
      aftermath.push('你没有抓错人。这一案没有能抓住的人。');
    } else {
      aftermath.push('你放走了一个本可以抓住的人。你比谁都清楚这一点。');
    }
    // 代价落在家人身上时，上面那句已经说过了，不重复
    if (meta.cost.kind !== 'family') {
      aftermath.push('死者的家里人每个月来问一次。第三次以后，就不来了。');
    }
  } else {
    ruling = ['压下　改记为夜里失足', `案由　${caseTitle}`, '你签的字很稳。'];
    aftermath.push(`那年冬天，${PEOPLE[c.culprit].name}送来一袋白面。你没退。`);
  }

  if (confession) {
    const cname = PEOPLE[confession.who].name;
    const cp = pronoun(confession.who);
    if (!(v.kind === 'accuse' && v.target === confession.who)) {
      if (v.kind === 'suspend') {
        aftermath.push(`${cname}的自首没有下文。${cp}再没来过法院。`);
      } else if (v.kind === 'bury') {
        aftermath.push(`${cname}的自首被压进了柜子第三层。没有人再提。`);
      } else {
        aftermath.push(`自首的${cname}被带了回去。${cp}替谁扛的，没有人再问。`);
      }
    }
  }

  aftermath.push(costLine(c, meta));
  aftermath.push('案子结了以后，镇上的人照旧上班、买菜、在井边洗衣服。有人提起死者，只说“可惜了”，再说下去就要扯到自己身上。');
  aftermath.push(
    c.arch === 'B'
      ? '卷宗在柜子里放了很多年。每年冬天翻晒档案，都有人把它抽出来看一眼，又放回去。'
      : '书记员把这一本单独放在一边，说以后也许还有人要查。后来没有人来查。',
  );
  return { ruling, aftermath, truth };
}
